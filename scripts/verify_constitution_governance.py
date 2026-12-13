#!/usr/bin/env python3
"""Validate the current X-MOOD PLATFORM supreme constitution and repository parity."""
from __future__ import annotations
import base64, json, os, re, subprocess, sys, time, urllib.request
from pathlib import Path

CONSTITUTION = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md"
IDENTIFIER = "XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL"
POLICY = "docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md"
CALL_PROVIDER_POLICY = "docs/CALLS_PROVIDER_AND_LIFECYCLE_POLICY_2026.md"
CALL_POLICY_SUPERSESSION_MARKERS = {
    "docs/GROUP_CALL_P0_ENGINEERING_AUDIT_2026-11-25.md": "CURRENT OWNER AMENDMENT",
    "docs/CALLS_EXECUTION_AUDIT_AND_REMEDIATION_2026-11-18.md": "CURRENT OWNER AMENDMENT",
    "docs/MAWADDA_APPROVED_DECISIONS_AND_TRACEABILITY.md": "Current Super Owner amendment — group-call limits",
    "docs/ECONOMIC_PHASE_REMAINING_WORK_REGISTER_2026-11-18.md": "CURRENT SUPER OWNER AMENDMENT",
    "docs/MAWADDA_PRODUCT_CONSTITUTION.md": "CURRENT CALL-POLICY SUPERSESSION",
    "docs/governance/branch-cleanup/SEMANTIC_REVIEW_BATCH_006_CALLS_2026-11-25.md": "CURRENT SUPER OWNER POLICY SUPERSESSION",
    "docs/governance/branch-cleanup/SEMANTIC_REVIEW_BATCH_008_CALLS_73_84_2026-11-25.md": "CURRENT SUPER OWNER POLICY SUPERSESSION",
    "docs/governance/branch-cleanup/SEMANTIC_REVIEW_BATCH_016_CALL_LOCK_CLEANUP_2026-11-25.md": "CURRENT SUPER OWNER LOCK-MODEL SUPERSESSION",
}
OTHER = {
    "productionhome2022-hash/x-mood-platform": "productionhome2022-hash/x-mood-5000-simulation-lab",
    "productionhome2022-hash/x-mood-5000-simulation-lab": "productionhome2022-hash/x-mood-platform",
}
OWNER_APPROVED_REPAIR_PARENT = "20f004d0a6051d7d9c98c4531e5db17c04cf71a0"
OWNER_APPROVED_REPAIR_SUBJECT = "governance: one-time owner-approved verifier-only repair 2026-12-14"
def fail(message: str) -> None:
    print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def extract_constitution_seal(text: str) -> str | None:
    match = re.search(
        r"^- \*\*آخر تحديث دستوري موثق \(بتوقيت دمشق حصراً\):\*\* "
        r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} Asia/Damascus \(\+03:00\))",
        text,
        flags=re.M,
    )
    return match.group(1) if match else None


def extract_readme_seal(readme: str) -> str | None:
    match = re.search(
        r"^- \*\*Last governance seal:\*\* \x60"
        r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} Asia/Damascus \(\+03:00\))\x60",
        readme,
        flags=re.M,
    )
    return match.group(1) if match else None


def extract_readme_arabic_seal(readme: str) -> str | None:
    match = re.search(
        r"^- ختم التوثيق: \x60"
        r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} Asia/Damascus \(\+03:00\))\x60\.?$",
        readme,
        flags=re.M,
    )
    return match.group(1) if match else None


def missing_required_push_paths(changed_paths: set[str]) -> list[str]:
    return sorted({CONSTITUTION, "README.md"} - set(changed_paths))


def readme_constitution_metadata_issues(readme: str, constitution_blob_sha: str) -> list[str]:
    required = (IDENTIFIER, CONSTITUTION, "Constitution Git Blob SHA", constitution_blob_sha, "Asia/Damascus")
    return [f"README is missing current constitution metadata: {item}" for item in required if item not in readme]


def is_owner_approved_verifier_only_repair(
    changed_paths: set[str], commit_subject: str, actor: str, before_sha: str,
    parent_sha: str, commit_count: int,
) -> bool:
    return (
        changed_paths == {"scripts/verify_constitution_governance.py"}
        and commit_subject == OWNER_APPROVED_REPAIR_SUBJECT
        and actor == "productionhome2022-hash"
        and before_sha == OWNER_APPROVED_REPAIR_PARENT
        and parent_sha == OWNER_APPROVED_REPAIR_PARENT
        and commit_count == 1
    )


def article_68_bis_issues(text: str) -> list[str]:
    headings = list(re.finditer(r"^## المادة 68 مكرر — .+$", text, flags=re.M))
    if len(headings) != 1:
        return [f"Expected exactly one Article 68 bis heading; found {len(headings)}"]
    following = re.search(r"^## المادة \d+ —", text[headings[0].end():], flags=re.M)
    end = headings[0].end() + following.start() if following else len(text)
    article = text[headings[0].start():end]
    normalized_article = re.sub(r"[*_`]+", "", article)
    required = ("يسري هذا الحكم على كل إجراء", "جميع الاختبارات والفحوص الآلية المتاحة", "GitHub Actions وCI", "Commit SHA", "PASS", "FAIL", "PENDING", "CANCELLED", "SKIPPED", "NOT RUN", "BLOCKED", "المستودع الأساسي ومستودع المختبر", "Firebase Live", "محاكاة 5,000 شخصية")
    return [f"Article 68 bis is missing required clause: {item}" for item in required if item not in normalized_article]


def article_39_issues(text: str) -> list[str]:
    headings = list(re.finditer(r"^## المادة 39 — المكالمات الصوتية والمرئية$", text, flags=re.M))
    if len(headings) != 1:
        return [f"Expected exactly one Article 39 heading; found {len(headings)}"]
    following = re.search(r"^## المادة \d+ —", text[headings[0].end():], flags=re.M)
    end = headings[0].end() + following.start() if following else len(text)
    article = re.sub(r"[*_\`]+", "", text[headings[0].start():end])
    required = (
        "المكالمة الثنائية طرفان",
        "الحد الأقصى الثابت للمكالمة الجماعية الصوتية هو خمسة مشاركين إجمالاً بمن فيهم منشئ المكالمة",
        "الحد الأقصى الثابت للمكالمة الجماعية المرئية هو أربعة مشاركين إجمالاً بمن فيهم منشئ المكالمة",
        "لا ترتبط حدود المشاركين الجماعيين بسعة الغرفة المستأجرة ولا تُخفض بسبب قيمة room.capacity",
        "لا يجوز لأي عضو أن يكون مشاركاً أو مضافاً أو مدعواً إلى أكثر من مكالمة جماعية صوتية أو مرئية نشطة واحدة في الوقت نفسه",
        "الاستثناء الثنائي الصريح",
        "لا يمنع العضو المرتبط بمكالمة جماعية من بدء مكالمة صوتية أو مرئية ثنائية، ولا من قبول أو الرد على مكالمة ثنائية واردة",
        "أقفال المكالمات الثنائية والجماعية في نطاقين مستقلين",
        "لا يعتمد المنتج على مزود مكالمات خارجي",
        "Rented Private Rooms النشطة والمستأجرة فقط",
        "لا توجد مكالمات صوتية أو مرئية، ثنائية أو جماعية، في Public Rooms أو Public Chats",
        "لا يثبت الخصم أو المكافأة إلا بدليل اتصال موثوق وموافقة مالية وتسوية ذرية",
    )
    return [f"Article 39 is missing required call-policy clause: {item}" for item in required if item not in article]


def embedded_call_policy_issues(text: str) -> list[str]:
    headings = list(re.finditer(r"^## المادة 39 — المكالمات الصوتية والمرئية$", text, flags=re.M))
    if len(headings) != 1:
        return ["Cannot locate the unique Article 39 policy embedding"]
    following = re.search(r"^## المادة \d+ —", text[headings[0].end():], flags=re.M)
    end = headings[0].end() + following.start() if following else len(text)
    article = text[headings[0].start():end]
    match = re.search(
        r"### السياسة التنفيذية الحرفية لمزود المكالمات[\s\S]*?~~~text\n([\s\S]*?)\n~~~",
        article,
    )
    if not match:
        return ["Article 39 does not embed the complete literal call-provider policy"]
    try:
        canonical = Path(CALL_PROVIDER_POLICY).read_bytes()
    except Exception as exc:
        return [f"Cannot read canonical call-provider policy: {exc}"]
    embedded = match.group(1).encode("utf-8")
    if embedded != canonical:
        return ["Article 39 embedded call-provider policy is not byte-identical to the governing policy document"]
    return []


def call_policy_marker_issues(label: str, content: str, marker: str) -> list[str]:
    return [] if marker in content else [f"{label} is missing current call-policy supersession marker: {marker}"]


def historical_call_policy_issues() -> list[str]:
    issues = []
    for path, marker in CALL_POLICY_SUPERSESSION_MARKERS.items():
        try:
            content = Path(path).read_text(encoding="utf-8")
        except Exception as exc:
            issues.append(f"Cannot read historical call-policy record {path}: {exc}")
            continue
        issues.extend(call_policy_marker_issues(path, content, marker))
    return issues


def workflow_permissions_issues(content: str) -> list[str]:
    lines = content.splitlines()
    indices = [index for index, line in enumerate(lines) if line == "permissions:"]
    if len(indices) != 1:
        return [f"Expected exactly one explicit top-level permissions block; found {len(indices)}"]
    permissions = {}
    for line in lines[indices[0] + 1:]:
        if line and not line.startswith(" "):
            break
        if not line.strip():
            continue
        match = re.fullmatch(r"\s{2}([A-Za-z0-9_-]+):\s*(read|none|write)\s*", line)
        if not match:
            return [f"Unrecognized or non-explicit permission entry: {line.strip()}"]
        permissions[match.group(1)] = match.group(2)
    if permissions.get("contents") != "read":
        return ["contents permission must be explicitly read-only"]
    elevated = sorted(scope for scope, value in permissions.items() if value not in ("read", "none"))
    if elevated:
        return ["write-capable workflow token permissions are forbidden: " + ", ".join(elevated)]
    return []


def protected_release_workflow_issues(content: str) -> list[str]:
    lines = content.splitlines()
    on_indices = [index for index, line in enumerate(lines) if line == "on:"]
    if len(on_indices) != 1:
        return [f"Expected one top-level workflow trigger block; found {len(on_indices)}"]
    triggers = []
    for line in lines[on_indices[0] + 1:]:
        if line and not line.startswith(" "):
            break
        match = re.fullmatch(r"  ([A-Za-z0-9_-]+):.*", line)
        if match:
            triggers.append(match.group(1))
    if triggers != ["workflow_dispatch"]:
        return ["Production signing workflow must be manual-dispatch only"]
    owner_gate = re.compile(
        r"^\s+if:\s*github\.actor\s*==\s*'productionhome2022-hash'\s*&&\s*"
        r"github\.ref\s*==\s*'refs/heads/main'\s*$",
        flags=re.M,
    )
    if not owner_gate.search(content):
        return ["Production signing job must require the Super Owner actor and main ref"]
    return []


def run_seal_self_tests() -> None:
    stamp = "2026-12-10 15:00:00 Asia/Damascus (+03:00)"
    sample_constitution = "- **آخر تحديث دستوري موثق (بتوقيت دمشق حصراً):** " + stamp + " — test"
    sample_readme = (
        "- ختم التوثيق: \x60" + stamp + "\x60.\n"
        "- **Last governance seal:** \x60" + stamp + "\x60"
    )
    assert extract_constitution_seal(sample_constitution) == stamp
    assert extract_readme_seal(sample_readme) == stamp
    assert extract_readme_arabic_seal(sample_readme) == stamp
    assert extract_readme_arabic_seal(sample_readme.replace("15:00:00", "14:59:59", 1)) != stamp
    assert extract_readme_seal(sample_readme.replace("15:00:00", "14:59:59")) != stamp
    assert extract_constitution_seal("missing") is None
    assert extract_readme_seal("missing") is None
    assert extract_readme_arabic_seal("missing") is None
    assert missing_required_push_paths({"docs/reports/audit.md"}) == sorted({CONSTITUTION, "README.md"})
    assert missing_required_push_paths({CONSTITUTION}) == ["README.md"]
    assert missing_required_push_paths({"README.md"}) == [CONSTITUTION]
    assert missing_required_push_paths({CONSTITUTION, "README.md"}) == []
    sample_blob_sha = "4a53afff1865968f5f301161461dda69d885d166"
    sample_readme_metadata = (
        f"{IDENTIFIER} {CONSTITUTION} Constitution Git Blob SHA {sample_blob_sha} Asia/Damascus"
    )
    assert readme_constitution_metadata_issues(sample_readme_metadata, sample_blob_sha) == []
    assert readme_constitution_metadata_issues(sample_readme_metadata, "different-constitution-blob")
    # A README's own Git Blob SHA is deliberately not required inside its contents.
    sample_readme_blob_sha = "4c37a07afa14737a6926f4edcc92f2df37a053ba"
    assert sample_readme_blob_sha not in sample_readme_metadata
    assert is_owner_approved_verifier_only_repair(
        {"scripts/verify_constitution_governance.py"}, OWNER_APPROVED_REPAIR_SUBJECT,
        "productionhome2022-hash", OWNER_APPROVED_REPAIR_PARENT,
        OWNER_APPROVED_REPAIR_PARENT, 1,
    )
    assert not is_owner_approved_verifier_only_repair(
        {"scripts/verify_constitution_governance.py", "README.md"}, OWNER_APPROVED_REPAIR_SUBJECT,
        "productionhome2022-hash", OWNER_APPROVED_REPAIR_PARENT,
        OWNER_APPROVED_REPAIR_PARENT, 1,
    )
    assert not is_owner_approved_verifier_only_repair(
        {"scripts/verify_constitution_governance.py"}, OWNER_APPROVED_REPAIR_SUBJECT,
        "another-actor", OWNER_APPROVED_REPAIR_PARENT, OWNER_APPROVED_REPAIR_PARENT, 1,
    )
    assert not is_owner_approved_verifier_only_repair(
        {"scripts/verify_constitution_governance.py"}, OWNER_APPROVED_REPAIR_SUBJECT,
        "productionhome2022-hash", "another-parent", "another-parent", 1,
    )
    article_sample = chr(10).join((
        "## المادة 68 مكرر — اختبار",
        "يسري هذا الحكم على كل إجراء. **جميع** الاختبارات والفحوص الآلية المتاحة تشمل GitHub Actions وCI.",
        "Commit SHA PASS FAIL PENDING CANCELLED SKIPPED NOT RUN BLOCKED.",
        "المستودع الأساسي ومستودع المختبر. Firebase Live ومحاكاة 5,000 شخصية.",
        "## المادة 69 — التالي",
    ))
    assert article_68_bis_issues(article_sample) == []
    assert article_68_bis_issues(article_sample.replace("BLOCKED", ""))
    assert article_68_bis_issues(article_sample + chr(10) + "## المادة 68 مكرر — تكرار")
    assert article_68_bis_issues("## المادة 69 — no 68 bis")
    article39_sample = chr(10).join((
        "## المادة 39 — المكالمات الصوتية والمرئية",
        "المكالمة الثنائية طرفان.",
        "الحد الأقصى الثابت للمكالمة الجماعية الصوتية هو خمسة مشاركين إجمالاً بمن فيهم منشئ المكالمة.",
        "الحد الأقصى الثابت للمكالمة الجماعية المرئية هو أربعة مشاركين إجمالاً بمن فيهم منشئ المكالمة.",
        "لا ترتبط حدود المشاركين الجماعيين بسعة الغرفة المستأجرة ولا تُخفض بسبب قيمة room.capacity.",
        "لا يجوز لأي عضو أن يكون مشاركاً أو مضافاً أو مدعواً إلى أكثر من مكالمة جماعية صوتية أو مرئية نشطة واحدة في الوقت نفسه.",
        "الاستثناء الثنائي الصريح: لا يمنع العضو المرتبط بمكالمة جماعية من بدء مكالمة صوتية أو مرئية ثنائية، ولا من قبول أو الرد على مكالمة ثنائية واردة.",
        "أقفال المكالمات الثنائية والجماعية في نطاقين مستقلين. لا يعتمد المنتج على مزود مكالمات خارجي.",
        "Rented Private Rooms النشطة والمستأجرة فقط. لا توجد مكالمات صوتية أو مرئية، ثنائية أو جماعية، في Public Rooms أو Public Chats.",
        "لا يثبت الخصم أو المكافأة إلا بدليل اتصال موثوق وموافقة مالية وتسوية ذرية.",
        "### السياسة التنفيذية الحرفية لمزود المكالمات",
        "~~~text",
        "POLICY",
        "~~~",
        "## المادة 40 — التالي",
    ))
    assert article_39_issues(article39_sample) == []
    assert article_39_issues(article39_sample.replace("أربعة مشاركين", "خمسة مشاركين"))
    policy_sample = article39_sample.replace("POLICY", "POLICY")
    assert embedded_call_policy_issues(policy_sample) == [
        "Article 39 embedded call-provider policy is not byte-identical to the governing policy document"
    ]
    canonical_call_policy = Path(CALL_PROVIDER_POLICY).read_text(encoding="utf-8")
    matching_policy_sample = chr(10).join((
        "## المادة 39 — المكالمات الصوتية والمرئية",
        "### السياسة التنفيذية الحرفية لمزود المكالمات",
        "~~~text",
        canonical_call_policy,
        "~~~",
        "## المادة 40 — التالي",
    ))
    assert embedded_call_policy_issues(matching_policy_sample) == []
    assert call_policy_marker_issues("sample", "CURRENT AMENDMENT", "CURRENT AMENDMENT") == []
    assert call_policy_marker_issues("sample", "historical only", "CURRENT AMENDMENT")
    valid_permissions = "name: test\npermissions:\n  contents: read\n  actions: none\n"
    assert workflow_permissions_issues(valid_permissions) == []
    assert workflow_permissions_issues("name: test\n")
    assert workflow_permissions_issues("name: test\npermissions:\n  contents: write\n")
    protected_release_sample = chr(10).join((
        "name: protected",
        "on:",
        "  workflow_dispatch:",
        "permissions:",
        "  contents: read",
        "jobs:",
        "  signed-release:",
        "    if: github.actor == 'productionhome2022-hash' && github.ref == 'refs/heads/main'",
    ))
    assert protected_release_workflow_issues(protected_release_sample) == []
    assert protected_release_workflow_issues(
        protected_release_sample.replace("github.actor == 'productionhome2022-hash' && ", "")
    )
    assert protected_release_workflow_issues(protected_release_sample.replace("  workflow_dispatch:", "  workflow_dispatch:" + chr(10) + "  push:"))
    print("CONSTITUTION GOVERNANCE FAIL-CLOSED SELF-TEST PASS")


if "--self-test" in sys.argv:
    run_seal_self_tests()
    raise SystemExit(0)

repo = os.environ.get("GITHUB_REPOSITORY", "")
branch = os.environ.get("GITHUB_REF_NAME", "")
event = os.environ.get("GITHUB_EVENT_NAME", "")
if repo not in OTHER:
    fail(f"Unexpected repository: {repo}")
if branch != "main":
    fail(f"Only main is permitted; current ref is {branch!r}")

if event == "push":
    before = os.environ.get("GITHUB_EVENT_BEFORE", "")
    after = os.environ.get("GITHUB_SHA", "")
    if not after:
        fail("Push event is missing its exact after/GITHUB_SHA commit")
    if not before:
        fail("Push event is missing its before SHA; cannot validate changed paths")
    if set(before) == {"0"}:
        changed_output = subprocess.check_output(
            ["git", "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", after],
            text=True,
        )
    else:
        changed_output = subprocess.check_output(
            ["git", "diff", "--name-only", before, after], text=True
        )
    changed_paths = set(changed_output.splitlines())
    missing = missing_required_push_paths(changed_paths)
    if missing:
        commit_subject = subprocess.check_output(
            ["git", "show", "-s", "--format=%s", after], text=True
        ).strip()
        parent_sha = subprocess.check_output(
            ["git", "rev-parse", f"{after}^"], text=True
        ).strip()
        commit_count = int(subprocess.check_output(
            ["git", "rev-list", "--count", f"{before}..{after}"], text=True
        ).strip())
        approved_repair = is_owner_approved_verifier_only_repair(
            changed_paths, commit_subject, os.environ.get("GITHUB_ACTOR", ""),
            before, parent_sha, commit_count,
        )
        if approved_repair:
            print("OWNER-APPROVED ONE-TIME EXCEPTION: verifier-only repair; constitution, README, and lab remain untouched")
        else:
            fail(
                "Every push, including report-only, documentation-only, tooling-only, "
                "and initial pushes, must update the constitution and root README "
                "in the same commit; missing: " + ", ".join(missing)
            )

try:
    data = open(CONSTITUTION, "rb").read()
    text = data.decode("utf-8")
except Exception as exc:
    fail(f"Cannot read constitution: {exc}")
if IDENTIFIER not in text:
    fail("Constitution release identifier is missing")
article_68_bis_errors = article_68_bis_issues(text)
if article_68_bis_errors:
    fail("; ".join(article_68_bis_errors))
article_39_errors = article_39_issues(text)
if article_39_errors:
    fail("; ".join(article_39_errors))
call_policy_errors = embedded_call_policy_issues(text)
if call_policy_errors:
    fail("; ".join(call_policy_errors))
history_policy_errors = historical_call_policy_issues()
if history_policy_errors:
    fail("; ".join(history_policy_errors))
articles = [int(x) for x in re.findall(r"^## المادة (\d+) —", text, flags=re.M)]
if articles != list(range(1, 83)):
    fail(f"Expected exactly articles 1..82 in order; found {len(articles)} article headings")
if re.search(r"^### المادة \d+ —", text, flags=re.M):
    fail("Every numbered article 1..82 must use the same level-two heading")
for article_number in range(76, 83):
    if not re.search(rf"^## المادة {article_number} —", text, flags=re.M):
        fail(f"Article {article_number} is missing")
article76_start = re.search(r"^## المادة 76 —", text, flags=re.M).start()
article76_next = re.search(r"^## المادة 77 —", text[article76_start:], flags=re.M)
if not article76_next:
    fail("Article 76 boundary is missing")
article76 = text[article76_start:article76_start + article76_next.start()]
for required in (
    "productionhome2022-hash/x-mood-platform",
    "productionhome2022-hash/x-mood-5000-simulation-lab",
    "التجميد الكامل",
    "كل نشاط",
    "التوثيق",
    "Workflows",
    "أمر جديد مستقل وصريح ومحدد",
    "Super Owner",
):
    if required not in article76:
        fail(f"Article 76 is missing required full-freeze term: {required}")
article79_match = re.search(r"^## المادة 79 —", text, flags=re.M)
if not article79_match:
    fail("Article 79 is missing")
article79 = text[article79_match.start():]
for required in ("GitHub REST API", "Git Blob SHA", "Commit SHA", "README", "FAIL"):
    if required not in article79:
        fail(f"Article 79 is missing the deterministic governance-verification requirement: {required}")
article79_end = re.search(r"^## المادة 80 —", text[article79_match.end():], flags=re.M)
if not article79_end:
    fail("Article 79 boundary is missing")
article79_body = text[article79_match.start():article79_match.end() + article79_end.start()]
section_order = re.findall(r"^\*\*(أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً|ثامناً|تاسعاً) —", article79_body, flags=re.M)
if section_order != ["أولاً", "ثانياً", "ثالثاً", "رابعاً", "خامساً", "سادساً", "سابعاً", "ثامناً", "تاسعاً"]:
    fail(f"Article 79 sections are missing, duplicated, or out of order: {section_order}")
article80_match = re.search(r"^## المادة 80 — وحدة الجسم الدستوري وحظر الانتقاص أو التجزئة أو الإسقاط", text, flags=re.M)
if not article80_match:
    fail("Article 80 is missing or has an unexpected heading")
if "## مبدأ وحدة الجسم الدستوري وعدم الانتقاص" not in text:
    fail("The constitutional header is missing the unity and non-diminution principle")
article80 = text[article80_match.start():]
for required in ("أول حرف", "آخر حرف", "المواد 1–82", "Super Owner", "التطابق"):
    if required not in article80:
        fail(f"Article 80 is missing a required constitutional-integrity term: {required}")
article81_match = re.search(r"^## المادة 81 — السيادة الموحدة للهوية البصرية والشعار والأصول السينمائية ومسرح العمليات ونظام الواجهات والتنقل والتكيف الشامل والتوحيد المؤسسي", text, flags=re.M)
if not article81_match:
    fail("Article 81 is missing or has an unexpected heading")
article81 = text[article81_match.start():]
for required in (
    "X-MOOD PLATFORM",
    "الشعار الأصلي الكامل",
    "أيقونة جميع التطبيقات التابعة لها",
    "المشهد النهاري",
    "المشهد الليلي",
    "المعاينات المرجعية الأربع",
    "تثبيت المنصة على جهازي",
    "المسرح المركزي الدائم",
    "Production Home Company",
    "حكم دستوري أصيل وحاكم وملزم",
):
    if required not in article81:
        fail(f"Article 81 is missing a required identity/design clause: {required}")
article82_match = re.search(r"^## المادة 82 — المرجع الدستوري الملزم لمعرفات المنصة والبيئات والتطبيقات والخدمات والمطابقة$", text, flags=re.M)
if not article82_match:
    fail("Article 82 is missing or has an unexpected heading")
article82 = text[article82_match.start():]
for required in (
    "mawda-app-2026", "697303475139",
    "1:697303475139:android:0aad1a52d2276f273ed376",
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "1:697303475139:web:8869603bda6f1a3c3ed376",
    "114820384974768871442", "109189557268140644928",
    "69cb2c74e4f02e4b3addb134a5ad3a63",
    "x_mood_platform_featured_ad_v1", "x_mood_platform_sfu_v1",
):
    if required not in article82:
        fail(f"Article 82 is missing an approved identifier or provider value: {required}")

if "{date_damascus_ar}" in text or "{seal_line}" in text:
    fail("Unresolved date/seal template placeholders remain")

blob_sha = subprocess.check_output(["git", "hash-object", CONSTITUTION], text=True).strip()
local_docs = {
    CONSTITUTION: data,
    "AGENTS.md": open("AGENTS.md", "rb").read(),
    POLICY: open(POLICY, "rb").read(),
}
readme = open("README.md", "rb").read().decode("utf-8")
if text not in readme:
    fail("README does not contain the complete current constitution byte-for-byte")
repository_marker = f"**المستودع والفرع:** `{repo}` — `main`."
if repository_marker not in readme:
    fail(f"README repository identity does not match this checkout: {repo}")
constitution_seal = extract_constitution_seal(text)
if not constitution_seal:
    fail("Constitution is missing its exact documented Damascus update seal")
readme_seal = extract_readme_seal(readme)
readme_arabic_seal = extract_readme_arabic_seal(readme)
if readme_seal != constitution_seal:
    fail(f"README English governance seal mismatch: expected {constitution_seal!r}, found {readme_seal!r}")
if readme_arabic_seal != constitution_seal:
    fail(f"README Arabic documentation seal mismatch: expected {constitution_seal!r}, found {readme_arabic_seal!r}")

readme_metadata_errors = readme_constitution_metadata_issues(readme, blob_sha)
if readme_metadata_errors:
    fail("; ".join(readme_metadata_errors))
agents = open("AGENTS.md", encoding="utf-8").read()
policy = open(POLICY, encoding="utf-8").read()
for label, body in (("AGENTS.md", agents), (POLICY, policy)):
    if IDENTIFIER not in body:
        fail(f"{label} does not reference the current constitution")

workflow_paths = sorted(Path(".github/workflows").glob("*.yml")) + sorted(Path(".github/workflows").glob("*.yaml"))
if not workflow_paths:
    fail("No active GitHub Actions workflow files were found")
for workflow_path in workflow_paths:
    try:
        workflow_text = workflow_path.read_text(encoding="utf-8")
    except Exception as exc:
        fail(f"Cannot read active workflow {workflow_path}: {exc}")
    permission_errors = workflow_permissions_issues(workflow_text)
    if permission_errors:
        fail(f"{workflow_path}: " + "; ".join(permission_errors))
    if workflow_path.name == "android-signed-release.yml":
        release_errors = protected_release_workflow_issues(workflow_text)
        if release_errors:
            fail(f"{workflow_path}: " + "; ".join(release_errors))
print(f"Active workflow least-privilege permissions: PASS ({len(workflow_paths)} workflows)")

other = OTHER[repo]
api_base = f"https://api.github.com/repos/{other}"
api_headers = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "x-mood-constitution-governance",
}
github_token = os.environ.get("GH_TOKEN", "")
if github_token:
    api_headers["Authorization"] = f"Bearer {github_token}"

# Resolve one immutable counterpart commit per attempt, then compare the Git
# blob object IDs from that commit's tree. This avoids stale raw-content CDN
# responses and guarantees every compared path belongs to one tree snapshot.
delays = (0, 10, 20, 40, 60, 120, 120)
last_error = None
last_mismatches = None
counterpart_commit_sha = None
counterpart_tree_sha = None
for attempt, delay in enumerate(delays):
    if delay:
        time.sleep(delay)
    try:
        commit_request = urllib.request.Request(
            f"{api_base}/commits/main",
            headers=api_headers,
        )
        with urllib.request.urlopen(commit_request, timeout=20) as response:
            commit_payload = json.loads(response.read().decode("utf-8"))
        counterpart_commit_sha = commit_payload["sha"]
        counterpart_tree_sha = commit_payload["commit"]["tree"]["sha"]
        counterpart_changed_paths = {
            item.get("filename") for item in commit_payload.get("files", [])
        }
        missing_counterpart_pair = sorted({CONSTITUTION, "README.md"} - counterpart_changed_paths)
        if missing_counterpart_pair:
            raise RuntimeError(
                f"Counterpart latest main commit {counterpart_commit_sha} "
                "does not update constitution and README together; missing: "
                + ", ".join(missing_counterpart_pair)
            )

        tree_request = urllib.request.Request(
            f"{api_base}/git/trees/{counterpart_tree_sha}?recursive=1",
            headers=api_headers,
        )
        with urllib.request.urlopen(tree_request, timeout=30) as response:
            tree_payload = json.loads(response.read().decode("utf-8"))
        if tree_payload.get("truncated"):
            fail(f"Counterpart Git tree is truncated: {other}@{counterpart_commit_sha}")

        remote_blobs = {
            entry["path"]: entry["sha"]
            for entry in tree_payload.get("tree", [])
            if entry.get("type") == "blob"
        }
        mismatches = {}
        for path, local_bytes in local_docs.items():
            local_sha = subprocess.check_output(
                ["git", "hash-object", "--stdin"], input=local_bytes
            ).decode("utf-8").strip()
            remote_sha = remote_blobs.get(path)
            if remote_sha != local_sha:
                mismatches[path] = (local_sha, remote_sha)

        remote_readme_sha = remote_blobs.get("README.md")
        if not remote_readme_sha:
            raise RuntimeError(f"Counterpart README is missing: {other}@{counterpart_commit_sha}")
        readme_request = urllib.request.Request(
            f"{api_base}/git/blobs/{remote_readme_sha}",
            headers=api_headers,
        )
        with urllib.request.urlopen(readme_request, timeout=20) as response:
            readme_payload = json.loads(response.read().decode("utf-8"))
        remote_readme = base64.b64decode(readme_payload["content"]).decode("utf-8")
        counterpart_marker = f"**المستودع والفرع:** `{other}` — `main`."
        if text not in remote_readme:
            mismatches["README embedded constitution"] = (blob_sha, "MISSING_OR_DIFFERENT")
        if counterpart_marker not in remote_readme:
            mismatches["README repository identity"] = (other, "MISSING_OR_DIFFERENT")
        if blob_sha not in remote_readme:
            mismatches["README constitution metadata"] = (blob_sha, "MISSING_OR_DIFFERENT")
        if extract_readme_seal(remote_readme) != constitution_seal:
            mismatches["README English seal"] = (constitution_seal, extract_readme_seal(remote_readme))
        if extract_readme_arabic_seal(remote_readme) != constitution_seal:
            mismatches["README Arabic seal"] = (constitution_seal, extract_readme_arabic_seal(remote_readme))

        if not mismatches:
            last_mismatches = None
            last_error = None
            break
        last_mismatches = mismatches
        last_error = None
    except Exception as exc:
        last_error = exc
else:
    if last_mismatches:
        details = "; ".join(
            f"{path} local={local_sha} remote={remote_sha or 'MISSING'}"
            for path, (local_sha, remote_sha) in last_mismatches.items()
        )
        fail(
            f"Git blob parity differs from {other}/main after {len(delays)} attempts "
            f"(counterpart commit={counterpart_commit_sha}, tree={counterpart_tree_sha}): {details}"
        )
    fail(
        f"Cannot verify counterpart Git tree {other}/main after {len(delays)} attempts: {last_error}"
    )
print("CONSTITUTION GOVERNANCE PASS")
print(f"Repository: {repo}")
print(f"Branch: {branch}")
print(f"Release: {IDENTIFIER}")
print(f"Articles: {len(articles)} (1..82); Articles 1..82 at one heading level, Article 68 bis, Article 79 section order, and Article 80 header principle verified")
print(f"Local Git Blob SHA: {blob_sha}")
print(f"Byte-for-byte constitution, AGENTS and policy parity; repository-specific README with exact embedded constitution: PASS ({other}@{counterpart_commit_sha}; tree {counterpart_tree_sha})")
print("README Arabic/English seals and execution instructions: PASS")
