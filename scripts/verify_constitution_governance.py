#!/usr/bin/env python3
"""Validate the current X-MOOD PLATFORM supreme constitution and repository parity."""
from __future__ import annotations
import hashlib, os, re, subprocess, sys, time, urllib.parse, urllib.request

CONSTITUTION = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md"
IDENTIFIER = "XMOOD-SUPREME-GOVERNANCE-20261210-75ARTICLES-FINAL"
POLICY = "docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md"
OTHER = {
    "productionhome2022-hash/x-mood-platform": "productionhome2022-hash/x-mood-5000-simulation-lab",
    "productionhome2022-hash/x-mood-5000-simulation-lab": "productionhome2022-hash/x-mood-platform",
}
def fail(message: str) -> None:
    print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)

repo = os.environ.get("GITHUB_REPOSITORY", "")
branch = os.environ.get("GITHUB_REF_NAME", "")
event = os.environ.get("GITHUB_EVENT_NAME", "")
if repo not in OTHER:
    fail(f"Unexpected repository: {repo}")
if branch != "main":
    fail(f"Only main is permitted; current ref is {branch!r}")

if event == "push":
    before = os.environ.get("GITHUB_EVENT_BEFORE", "")
    after = os.environ.get("GITHUB_SHA", "HEAD")
    if before and set(before) != {"0"}:
        changed = set(subprocess.check_output(["git", "diff", "--name-only", before, after], text=True).splitlines())
        report_only = bool(changed) and all(path.startswith("docs/reports/") for path in changed)
        missing = sorted({CONSTITUTION, "README.md"} - changed)
        if missing and not report_only:
            fail("Every non-report-only push must update the constitution and root README in the same push; missing: " + ", ".join(missing))

try:
    data = open(CONSTITUTION, "rb").read()
    text = data.decode("utf-8")
except Exception as exc:
    fail(f"Cannot read constitution: {exc}")
if IDENTIFIER not in text:
    fail("Constitution release identifier is missing")
articles = [int(x) for x in re.findall(r"^## المادة (\d+) —", text, flags=re.M)]
if articles != list(range(1, 76)):
    fail(f"Expected exactly articles 1..75 in order; found {len(articles)} article headings")
if not re.search(r"^### المادة 76 —", text, flags=re.M):
    fail("Supplementary Article 76 is missing")
article76_start = re.search(r"^### المادة 76 —", text, flags=re.M).start()
article76 = text[article76_start:]
for required in (
    "productionhome2022-hash/x-mood-platform",
    "productionhome2022-hash/x-mood-5000-simulation-lab",
    "وحده المستودع المصرح به",
    "التوثيق فقط",
    "Super Owner",
):
    if required not in article76:
        fail(f"Article 76 is missing required repository-scope term: {required}")
if "{date_damascus_ar}" in text or "{seal_line}" in text:
    fail("Unresolved date/seal template placeholders remain")

blob_sha = subprocess.check_output(["git", "hash-object", CONSTITUTION], text=True).strip()
local_docs = {
    CONSTITUTION: data,
    "README.md": open("README.md", "rb").read(),
    "AGENTS.md": open("AGENTS.md", "rb").read(),
    POLICY: open(POLICY, "rb").read(),
}
readme = local_docs["README.md"].decode("utf-8")
if IDENTIFIER not in readme or CONSTITUTION not in readme or "Constitution Git Blob SHA" not in readme or blob_sha not in readme or "Asia/Damascus" not in readme:
    fail("README is missing the current constitution identifier, path, Damascus timestamp, or Git Blob SHA")
agents = open("AGENTS.md", encoding="utf-8").read()
policy = open(POLICY, encoding="utf-8").read()
for label, body in (("AGENTS.md", agents), (POLICY, policy)):
    if IDENTIFIER not in body:
        fail(f"{label} does not reference the current constitution")

other = OTHER[repo]
base = f"https://raw.githubusercontent.com/{other}/main/"
for path, local_bytes in local_docs.items():
    last_error = None
    last_remote = None
    # Cross-repository commits are not atomic. Retry boundedly so the gate
    # tolerates delayed GitHub raw-content propagation after the counterpart push (up to 250 seconds).
    delays = (0, 10, 20, 40, 60, 120)
    for attempt, delay in enumerate(delays):
        if delay:
            time.sleep(delay)
        try:
            cache_buster = f"{blob_sha}-{time.time_ns()}-{attempt}"
            url = base + urllib.parse.quote(path, safe="/") + "?x_mood_cache_bust=" + cache_buster
            request = urllib.request.Request(
                url,
                headers={
                    "Cache-Control": "no-cache, no-store",
                    "Pragma": "no-cache",
                    "User-Agent": "x-mood-constitution-governance",
                },
            )
            with urllib.request.urlopen(request, timeout=20) as response:
                last_remote = response.read()
            last_error = None
            if last_remote == local_bytes:
                break
        except Exception as exc:
            last_error = exc
    else:
        if last_remote is not None:
            local_digest = hashlib.sha256(local_bytes).hexdigest()
            remote_digest = hashlib.sha256(last_remote).hexdigest()
            fail(
                f"Bytes differ from {other}/main for {path} after {len(delays)} attempts "
                f"(local sha256={local_digest}, remote sha256={remote_digest})"
            )
        fail(f"Cannot fetch counterpart {other}/{path} after {len(delays)} attempts: {last_error}")
print("CONSTITUTION GOVERNANCE PASS")
print(f"Repository: {repo}")
print(f"Branch: {branch}")
print(f"Release: {IDENTIFIER}")
print(f"Articles: {len(articles)} (1..75)")
print(f"Local Git Blob SHA: {blob_sha}")
print(f"Byte-for-byte constitution parity: PASS ({other}/main)")
print("README and execution instructions: PASS")
