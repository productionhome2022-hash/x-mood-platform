#!/usr/bin/env python3
"""Validate the current XMODE PLATFORM supreme constitution and primary-repository governance."""
from __future__ import annotations
import json, os, re, subprocess, sys, unicodedata
from pathlib import Path

CONSTITUTION = "docs/governance/XMODE_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-20.md"
IDENTIFIER = "XMODE-SUPREME-GOVERNANCE-20261220-82ARTICLES-FINAL"
POLICY = "docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md"
BASELINE = "docs/governance/CURRENT_EXECUTIVE_BASELINE.md"
TRACEABILITY = "docs/governance/ARTICLE_BY_ARTICLE_IMPLEMENTATION_TRACEABILITY_2026-12-12.md"
DEPLOYMENT_POLICY = "docs/governance/DEPLOYMENT_APPROVAL_POLICY.md"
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
def fail(message: str) -> None:
    print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def normalize_governance_text(value: str) -> str:
    value = unicodedata.normalize("NFKC", value)
    value = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]", "", value)
    value = re.sub(r"[*_`]+", "", value)
    return re.sub(r"\s+", " ", value).strip()


def has_reviewed_frame_count(content: str) -> bool:
    return "562" in content and ("إطار" in content or "frame" in content.lower())


CURRENT_CONTROL_START = "## CURRENT OPERATIVE CONTROL — 18 December 2026 — constitutional parity, execution and evidence supersession"
CURRENT_CONTROL_END = "\n---\n\n## CURRENT OPERATIVE CONTROL — Issue #102 phase order"


def extract_current_issue_control(card_body: str) -> str | None:
    start = card_body.find(CURRENT_CONTROL_START)
    if start < 0:
        return None
    end = card_body.find(CURRENT_CONTROL_END, start + len(CURRENT_CONTROL_START))
    if end < 0:
        return None
    return card_body[start:end]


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


GOVERNANCE_EXACT_PATHS = {
    CONSTITUTION,
    "README.md",
    "AGENTS.md",
    POLICY,
    DEPLOYMENT_POLICY,
    ".github/workflows/constitution-governance.yml",
    "scripts/verify_constitution_governance.py",
}


def is_governance_change_path(path: str) -> bool:
    """Classify normative governance changes, not evidence files by directory alone."""
    normalized = path.replace("\\", "/").lower()
    if normalized in {item.lower() for item in GOVERNANCE_EXACT_PATHS}:
        return True
    basename = normalized.rsplit("/", 1)[-1]
    if normalized.startswith("docs/governance/") and any(
        marker in basename for marker in ("policy", "constitution", "governance", "execution", "approval")
    ):
        return True
    if normalized.startswith(("scripts/", ".github/workflows/", "tool/", "tests/")) and any(
        marker in normalized for marker in ("governance", "constitution", "execution_policy", "execution-governance")
    ):
        return True
    if normalized.startswith("docs/") and any(
        marker in basename for marker in ("policy", "constitution", "execution-policy", "execution_governance")
    ):
        return True
    return False


def requires_constitution_sync(changed_paths: set[str]) -> bool:
    """Pair the Constitution and README only when this batch changes a binding rule."""
    return any(is_governance_change_path(path) for path in changed_paths)


def has_active_cross_repository_suspension(content: str) -> bool:
    """Reject an operative suspended-parity status, not an explicit negation."""
    normalized = re.sub(r"\s+", " ", content)
    patterns = (
        r"cross[- ]repository parity(?: audit)?\s+(?:is|remains)\s+`?SUSPENDED_BY_SUPER_OWNER`?",
        r"cross[- ]repository four-location parity audit\s+(?:is|remains)\s+`?SUSPENDED_BY_SUPER_OWNER`?",
        r"حالة المزامنة العابرة للمستودعين\s*[:=]\s*`?SUSPENDED_BY_SUPER_OWNER`?",
        r"المزامنة العابرة للمستودعين\s+(?:معلقة|معلّقة)(?:\s+بالحالة)?\s*`?SUSPENDED_BY_SUPER_OWNER`?",
    )
    return any(re.search(pattern, normalized, flags=re.IGNORECASE) for pattern in patterns)




def missing_required_push_paths(changed_paths: set[str]) -> list[str]:
    if not requires_constitution_sync(changed_paths):
        return []
    return sorted({CONSTITUTION, "README.md"} - set(changed_paths))


def readme_constitution_metadata_issues(readme: str, constitution_blob_sha: str) -> list[str]:
    required = (IDENTIFIER, CONSTITUTION, "Constitution Git Blob SHA", constitution_blob_sha, "Asia/Damascus")
    return [f"README is missing current constitution metadata: {item}" for item in required if item not in readme]


def article81_asset_inventory_issues(article81: str) -> list[str]:
    """Validate the asset inventory in Article 81, where the asset-identity section actually resides."""
    start = article81.find("الثاني عشر — حصر الأصول والمطابقة وحماية البصمات")
    end = article81.find("الثالث عشر — زر التثبيت", start)
    if start < 0 or end <= start:
        return ["Article 81 asset inventory section is missing or has invalid boundaries"]
    section = article81[start:end]
    required = ("المستودع الأساسي فقط", "لا يشمل هذا الحكم فحص مجلد `assets` في المستودع المختبري")
    return [f"Article 81 asset inventory is missing its lab-freeze scope restriction: {item}" for item in required if item not in section]


def phase_scope_consistency_issues(text: str) -> list[str]:
    def section(start: str, end: str) -> str:
        first = re.search(rf"^## {start} — .+$", text, flags=re.M)
        if not first:
            return ""
        following = re.search(rf"^## {end} — .+$", text[first.end():], flags=re.M)
        last = first.end() + following.start() if following else len(text)
        return text[first.start():last]

    article1 = section(r"المادة 1", r"المادة 2")
    article68 = section(r"المادة 68", r"المادة 69")
    issues: list[str] = []
    if "حظر المطالبة باختبارات الأجهزة الفعلية" in article1:
        issues.append("Article 1 retains a blanket physical-device testing ban")
    if "اختبار Web/PWA الفعلي على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى" not in article1:
        issues.append("Article 1 does not preserve the Phase 1 Web/PWA physical-device testing authorization")
    if "مخصصاً للتوثيق والمزامنة" in article68 or "تظل جميع القيود الخاصة بالمستودعات والفروع والبيئات والإنتاج وFirebase Live والنشر والفوترة والأجهزة الفعلية" in article68:
        issues.append("Article 68 retains blanket device-test or lab documentation/synchronization wording")
    if "ويظل تجميد المختبر وAndroid/iOS وفق المواد والأوامر النافذة" in article68:
        issues.append("Article 68 ambiguously treats Android/iOS as wholly frozen instead of native phase-gated")
    if "المستودع المختبري مجمداً بالكامل وفق المادة 76" not in article68:
        issues.append("Article 68 does not explicitly preserve the full Article 76 lab freeze")
    if "اختبارات Web/PWA الفعلية على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى" not in article68:
        issues.append("Article 68 is missing the explicit Phase 1 Web/PWA physical-device testing authorization")
    if "DOCS_ONLY_STANDING_EXCEPTION" not in article1 or "SUSPENDED_BY_SUPER_OWNER" in article1:
        issues.append("Article 1 conflicts with Article 76 standing two-file documentation exception")
    if "DOCS_ONLY_STANDING_EXCEPTION" not in article68 or "SUSPENDED_BY_SUPER_OWNER" in article68:
        issues.append("Article 68 conflicts with Article 76 standing two-file documentation exception")
    if re.search(r"^## المادة 68 مكرر —", text, flags=re.M):
        issues.append("A separate Article 68 bis heading remains; its clauses must be integrated into Article 68")
    return issues


def article_68_bis_issues(text: str) -> list[str]:
    """Compatibility name: validate that former Article 68 bis is fully integrated into Article 68."""
    if re.search(r"^## المادة 68 مكرر —", text, flags=re.M) or re.search(r"^## Article 68 bis", text, flags=re.M):
        return ["Former Article 68 bis remains a separate numbered article"]
    start = re.search(r"^## المادة 68 — .+$", text, flags=re.M)
    end = re.search(r"^## المادة 69 —", text, flags=re.M)
    if not start or not end or end.start() <= start.start():
        return ["Article 68 boundary is missing; merged provisions cannot be verified"]
    article = text[start.start():end.start()]
    normalized = normalize_governance_text(article)
    required = (
        "يسري هذا الحكم على كل إجراء", "GitHub Actions وCI", "Commit SHA",
        "PASS", "FAIL", "PENDING", "CANCELLED", "SKIPPED", "NOT RUN", "BLOCKED",
        "المستودع الأساسي", "المستودع المختبري", "Firebase Live",
        "محاكاة 5,000 شخصية", "DOCS_ONLY_STANDING_EXCEPTION",
    )
    return [f"Merged Article 68 is missing required clause: {item}" for item in required if normalize_governance_text(item) not in normalized]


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


def contains_play_store_publish_step(content: str) -> bool:
    """Detect actual store-upload/publish commands or actions, not artifact filenames."""
    action_markers = ("upload-google-play", "upload-play-store", "play-store-publisher")
    for line in content.splitlines():
        normalized = line.strip().lower()
        if normalized.startswith("uses:") and any(marker in normalized for marker in action_markers):
            return True
        if "fastlane supply" in normalized or "upload-to-play" in normalized or "publish-to-play" in normalized:
            return True
    return False


def protected_release_workflow_issues(content: str) -> list[str]:
    # During Phase 1, the Android workflow is non-runnable; Phase 2 activation is a separate acceptance-gated transition.
    if "PHASE_2_NOT_ACTIVE" in content:
        if not re.search(r"(?m)^\s+if:\s*false\s*$", content):
            return ["Android Native workflow must remain non-runnable before Phase 2"]
        if "Phase 2 is not active" not in content:
            return ["Android Native workflow must explain the Phase 2 acceptance gate"]
        if re.search(r"(?i)flutter build apk|flutter build appbundle|gradle (?:assemble|bundle)|apksigner|upload-artifact|create-release", content):
            return ["Pre-Phase-2 Android workflow contains an executable build/sign/publish operation"]
        return []
    # Historical freeze label compatibility for older workflow snapshots.
    # Accept only an explicitly disabled, non-runnable guard with no Android execution steps.
    if "FROZEN_BY_SUPER_OWNER" in content:
        if not re.search(r"(?m)^\s+if:\s*false\s*$", content):
            return ["Frozen Android workflow must have a non-runnable if: false job guard"]
        if re.search(r"(?i)flutter build apk|flutter build appbundle|gradle (?:assemble|bundle)|apksigner|upload-artifact|create-release", content):
            return ["Frozen Android workflow contains an executable build/sign/publish operation"]
        return []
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
    if triggers != ["push", "workflow_dispatch"]:
        return ["Production-connected Android trial workflow must support main push and explicit workflow_dispatch"]
    if not re.search(r"(?m)^  push:\n    branches: \[main\]$", content):
        return ["Production-connected Android trial push trigger must be restricted to main"]
    owner_gate = re.compile(
        r"^\s+if:\s*github\.actor\s*==\s*'productionhome2022-hash'\s*&&\s*"
        r"github\.ref\s*==\s*'refs/heads/main'\s*$",
        flags=re.M,
    )
    if not owner_gate.search(content):
        return ["Production signing job must require the Super Owner actor and main ref"]
    required = {
        "same-commit CI dependency": r"(?m)^    needs: ci-acceptance-gate\s*$",
        "same-commit CI gate": r"head_sha: context\.sha",
        "push-only CI evidence": r"run\.event === 'push'",
        "Production Firebase project": r"mawda-app-2026",
        "Production Android App ID": r"1:697303475139:android:0aad1a52d2276f273ed376",
        "Production Google Services secret": r"MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64",
        "Production Firebase build define": r"x_mood_FIREBASE_ENV=production",
        "Production Firebase API key injection": r"x_mood_FIREBASE_API_KEY",
        "private artifact guard": r"repository\.visibility !== 'private'",
        "45-day private artifact retention": r"retention-days: 45",
    }
    missing = [label for label, pattern in required.items() if not re.search(pattern, content)]
    if missing:
        return ["Production-connected Android trial safeguards missing: " + ", ".join(missing)]
    if re.search(r"MAWDDA_NONPROD|mawda-platform-nonprod|x_mood_FIREBASE_ENV=nonprod", content):
        return ["Production-connected Android trial must not inject whole-app Non-production Firebase identities"]
    if contains_play_store_publish_step(content):
        return ["Production-connected Android trial workflow must not publish to Google Play"]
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
    # A Google Play-labelled AAB artifact is not a store publication step.
    assert not contains_play_store_publish_step("release-output/x-mood-platform-google-play-release.aab")
    assert not contains_play_store_publish_step("aab=release-output/google-play-release.aab")
    assert contains_play_store_publish_step("uses: r0adkll/upload-google-play@v1")
    assert contains_play_store_publish_step("fastlane supply --track internal")
    assert not requires_constitution_sync({"lib/auth/session_service.dart"})
    assert not requires_constitution_sync({"docs/reports/build-audit.md"})
    assert missing_required_push_paths({"lib/auth/session_service.dart"}) == []
    assert missing_required_push_paths({"docs/reports/build-audit.md"}) == []
    assert requires_constitution_sync({CONSTITUTION})
    assert requires_constitution_sync({"docs/governance/new-policy.md"})
    assert requires_constitution_sync({"AGENTS.md"})
    assert requires_constitution_sync({POLICY})
    assert requires_constitution_sync({DEPLOYMENT_POLICY})
    assert requires_constitution_sync({".github/workflows/constitution-governance.yml"})
    assert requires_constitution_sync({"scripts/verify_constitution_governance.py"})
    assert not requires_constitution_sync({BASELINE})
    assert not requires_constitution_sync({TRACEABILITY})
    assert not requires_constitution_sync({"docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md"})
    assert not requires_constitution_sync({"docs/reports/build-audit.md"})
    assert missing_required_push_paths({"docs/governance/new-policy.md"}) == sorted({CONSTITUTION, "README.md"})
    assert missing_required_push_paths({POLICY, "lib/auth/session_service.dart"}) == sorted({CONSTITUTION, "README.md"})
    assert missing_required_push_paths({CONSTITUTION}) == ["README.md"]
    assert missing_required_push_paths({"README.md"}) == [CONSTITUTION]
    assert missing_required_push_paths({CONSTITUTION, "README.md", POLICY}) == []
    assert missing_required_push_paths({BASELINE, TRACEABILITY}) == []
    assert has_active_cross_repository_suspension("Cross-repository parity is SUSPENDED_BY_SUPER_OWNER.")
    assert has_active_cross_repository_suspension("The cross-repository four-location parity audit remains `SUSPENDED_BY_SUPER_OWNER`.")
    assert has_active_cross_repository_suspension("حالة المزامنة العابرة للمستودعين: `SUSPENDED_BY_SUPER_OWNER`")
    assert not has_active_cross_repository_suspension("Current status is DOCS_ONLY_STANDING_EXCEPTION, not SUSPENDED_BY_SUPER_OWNER.")
    assert not has_active_cross_repository_suspension("Parity is active for only the two Article 76 documentation paths.")
    assert has_reviewed_frame_count("إجمالي 562 إطاراً تمت مراجعتها بصرياً")
    assert has_reviewed_frame_count("562 frames total reviewed")
    assert not has_reviewed_frame_count("561 frames total reviewed")
    sample_card = ("Historical VIDEO_EVIDENCE_NOT_AVAILABLE\n---\n\n" + CURRENT_CONTROL_START + "\nVIDEO_EVIDENCE_AVAILABLE; 562 frames total\n---\n\n" + CURRENT_CONTROL_END + "\nHistorical VIDEO_EVIDENCE_NOT_AVAILABLE")
    extracted_control = extract_current_issue_control(sample_card)
    assert extracted_control is not None
    assert "VIDEO_EVIDENCE_AVAILABLE" in extracted_control
    assert "VIDEO_EVIDENCE_NOT_AVAILABLE" not in extracted_control
    sample_blob_sha = "4a53afff1865968f5f301161461dda69d885d166"
    sample_readme_metadata = (
        f"{IDENTIFIER} {CONSTITUTION} Constitution Git Blob SHA {sample_blob_sha} Asia/Damascus"
    )
    assert readme_constitution_metadata_issues(sample_readme_metadata, sample_blob_sha) == []
    assert readme_constitution_metadata_issues(sample_readme_metadata, "different-constitution-blob")
    # A README's own Git Blob SHA is deliberately not required inside its contents.
    sample_readme_blob_sha = "4c37a07afa14737a6926f4edcc92f2df37a053ba"
    assert sample_readme_blob_sha not in sample_readme_metadata
    article_sample = chr(10).join((
        "## المادة 68 — اختبار",
        "يسري هذا الحكم على كل إجراء. GitHub Actions وCI وCommit SHA.",
        "PASS FAIL PENDING CANCELLED SKIPPED NOT RUN BLOCKED.",
        "المستودع الأساسي والمستودع المختبري. Firebase Live ومحاكاة 5,000 شخصية. DOCS_ONLY_STANDING_EXCEPTION.",
        "## المادة 69 — التالي",
    ))
    assert article_68_bis_issues(article_sample) == []
    assert article_68_bis_issues(article_sample.replace("BLOCKED", "" ))
    assert article_68_bis_issues(article_sample + chr(10) + "## المادة 68 مكرر — تكرار")
    bidi_article_sample = article_sample.replace("المستودع الأساسي", "المستودع الأساسي\\u200f   ")
    assert article_68_bis_issues(bidi_article_sample) == []
    phase_scope_sample = chr(10).join((
        "## المادة 1 — authority",
        "اختبار Web/PWA الفعلي على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى.",
        "DOCS_ONLY_STANDING_EXCEPTION",
        "## المادة 2 — next",
        "## المادة 68 — execution",
        "المستودع المختبري مجمداً بالكامل وفق المادة 76.",
        "اختبارات Web/PWA الفعلية على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى.",
        "DOCS_ONLY_STANDING_EXCEPTION",
        "## المادة 69 — next",
    ))
    assert phase_scope_consistency_issues(phase_scope_sample) == []
    assert phase_scope_consistency_issues(phase_scope_sample.replace("اختبار Web/PWA الفعلي", "اختبار Native"))
    asset_inventory_sample = chr(10).join(("الثاني عشر — حصر الأصول والمطابقة وحماية البصمات", "المستودع الأساسي فقط.", "لا يشمل هذا الحكم فحص مجلد `assets` في المستودع المختبري.", "الثالث عشر — زر التثبيت"))
    assert article81_asset_inventory_issues(asset_inventory_sample) == []
    assert article81_asset_inventory_issues(asset_inventory_sample.replace("المستودع الأساسي فقط", "كل المستودعات"))
    assert article81_asset_inventory_issues("المادة 81 دون سجل أصول")
    phase_scope_sample = chr(10).join((
        "## المادة 1 — authority",
        "اختبار Web/PWA الفعلي على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى.",
        "DOCS_ONLY_STANDING_EXCEPTION",
        "## المادة 2 — next",
        "## المادة 68 — execution",
        "المستودع المختبري مجمداً بالكامل وفق المادة 76.",
        "## المادة 69 — next",
        "## المادة 68 مكرر — tests",
        "في كلا المستودعين الأساسي والمختبر من حيث المرجعية.",
        "DOCS_ONLY_STANDING_EXCEPTION",
        "لا يجوز تفسير عبارة «كل مستودع متأثر» على أنها تلغي هذا التجميد.",
        "اختبارات Web/PWA الفعلية على أجهزة Android وiOS/iPadOS والمتصفحات المدعومة في المرحلة الأولى.",
        "المستودع المختبري فمجمّد بالكامل وفق المادة 76.",
        "## المادة 69 — next",
    ))
    assert phase_scope_consistency_issues(phase_scope_sample) == []
    assert phase_scope_consistency_issues(phase_scope_sample.replace("اختبار Web/PWA الفعلي", "اختبار Native"))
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
        "  push:",
        "    branches: [main]",
        "  workflow_dispatch:",
        "permissions:",
        "  contents: read",
        "jobs:",
        "  ci-acceptance-gate:",
        "    steps:",
        "      - run: head_sha: context.sha",
        "      - run: run.event === 'push'",
        "  signed-release:",
        "    needs: ci-acceptance-gate",
        "    if: github.actor == 'productionhome2022-hash' && github.ref == 'refs/heads/main'",
        "    steps:",
        "      - run: mawda-app-2026",
        "      - run: 1:697303475139:android:0aad1a52d2276f273ed376",
        "      - run: MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64",
        "      - run: x_mood_FIREBASE_ENV=production x_mood_FIREBASE_API_KEY",
        "      - run: repository.visibility !== 'private'",
        "      - run: retention-days: 45",
    ))
    assert protected_release_workflow_issues(protected_release_sample) == []
    frozen_android_sample = "name: DISABLED — FROZEN_BY_SUPER_OWNER\non:\n  workflow_dispatch:\npermissions:\n  contents: read\njobs:\n  frozen_guard:\n    if: false\n    steps:\n      - run: echo frozen\n"
    assert protected_release_workflow_issues(frozen_android_sample) == []
    assert protected_release_workflow_issues(frozen_android_sample.replace("    if: false", "    if: true"))
    phase2_guard_sample = "name: DISABLED — PHASE_2_NOT_ACTIVE — Android\non:\n  workflow_dispatch:\npermissions:\n  contents: read\njobs:\n  phase_gate:\n    if: false\n    steps:\n      - run: echo 'Phase 2 is not active'\n"
    assert protected_release_workflow_issues(phase2_guard_sample) == []
    assert protected_release_workflow_issues(phase2_guard_sample.replace("    if: false", "    if: true"))
    assert protected_release_workflow_issues(phase2_guard_sample + "      - run: flutter build apk")
    assert protected_release_workflow_issues(
        protected_release_sample.replace("github.actor == 'productionhome2022-hash' && ", "")
    )
    assert protected_release_workflow_issues(
        protected_release_sample.replace("    branches: [main]", "    branches: [release]")
    )
    assert protected_release_workflow_issues(
        protected_release_sample.replace("    needs: ci-acceptance-gate", "    needs: other-job")
    )
    assert protected_release_workflow_issues(
        protected_release_sample.replace("retention-days: 45", "retention-days: 14")
    )
    assert protected_release_workflow_issues(
        protected_release_sample.replace("repository.visibility !== 'private'", "repository.visibility === 'public'")
    )
    assert protected_release_workflow_issues(
        protected_release_sample + chr(10) + "MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY"
    )
    print("CONSTITUTION GOVERNANCE FAIL-CLOSED SELF-TEST PASS")


if "--self-test" in sys.argv:
    run_seal_self_tests()
    raise SystemExit(0)

repo = os.environ.get("GITHUB_REPOSITORY", "")
branch = os.environ.get("GITHUB_REF_NAME", "")
event = os.environ.get("GITHUB_EVENT_NAME", "")
if repo != "productionhome2022-hash/x-mood-platform":
    fail(f"This local governance gate is authorized only for the primary repository: {repo}")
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
    if requires_constitution_sync(changed_paths):
        missing = missing_required_push_paths(changed_paths)
        if missing:
            fail(
                "Governance-affecting push must update the constitution and root README "
                "in the same commit; missing: " + ", ".join(missing)
            )
        print("Normative governance batch: paired constitution/README commit required and present")
    else:
        print("Engineering/evidence-only batch: paired constitution/README change not required; local governance integrity checks remain active")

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
phase_scope_errors = phase_scope_consistency_issues(text)
if phase_scope_errors:
    fail("; ".join(phase_scope_errors))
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
if len(articles) != 82 or sorted(articles) != list(range(1, 83)) or len(set(articles)) != 82:
    fail(f"Expected exactly 82 unique articles numbered 1..82; found {len(articles)} headings")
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
    "التجميد الهندسي الكامل",
    "كل نشاط",
    "التوثيق",
     "الاستثناء الوثائقي الدائم",
     "docs/governance/XMODE_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-20.md",
     "README.md",
     "DOCS_ONLY_STANDING_EXCEPTION",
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
for required in ("GitHub REST API", "Git Blob SHA", "Commit SHA", "README", "FAIL", "لا يُشترط إدراج الدستور وREADME", "بطاقة 102", "DOCS_ONLY_STANDING_EXCEPTION", "CROSS_REPOSITORY_PARITY_AUDIT = DOCS_ONLY_STANDING_EXCEPTION"):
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
article80_end = re.search(r"^## المادة 81 —", text[article80_match.end():], flags=re.M)
article80_body = text[article80_match.start():article80_match.end() + article80_end.start()] if article80_end else text[article80_match.start():]
if "SUSPENDED_BY_SUPER_OWNER" in article80_body or "DOCS_ONLY_STANDING_EXCEPTION" not in article80_body:
    fail("Article 80 conflicts with Article 76 standing two-file documentation exception")
article81_match = re.search(r"^## المادة 81 — السيادة الموحدة للهوية البصرية والشعار والأصول السينمائية ومسرح العمليات ونظام الواجهات والتنقل والتكيف الشامل والتوحيد المؤسسي", text, flags=re.M)
if not article81_match:
    fail("Article 81 is missing or has an unexpected heading")
article81 = text[article81_match.start():]
for required in (
    "XMODE PLATFORM",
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
article71_match = re.search(r"^## المادة 71 — تسلسل المراحل قبل الإنتاج والتشغيل متعدد المنصات$", text, flags=re.M)
if not article71_match:
    fail("Article 71 is missing")
article71_end = re.search(r"^## المادة \d+ —", text[article71_match.end():], flags=re.M)
article71 = text[article71_match.start():article71_match.end() + article71_end.start()] if article71_end else text[article71_match.start():]
for required in (
    "https://mawda-app-2026.web.app/",
    "تطبيق **XMODE PLATFORM** الفعلي",
    "يُحظر تغيير التصميم المعتمد",
    "زر تثبيت PWA الحالي",
    "لا ينشأ مشروع Firebase جديد",
    "لا تُفعّل Billing",
    "لا يُعلن نجاح الإحلال أو النشر إلا بعد إثبات",
):
    if required not in article71:
        fail(f"Article 71 is missing the current hosting replacement/design-preservation rule: {required}")
if "حماية التصميم والوظائف أثناء إحلال نسخة الموقع" not in text:
    fail("Article 36 is missing the design-preservation acceptance gate")
article35_match = re.search(r"^## المادة 35 —", text, flags=re.M)
article36_match = re.search(r"^## المادة 36 —", text, flags=re.M)
article37_match = re.search(r"^## المادة 37 —", text, flags=re.M)
if not article35_match or not article36_match or not article37_match:
    fail("Article 35/36/37 boundaries are missing")
article35_current = text[article35_match.start():article36_match.start()]
article36_current = text[article36_match.start():article37_match.start()]
for required in ("iOS Native فقط", "Web/PWA على iPhone/iPad", "المرحلة الأولى"):
    if required not in article35_current:
        fail("Article 35 incorrectly delays iOS Web/PWA with Native: " + required)
for required in ("اختبارات Web/PWA الفعلية على الأجهزة والمتصفحات في المرحلة الأولى مصرح بها", "docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md", "NOT RUN", "PASS"):
    if required not in article36_current:
        fail("Article 36 is missing explicit physical-device acceptance or evidence register requirement: " + required)
device_register = Path("docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md")
if not device_register.is_file():
    fail("Phase 1 physical-device/browser acceptance register file is missing")
device_register_text = device_register.read_text(encoding="utf-8")
feature_register_alias = Path("docs/features/F23-pwa-application/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md").read_text(encoding="utf-8")
if "Superseded as an evidence ledger" not in feature_register_alias or "docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md" not in feature_register_alias:
    fail("Feature-level acceptance register must redirect to the single canonical governance register")
for required in ("OPEN — NOT RUN", "Physical Android phone", "Physical iPhone", "Physical iPad", "Desktop/laptop", "Exact tested Commit SHA", "Browser engine", "Same account UID", "Capability Matrix", "Do not open Phase 2"):
    if required not in device_register_text:
        fail("Phase 1 browser/device acceptance register is incomplete: " + required)
if "رسالة iOS «قريباً» ثم التحويل التلقائي إلى PWA" in article36_current:
    fail("Article 36 still implies iOS Web/PWA is merely coming soon")
article33_match = re.search(r"^## المادة 33 —", text, flags=re.M)
article34_match = re.search(r"^## المادة 34 —", text, flags=re.M)
if not article33_match or not article34_match:
    fail("Article 33/34 boundaries are missing")
article33 = text[article33_match.start():article34_match.start()]
if "تجميد Android الكامل" in article33 or "تجميداً كاملاً" in article33:
    fail("Article 33 retains superseded full Android freeze language instead of the staged phase gate")
if "خلال تجميد Android وiOS" in text or "خلال تجميد Android" in text:
    fail("A stale Web/PWA freeze clause still blocks browser testing on Android/iOS devices")
for required in ("المرحلة الأولى Web/PWA", "المرحلة الثانية", "المرحلة الثالثة", "لا يشمل هذا الحظر تشغيل Web/PWA", "هوية Apple"):
    if required not in article33:
        fail("Article 33 is missing staged native-platform and Web/PWA browser separation clauses: " + required)
for required in ("واجهتان لتطبيق واحد", "قاعدة الشفرة الأساسية نفسها", "قواعد البيانات", "دون إنشاء حساب", "Capability Matrix", "Native Integration Required", "Chromium", "WebKit", "Gecko", "Add to Home Screen"):
    if required not in text:
        fail(f"Constitution is missing unified Web/PWA and cross-browser capability requirement")
article71_stage_match = re.search(r"^## المادة 71 — تسلسل المراحل قبل الإنتاج والتشغيل متعدد المنصات$", text, flags=re.M)
if not article71_stage_match:
    fail("Article 71 does not declare the superseding three-stage delivery sequence")
article71_stage = text[article71_stage_match.start():]
for required in ("المرحلة الأولى: Web/PWA", "المرحلة الثانية: Android Native", "المرحلة الثالثة: iOS Native", "بعد قبول المرحلة الأولى", "بعد قبول Android", "هوية Apple"):
    if required not in article71_stage:
        fail("Article 71 is missing stage-order requirement: " + required)
article68_match = re.search(r"^## المادة 68 —", text, flags=re.M)
article69_match = re.search(r"^## المادة 69 —", text, flags=re.M)
if not article68_match or not article69_match:
    fail("Article 68/69 boundaries are missing")
article68 = text[article68_match.start():article69_match.start()]
for stale in (
    "Web/Hosting/PWA فقط. Android وiOS يظلان مجمدين بالكامل",
    "no physical-device testing under the current prohibition",
    "لا يرفع القيد إلا أمر مستقل صريح من Super Owner",
    "BLOCKED_BY_NATIVE_FREEZE",
):
    if stale in article68:
        fail("Article 68 contains superseded native freeze wording: " + stale)
for required in (
    "PHASE_1_WEB_PWA_ACTIVE",
    "PHASE_2_ANDROID_NATIVE_ACTIVE",
    "PHASE_3_IOS_NATIVE_ACTIVE",
    "لا يبدأ Android Native Build/Signing/Release قبل قبول المرحلة الأولى",
    "لا يفتح Android Native إلا بعد قبول المرحلة الأولى",
    "لا يفتح iOS Native إلا بعد قبول Android",
    "اختبار الأجهزة الفعلية لـWeb/PWA إلزامي في المرحلة الأولى على Android وiOS",
):
    if required not in article68:
        fail("Article 68 is missing phase-gated execution requirement: " + required)
article33_trial = text[article33_match.start():article34_match.start()]
for required in (
    "مؤجلاً وغير قابل للتنفيذ خلال المرحلة الأولى",
    "بعد قبول Web/PWA للمرحلة الأولى",
    "بدء المرحلة الثانية",
):
    if required not in article33_trial:
        fail("Article 33 Android trial is not explicitly deferred to Phase 2: " + required)
if "يظل نطاق التنفيذ الهندسي الفعّال محكوماً بأحدث قرار نافذ في المادة 71 وسياسة التنفيذ: Web/Hosting/PWA فقط" in text:
    fail("A stale blanket Web/PWA-only execution priority remains in the Constitution")
article70_match = re.search(r"^## المادة 70 —", text, flags=re.M)
article71_match_for_gate = re.search(r"^## المادة 71 —", text, flags=re.M)
article82_match_for_gate = re.search(r"^## المادة 82 —", text, flags=re.M)
if not article70_match or not article71_match_for_gate or not article82_match_for_gate:
    fail("Article 70/71/82 boundaries are missing")
article70 = text[article70_match.start():article71_match_for_gate.start()]
article71_body = text[article71_match_for_gate.start():article82_match_for_gate.start()]
article82_body = text[article82_match_for_gate.start():]
for required in (
    "اختبارات Web/PWA على الأجهزة الفعلية والمتصفحات المدعومة مطلوبة في المرحلة الأولى",
    "تجربة Android Native الفعلية على الأجهزة الخاصة بالمختبرين المصرح لهم مؤجلة إلى المرحلة الثانية",
    "بعد قبول المرحلة الأولى وبدء المرحلة الثانية",
):
    if required not in article70:
        fail("Article 70 has an inconsistent device-testing or Android trial rule: " + required)
for stale in (
    "يُستثنى من حظر الأجهزة الفعلية APK Android Release",
    "يُبنى تلقائياً عند التغييرات المؤهلة في `main`",
    "كلاهما مجمّد بالكامل وفق المادتين 33 و35",
    "حتى رفع التجميد بأمر مستقل",
):
    if stale in article70 or stale in article71_body:
        fail("A superseded platform freeze/trial clause remains in Articles 70/71: " + stale)
if "مؤجل إلى ما بعد قبول المرحلة الأولى وبدء المرحلة الثانية" not in article82_body:
    fail("Article 82 does not defer the Android 45-day trial until Phase 2")
if "بعد قبول المرحلة الأولى وبدء المرحلة الثانية وفق المادة 71 فقط، يُجهّز ملف Android APK Release" not in article33:
    fail("Article 33 APK preparation is not explicitly gated to Phase 2")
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
    BASELINE: open(BASELINE, "rb").read(),
    TRACEABILITY: open(TRACEABILITY, "rb").read(),
    DEPLOYMENT_POLICY: open(DEPLOYMENT_POLICY, "rb").read(),
}
readme_bytes = open("README.md", "rb").read()
if readme_bytes != data:
    fail("README.md must be byte-identical to the complete current Constitution file")
readme = readme_bytes.decode("utf-8")
if repo not in readme or "`main`" not in readme:
    fail(f"README/Constitution repository identity or branch is missing: {repo} / main")
constitution_seal = extract_constitution_seal(text)
if not constitution_seal:
    fail("Constitution is missing its exact documented Damascus update seal")
agents = open("AGENTS.md", encoding="utf-8").read()
policy = open(POLICY, encoding="utf-8").read()
traceability_text = open(TRACEABILITY, encoding="utf-8").read()
deployment_policy_text = open(DEPLOYMENT_POLICY, encoding="utf-8").read()
for label, body in (("AGENTS.md", agents), (POLICY, policy), ("CURRENT EXECUTIVE BASELINE", open(BASELINE, encoding="utf-8").read())):
    if IDENTIFIER not in body:
        fail(f"{label} does not reference the current constitution")
if "سياسة إحلال تطبيق XMODE PLATFORM على أصل الاستضافة الحالي دون تغيير التصميم" not in policy:
    fail("Execution policy is missing the current same-hosting replacement and design-preservation directive")
if "DOCS_ONLY_STANDING_EXCEPTION" not in policy:
    fail("Execution policy does not state the standing Article 76 documentation-only lab exception status")
if "VIDEO_EVIDENCE_AVAILABLE" not in policy:
    fail("Execution policy does not record the currently available owner screen-recording evidence")
if not has_reviewed_frame_count(policy):
    fail("Execution policy must record the reviewed 562-frame total in Arabic or English")
for required in (
    "واجهتان لتطبيق XMODE PLATFORM واحد",
    "قاعدة الشفرة ومنطق المجال وعقود البيانات",
    "لا ينشئ حساباً أو UID",
    "Capability Matrix",
    "Native Integration Required",
    "Chromium وWebKit وGecko",
    "الأجهزة الفعلية",
    "Share ثم Add to Home Screen",
    "Commit SHA",
):
    if required not in policy:
        fail("Execution policy is missing unified Web/PWA and device acceptance requirement: " + required)
if "## 3. حظر الأجهزة الفعلية والنشر والتغييرات الإنتاجية المحمية" in policy:
    fail("Execution policy retains a misleading blanket physical-device prohibition heading")
article77_match = re.search(r"^## المادة 77 —", text, flags=re.M)
article78_match = re.search(r"^## المادة 78 —", text, flags=re.M)
if not article77_match or not article78_match:
    fail("Article 77/78 boundaries are missing")
article77 = text[article77_match.start():article78_match.start()]
if "اختبارات Web/PWA الفعلية المطلوبة والمصرح بها في المرحلة الأولى" not in article77:
    fail("Article 77 does not distinguish Phase 1 Web/PWA device tests from Native tests")
baseline_text = Path(BASELINE).read_text(encoding="utf-8")
traceability = Path(TRACEABILITY).read_text(encoding="utf-8")
trace_current = traceability.split("## Current execution and evidence reconciliation — 18 December 2026 (superseding evidence status)", 1)[-1]
for required in ("VIDEO_EVIDENCE_AVAILABLE", "350435.jpg", "350493.jpg", "350494.jpg", "350495.jpg", "350497.mp4", "350496.mp4", "562", "NOT IDENTIFIED", "OPEN / NOT PASS"):
    if required not in trace_current:
        fail("Current traceability register is missing owner visual evidence or unresolved runtime status: " + required)
if "VIDEO_EVIDENCE_NOT_AVAILABLE" in trace_current:
    fail("Current traceability register still marks the reviewed owner recordings unavailable")
for required in ("Web/PWA physical-device and real-browser acceptance on supported Android and iOS/iPadOS devices is specifically required and authorized in Phase 1", "synthetic isolated accounts", "Android Native device/build/signing tests remain Phase 2", "iOS Native remains Phase 3", "DOCS_ONLY_STANDING_EXCEPTION", "automatic deployment of eligible existing non-billable resources", "mawda-app-2026"):
    if required not in baseline_text:
        fail("Current executive baseline is missing Phase 1 device-test authorization or Native phase limits: " + required)
if "XMODE_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-20.md" not in baseline_text:
    fail("Current executive baseline does not link the current 10 December 82-article Constitution")
for required in ("implement the approved reference composition", "automatic deployment after all exact-SHA gates succeed", "Non-obstruction is **NOT VERIFIED / OPEN**", "Owner-supplied browser screen recordings and runtime screenshots have been reviewed as defect evidence"):
    if required not in baseline_text:
        fail("Current executive baseline is missing the current visual/deployment control: " + required)
if "Keep the existing approved login screen and unrelated elements unchanged." in baseline_text:
    fail("Current executive baseline retains a conflicting blanket instruction to preserve the divergent login implementation")
article21_match = re.search(r"^## المادة 21 —", text, flags=re.M)
article22_match = re.search(r"^## المادة 22 —", text, flags=re.M)
if not article21_match or not article22_match:
    fail("Article 21/22 boundaries are missing")
article21_text = text[article21_match.start():article22_match.start()]
reference_assets = (
    ("assets/file_000000001550821080eca8fe229147e4.png", "2084da176c943d20dbbc20702b26e4bdb05cd552"),
    ("assets/file_00000000486c81f4ba958e2680be09f5.png", "f16871fc7598c290440b23cf26814bb396c4f870"),
    ("assets/file_00000000998c81f48f948d5803869d65.png", "a3a9af3f7a547a9511bcfc5fdbfbf79da1899119"),
    ("assets/file_00000000de4081f4bac59d87252204d4.png", "a74ab599766d7001571908ee209708d2148014e2"),
)
for path, expected_blob in reference_assets:
    if path not in article21_text or expected_blob not in article21_text:
        fail("Article 21 is missing the approved visual-reference asset/blob mapping: " + path)
    if path not in traceability_text or expected_blob not in traceability_text:
        fail("Article-by-article traceability is missing the approved visual-reference asset/blob mapping: " + path)
    if path not in policy or expected_blob not in policy:
        fail("Execution policy is missing the approved visual-reference asset/blob mapping: " + path)
for required in ("automatic deployment", "no repeated manual approval per eligible repair batch", "exact-sha", "blocked_cost_or_billing", "mawda-app-2026"):
    if required not in deployment_policy_text.lower():
        fail("Deployment approval policy is missing a required standing authorization/safety control: " + required)
visual_start = traceability_text.find("### Visual reference and owner-supplied evidence")
visual_end = traceability_text.find("### Release and execution policy", visual_start + 1)
if visual_start < 0 or visual_end < 0:
    fail("Article-by-article traceability is missing its bounded current visual-evidence section")
visual_evidence = traceability_text[visual_start:visual_end]
for required in ("VIDEO_EVIDENCE_AVAILABLE", "350435.jpg", "350493.jpg", "350494.jpg", "350495.jpg", "350497.mp4", "350496.mp4", "562 frames total", "NOT IDENTIFIED", "OPEN / NOT PASS"):
    if required not in visual_evidence:
        fail("Traceability visual-evidence section is missing a verified owner-evidence fact: " + required)
if "VIDEO_EVIDENCE_NOT_AVAILABLE" in visual_evidence or "not discoverable as file attachments" in visual_evidence:
    fail("Traceability current visual-evidence section still contains a stale unavailable-video claim")
if not has_reviewed_frame_count(visual_evidence):
    fail("Traceability must record the reviewed 562-frame total in Arabic or English")

baseline_authority = baseline_text.split("## 1. Authority and resolution order", 1)[1].split("## 2. Current binding product decisions", 1)[0]
if "X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md" in baseline_authority:
    fail("Current executive baseline still points its supreme-constitution hierarchy to the superseded 9 December file")
if os.environ.get("GITHUB_ACTIONS") == "true":
    try:
        card_payload = json.loads(subprocess.check_output(["gh", "api", f"repos/{repo}/issues/102"], text=True))
        card_body = card_payload.get("body") or ""
    except Exception as exc:
        fail(f"Cannot read execution continuity Issue #102 for governance synchronization: {exc}")
    current_control = extract_current_issue_control(card_body)
    if current_control is None:
        fail("Issue #102 is missing a bounded current operative-control block")
    for required in ("Phase 1: unified Web/PWA", "Phase 2: Android Native", "Phase 3: iOS Native", "Acceptance remains OPEN", "Web/PWA browser/device tests on Android and iOS are explicitly allowed and required during Phase 1", "DOCS_ONLY_STANDING_EXCEPTION", "automatic repair-to-release lifecycle", "BLOCKED_COST_OR_BILLING", "four approved AR/EN/FR/ES reference images", "VIDEO_EVIDENCE_AVAILABLE", "350435.jpg", "350493.jpg", "350494.jpg", "350495.jpg", "350497.mp4", "350496.mp4"):
        if required not in current_control:
            fail("Issue #102 is missing current stage order, device-test authorization or visual evidence: " + required)
    if "VIDEO_EVIDENCE_NOT_AVAILABLE" in current_control:
        fail("Issue #102 current operative control still marks accessible owner videos unavailable")
    if not has_reviewed_frame_count(current_control):
        fail("Issue #102 current operative control must record the reviewed 562-frame total in Arabic or English")
    for path, expected_blob in reference_assets:
        if path not in current_control or expected_blob not in current_control:
            fail("Issue #102 current operative control is missing an approved reference asset/blob mapping: " + path)
article82_snapshot = article82[article82.find("مطابقة ملفات المستودع مع الجرد"):article82.find("بناء Android Release الحقيقي")]
for issue in article81_asset_inventory_issues(article81):
    fail(issue)
for required in ("لقطة HEAD التاريخية", "هذه نتيجة تاريخية لا تصف الحالة الحالية", "لا تمثل هذه النتيجة جرداً حالياً"):
    if required not in article82_snapshot:
        fail("Article 82 historical repository snapshot is not explicitly marked as non-current: " + required)
if "يجيز تجاوز بوابة المرحلة النشطة" not in article82:
    fail("Article 82 retains obsolete blanket native freeze wording")
active_seals = re.findall(r"^- \*\*آخر تحديث دستوري موثق \(بتوقيت دمشق حصراً\):\*\*", text, flags=re.M)
if len(active_seals) != 1:
    fail(f"Constitution must contain exactly one active Damascus governance seal; found {len(active_seals)}")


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

lab_repo = "productionhome2022-hash/x-mood-5000-simulation-lab"
lab_paths = (CONSTITUTION, "README.md")
if os.environ.get("GITHUB_ACTIONS") == "true":
    for lab_path in lab_paths:
        try:
            remote = json.loads(subprocess.check_output(
                ["gh", "api", f"repos/{lab_repo}/contents/{lab_path}?ref=main"],
                text=True,
            ))
        except Exception as exc:
            fail(f"Cannot verify the Article 76 documentation-only lab path {lab_path}: {exc}")
        if remote.get("sha") != blob_sha:
            fail(f"Lab documentation-only parity FAIL for {lab_path}: expected {blob_sha}, found {remote.get('sha')}")
    print("Cross-repository Constitution/README parity: PASS (exact two Article 76 documentation paths only; no other lab path accessed)")
else:
    print("Cross-repository Constitution/README parity: NOT RUN outside GitHub Actions; CI checks only the two Article 76 documentation paths")
print("Unified Web/PWA identity, browser compatibility, capability and staged platform checks: PASS")
print("Local constitution and README byte-for-byte parity: PASS")
for label, body in (("AGENTS.md", agents), ("execution policy", policy)):
    if has_active_cross_repository_suspension(body):
        fail(f"{label} retains an operative cross-repository parity suspension; Article 76/79 require DOCS_ONLY_STANDING_EXCEPTION")
for required in ("automatic deployment", "BLOCKED_COST_OR_BILLING", "DOCS_ONLY_STANDING_EXCEPTION", "Chromium وWebKit وGecko", "Share ثم Add to Home Screen", "VIDEO_EVIDENCE_NOT_AVAILABLE", "VIDEO_EVIDENCE_AVAILABLE", "350497.mp4", "350496.mp4", "350435.jpg", "350493.jpg", "350494.jpg", "350495.jpg", "562 frames", "سياسة إحلال تطبيق XMODE PLATFORM على أصل الاستضافة الحالي دون تغيير التصميم"):
    if required not in policy:
        fail("Execution policy is missing current operational requirement: " + required)
for label, body in (("AGENTS.md", agents), ("Phase 1 browser/device register", device_register_text), ("CURRENT_EXECUTIVE_BASELINE.md", baseline_text)):
    for required in ("350497.mp4", "350496.mp4", "350435.jpg", "350493.jpg", "350494.jpg", "350495.jpg", "562", "VIDEO_EVIDENCE_AVAILABLE", "NOT IDENTIFIED"):
        if required not in body:
            fail(f"{label} is missing the current reviewed owner visual-evidence state: " + required)
for required in ("VIS-LOGIN-001", "VIS-LOGIN-002", "VIS-PWA-003", "VIS-PWA-004", "VIS-REF-005", "VIS-RUNTIME-006"):
    if required not in device_register_text:
        fail("Phase 1 register is missing a reproducible owner-evidence regression case: " + required)
print("Local AGENTS.md, execution policy, active workflow permission checks and Article 76 two-path lab scope: PASS")
print("CONSTITUTION GOVERNANCE PASS")
print(f"Repository: {repo}")
print(f"Branch: {branch}")
print(f"Release: {IDENTIFIER}")
print(f"Articles: {len(articles)} (1..82); 82 unique articles numbered 1..82 at one heading level, merged Article 68, Article 79 section order, and Article 80 header principle verified")
print(f"Local Git Blob SHA: {blob_sha}")
print("Local constitution/README exact embedded parity and local governance policy checks: PASS")
print("README Arabic/English seals and execution instructions: PASS")
