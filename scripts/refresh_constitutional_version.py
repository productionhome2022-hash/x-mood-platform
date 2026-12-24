#!/usr/bin/env python3
"""Refresh and validate the date-based identity of the X-MOOD PLATFORM Constitution draft."""
from __future__ import annotations
import argparse
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DRAFT_DIR = ROOT / "docs/governance/drafts"
SCRIPT_RELATIVE = Path(__file__).relative_to(ROOT).as_posix()
PREFIX = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-"
START = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_START -->"
END = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->"
VERSION_RE = re.compile(r"\*\*معرّف الإصدار:\*\*\s*X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{8})-DRAFT-(\d{3})")
CREATED_RE = re.compile(r"\*\*تاريخ إنشاء الإصدار الحالي:\*\*\s*(\d{4}-\d{2}-\d{2})")
MODIFIED_RE = re.compile(r"\*\*تاريخ آخر تعديل لهذا الإصدار:\*\*\s*(\d{4}-\d{2}-\d{2})")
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


def block(day: str, revision: int, relative_path: str) -> str:
    compact = day.replace("-", "")
    return (
        START + "\n# هوية إصدار مسودة دستور X-MOOD PLATFORM\n\n"
        + "**الاسم الرسمي:** X-MOOD PLATFORM  \n"
        + "**اسم الوثيقة:** X-MOOD PLATFORM — مسودة الدستور الأعلى للحوكمة  \n"
        + "**معرّف الإصدار:** X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-" + compact + "-DRAFT-" + format(revision, "03d") + "  \n"
        + "**تاريخ إنشاء الإصدار الحالي:** " + day + "  \n"
        + "**تاريخ آخر تعديل لهذا الإصدار:** " + day + "  \n"
        + "**منطقة التوقيت المرجعية:** Asia/Damascus  \n"
        + "**المستودع الأساسي:** productionhome2022-hash/x-mood-platform  \n"
        + "**الفرع:** main  \n"
        + "**المسار الرسمي لهذا الإصدار:** " + relative_path + "  \n"
        + "**الحالة:** مسودة غير نافذة — لا تصبح دستوراً معتمداً إلا بقرار صريح موثق من Super Owner.  \n"
        + "**مرجع سلامة الإصدار:** Git Blob SHA وCommit SHA يسجلان بعد إنشاء Commit الإصدار في GitHub، ولا يُختلق أي معرّف قبل إنشائه.\n\n---\n\n"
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
    allowed_targets = {new_relative, SCRIPT_RELATIVE}
    for name in result.stdout.splitlines():
        if name == old_relative:
            continue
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
            target.write_text(updated, encoding="utf-8")


def refresh() -> None:
    if git("branch", "--show-current") != "main":
        fail("Refresh is permitted only on main.")
    old_path = locate()
    old_text = old_path.read_text(encoding="utf-8")
    now_day = datetime.now(ZoneInfo("Asia/Damascus")).date().isoformat()
    old_version = VERSION_RE.search(old_text)
    revision = int(old_version.group(2)) + 1 if old_version and old_version.group(1) == now_day.replace("-", "") else 1
    if revision > 999:
        fail("Daily revision counter exceeded 999.")
    new_path = DRAFT_DIR / (PREFIX + now_day + "-DRAFT.md")
    if new_path != old_path and new_path.exists():
        fail("Destination exists; refusing to overwrite.")
    relative = new_path.relative_to(ROOT).as_posix()
    new_text = replace_block(old_text, block(now_day, revision, relative))
    old_relative = old_path.relative_to(ROOT).as_posix()
    if new_path != old_path:
        old_path.rename(new_path)
        update_active_references(old_relative, relative)
    new_path.write_text(new_text, encoding="utf-8")
    print("Refreshed " + relative + " revision " + format(revision, "03d"))
    print("Substantive text outside the identity block was preserved.")


def check() -> None:
    path = locate()
    text = path.read_text(encoding="utf-8")
    version, created, modified, declared = VERSION_RE.search(text), CREATED_RE.search(text), MODIFIED_RE.search(text), PATH_RE.search(text)
    if not all((version, created, modified, declared)):
        fail("Identity header is incomplete.")
    path_date = re.search(r"(\d{4}-\d{2}-\d{2})-DRAFT\.md$", path.name)
    if not path_date or path_date.group(1) != created.group(1) or created.group(1) != modified.group(1):
        fail("Filename, creation date and last-modified date do not match.")
    if declared.group(1).strip() != path.relative_to(ROOT).as_posix():
        fail("Declared path does not match actual path.")
    if version.group(1) != created.group(1).replace("-", ""):
        fail("Version identifier date does not match header date.")
    if "## المادة 188: الهوية المتجددة للإصدارات الدستورية وتاريخ إنشائها وسجلها التقني" not in text:
        fail("Permanent constitutional Article 188 is missing.")
    latest = git("log", "-1", "--format=%cI", "--", path.relative_to(ROOT).as_posix())
    commit_day = datetime.fromisoformat(latest.replace("Z", "+00:00")).astimezone(ZoneInfo("Asia/Damascus")).date().isoformat()
    if commit_day != modified.group(1):
        fail("Header date does not match latest file Commit date in Asia/Damascus.")
    changes = git("diff-tree", "--no-commit-id", "--name-status", "-r", "HEAD").splitlines()
    changed = any(PREFIX in line for line in changes)
    if changed:
        parent = git("rev-parse", "HEAD^")
        prior_paths = []
        for line in changes:
            parts = line.split("\t")
            if parts[0].startswith("R") and len(parts) == 3 and PREFIX in parts[1]:
                prior_paths.append(parts[1])
            elif len(parts) >= 2 and parts[0] in ("D", "M") and PREFIX in parts[1]:
                prior_paths.append(parts[1])
        for prior in prior_paths:
            raw = subprocess.run(["git", "show", parent + ":" + prior], cwd=ROOT, text=True, capture_output=True)
            match = VERSION_RE.search(raw.stdout) if raw.returncode == 0 else None
            if match:
                previous = (match.group(1), int(match.group(2)))
                current = (version.group(1), int(version.group(2)))
                if current[0] == previous[0] and current[1] <= previous[1]:
                    fail("Draft-changing Commit did not advance daily revision.")
                if current[0] != previous[0] and current[0] <= previous[0]:
                    fail("Draft-changing Commit did not advance date-based version.")
                break
    print("Constitutional version identity: PASS")
    print("Path: " + path.relative_to(ROOT).as_posix())
    print("Commit date in Asia/Damascus: " + commit_day)


def self_test() -> None:
    sample = block("2026-12-24", 1, "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md")
    assert VERSION_RE.search(sample)
    assert CREATED_RE.search(sample).group(1) == "2026-12-24"
    assert MODIFIED_RE.search(sample).group(1) == "2026-12-24"
    updated = replace_block(sample + "BODY", block("2026-12-24", 2, "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-24-DRAFT.md"))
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
