#!/usr/bin/env python3
"""Refresh and validate the date-based identity of the X-MOOD PLATFORM Constitution draft."""
from __future__ import annotations
import argparse
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DRAFT_DIR = ROOT / "docs/governance/drafts"
SCRIPT_RELATIVE = Path(__file__).relative_to(ROOT).as_posix()
PREFIX = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-"
START = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_START -->"
END = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->"
VERSION_RE = re.compile(r"\*\*معرّف الإصدار:\*\*\s*X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{8})-DRAFT-(\d{3})")
CREATED_RE = re.compile(r"\*\*تاريخ إنشاء الإصدار الحالي:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})")
MODIFIED_RE = re.compile(r"\*\*تاريخ آخر تعديل لهذا الإصدار:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})")
UTC_EDIT_RE = re.compile(r"\*\*وقت التحرير المقابل بتوقيت UTC:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)")
PATH_RE = re.compile(r"\*\*المسار الرسمي لهذا الإصدار:\*\*\s*(.+)")


def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def fail(message: str) -> None:
    print("CONSTITUTIONAL VERSION IDENTITY FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def locate() -> Path:
    matches = sorted(DRAFT_DIR.glob(PREFIX + "????-??-??-DRAFT.md"))
    if len(matches) != 1:
        fail("Expected exactly one current draft; found " + str(len(matches)))
    return matches[0]


def block(now: datetime, revision: int, relative_path: str) -> str:
    local = now.astimezone(ZoneInfo("Asia/Damascus"))
    day = local.date().isoformat()
    stamp = local.isoformat(timespec="seconds")
    utc_stamp = local.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    compact = day.replace("-", "")
    return (
        START + "\n# هوية إصدار مسودة دستور X-MOOD PLATFORM\n\n"
        + "**الاسم الرسمي:** X-MOOD PLATFORM  \n"
        + "**اسم الوثيقة:** X-MOOD PLATFORM — مسودة الدستور الأعلى للحوكمة  \n"
        + "**معرّف الإصدار:** X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-" + compact + "-DRAFT-" + format(revision, "03d") + "  \n"
        + "**تاريخ إنشاء الإصدار الحالي:** " + stamp + "  \n"
        + "**تاريخ آخر تعديل لهذا الإصدار:** " + stamp + "  \n"
        + "**وقت التحرير المقابل بتوقيت UTC:** " + utc_stamp + "  \n"
        + "**منطقة التوقيت المرجعية:** Asia/Damascus  \n"
        + "**المستودع الأساسي:** productionhome2022-hash/x-mood-platform  \n"
        + "**الفرع:** main  \n"
        + "**المسار الرسمي لهذا الإصدار:** " + relative_path + "  \n"
        + "**الحالة:** مسودة غير نافذة — لا تصبح دستوراً معتمداً إلا بقرار صريح موثق من Super Owner.  \n"
        + "**مرجع سلامة الإصدار:** Git Blob SHA وCommit SHA ووقت Commit الفعلي يسجلون بعد إنشاء Commit، مع بيان UTC وما يقابله بتوقيت دمشق، ولا يُختلق أي معرّف قبل إنشائه.\n\n---\n\n"
        + END + "\n\n"
    )

def replace_block(text: str, new_block: str) -> str:
    if START in text and END in text:
        return re.sub(re.escape(START) + r"[\s\S]*?" + re.escape(END) + r"\s*", new_block, text, count=1)
    return new_block + text


def update_active_references(old_relative: str, new_relative: str) -> None:
    result = subprocess.run(
        ["git", "grep", "-l", "-F", old_relative],
        cwd=ROOT, text=True, capture_output=True
    )
    if result.returncode not in (0, 1):
        fail("Could not safely inventory active references to the previous path.")
    allowed_targets = {old_relative, SCRIPT_RELATIVE}
    pending: dict[str, str] = {}
    for name in result.stdout.splitlines():
        if name.startswith(("docs/governance/history/", "docs/governance/archive/")):
            continue
        if name not in allowed_targets:
            fail("Active reference is outside the authorized draft/script scope: " + name)
        target = ROOT / name
        if not target.is_file():
            fail("Reference target disappeared during path synchronization: " + name)
        original = target.read_text(encoding="utf-8")
        updated = original.replace(old_relative, new_relative)
        if updated != original:
            pending[name] = updated
    for name, updated in pending.items():
        (ROOT / name).write_text(updated, encoding="utf-8")

def check_active_references(current_relative: str) -> None:
    pattern = PREFIX + r"[0-9]{4}-[0-9]{2}-[0-9]{2}-DRAFT[.]md"
    result = subprocess.run(
        ["git", "grep", "-n", "-o", "-E", pattern],
        cwd=ROOT, text=True, capture_output=True
    )
    if result.returncode not in (0, 1):
        fail("Could not safely verify active references to dated draft paths.")
    allowed_targets = {current_relative, SCRIPT_RELATIVE}
    current_name = Path(current_relative).name
    seen_files: set[str] = set()
    for line in result.stdout.splitlines():
        parts = line.split(":", 2)
        if len(parts) != 3:
            fail("Could not parse a dated-draft reference result safely.")
        name, _, match = parts
        if name.startswith(("docs/governance/history/", "docs/governance/archive/")):
            continue
        if name not in allowed_targets:
            fail("Active dated-draft reference is outside the authorized draft/script scope: " + name)
        if match != current_name:
            fail("Stale reference to a previous dated draft path remains in: " + name)
        seen_files.add(name)
    if current_relative not in seen_files or SCRIPT_RELATIVE not in seen_files:
        fail("The current dated draft path must be declared in both the draft identity header and refresh script self-test.")

def refresh() -> None:
    self_test()
    if git("branch", "--show-current") != "main":
        fail("Refresh is permitted only on main.")
    old_path = locate()
    old_text = old_path.read_text(encoding="utf-8")
    now = datetime.now(ZoneInfo("Asia/Damascus"))
    now_day = now.date().isoformat()
    old_version = VERSION_RE.search(old_text)
    revision = int(old_version.group(2)) + 1 if old_version and old_version.group(1) == now_day.replace("-", "") else 1
    if revision > 999:
        fail("Daily revision counter exceeded 999.")
    new_path = DRAFT_DIR / (PREFIX + now_day + "-DRAFT.md")
    if new_path != old_path and new_path.exists():
        fail("Destination exists; refusing to overwrite.")
    relative = new_path.relative_to(ROOT).as_posix()
    old_relative = old_path.relative_to(ROOT).as_posix()
    if new_path != old_path:
        update_active_references(old_relative, relative)
        old_text = old_path.read_text(encoding="utf-8")
        old_path.rename(new_path)
    new_text = replace_block(old_text, block(now, revision, relative))
    new_path.write_text(new_text, encoding="utf-8")
    print("Refreshed " + relative + " revision " + format(revision, "03d"))
    print("Substantive text outside the identity block was preserved.")


def check() -> None:
    self_test()
    if git("branch", "--show-current") != "main":
        fail("Check is permitted only on main.")
    path = locate()
    text = path.read_text(encoding="utf-8")
    version, created, modified, utc_edit, declared = (
        VERSION_RE.search(text), CREATED_RE.search(text), MODIFIED_RE.search(text),
        UTC_EDIT_RE.search(text), PATH_RE.search(text)
    )
    if not all((version, created, modified, utc_edit, declared)):
        fail("Identity header is incomplete.")
    created_at = datetime.fromisoformat(created.group(1))
    modified_at = datetime.fromisoformat(modified.group(1))
    utc_edit_at = datetime.fromisoformat(utc_edit.group(1).replace("Z", "+00:00"))
    damascus = ZoneInfo("Asia/Damascus")
    if created_at.tzinfo is None or modified_at.tzinfo is None:
        fail("Creation and modification timestamps must include an explicit timezone offset.")
    if created_at.astimezone(damascus).replace(microsecond=0).isoformat() != created_at.replace(microsecond=0).isoformat():
        fail("Creation timestamp is not expressed in Asia/Damascus.")
    if modified_at.astimezone(damascus).replace(microsecond=0).isoformat() != modified_at.replace(microsecond=0).isoformat():
        fail("Modification timestamp is not expressed in Asia/Damascus.")
    if created_at.date() != modified_at.date():
        fail("Current-version creation and last-modified dates must match.")
    if created_at.astimezone(timezone.utc) > modified_at.astimezone(timezone.utc):
        fail("Creation timestamp cannot be later than the last-modified timestamp.")
    if utc_edit_at.astimezone(timezone.utc).replace(microsecond=0) != modified_at.astimezone(timezone.utc).replace(microsecond=0):
        fail("UTC edit timestamp does not match the Damascus edit timestamp.")
    if "**منطقة التوقيت المرجعية:** Asia/Damascus" not in text:
        fail("The declared timezone reference must be Asia/Damascus.")
    path_date = re.search(r"(\d{4}-\d{2}-\d{2})-DRAFT\.md$", path.name)
    if not path_date or path_date.group(1) != created_at.date().isoformat() or created_at.date() != modified_at.date():
        fail("Filename, creation date and last-modified date do not match.")
    if version.group(1) != created_at.date().isoformat().replace("-", ""):
        fail("Version identifier date does not match header date.")
    if declared.group(1).strip() != path.relative_to(ROOT).as_posix():
        fail("Declared path does not match actual path.")
    check_active_references(path.relative_to(ROOT).as_posix())
    if "## المادة 188: الهوية المتجددة للإصدارات الدستورية وتاريخ إنشائها وسجلها التقني" not in text:
        fail("Permanent constitutional Article 188 is missing.")
    latest_iso = git("log", "-1", "--format=%cI", "--", path.relative_to(ROOT).as_posix())
    commit_at = datetime.fromisoformat(latest_iso.replace("Z", "+00:00"))
    commit_damascus = commit_at.astimezone(damascus)
    commit_day = commit_damascus.date().isoformat()
    if commit_day != modified_at.date().isoformat():
        fail("Header date does not match latest file Commit date in Asia/Damascus.")
    if modified_at.astimezone(timezone.utc) > commit_at.astimezone(timezone.utc):
        fail("Recorded file-edit timestamp is later than the actual Git Commit time.")
    current_relative = path.relative_to(ROOT).as_posix()
    file_commit = git("log", "-1", "--format=%H", "--", current_relative)
    file_changes = git("diff-tree", "--no-commit-id", "--name-status", "-r", file_commit).splitlines()
    parent_result = subprocess.run(["git", "rev-parse", file_commit + "^"], cwd=ROOT, text=True, capture_output=True)
    prior_paths = []
    deleted_paths = []
    added_current = False
    modified_current = False
    for line in file_changes:
        parts = line.split("\t")
        if parts[0].startswith("R") and len(parts) == 3 and parts[2] == current_relative:
            prior_paths.append(parts[1])
        elif len(parts) >= 2 and parts[0] == "M" and parts[1] == current_relative:
            prior_paths.append(parts[1])
            modified_current = True
        elif len(parts) >= 2 and parts[0] == "A" and parts[1] == current_relative:
            added_current = True
        elif len(parts) >= 2 and parts[0] == "D" and PREFIX in parts[1]:
            deleted_paths.append(parts[1])
    if added_current and deleted_paths:
        prior_paths.extend(deleted_paths)
    if parent_result.returncode == 0:
        parent = parent_result.stdout.strip()
        previous = None
        for prior in prior_paths:
            raw = subprocess.run(["git", "show", parent + ":" + prior], cwd=ROOT, text=True, capture_output=True)
            match = VERSION_RE.search(raw.stdout) if raw.returncode == 0 else None
            if match:
                previous = (match.group(1), int(match.group(2)))
                break
        if previous is not None:
            current = (version.group(1), int(version.group(2)))
            if current[0] == previous[0] and current[1] <= previous[1]:
                fail("Draft-changing Commit did not advance daily revision.")
            if current[0] != previous[0] and current[0] <= previous[0]:
                fail("Draft-changing Commit did not advance date-based version.")
        elif not (added_current and not deleted_paths):
            fail("Could not verify the previous draft version for the latest file Commit.")
        elif int(version.group(2)) != 1:
            fail("The first draft version for a new dated path must start at DRAFT-001.")
    elif int(version.group(2)) != 1:
        fail("The first draft version must start at DRAFT-001.")
    blob_sha = git("rev-parse", "HEAD:" + current_relative)
    print("Constitutional version identity: PASS")
    print("Path: " + path.relative_to(ROOT).as_posix())
    print("File timestamp (Asia/Damascus): " + modified_at.isoformat(timespec="seconds"))
    print("Commit time (UTC): " + commit_at.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"))
    print("Commit time (Asia/Damascus): " + commit_damascus.isoformat(timespec="seconds"))
    print("Commit SHA: " + file_commit)
    print("Git Blob SHA: " + blob_sha)

def self_test() -> None:
    sample_time = datetime.fromisoformat("2026-12-24T03:02:00+03:00")
    sample = block(sample_time, 1, "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md")
    assert VERSION_RE.search(sample)
    assert CREATED_RE.search(sample).group(1) == "2026-12-24T03:02:00+03:00"
    assert MODIFIED_RE.search(sample).group(1) == "2026-12-24T03:02:00+03:00"
    assert UTC_EDIT_RE.search(sample).group(1) == "2026-12-24T00:02:00Z"
    assert re.search(r"(\d{4}-\d{2}-\d{2})-DRAFT\.md$", "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md")
    assert re.search(PREFIX + r"[0-9]{4}-[0-9]{2}-[0-9]{2}-DRAFT[.]md", "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md")
    updated = replace_block(sample + "BODY", block(sample_time, 2, "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md"))
    assert "DRAFT-002" in updated and updated.endswith("BODY")
    assert updated.count(START) == 1
    print("Constitutional version identity self-tests: PASS")

def main() -> None:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--refresh", action="store_true")
    group.add_argument("--check", action="store_true")
    group.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.refresh:
        refresh()
    elif args.check:
        check()
    else:
        self_test()


if __name__ == "__main__":
    main()
