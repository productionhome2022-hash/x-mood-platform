#!/usr/bin/env python3
"""Validate the current X-MOOD PLATFORM supreme constitution and repository parity."""
from __future__ import annotations
import base64, json, os, re, subprocess, sys, urllib.parse, urllib.request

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
if "{date_damascus_ar}" in text or "{seal_line}" in text:
    fail("Unresolved date/seal template placeholders remain")

blob_sha = subprocess.check_output(["git", "hash-object", CONSTITUTION], text=True).strip()
readme = open("README.md", encoding="utf-8").read()
if IDENTIFIER not in readme or CONSTITUTION not in readme or "Constitution Git Blob SHA" not in readme or blob_sha not in readme or "Asia/Damascus" not in readme:
    fail("README is missing the current constitution identifier, path, Damascus timestamp, or Git Blob SHA")
agents = open("AGENTS.md", encoding="utf-8").read()
policy = open(POLICY, encoding="utf-8").read()
for label, body in (("AGENTS.md", agents), (POLICY, policy)):
    if IDENTIFIER not in body:
        fail(f"{label} does not reference the current constitution")

other = OTHER[repo]
base = f"https://api.github.com/repos/{other}/contents/"
for path in (CONSTITUTION, "README.md"):
    try:
        url = base + urllib.parse.quote(path, safe="/") + "?ref=main"
        request = urllib.request.Request(
            url,
            headers={
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "x-mood-constitution-governance",
                "Cache-Control": "no-cache",
            },
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
        if payload.get("encoding") != "base64" or not payload.get("content"):
            fail(f"GitHub Contents API returned no base64 content for {other}/{path}")
        remote = base64.b64decode(payload["content"], validate=False)
    except Exception as exc:
        fail(f"Cannot fetch counterpart {other}/{path} through GitHub Contents API: {exc}")
    if path == CONSTITUTION:
        if payload.get("sha") != blob_sha or remote != data:
            fail(f"Constitution Git Blob SHA or bytes differ from {other}/main")
    if path == "README.md":
        remote_text = remote.decode("utf-8")
        if IDENTIFIER not in remote_text or CONSTITUTION not in remote_text:
            fail(f"Counterpart README does not point to {IDENTIFIER}")

print("CONSTITUTION GOVERNANCE PASS")
print(f"Repository: {repo}")
print(f"Branch: {branch}")
print(f"Release: {IDENTIFIER}")
print(f"Articles: {len(articles)} (1..75)")
print(f"Local Git Blob SHA: {blob_sha}")
print(f"Byte-for-byte constitution parity: PASS ({other}/main)")
print("README and execution instructions: PASS")
