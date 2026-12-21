#!/usr/bin/env python3
"""Fail-closed governance validation for the approved X-MOOD PLATFORM Constitution."""
from __future__ import annotations
import re, subprocess, sys
from pathlib import Path

REPO = "productionhome2022-hash/x-mood-platform"
CONSTITUTION = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md"
IDENTIFIER = "X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-02"
PRODUCTION_IDS = (
    "mawda-app-2026",
    "697303475139",
    "1:697303475139:android:0aad1a52d2276f273ed376",
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "1:697303475139:web:8869603bda6f1a3c3ed376",
    "com.mawdda.platform.app",
)

def fail(message: str) -> None:
    print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)

def read(path: str) -> str:
    p = Path(path)
    if not p.is_file():
        fail("Required file missing: " + path)
    return p.read_text(encoding="utf-8")

def headings(text: str, pattern: str) -> list[str]:
    return re.findall(pattern, text, re.M)

def self_test() -> None:
    sample = """# Test\n# الباب الأول\n## المادة 1: واحد\n## المادة 2: اثنان\n"""
    assert len(headings(sample, r"^# الباب .+$")) == 1
    assert [int(x) for x in re.findall(r"^## المادة (\d+):", sample, re.M)] == [1, 2]
    assert "معتمد ونافذ" in "هذا الدستور معتمد ونافذ"
    assert re.search(r"يتوقف العمل بالسياسة القائمة بكاملها", "إذا تعارض جزء من السياسة يتوقف العمل بالسياسة القائمة بكاملها")
    assert not re.search(r"\\b(?:TODO|TBD|INSERT HERE)\\b|(?<!-)PLACEHOLDER(?!-only)|\\.{4,}|\\[\\s*\\]", "placeholder-only category", re.I)
    assert re.search(r"\\b(?:TODO|TBD|INSERT HERE)\\b|(?<!-)PLACEHOLDER(?!-only)|\\.{4,}|\\[\\s*\\]", "TODO", re.I)
    print("Governance validator self-tests: PASS")

if "--self-test" in sys.argv:
    self_test()
    raise SystemExit(0)

constitution = read(CONSTITUTION)
readme = read("README.md")
agents = read("AGENTS.md")
execution = read("docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md")
deployment = read("docs/governance/DEPLOYMENT_APPROVAL_POLICY.md")
baseline = read("docs/governance/CURRENT_EXECUTIVE_BASELINE.md")
firebase_register = read("docs/FIREBASE_PROJECT_CONFIGURATION.md")
import json, os, urllib.request
android_config = json.loads(read("android/app/google-services.json"))
android_client = next((c for c in android_config.get("client", []) if c.get("client_info", {}).get("android_client_info", {}).get("package_name") == "com.mawdda.platform.app"), None)
ios_plist = read("ios/Runner/GoogleService-Info.plist")
flutter_options = read("lib/firebase_options.dart")
gradle = read("android/app/build.gradle.kts")
if subprocess.check_output(["git", "branch", "--show-current"], text=True).strip() != "main":
    fail("Must run on main")
if readme != constitution:
    fail("README is not byte-identical to the Constitution")
for item in ("# الدستور الأعلى المعتمد والنافذ لمنصة X-MOOD PLATFORM", IDENTIFIER, "معتمد ونافذ", "بيئة الإنتاج الفعلية ومعرّفاتها ومواردها الأصلية", "Asia/Damascus", "UTC", "Super Owner"):
    if item not in constitution:
        fail("Constitution missing required metadata or rule: " + item)
header = "\n".join(constitution.splitlines()[:25])
if re.search(r"^\*\*(?:الحالة|Status):.*(?:مسودة|مقترح|للمراجعة)", header, re.M | re.I) or "XMODE PLATFORM" in constitution:
    fail("Draft status or alternate current identity remains")
chapter_labels = re.findall(r"^# الباب (الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر):", constitution, re.M)
expected_chapters = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"]
if chapter_labels != expected_chapters:
    fail("Chapter labels are missing, duplicated or out of order")
articles = [int(x) for x in re.findall(r"^## المادة (\d+):", constitution, re.M)]
if len(articles) != 71 or not articles or articles != list(range(1, len(articles)+1)):
    fail("Article numbering is not continuous and unique")
if "68 bis" in constitution or "68 مكرر" in constitution:
    fail("Superseded article-number references remain")
if "XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL" in constitution:
    fail("Superseded constitutional identifier remains")
chapter_names = re.findall(r"^# الباب (?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر):\s*(.+)$", constitution, re.M)
if len(chapter_names) != len(set(chapter_names)):
    fail("Duplicate chapter title")
article_titles = re.findall(r"^## المادة \d+:\s*(.+)$", constitution, re.M)
if len(article_titles) != len(set(article_titles)):
    fail("Duplicate article title")
if re.search(r"\b(?:TODO|TBD|INSERT HERE)\b|(?<!-)PLACEHOLDER(?!-only)|\.{4,}|\[\s*\]", constitution):
    fail("Placeholder or visibly truncated text remains")
for required in ("docs/MAWADDA_CANONICAL_ADMIN_TERMINOLOGY.md", "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "يتوقف العمل بالسياسة القائمة بكاملها",
    "تتوقف السياسة القائمة بكاملها",
    "لا تعلن PASS دون دليل",
    "التفصيل الدستوري الكامل للهوية البصرية",
    "التفصيل التنفيذي والهندسي الكامل",
    "المبادئ التسعة عشر",
    "لا تعود السياسة إلى النفاذ إلا بعد مراجعتها",
    "تثبيت المنصة على جهازي",
    "Installer la plateforme sur mon appareil",
    "Install the platform on my device",
    "Instalar la plataforma en mi dispositivo",
    "Web/PWA وAndroid Native وiOS Native بالتوازي",
    "قرار المزود نفسه هو الحاكم",
    "لا يجوز للتطبيق أو المساعد أو طبقة وسيطة فرض عزل",
    "180 دقيقة",
    "45 ثانية",
    "90 ثانية",
    "72 ساعة",
    "1,500 BetaCoins",
    "GitHub Issue #102",
    "Storage Bucket ID غير مثبت",
    "الموجود حالياً يشير إلى mawda-platform-nonprod-2026",
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "المبادئ التسعة عشر",
    "Release Manifest",
    "CALL_SIGNAL_MAX_AGE_MS",
    "x_mood_platform_sfu_v1",
    "x_mood_platform_featured_ad_v1",
    "github-actions-deployer@mawda-app-2026.iam.gserviceaccount.com",
    "firebase-adminsdk-fbsvc@mawda-app-2026.iam.gserviceaccount.com",
    "69cb2c74e4f02e4b3addb134a5ad3a63",
):
    if required not in constitution:
        fail("Missing non-reducible constitutional rule: " + required)
for item in PRODUCTION_IDS:
    if item not in constitution:
        fail("Verified Production identifier missing: " + item)
if android_config.get("project_info", {}).get("project_id") != "mawda-app-2026" or android_config.get("project_info", {}).get("project_number") != "697303475139":
    fail("Android google-services.json does not target verified Production")
if android_client is None or android_client.get("client_info", {}).get("mobilesdk_app_id") != PRODUCTION_IDS[2]:
    fail("Android Firebase App ID/package mismatch")
if 'applicationId = "com.mawdda.platform.app"' not in gradle:
    fail("Android applicationId mismatch")
for item in (PRODUCTION_IDS[0], PRODUCTION_IDS[1], PRODUCTION_IDS[3], PRODUCTION_IDS[4]):
    if item not in flutter_options:
        fail("Flutter Production options mismatch: " + item)
if "mawda-platform-nonprod-2026" in ios_plist:
    for phrase in ("ios/Runner/GoogleService-Info.plist", "This file is not a valid Production iOS configuration.", "BLOCKED"):
        if phrase not in firebase_register:
            fail("iOS plist mismatch is not accurately disclosed in Firebase register")
    for phrase in ("GoogleService-Info.plist", "mawda-platform-nonprod-2026", "هذا عيب في ملف الإعداد المحلي"):
        if phrase not in constitution:
            fail("Constitution does not disclose the iOS Production configuration mismatch")
else:
    fail("Unexpected iOS plist state; re-verify against official Production registration")
for label, content in (
    ("AGENTS.md", agents),
    ("execution policy", execution),
    ("deployment policy", deployment),
    ("current executive baseline", baseline),
    ("Firebase identifier register", firebase_register),
):
    if IDENTIFIER not in content:
        fail(label + " is not aligned to the approved release")
    if CONSTITUTION not in content and label != "Firebase identifier register":
        fail(label + " does not reference the canonical Constitution path")
    if re.search(r"XMODE-SUPREME|Phase 1|Phase 2|Phase 3|مرحلة Android|مرحلة iOS|frozen pending", content, re.I):
        fail(label + " retains a superseded phase gate or identifier")
if "mawda-platform-nonprod-2026" not in firebase_register or "BLOCKED" not in firebase_register:
    fail("Firebase register must disclose the current iOS plist mismatch")
if "README is not byte-identical" not in Path(__file__).read_text(encoding="utf-8"):
    fail("Validator self-description missing")

# Verify immutable brand assets against the exact repository blobs.
asset_hashes = {
    "assets/Xmodule platform logo web.webp": "18d4df6c72c1f9a4c8fc6bf3ebdf74d3abffff33",
    "assets/Xmodule platform symbol web.webp": "9f92699df158556b8b7480d4839bccede735d867",
    "assets/landing_cinematic_hero.webp": "d6e1cbc99cc54cdcbc27ae6f6291d5d1c1640f15",
    "assets/file_000000006c9c8210a6de5d8d15df75c3.png": "0dde9d0b4ac663b7e31853804b0d3573333dff94",
    "assets/file_000000001550821080eca8fe229147e4.png": "2084da176c943d20dbbc20702b26e4bdb05cd552",
    "assets/file_00000000486c81f4ba958e2680be09f5.png": "f16871fc7598c290440b23cf26814bb396c4f870",
    "assets/file_00000000998c81f48f948d5803869d65.png": "a3a9af3f7a547a9511bcfc5fdbfbf79da1899119",
    "assets/file_00000000de4081f4bac59d87252204d4.png": "a74ab599766d7001571908ee209708d2148014e2",
}
for path, expected in asset_hashes.items():
    if not Path(path).is_file():
        fail("Required identity asset missing: " + path)
    actual = subprocess.check_output(["git", "hash-object", path], text=True).strip()
    if actual != expected:
        fail("Identity asset Git Blob SHA mismatch: " + path)
# The workflow token has read-only Issues permission. Verify only the bounded current-control block.
token = os.environ.get("GH_TOKEN")
if token:
    req = urllib.request.Request(
        "https://api.github.com/repos/" + REPO + "/issues/102",
        headers={"Accept": "application/vnd.github+json", "Authorization": "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28"},
    )
    with urllib.request.urlopen(req, timeout=20) as response:
        issue_body = json.loads(response.read().decode("utf-8")).get("body", "")
    control = issue_body.split("## HISTORICAL EXECUTION RECORD — NON-OPERATIVE", 1)[0]
    for phrase in (IDENTIFIER, "APPROVED AND OPERATIVE", "Production environment", "main only", "iOS GoogleService-Info.plist", "Storage Bucket ID is not verified"):
        if phrase not in control:
            fail("Issue #102 current-control block is not aligned: " + phrase)

print("CONSTITUTION GOVERNANCE PASS")
print("Repository: " + REPO)
print("Branch: main")
print("Release: " + IDENTIFIER)
print(f"Chapters: {len(chapter_labels)}; Articles: {len(articles)} unique and continuous")
print("README byte-for-byte parity: PASS")
print("Official identity, Production identifiers, provider authority, parallel application tracks, governance and non-abridgment: PASS")
