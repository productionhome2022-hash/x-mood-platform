#!/usr/bin/env python3
"""Refresh, validate and resolve the authoritative constitutional document on main."""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
REPO = "productionhome2022-hash/x-mood-platform"
DRAFT_DIR = "docs/governance/drafts"
SCRIPT_RELATIVE = Path(__file__).relative_to(ROOT).as_posix()
PREFIX = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-"
DAMASCUS = ZoneInfo("Asia/Damascus")
START = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_START -->"
END = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->"
DRAFT_NAME = re.compile(re.escape(PREFIX) + r"(\d{4}-\d{2}-\d{2})-DRAFT\.md\Z")
VERSION_RE = re.compile(r"^\*\*معرّف الإصدار:\*\*\s*" + re.escape(PREFIX) + r"(\d{8})-DRAFT-(\d{3})\s*$", re.M)
CREATED_RE = re.compile(r"^\*\*تاريخ إنشاء الإصدار الحالي:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*$", re.M)
MODIFIED_RE = re.compile(r"^\*\*تاريخ آخر تعديل لهذا الإصدار:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*$", re.M)
UTC_EDIT_RE = re.compile(r"^\*\*وقت التحرير المقابل بتوقيت UTC:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*$", re.M)
PATH_RE = re.compile(r"^\*\*المسار الرسمي لهذا الإصدار:\*\*\s*([^\n]+)$", re.M)
STATUS = "**الحالة:** مسودة غير نافذة — لا تصبح دستوراً معتمداً إلا بقرار صريح موثق من Super Owner."
ARTICLE_TITLE = "الهوية المتجددة للإصدارات الدستورية وتاريخ إنشائها وسجلها التقني"
ARTICLE_RE = re.compile(r"^## المادة ([1-9]\d*(?:\.[1-9]\d*)*):\s*" + re.escape(ARTICLE_TITLE) + r"[ \t]*$", re.M)
APPROVED_RE = re.compile(r"^\*\*معرّف الإصدار المعتمد:\*\*\s*(X-MOOD-PLATFORM-SUPREME-CONSTITUTION-\d{8}-APPROVED-\d+)\s*$", re.M)
OP_PATH_RE = re.compile(r"^\*\*المسار الدستوري الحاكم:\*\*\s*([^\n]+)$", re.M)
AGENTS_PATH_RE = re.compile(r"^\*\*Supreme Constitution:\*\*\s*([^\n]+)$", re.M)
# POSIX ERE for git grep; no dated sample path is stored in this source.
REFERENCE_PATTERN = PREFIX + r"[0-9]{4}-[0-9]{2}-[0-9]{2}-DRAFT[.]md"
ARCHIVE_PREFIXES = ("docs/governance/history/", "docs/governance/archive/")


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def git_bytes(*args: str) -> bytes:
    return subprocess.check_output(["git", *args], cwd=ROOT)


def fail(message: str) -> None:
    print("CONSTITUTIONAL VERSION IDENTITY FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def require_main() -> str:
    require(git("branch", "--show-current") == "main", "Use the main branch only.")
    head = git("rev-parse", "HEAD")
    require(head == git("rev-parse", "refs/heads/main"), "HEAD is not the local main ref.")
    return head


def require_live_main(head: str) -> None:
    """The resolver must never label a stale local checkout as the latest source."""
    remote = git("remote", "get-url", "origin")
    allowed = {"https://github.com/" + REPO, "git@github.com:" + REPO,
               "ssh://git@github.com/" + REPO}
    require(remote.removesuffix(".git") in allowed, "Origin is not the primary repository.")
    result = subprocess.run(["git", "ls-remote", "--exit-code", "origin", "refs/heads/main"],
                            cwd=ROOT, text=True, capture_output=True, timeout=30)
    require(result.returncode == 0, "Cannot verify live origin/main; fetch and retry.")
    require(result.stdout.split() == [head, "refs/heads/main"],
            "Local main is stale or remote main changed; fetch and retry.")


def draft_path(day: str) -> str:
    # ISO date parsing also rejects impossible calendar dates.
    require(datetime.fromisoformat(day).date().isoformat() == day, "Invalid draft date.")
    return f"{DRAFT_DIR}/{PREFIX}{day}-DRAFT.md"


def draft_candidates(paths: list[str]) -> list[str]:
    return sorted(path for path in paths if
                  str(PurePosixPath(path).parent) == DRAFT_DIR and
                  DRAFT_NAME.fullmatch(PurePosixPath(path).name))


def single_draft(paths: list[str], allow_absent: bool = False) -> str | None:
    matches = draft_candidates(paths)
    if allow_absent and not matches:
        return None
    require(len(matches) == 1, "Expected exactly one current draft; found " + str(len(matches)))
    return matches[0]


def locate() -> Path:
    directory = ROOT / DRAFT_DIR
    files = [p.relative_to(ROOT).as_posix() for p in directory.iterdir() if p.is_file()]
    path = ROOT / single_draft(files)
    require(not path.is_symlink(), "The draft must be a regular file, not a symlink.")
    return path


def tracked_draft(ref: str, allow_absent: bool = False) -> str | None:
    paths = git("ls-tree", "-r", "--name-only", ref, "--", DRAFT_DIR).splitlines()
    return single_draft(paths, allow_absent)


def one_match(pattern: re.Pattern, text: str, message: str) -> re.Match:
    matches = list(pattern.finditer(text))
    require(len(matches) == 1, message)
    return matches[0]


def split_identity(text: str) -> tuple[str, str]:
    require(text.startswith(START) and text.count(START) == 1 and text.count(END) == 1,
            "Missing, misplaced or duplicate identity block.")
    stop = text.index(END) + len(END)
    return text[:stop], text[stop:]


def article_number(body: str) -> str:
    # Discover the article from its unique subject/title, not a frozen numeric ID.
    return one_match(ARTICLE_RE, body, "Identity lifecycle article is missing or ambiguous.").group(1)


def revision_of(header: str) -> tuple[str, int]:
    match = one_match(VERSION_RE, header, "Missing or ambiguous draft version identifier.")
    day, revision = match.group(1), int(match.group(2))
    datetime.strptime(day, "%Y%m%d")
    require(1 <= revision <= 999, "Invalid draft revision.")
    return day, revision


def next_revision(previous: tuple[str, int] | None, day: str) -> int:
    datetime.strptime(day, "%Y%m%d")
    if previous is None:
        return 1
    require(day >= previous[0], "Refusing to backdate a draft version.")
    revision = previous[1] + 1 if day == previous[0] else 1
    require(revision <= 999, "Daily revision counter exceeded 999.")
    return revision


def block(now: datetime, revision: int, relative_path: str) -> str:
    require(1 <= revision <= 999, "Invalid revision for new header.")
    local = now.astimezone(DAMASCUS)
    day = local.date().isoformat()
    stamp = local.isoformat(timespec="seconds")
    utc_stamp = local.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    require(relative_path == draft_path(day), "New header path must match its Damascus date.")
    return (
        START + "\n# هوية إصدار مسودة دستور X-MOOD PLATFORM\n\n"
        + "**الاسم الرسمي:** X-MOOD PLATFORM  \n"
        + "**اسم الوثيقة:** X-MOOD PLATFORM — مسودة الدستور الأعلى للحوكمة  \n"
        + "**معرّف الإصدار:** " + PREFIX + day.replace("-", "") + "-DRAFT-" + format(revision, "03d") + "  \n"
        + "**تاريخ إنشاء الإصدار الحالي:** " + stamp + "  \n"
        + "**تاريخ آخر تعديل لهذا الإصدار:** " + stamp + "\n"
        + "**وقت التحرير المقابل بتوقيت UTC:** " + utc_stamp + "\n"
        + "**منطقة التوقيت المرجعية:** Asia/Damascus  \n"
        + "**المستودع الأساسي:** " + REPO + "  \n"
        + "**الفرع:** main  \n"
        + "**المسار الرسمي لهذا الإصدار:** " + relative_path + "  \n"
        + STATUS + "  \n"
        + "**مرجع سلامة الإصدار:** Git Blob SHA وCommit SHA ووقت Commit الفعلي يسجلون بعد إنشاء Commit، مع بيان UTC وما يقابله بتوقيت دمشق، ولا يُختلق أي معرّف قبل إنشائه.\n\n---\n\n"
        + END
    )


def replace_block(text: str, new_block: str) -> str:
    _, body = split_identity(text)
    result = new_block + body
    require(split_identity(result)[1] == body, "Substantive text changed during refresh.")
    return result


def active_references(ref: str | None = None) -> list[tuple[str, str]]:
    args = ["git", "grep", "-n", "-o", "-E", REFERENCE_PATTERN]
    if ref:
        args.append(ref)
    args.append("--")
    result = subprocess.run(args, cwd=ROOT, text=True, capture_output=True)
    require(result.returncode in (0, 1), "Cannot safely inventory dated draft references.")
    references = []
    for line in result.stdout.splitlines():
        if ref:
            require(line.startswith(ref + ":"), "Cannot parse Git tree reference.")
            line = line[len(ref) + 1:]
        parts = line.rsplit(":", 2)
        require(len(parts) == 3, "Cannot safely parse a dated reference.")
        name, _, match = parts
        if not name.startswith(ARCHIVE_PREFIXES):
            references.append((name, match))
    return references


def check_active_references(current_relative: str, ref: str) -> None:
    current_name = PurePosixPath(current_relative).name
    seen = False
    for name, match in active_references(ref):
        require(name == current_relative,
                "Active dated-draft reference outside the current document (path must be dynamic): " + name)
        require(match == current_name, "Stale dated-draft reference remains in: " + name)
        if name == current_relative:
            seen = True
    require(seen, "The current draft path is not declared in the tracked document.")


def refresh() -> None:
    self_test()
    head = require_main()
    require_live_main(head)
    old_path = locate()
    old_relative = old_path.relative_to(ROOT).as_posix()
    old_text = old_path.read_bytes().decode("utf-8")
    _, body = split_identity(old_text)
    article_number(body)
    # Use the committed version, not an earlier uncommitted refresh, to advance exactly once.
    committed = tracked_draft(head)
    previous_header, _ = split_identity(git_bytes("show", f"{head}:{committed}").decode("utf-8"))
    previous = revision_of(previous_header)
    now = datetime.now(DAMASCUS)
    day = now.date().isoformat()
    revision = next_revision(previous, day.replace("-", ""))
    new_relative = draft_path(day)
    new_path = ROOT / new_relative
    require(old_relative in {committed, new_relative}, "Working draft path differs from both committed and current dated paths.")
    require(new_path == old_path or not new_path.exists(), "Destination exists; refusing to overwrite.")
    # Only the version header may change; a dated body reference needs separately authorized editing.
    require(not re.search(REFERENCE_PATTERN, body),
            "A dated draft reference exists in substantive text; review before refreshing.")
    for name, _ in active_references():
        require(name in {old_relative, committed, SCRIPT_RELATIVE},
                "Active reference outside authorized draft/script scope: " + name)
        require(name != SCRIPT_RELATIVE, "Script must construct current paths dynamically, not embed dated literals.")
    new_text = replace_block(old_text, block(now, revision, new_relative))
    require(require_main() == head, "Local main changed during refresh.")
    require_live_main(head)
    require(datetime.now(DAMASCUS).date().isoformat() == day, "Damascus date changed during refresh; retry.")
    if new_path != old_path:
        old_path.rename(new_path)
    new_path.write_bytes(new_text.encode("utf-8"))
    print("Refreshed " + new_relative + " revision " + format(revision, "03d"))
    print("Substantive text outside the identity block was preserved byte-for-byte.")


def validate_header(text: str, relative: str) -> dict:
    header, body = split_identity(text)
    day, revision = revision_of(header)
    created = one_match(CREATED_RE, header, "Missing or ambiguous creation timestamp.")
    modified = one_match(MODIFIED_RE, header, "Missing or ambiguous modification timestamp.")
    utc_edit = one_match(UTC_EDIT_RE, header, "Missing or ambiguous UTC timestamp.")
    declared = one_match(PATH_RE, header, "Missing or ambiguous declared path.")
    created_at = datetime.fromisoformat(created.group(1))
    modified_at = datetime.fromisoformat(modified.group(1))
    utc_edit_at = datetime.fromisoformat(utc_edit.group(1).replace("Z", "+00:00"))
    for stamp in (created_at, modified_at):
        require(stamp.astimezone(DAMASCUS).isoformat() == stamp.isoformat(),
                "Timestamp is not expressed in Asia/Damascus.")
    require(created_at == modified_at, "Creation and modification timestamps for this revision differ.")
    require(utc_edit_at == modified_at, "UTC edit timestamp does not match the Damascus edit timestamp.")
    require(day == modified_at.date().isoformat().replace("-", ""), "Version identifier date differs from header.")
    require(relative == draft_path(modified_at.date().isoformat()) and declared.group(1).strip() == relative,
            "Filename, declared path and header date do not match.")
    for expected in ("**منطقة التوقيت المرجعية:** Asia/Damascus", "**المستودع الأساسي:** " + REPO,
                     "**الفرع:** main", STATUS):
        require(expected in header, "Identity header lacks required scope/status: " + expected)
    return {"day": day, "revision": revision, "modified_at": modified_at, "article": article_number(body)}


def file_record(head: str, relative: str) -> dict:
    file_commit = git("log", "-1", "--format=%H", head, "--", relative)
    require(bool(file_commit), "No Git history for current document.")
    shallow_path = Path(git("rev-parse", "--git-path", "shallow"))
    if not shallow_path.is_absolute():
        shallow_path = ROOT / shallow_path
    require(not shallow_path.exists() or file_commit not in shallow_path.read_text(encoding="utf-8").splitlines(),
            "Current document commit is at a shallow-history boundary; fetch deeper history before resolving.")
    commit_at = datetime.fromisoformat(git("show", "-s", "--format=%cI", file_commit).replace("Z", "+00:00"))
    return {"path": relative, "main_sha": head, "document_commit_sha": file_commit,
            "blob_sha": git("rev-parse", f"{head}:{relative}"),
            "commit_time_utc": commit_at.astimezone(timezone.utc).isoformat(timespec="seconds"),
            "commit_time_damascus": commit_at.astimezone(DAMASCUS).isoformat(timespec="seconds")}


def prior_review_revision(header: str, relative: str, blob_sha: str) -> tuple[str, int]:
    """Recognize only the exact previously published review header for its correction.
    This is not an operative identity and does not relax validation of the new file.
    """
    if VERSION_RE.search(header):
        return revision_of(header)
    require(blob_sha == "cf86d0d6b0226ecb562aaf441d5803022e74f2c0",
            "Unrecognized noncanonical predecessor draft")
    require(relative == draft_path("2026-12-31") and
            "**معرّف الإصدار المقترح:** " + PREFIX + "20261231-DRAFT-005" in header and
            "**مسار الإصدار المقترح:** " + relative in header and
            "**الحالة:** مقترح للمراجعة، غير معتمد وغير نافذ؛ لا يحل محل الإصدار APPROVED-004." in header,
            "Unexpected proposed predecessor identity")
    return ("20261231", 5)


def previous_version(file_commit: str) -> tuple[str, int] | None:
    # The preceding tracked draft is discovered in the parent tree, including across renames.
    parents = git("show", "-s", "--format=%P", file_commit).split()
    require(len(parents) <= 1, "Draft history is ambiguous (merge commit).")
    if not parents:
        # A shallow boundary is not proof of initial creation.
        require(git("rev-parse", "--is-shallow-repository") == "false", "Full Git history is required for initial-version verification.")
        return None
    parent = parents[0]
    prior = tracked_draft(parent, allow_absent=True)
    if prior is None:
        return None
    header, _ = split_identity(git_bytes("show", f"{parent}:{prior}").decode("utf-8"))
    return prior_review_revision(header, prior, git("rev-parse", f"{parent}:{prior}"))


def check(quiet: bool = False) -> dict:
    self_test(quiet=quiet)
    head = require_main()
    relative = tracked_draft(head)
    require(locate().relative_to(ROOT).as_posix() == relative, "Working and committed draft paths differ.")
    raw = git_bytes("show", f"{head}:{relative}")
    require((ROOT / relative).read_bytes() == raw, "Working draft differs from committed content.")
    require((ROOT / SCRIPT_RELATIVE).read_bytes() == git_bytes("show", f"{head}:{SCRIPT_RELATIVE}"),
            "Running validator differs from the committed validator.")
    identity = validate_header(raw.decode("utf-8"), relative)
    check_active_references(relative, head)
    record = file_record(head, relative)
    edit = identity["modified_at"]
    commit_time = datetime.fromisoformat(record["commit_time_utc"])
    require(edit.date() == commit_time.astimezone(DAMASCUS).date(), "Header date differs from actual Git commit date.")
    require(edit <= commit_time, "File-edit timestamp is later than actual Git commit time.")
    previous = previous_version(record["document_commit_sha"])
    require(identity["revision"] == next_revision(previous, identity["day"]),
            "Draft-changing commit did not advance to the exact next daily revision.")
    record.update({"status": "draft-not-operative", "version": PREFIX + identity["day"] + "-DRAFT-" + format(identity["revision"], "03d"),
                   "edit_time_damascus": edit.isoformat(timespec="seconds"), "identity_article": identity["article"]})
    if not quiet:
        print("Constitutional version identity: PASS")
        print("Identity article: " + record["identity_article"])
        print("Version: " + record["version"])
        print("Path: " + relative)
        print("File timestamp (Asia/Damascus): " + record["edit_time_damascus"])
        print("Commit time (UTC): " + record["commit_time_utc"])
        print("Commit time (Asia/Damascus): " + record["commit_time_damascus"])
        print("Commit SHA: " + record["document_commit_sha"])
        print("Git Blob SHA: " + record["blob_sha"])
    return record


def operative_path_matches(declared: str, authoritative: str) -> bool:
    # The current approved heading ends its sentence with a period after .md.
    # Accept only that exact punctuation; never trim arbitrary characters or paths.
    value = declared.strip()
    return value in (authoritative, authoritative + ".")


def resolve_operative(head: str) -> dict:
    # Follow the explicit authority pointer, never choose an approved-looking historical filename.
    agents = git_bytes("show", f"{head}:AGENTS.md").decode("utf-8")
    relative = one_match(AGENTS_PATH_RE, agents, "Missing or ambiguous operative Constitution pointer in AGENTS.md.").group(1).strip()
    path = PurePosixPath(relative)
    require(not path.is_absolute() and ".." not in path.parts and path.parent == PurePosixPath("docs/governance") and path.suffix == ".md",
            "Unsafe or non-operative Constitution path.")
    raw = git_bytes("show", f"{head}:{relative}")
    require(raw == git_bytes("show", f"{head}:README.md"), "Operative Constitution and README are not identical.")
    text = raw.decode("utf-8")
    version = one_match(APPROVED_RE, text, "Missing or ambiguous approved version identifier.").group(1)
    declared = one_match(OP_PATH_RE, text, "Missing or ambiguous governing path.").group(1)
    require(operative_path_matches(declared, relative),
            "Operative header does not match the authority pointer.")
    require("مسودة غير نافذة" not in text.split("---", 1)[0], "A draft cannot be resolved as operative.")
    record = file_record(head, relative)
    record.update({"status": "approved-operative-pointer", "version": version,
                   "verification": "authority pointer and exact README parity; separate operative governance gate remains required"})
    return record


def resolve(kind: str) -> None:
    head = require_main()
    require((ROOT / SCRIPT_RELATIVE).read_bytes() == git_bytes("show", f"{head}:{SCRIPT_RELATIVE}"),
            "Running resolver differs from the committed resolver.")
    require_live_main(head)
    record = check(quiet=True) if kind == "draft" else resolve_operative(head)
    require(require_main() == head, "Local main changed during resolution.")
    require_live_main(head)
    print(json.dumps(record, ensure_ascii=False, indent=2))


def expect_failure(function, *args) -> None:
    try:
        function(*args)
    except (ValueError, TypeError):
        return
    raise AssertionError("Expected failure: " + function.__name__)


def self_test(quiet: bool = False) -> None:
    sample_time = datetime.fromisoformat("2026-12-24T03:02:00+03:00")
    relative = draft_path(sample_time.date().isoformat())
    header = block(sample_time, 1, relative)
    body = "\n\n## المادة 18.2: " + ARTICLE_TITLE + "\n\n18.2.1. BODY\n\n"
    sample = header + body
    require(validate_header(sample, relative)["article"] == "18.2", "Article discovery failed.")
    require(validate_header(sample.replace("18.2", "22.7"), relative)["article"] == "22.7", "Renumbering broke discovery.")
    require(split_identity(replace_block(sample, block(sample_time, 2, relative)))[1] == body, "Refresh changed body bytes.")
    require(revision_of(header) == ("20261224", 1), "Version parsing failed.")
    require(one_match(UTC_EDIT_RE, header, "UTC missing").group(1) == "2026-12-24T00:02:00Z", "Timezone conversion failed.")
    require(next_revision(("20261224", 7), "20261224") == 8, "Same-day revision failed.")
    require(next_revision(("20261224", 7), "20261225") == 1, "Date turnover failed.")
    expect_failure(next_revision, ("20261224", 7), "20261223")
    expect_failure(next_revision, ("20261224", 999), "20261224")
    expect_failure(validate_header, sample, draft_path("2026-12-25"))
    expect_failure(validate_header, sample.replace("2026-12-24T00:02:00Z", "2026-12-24T00:03:00Z"), relative)
    expect_failure(article_number, body.replace(ARTICLE_TITLE, "Different title"))
    expect_failure(article_number, body + body.replace("18.2", "18.3"))
    expect_failure(split_identity, sample + END)
    expect_failure(single_draft, [])
    expect_failure(single_draft, [relative, draft_path("2026-12-25")])
    require(single_draft([relative, "docs/governance/archive/" + PurePosixPath(relative).name]) == relative,
            "Historical archive selected as current draft.")
    approved_path = "docs/governance/approved-example.md"
    require(operative_path_matches(approved_path, approved_path) and
            operative_path_matches(approved_path + ".  ", approved_path), "Approved pointer punctuation failed.")
    require(not operative_path_matches(approved_path + "..", approved_path) and
            not operative_path_matches(approved_path.replace("example", "different"), approved_path),
            "Mismatching approved path was accepted.")
    if not quiet:
        print("Constitutional version identity self-tests: PASS")


def main() -> None:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--refresh", action="store_true")
    group.add_argument("--check", action="store_true")
    group.add_argument("--self-test", action="store_true")
    group.add_argument("--resolve", choices=("draft", "operative"), help="Resolve the live main document without guessing a dated filename.")
    args = parser.parse_args()
    try:
        from verify_approved_adoption import current_is_new, resolve as resolve_approved, self_test as adoption_self_test
        if args.self_test:
            adoption_self_test()
            subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", str(ROOT / "scripts"),
                            "-p", "test_successor_review.py"], cwd=ROOT, check=True)
        else:
            head = git("rev-parse","HEAD")
            if current_is_new(head):
                if args.refresh:
                    raise ValueError("Current approved edition is immutable; a new explicitly authorized constitutional revision and evidence record are required before refreshing its identity.")
                record=resolve_approved(head)
                if args.resolve == "draft":
                    require(record.get("active_draft"),"Retained source draft is historical, not an active candidate.")
                    record=record["active_draft"]
                print(json.dumps(record, ensure_ascii=False, indent=2))
                return
        if args.refresh:
            refresh()
        elif args.check:
            check()
        elif args.resolve:
            resolve(args.resolve)
        else:
            self_test()
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        fail(str(error))


if __name__ == "__main__":
    main()
