#!/usr/bin/env python3
"""Fail-closed governance validation for the approved X-MOOD PLATFORM Constitution."""
from __future__ import annotations

import json
import os
import plistlib
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

REPO = "productionhome2022-hash/x-mood-platform"
CONSTITUTION = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md"
PRODUCTION_IDS = (
    "mawda-app-2026",
    "697303475139",
    "1:697303475139:android:0aad1a52d2276f273ed376",
    "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
    "1:697303475139:web:8869603bda6f1a3c3ed376",
    "com.mawdda.platform.app",
)
ORDINALS = {"الأول": 1, "الثاني": 2, "الثالث": 3, "الرابع": 4, "الخامس": 5, "السادس": 6, "السابع": 7, "الثامن": 8, "التاسع": 9, "العاشر": 10, "الحادي عشر": 11, "الثاني عشر": 12, "الثالث عشر": 13, "الرابع عشر": 14, "الخامس عشر": 15, "السادس عشر": 16, "السابع عشر": 17, "الثامن عشر": 18, "التاسع عشر": 19, "العشرون": 20, "الحادي والعشرون": 21, "الثاني والعشرون": 22, "الثالث والعشرون": 23, "الرابع والعشرون": 24, "الخامس والعشرون": 25, "السادس والعشرون": 26, "السابع والعشرون": 27, "الثامن والعشرون": 28, "التاسع والعشرون": 29, "الثلاثون": 30}
ASSET_HASHES = {
    "assets/Xmodule platform logo web.webp": "18d4df6c72c1f9a4c8fc6bf3ebdf74d3abffff33",
    "assets/Xmodule platform symbol web.webp": "9f92699df158556b8b7480d4839bccede735d867",
    "assets/landing_cinematic_hero.webp": "d6e1cbc99cc54cdcbc27ae6f6291d5d1c1640f15",
    "assets/file_000000006c9c8210a6de5d8d15df75c3.png": "0dde9d0b4ac663b7e31853804b0d3573333dff94",
    "assets/file_000000001550821080eca8fe229147e4.png": "2084da176c943d20dbbc20702b26e4bdb05cd552",
    "assets/file_00000000486c81f4ba958e2680be09f5.png": "f16871fc7598c290440b23cf26814bb396c4f870",
    "assets/file_00000000998c81f48f948d5803869d65.png": "a3a9af3f7a547a9511bcfc5fdbfbf79da1899119",
    "assets/file_00000000de4081f4bac59d87252204d4.png": "a74ab599766d7001571908ee209708d2148014e2",
}

FORBIDDEN_ACTIVE_ASSETS = (
    "web/mawdda-app-icon.svg",
    "web/icons/mawdda-192.svg",
    "web/icons/mawdda-512.svg",
)

def fail(message: str) -> None:
    print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr)
    raise SystemExit(1)


def release_identifier(text: str) -> str:
    """Read the operative release identifier from the live Constitution header."""
    header = "\n".join(text.splitlines()[:30])
    matches = re.findall(r"^\*\*معرّف الإصدار المعتمد:\*\*\s*([A-Z0-9-]+)\s*$", header, re.M)
    if len(matches) != 1:
        fail("Exactly one approved release identifier must be discoverable in the constitutional header.")
    return matches[0]

def read(path: str) -> str:
    p = Path(path)
    if not p.is_file():
        fail("Required file missing: " + path)
    return p.read_text(encoding="utf-8")

def operative_text(text: str) -> str:
    """Exclude verbatim preserved source clauses from current-rule checks only."""
    return re.sub(
        r"<!-- RETAINED_LEGACY_ARTICLE_START -->.*?<!-- RETAINED_LEGACY_ARTICLE_END -->",
        "",
        text,
        flags=re.S,
    )



def approval_seal_errors(text: str) -> list[str]:
    """Require one matching UTC/Damascus seal in the header and exactly one operative article, regardless of its current number."""
    errors: list[str] = []
    stamp_pattern = (
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\)\s*=\s*"
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*"
        r"\(Asia/Damascus\)"
    )
    header = "\n".join(text.splitlines()[:30])
    header_stamp = re.search(stamp_pattern, header)
    if not header_stamp:
        return ["Paired UTC and Damascus approval seal is missing from the header."]
    utc_time = datetime.fromisoformat(header_stamp.group(1).replace("Z", "+00:00"))
    damascus_time = datetime.fromisoformat(header_stamp.group(2))
    if utc_time.astimezone(ZoneInfo("Asia/Damascus")) != damascus_time.astimezone(ZoneInfo("Asia/Damascus")):
        errors.append("Header UTC and Damascus timestamps do not identify the same instant.")

    operative = operative_text(text)
    headings = list(re.finditer(r"^## المادة (\d+):.*$", operative, re.M))
    matching_articles = []
    article_stamp_pattern = (
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\).*?"
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*"
        r"\(Asia/Damascus\)"
    )
    for index, heading in enumerate(headings):
        section_end = headings[index + 1].start() if index + 1 < len(headings) else len(operative)
        section = operative[heading.start():section_end]
        stamps = re.findall(article_stamp_pattern, section, re.S)
        if stamps:
            matching_articles.append((heading.group(1), stamps))
    if len(matching_articles) != 1:
        errors.append("Exactly one operative article must contain the approval UTC/Damascus seal; article numbering is discovered dynamically.")
    elif len(matching_articles[0][1]) != 1:
        errors.append("The operative approval article must contain exactly one UTC/Damascus timestamp pair.")
    elif matching_articles[0][1][0] != header_stamp.groups():
        errors.append("Operative approval article timestamp does not exactly match the constitutional header seal.")
    return errors

def structural_errors(text: str) -> list[str]:
    errors: list[str] = []
    operative = operative_text(text)
    header = "\n".join(text.splitlines()[:30])
    chapter_labels = re.findall(r"^# الباب (.+?):", operative, re.M)
    chapter_numbers = [ORDINALS.get(label, int(label.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))) if label.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")).isdecimal() else 0) for label in chapter_labels]
    if not chapter_numbers or chapter_numbers != list(range(1, len(chapter_numbers) + 1)):
        errors.append("Chapter numbering is missing, duplicated, or out of sequence; no fixed chapter count is imposed.")
    article_numbers = [int(x) for x in re.findall(r"^## المادة (\d+):", operative, re.M)]
    if not article_numbers or article_numbers != list(range(1, len(article_numbers) + 1)):
        errors.append("Article numbering is missing, duplicated, or non-sequential.")
    chapter_titles = re.findall(r"^# الباب .+?:\s*(.+)$", operative, re.M)
    if len(chapter_titles) != len(set(chapter_titles)):
        errors.append("Duplicate chapter title.")
    article_titles = re.findall(r"^## المادة \d+:\s*(.+)$", operative, re.M)
    if len(article_titles) != len(set(article_titles)):
        errors.append("Duplicate article title.")
    valid_articles = set(article_numbers)
    for reference in re.findall(r"المادة\s+(\d+)", operative):
        if int(reference) not in valid_articles:
            errors.append("Broken internal article reference: " + reference)
            break
    if re.search(r"^\*\*(?:الحالة|Status):.*(?:مسودة|مقترح|للمراجعة)", header, re.M | re.I):
        errors.append("Draft or review-only status remains in the constitutional seal.")
    if "XMODE PLATFORM" in operative or "XMOOD PLATFORM" in operative or "XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL" in operative or "APPROVED-01" in header:
        errors.append("Superseded platform identity or release identifier remains.")
    for forbidden in ("XMOOD_SEALED_PUSH_REPORT_START", "نهاية الدستور الأعلى المعتمد والنافذ", "معروض على Super Owner للمراجعة والاعتماد", "docs/LEGAL_CONTRACT_ACCESS_AND_LIFECYCLE_GOVERNANCE_2026.md", "docs/legal-governance/MAWDDA_CONTRACTS_PACKAGE_APPROVAL_REGISTER_2026.md", "docs/company-identity/PRODUCTION_HOME_COMPANY_IDENTITY_AND_CONTRACTS_2026.md", "X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md"):
        if forbidden in operative:
            errors.append("Historical or non-operative constitutional residue remains: " + forbidden)
    for forbidden in ("Web/PWA وAndroid Native وiOS Native بالتوازي", "لا يجوز تجميد التطوير أو الإصلاح أو البناء أو الاختبار لأي مسار", "يستمر تطوير iOS Native وإصلاحه وبناؤه واختباره بالتوازي"):
        if forbidden in operative:
            errors.append("Superseded native phase gate remains: " + forbidden)
    if re.search(r"\b(?:TODO|TBD|INSERT HERE)\b|(?<!-)PLACEHOLDER(?!-only)|\ufffd|\x00|^\s*(?:\.\.\.|…)\s*$|\[\s*\]", operative, re.M | re.I):
        errors.append("Placeholder, encoding corruption, or incomplete marker remains.")
    errors.extend(approval_seal_errors(text))
    return errors

def self_test() -> None:
    sample = """# الدستور الأعلى المعتمد والنافذ لمنصة X-MOOD PLATFORM
**الحالة:** معتمد ونافذ
**معرّف الإصدار المعتمد:** X-MOOD-PLATFORM-SUPREME-CONSTITUTION-TEST-FIXTURE
**لحظة اعتماد النسخة وختم نفاذها وتوثيقها في GitHub:** 2026-12-21T00:34:12Z (UTC) = 2026-12-21T03:34:12+03:00 (Asia/Damascus).
# الباب الأول: السيادة
# الباب الثاني: الهوية
## المادة 1: الحكم الأول
إصلاح المنصة وواجهاتها وموقع الويب وPWA أولاً.
تُستأنف أعمال Android Native وiOS Native بعد اعتماد قبول الواجهة المتجاوبة.
XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED
لا يبدأ تعديل ملفات Android Native أو iOS Native قبل اجتياز بوابة قبول Web/PWA.
## المادة 2: الحكم الثاني
وتحال المسألة إلى المادة 2.
توقيت اعتماد هذا الإصدار وختم نفاذه هو 2026-12-21T00:34:12Z (UTC) = 2026-12-21T03:34:12+03:00 (Asia/Damascus).
"""
    assert not structural_errors(sample), structural_errors(sample)
    invalid = (
        sample.replace("## المادة 2:", "## المادة 1:"),
        sample + "\nإحالة غير صحيحة إلى المادة 99.",
        sample.replace("03:34:12+03:00", "04:34:12+03:00"),
        sample.replace("معتمد ونافذ", "مسودة للمراجعة"),
        sample.replace("X-MOOD PLATFORM", "XMODE PLATFORM"),
        sample + "\nTODO",
        sample.replace("XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED", ""),
    )
    for index, candidate in enumerate(invalid, 1):
        errors = structural_errors(candidate)
        if index == 7 and "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED" not in operative_text(candidate):
            errors.append("Missing responsive UI acceptance gate.")
        assert errors, f"Invalid fixture {index} was accepted."
    assert "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED" in sample
    assert "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED" not in invalid[-1]
    seal_fixture = """# Seal test
**لحظة اعتماد النسخة وختم نفاذها وتوثيقها في GitHub:** 2026-12-21T01:42:50Z (UTC) = 2026-12-21T04:42:50+03:00 (Asia/Damascus).
## المادة 2: الاعتماد والنفاذ
توقيت اعتماد هذا الإصدار وختم نفاذه هو 2026-12-21T01:42:50Z (UTC) = 2026-12-21T04:42:50+03:00 (Asia/Damascus).
"""
    assert not approval_seal_errors(seal_fixture), approval_seal_errors(seal_fixture)
    mismatched_seal = seal_fixture.replace(
        "توقيت اعتماد هذا الإصدار وختم نفاذه هو 2026-12-21T01:42:50Z (UTC) = 2026-12-21T04:42:50+03:00",
        "توقيت اعتماد هذا الإصدار وختم نفاذه هو 2026-12-21T01:00:46Z (UTC) = 2026-12-21T04:00:46+03:00",
    )
    assert approval_seal_errors(mismatched_seal), "Header/operative-article timestamp mismatch was accepted."
    moved_seal = seal_fixture.replace("## المادة 2:", "## المادة 1:")
    assert not approval_seal_errors(moved_seal), "Approval seal failed after its article was renumbered."
    expanded = sample + "\n## المادة 3: حكم مضاف\nإضافة دستورية صحيحة.\n"
    assert not structural_errors(expanded), "A validly added sequential article was rejected."
    removed_middle = expanded.replace("## المادة 2: الحكم الثاني\n", "")
    assert structural_errors(removed_middle), "A removed article that leaves a numbering gap was accepted."
    print("Governance validator self-tests: PASS (structure, fail-closed cases and header/dynamically located approval-article seal parity)")

def production_metadata_blockers(android_config: dict, ios_plist: str | bytes,
                                 flutter_options: str, firebase_register: str) -> list[str]:
    """Validate committed identifiers and configuration state, not native readiness or live credentials."""
    project_id, sender, android_id, ios_id, web_id, package = PRODUCTION_IDS

    def check(condition: bool, message: str) -> None:
        if not condition:
            raise ValueError(message)

    def injection_marker(value: object, platform: str) -> bool:
        # Committed native configurations intentionally contain only markers.
        return isinstance(value, str) and bool(re.fullmatch(
            r"(?:PRODUCTION_" + platform + r"_API_KEY_INJECTED_FROM_SECRET_STORE(?:_AT_BUILD(?:_TIME)?)?|"
            r"\[PRODUCTION_" + platform + r"_API_KEY_INJECTED_FROM_SECRET_STORE(?:_AT_BUILD(?:_TIME)?)?\])", value
        ))

    check(isinstance(android_config, dict), "Android Firebase configuration is not an object")
    project = android_config.get("project_info", {})
    check(isinstance(project, dict) and project.get("project_id") == project_id
          and str(project.get("project_number")) == sender, "Android production project/sender mismatch")
    clients = android_config.get("client", [])
    check(isinstance(clients, list) and len(clients) == 1 and isinstance(clients[0], dict),
          "Android production configuration must contain exactly one registered client")
    client = clients[0]
    client_info = client.get("client_info", {})
    android_info = client_info.get("android_client_info", {})
    check(client_info.get("mobilesdk_app_id") == android_id and android_info.get("package_name") == package,
          "Android production app/package mismatch")
    keys = client.get("api_key", [])
    check(isinstance(keys, list) and len(keys) == 1 and isinstance(keys[0], dict)
          and injection_marker(keys[0].get("current_key"), "ANDROID"),
          "Android committed API-key injection marker missing or unapproved credential material present")

    try:
        ios = plistlib.loads(ios_plist.encode("utf-8") if isinstance(ios_plist, str) else ios_plist)
    except (ValueError, plistlib.InvalidFileException, TypeError):
        raise ValueError("Invalid iOS Firebase plist") from None
    check(isinstance(ios, dict) and ios.get("PROJECT_ID") == project_id
          and str(ios.get("GCM_SENDER_ID")) == sender and ios.get("GOOGLE_APP_ID") == ios_id
          and ios.get("BUNDLE_ID") == package, "iOS production project/sender/app/bundle mismatch")
    check(injection_marker(ios.get("API_KEY"), "IOS"),
          "iOS committed API-key injection marker missing or unapproved credential material present")

    expected = {
        "web": {"appId": web_id, "projectId": project_id, "messagingSenderId": sender,
                "authDomain": project_id + ".firebaseapp.com"},
        "android": {"appId": android_id, "projectId": project_id, "messagingSenderId": sender},
        "ios": {"appId": ios_id, "projectId": project_id, "messagingSenderId": sender, "iosBundleId": package},
    }
    for platform, values in expected.items():
        blocks = re.findall(r"\bstatic\s+const\s+FirebaseOptions\s+" + platform
                            + r"\s*=\s*FirebaseOptions\(([\s\S]*?)\n\s*\);", flutter_options)
        check(len(blocks) == 1, "Missing or duplicate Flutter production options block: " + platform)
        block = blocks[0]
        for field, value in values.items():
            actual = re.findall(r"\b" + re.escape(field) + r"\s*:\s*'([^']*)'\s*,", block)
            check(actual == [value], "Flutter production identifier mismatch: " + platform + "." + field)
        if platform != "web":
            check(not re.search(r"\bauthDomain\s*:", block), "Unexpected Web Auth domain on " + platform)
        if platform != "ios":
            check(not re.search(r"\biosBundleId\s*:", block), "Unexpected iOS bundle ID on " + platform)
        check(len(re.findall(r"\bapiKey\s*:", block)) == 1 and bool(re.search(
            r"\bapiKey\s*:\s*const\s+String\.fromEnvironment\(\s*'x_mood_FIREBASE_API_KEY'\s*,"
            r"\s*defaultValue\s*:\s*''\s*\)\s*,", block)),
            "Flutter build-time API-key injection is missing or differs: " + platform)

    # Require the current, non-historical section to disclose each status independently.
    current = firebase_register.split("## Historical record", 1)[0]
    check(all(value in current for value in PRODUCTION_IDS),
          "Current Firebase identifier register differs from verified Production IDs")
    status_rows = {
        "Android configuration": "MATCHED; FROZEN; API_KEY_INJECTION_MARKER",
        "iOS configuration": "MATCHED; FROZEN; API_KEY_INJECTION_MARKER",
        "Flutter Web/Android/iOS API keys": "BUILD_TIME_INJECTION; VALUES_NOT_VERIFIED",
        "Production Storage Bucket": "BLOCKED; ID_NOT_VERIFIED",
        "Production Realtime Database": "BLOCKED; TARGET_NOT_VERIFIED",
    }
    for category, status in status_rows.items():
        found = re.findall(r"^\|\s*" + re.escape(category) + r"\s*\|\s*([^|\n]+?)\s*\|$", current, re.M)
        check(found == [status], "Current Firebase register status missing or inconsistent: " + category)
    check("mawda-platform-nonprod-2026" not in current,
          "Current Firebase register contains a historical non-production identity")
    return [
        "Android Production identifiers matched; native frozen; committed API-key marker, not verified build credentials.",
        "iOS Production identifiers matched; native frozen; committed API-key marker, not verified build credentials.",
        "Flutter Production options matched; platform-specific API keys injected at build time; values not verified.",
        "Production Storage Bucket ID is not verified.",
        "Production Realtime Database target is not verified.",
    ]


def production_metadata_self_test() -> None:
    """Pure local fixtures: no provider accesses, secrets, builds or native phase changes."""
    project, sender, android_id, ios_id, web_id, package = PRODUCTION_IDS
    android = {
        "project_info": {"project_id": project, "project_number": sender},
        "client": [{"client_info": {"mobilesdk_app_id": android_id,
                                    "android_client_info": {"package_name": package}},
                    "api_key": [{"current_key": "[PRODUCTION_ANDROID_API_KEY_INJECTED_FROM_SECRET_STORE_AT_BUILD]"}]}],
    }
    ios = {"PROJECT_ID": project, "GCM_SENDER_ID": sender, "GOOGLE_APP_ID": ios_id, "BUNDLE_ID": package,
           "API_KEY": "PRODUCTION_IOS_API_KEY_INJECTED_FROM_SECRET_STORE_AT_BUILD"}
    options = "\n".join(
        "static const FirebaseOptions " + platform + " = FirebaseOptions(\n"
        "    apiKey: const String.fromEnvironment('x_mood_FIREBASE_API_KEY', defaultValue: ''),\n"
        + "\n".join("    " + field + ": '" + value + "'," for field, value in {
            "projectId": project, "messagingSenderId": sender, "appId": app,
            **extra
        }.items()) + "\n);"
        for platform, app, extra in [
            ("web", web_id, {"authDomain": project + ".firebaseapp.com"}),
            ("android", android_id, {}), ("ios", ios_id, {"iosBundleId": package})
        ]
    )
    register = "\n".join(PRODUCTION_IDS) + "\n" + "\n".join([
        "| Android configuration | MATCHED; FROZEN; API_KEY_INJECTION_MARKER |",
        "| iOS configuration | MATCHED; FROZEN; API_KEY_INJECTION_MARKER |",
        "| Flutter Web/Android/iOS API keys | BUILD_TIME_INJECTION; VALUES_NOT_VERIFIED |",
        "| Production Storage Bucket | BLOCKED; ID_NOT_VERIFIED |",
        "| Production Realtime Database | BLOCKED; TARGET_NOT_VERIFIED |",
        "## Historical record — NON-OPERATIVE", "mawda-platform-nonprod-2026"
    ])
    assert len(production_metadata_blockers(android, plistlib.dumps(ios), options, register)) == 5

    def rejects(cfg=android, plist=ios, dart=options, reg=register):
        try:
            production_metadata_blockers(cfg, plistlib.dumps(plist), dart, reg)
        except ValueError:
            return
        raise AssertionError("Production metadata negative fixture was incorrectly accepted")

    rejects(plist={**ios, "PROJECT_ID": "wrong-project"})
    rejects(plist={**ios, "GOOGLE_APP_ID": web_id})
    rejects(plist={**ios, "BUNDLE_ID": "wrong.bundle"})
    rejects(plist={**ios, "GCM_SENDER_ID": "0"})
    rejects(plist={**ios, "API_KEY": "PRODUCTION_ANDROID_API_KEY_INJECTED_FROM_SECRET_STORE_AT_BUILD"})
    rejects(plist={**ios, "API_KEY": "not-an-injection-marker"})
    rejects(cfg={**android, "client": android["client"] * 2})
    rejects(dart=options.replace(android_id, web_id, 1))
    rejects(dart=options.replace("x_mood_FIREBASE_API_KEY", "wrong_key_reference", 1))
    rejects(dart=options + "\n" + options)
    rejects(reg=register.replace("FROZEN;", "OPEN;", 1))
    rejects(reg=register.replace("API_KEY_INJECTION_MARKER", "KEY_VERIFIED", 1))
    rejects(reg="mawda-platform-nonprod-2026\n" + register)
    rejects(reg=register.replace("ID_NOT_VERIFIED", "ID_VERIFIED"))
    print("Production metadata self-tests: PASS (exact identifiers, marker-only native freeze, register status, historical isolation)")


def validate_local() -> dict:
    if subprocess.check_output(["git", "branch", "--show-current"], text=True).strip() != "main":
        fail("Must run on main")
    constitution = read(CONSTITUTION)
    identifier = release_identifier(constitution)
    readme = read("README.md")
    agents = read("AGENTS.md")
    execution = read("docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md")
    deployment = read("docs/governance/DEPLOYMENT_APPROVAL_POLICY.md")
    baseline = read("docs/governance/CURRENT_EXECUTIVE_BASELINE.md")
    governance_readme = read("docs/governance/README.md")
    firebase_register = read("docs/FIREBASE_PROJECT_CONFIGURATION.md")
    product_record = read("docs/MAWADDA_PRODUCT_CONSTITUTION.md")
    lock = read("docs/governance/SUPER_OWNER_LOCK.md")
    android_config = json.loads(read("android/app/google-services.json"))
    ios_plist = read("ios/Runner/GoogleService-Info.plist")
    flutter_options = read("lib/firebase_options.dart")
    gradle = read("android/app/build.gradle.kts")

    if readme != constitution:
        fail("README is not byte-identical to the Constitution")
    issues = structural_errors(constitution)
    if issues:
        fail("; ".join(issues))

    required = (
        "# الدستور الأعلى المعتمد والنافذ لمنصة X-MOOD PLATFORM",
        identifier, "معتمد ونافذ", "بيئة الإنتاج الفعلية ومعرّفاتها ومواردها الأصلية",
        "Asia/Damascus", "UTC", "Super Owner",
        "docs/MAWADDA_CANONICAL_ADMIN_TERMINOLOGY.md",
        "يتوقف العمل بالسياسة القائمة بكاملها", "تتوقف السياسة القائمة بكاملها",
        "لا تعلن PASS دون دليل", "التفصيل الدستوري الكامل للهوية البصرية",
        "التفصيل التنفيذي والهندسي الكامل", "المبادئ التسعة عشر",
        "لا تعود السياسة إلى النفاذ إلا بعد مراجعتها", "تثبيت المنصة على جهازي",
        "Installer la plateforme sur mon appareil", "Install the platform on my device",
        "Instalar la plataforma en mi dispositivo", "إصلاح المنصة وواجهاتها وموقع الويب وPWA أولاً",
        "تُستأنف أعمال Android Native وiOS Native بعد اعتماد قبول الواجهة المتجاوبة",
        "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED",
        "لا يبدأ تعديل ملفات Android Native أو iOS Native قبل اجتياز بوابة قبول Web/PWA",
        "قرار المزود نفسه هو الحاكم", "لا يجوز للتطبيق أو المساعد أو طبقة وسيطة فرض عزل",
        "180 دقيقة", "45 ثانية", "90 ثانية", "72 ساعة", "1,500 BetaCoins",
        "GitHub Issue #102", "Storage Bucket ID غير مثبت",
        "الموجود حالياً يشير إلى mawda-platform-nonprod-2026",
        "Release Manifest", "CALL_SIGNAL_MAX_AGE_MS", "x_mood_platform_sfu_v1",
        "x_mood_platform_featured_ad_v1",
        "github-actions-deployer@mawda-app-2026.iam.gserviceaccount.com",
        "firebase-adminsdk-fbsvc@mawda-app-2026.iam.gserviceaccount.com",
        "69cb2c74e4f02e4b3addb134a5ad3a63",
        "الحظر النهائي للهوية السابقة وإزالة آثارها ومنع عودتها",
        "الحصرية المطلقة للهوية الحالية وحظر الهوية السابقة",
        "حظر التطبيقات والواجهات والشاشات والأصول السابقة",
        "الجرد الشامل والحذف والإزالة والاستبدال الإلزامي",
        "الاستثناءات التاريخية والقانونية والمعرفات التقنية المحمية",
        "منع العودة والاختبارات الحوكمية الإلزامية",
        "قبول الهوية والشاشات وإغلاق ملف الهوية السابقة",
        "يُحظر حظراً صريحاً ونهائياً",
        "حذف كل شعار أو رمز أو صورة أو أصل أو ملف أو نص أو مكوّن سابق",
        "HISTORICAL — NON-OPERATIVE — DO NOT USE FOR IMPLEMENTATION",
        "fail-closed",
        "Chrome وSafari وOpera",
    )
    for item in required:
        if item not in constitution:
            fail("Missing non-reducible constitutional rule: " + item)
    for item in PRODUCTION_IDS:
        if item not in constitution:
            fail("Verified Production identifier missing: " + item)

    chapters = re.findall(r"^# الباب (.+?):", operative_text(constitution), re.M)
    articles = re.findall(r"^## المادة (\d+):", operative_text(constitution), re.M)
    if "68 bis" in operative_text(constitution) or "68 مكرر" in operative_text(constitution):
        fail("Superseded article-number references remain")

    if identifier not in governance_readme or "../MAWADDA_CANONICAL_ADMIN_TERMINOLOGY.md" not in governance_readme:
        fail("Governance README is not aligned or lacks the subordinate canonical terminology link")
    header_stamp = re.search(
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\)\s*=\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*\(Asia/Damascus\)",
        "\n".join(constitution.splitlines()[:30]),
    )
    if not header_stamp:
        fail("Constitution header seal cannot be parsed for subordinate synchronization.")
    tick = chr(96)
    seal_line = f"**ختم الاعتماد والنفاذ الموحد:** {tick}{header_stamp.group(1)}{tick} (UTC) = {tick}{header_stamp.group(2)}{tick} (Asia/Damascus)."
    structure_line = f"**بنية الإصدار الحالية:** {len(chapters)} باباً و{len(articles)} مادة مرقمة بالتسلسل."
    if seal_line not in governance_readme or structure_line not in governance_readme:
        fail("Governance README seal timestamp or chapter/article counts are stale.")
    if "تتطور وتُصلح وتُبنى وتُختبر بالتوازي" in governance_readme or "عشرة أبواب" in governance_readme or "واحد وسبعين مادة" in governance_readme:
        fail("Governance README retains superseded phase policy or article counts.")
    if re.search(r"82\s*(?:articles|مادة)|13\s*(?:chapters|باب)|XMOOD-SUPREME|المختبر مجمداً|تجميد Android|تجميد iOS", governance_readme, re.I):
        fail("Governance README retains superseded article counts, identity, or phase gates")
    if "official website" not in baseline or "getInstalledRelatedApps" not in baseline:
        fail("Current executive baseline omits the official website and PWA install-state contract")

    for label, content in (
        ("AGENTS.md", agents),
        ("execution policy", execution),
        ("deployment policy", deployment),
        ("current executive baseline", baseline),
        ("SUPER_OWNER_LOCK.md", lock),
        ("Firebase identifier register", firebase_register),
    ):
        if identifier not in content:
            fail(label + " is not aligned to the approved release")
        if CONSTITUTION not in content and label not in ("Firebase identifier register",):
            fail(label + " does not reference the canonical Constitution path")
        if re.search(r"XMODE-SUPREME|Phase 1|Phase 2|Phase 3|مرحلة Android|مرحلة iOS|frozen pending", content, re.I):
            fail(label + " retains a superseded phase gate or identifier")
    product_header = "\\n".join(product_record.splitlines()[:8])
    if identifier not in product_header or "HISTORICAL PRODUCT RECORD" not in product_header or CONSTITUTION not in product_header:
        fail("Product record is not clearly marked historical, subordinate and non-operative under the approved Constitution")
    try:
        configuration_blockers = production_metadata_blockers(android_config, ios_plist, flutter_options, firebase_register)
    except ValueError as error:
        fail(str(error))
    if 'applicationId = "com.mawdda.platform.app"' not in gradle or "minSdk = 23" not in gradle:
        fail("Android applicationId or minSdk mismatch")

    for path in FORBIDDEN_ACTIVE_ASSETS:
        if Path(path).exists():
            fail("Former-identity public asset has reappeared: " + path)

    for path, expected in ASSET_HASHES.items():
        if not Path(path).is_file():
            fail("Required identity asset missing: " + path)
        actual = subprocess.check_output(["git", "hash-object", path], text=True).strip()
        if actual != expected:
            fail("Identity asset Git Blob SHA mismatch: " + path)

    blob_sha = subprocess.check_output(["git", "hash-object", CONSTITUTION], text=True).strip()
    return {
        "identifier": identifier,
        "operative_blob_sha": blob_sha,
        "chapters": len(chapters),
        "articles": len(articles),
        "configuration_blockers": configuration_blockers,
        "required_issue_phrases": (
            identifier, "APPROVED AND OPERATIVE", "Production environment",
            "main only", "iOS GoogleService-Info.plist", "Storage Bucket ID is not verified",
            f"**Approval/seal timestamp:** {header_stamp.group(1)} (UTC) = {header_stamp.group(2)} (Asia/Damascus).",
            f"**Constitution/README Git Blob SHA:** {blob_sha} (identical).",
            f"**Constitution structure:** {len(chapters)} chapters and {len(articles)} consecutively numbered current articles;",
        ),
    }


FULL_SHA = r"[0-9a-f]{40}"
HISTORICAL_MARKER = "## HISTORICAL EXECUTION RECORD — NON-OPERATIVE"
CURRENT_SHA_LINE = re.compile(r"(?m)^\*\*Current main Commit SHA:\*\* (" + FULL_SHA + r")(?=\r?$)")
API_BASE = "https://api.github.com/repos/" + REPO
# Temporary owner-approved authorization for the CURRENT operative Constitution only.
# It must be reconsidered after adoption; draft revisions do not authorize this writer.
AUTHORIZED_ISSUE_SYNC_RELEASE = "X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05"
AUTHORIZED_ISSUE_SYNC_BLOB = "c7798f35563847977526ac223e0fb0c27b5f5a6b"


def temporary_issue_sync_authorized(facts: dict) -> bool:
    return (
        facts.get("identifier") == AUTHORIZED_ISSUE_SYNC_RELEASE
        and facts.get("operative_blob_sha") == AUTHORIZED_ISSUE_SYNC_BLOB
        and facts.get("authority_scope_verified") is True
    )


def resolve_authoritative_scope(run_sha: str, facts: dict) -> dict:
    # The committed AGENTS authority pointer is the operative source, not a retained old file.
    from refresh_constitutional_version import resolve_operative
    try:
        record = resolve_operative(run_sha)
    except (ValueError, subprocess.CalledProcessError) as exc:
        fail("Cannot establish current operative authority; temporary writer blocked: " + str(exc))
    return {
        **facts,
        "authority_scope_verified": (
            record.get("status") == "approved-operative-pointer"
            and record.get("main_sha") == run_sha
            and record.get("path") == CONSTITUTION
            and record.get("version") == facts.get("identifier")
            and record.get("blob_sha") == facts.get("operative_blob_sha")
        ),
    }


def require_temporary_issue_sync_authorization(facts: dict) -> None:
    if not temporary_issue_sync_authorized(facts):
        fail("Issue #102 temporary synchronization authorization has expired or operative identity/blob changed; realign and obtain Super Owner approval.")


def emit_preflight_authorization(facts: dict) -> None:
    authorized = temporary_issue_sync_authorized(facts)
    value = "true" if authorized else "false"
    output = os.environ.get("GITHUB_OUTPUT")
    if output:
        with Path(output).open("a", encoding="utf-8") as stream:
            stream.write("issue_sync_authorized=" + value + "\n")
    print("Temporary Issue #102 synchronization authorization: " + value)


def issue_control(body: str, expected: tuple[str, ...]) -> tuple[str, str, re.Match]:
    if not isinstance(body, str) or body.count(HISTORICAL_MARKER) != 1:
        raise ValueError("Issue #102 historical separator is missing or ambiguous")
    control, history = body.split(HISTORICAL_MARKER, 1)
    if not control.startswith("## CURRENT OPERATIVE CONSTITUTIONAL CONTROL"):
        raise ValueError("Issue #102 current-control heading is missing")
    for phrase in expected:
        if phrase not in control:
            raise ValueError("Issue #102 current-control block is not aligned: " + phrase)
    lines = list(CURRENT_SHA_LINE.finditer(control))
    if len(lines) != 1 or len(re.findall(r"(?m)^\*\*Current main Commit SHA:\*\*", control)) != 1:
        raise ValueError("Issue #102 exact current SHA field is missing, malformed or ambiguous")
    return control, history, lines[0]


def prepare_control_patch(body: str, sha: str, expected: tuple[str, ...]) -> str:
    if not re.fullmatch(FULL_SHA, sha):
        raise ValueError("Invalid exact commit SHA")
    control, history, line = issue_control(body, expected)
    start, stop = line.span(1)
    return control[:start] + sha + control[stop:] + HISTORICAL_MARKER + history


def sync_exact_issue(sha, get_main, get_body, patch_body, expected):
    if not re.fullmatch(FULL_SHA, sha):
        raise ValueError("Invalid exact commit SHA")
    if get_main() != sha:
        raise RuntimeError("SUPERSEDED before Issue #102 synchronization; no write")
    original = get_body()
    desired = prepare_control_patch(original, sha, expected)
    if get_main() != sha:
        raise RuntimeError("SUPERSEDED before Issue #102 synchronization; no write")
    if get_body() != original:
        raise RuntimeError("Issue #102 changed during read; refusing overwrite")
    if get_main() != sha:
        raise RuntimeError("SUPERSEDED before Issue #102 synchronization; no write")
    if desired == original:
        return "ALREADY_ALIGNED"
    patch_body(desired)
    if get_body() != desired:
        raise RuntimeError("Issue #102 readback does not exactly match the requested change")
    if get_main() != sha:
        raise RuntimeError("main advanced during Issue #102 synchronization; no release authorization")
    return "SYNC_VERIFIED"


def verify_exact_issue(sha, get_main, get_body, expected):
    if get_main() != sha:
        raise RuntimeError("SUPERSEDED before final governance validation; no governance PASS")
    body = get_body()
    _, _, field = issue_control(body, expected)
    if field.group(1) != sha:
        raise RuntimeError("Issue #102 current control SHA is not synchronized")
    if get_main() != sha or get_body() != body or get_main() != sha:
        raise RuntimeError("Issue #102 or main changed during final governance validation; no governance PASS")


def github_json(url: str, *, method: str = "GET", body: dict | None = None) -> dict:
    token = os.environ.get("GH_TOKEN")
    if not token:
        fail("GH_TOKEN is required for remote Issue #102 synchronization or verification.")
    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": "Bearer " + token,
        "X-GitHub-Api-Version": "2022-11-28",
    }
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, headers=headers, data=data, method=method)
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def get_main_sha() -> str:
    sha = github_json(API_BASE + "/commits/main").get("sha", "")
    if not re.fullmatch(FULL_SHA, sha):
        fail("Could not resolve the exact remote main SHA.")
    return sha


def get_issue_body() -> str:
    issue = github_json(API_BASE + "/issues/102")
    if issue.get("number") != 102 or not isinstance(issue.get("body"), str):
        fail("Unexpected Issue #102 response.")
    return issue["body"]


def patch_issue_body(body: str) -> None:
    result = github_json(API_BASE + "/issues/102", method="PATCH", body={"body": body})
    if result.get("number") != 102 or result.get("body") != body:
        fail("Issue #102 synchronization response did not confirm the exact body.")


def require_exact_checkout() -> str:
    sha = os.environ.get("GITHUB_SHA", "")
    if not re.fullmatch(FULL_SHA, sha):
        fail("GITHUB_SHA is required for exact-commit governance operations.")
    actual = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if actual != sha:
        fail("Local checkout is not the immutable triggering SHA.")
    return sha


def preflight_local() -> None:
    run_sha = require_exact_checkout()
    if get_main_sha() != run_sha:
        fail("SUPERSEDED before preflight; no temporary writer authorization.")
    facts = resolve_authoritative_scope(run_sha, validate_local())
    if get_main_sha() != run_sha:
        fail("SUPERSEDED during preflight; no temporary writer authorization.")
    emit_preflight_authorization(facts)
    print("Read-only local preflight complete; NOT evidence of remote governance PASS.")


def sync_issue() -> None:
    if (
        os.environ.get("GITHUB_REPOSITORY") != REPO
        or os.environ.get("GITHUB_EVENT_NAME") != "push"
        or os.environ.get("GITHUB_REF_NAME") != "main"
    ):
        fail("Issue #102 writing is restricted to the main push workflow in the primary repository.")
    run_sha = require_exact_checkout()
    facts = resolve_authoritative_scope(run_sha, validate_local())
    require_temporary_issue_sync_authorization(facts)
    try:
        outcome = sync_exact_issue(
            run_sha, get_main_sha, get_issue_body, patch_issue_body, facts["required_issue_phrases"]
        )
    except (ValueError, RuntimeError) as exc:
        fail(str(exc))
    print("Issue #102 current SHA synchronization: " + outcome + "; independent governance verification still required.")


def main() -> None:
    run_sha = require_exact_checkout()
    facts = resolve_authoritative_scope(run_sha, validate_local())
    require_temporary_issue_sync_authorization(facts)
    try:
        verify_exact_issue(run_sha, get_main_sha, get_issue_body, facts["required_issue_phrases"])
    except (ValueError, RuntimeError) as exc:
        fail(str(exc))
    print("CONSTITUTION GOVERNANCE PASS")
    print("Repository: " + REPO)
    print("Branch: main")
    print("Release: " + facts["identifier"])
    print(f"Chapters: {facts['chapters']}; Articles: {facts['articles']} unique and sequential")
    print("README byte-for-byte parity: PASS")
    print("Identity assets, internal references, UTC/Damascus seal, production IDs and subordinate governance alignment: PASS")
    if facts["configuration_blockers"]:
        print("PRODUCTION CONFIGURATION BLOCKED:")
        for blocker in facts["configuration_blockers"]:
            print("- " + blocker)
        print("Constitutional governance may pass; native Production release must remain blocked until these source configurations are corrected.")

def issue_sync_self_test() -> None:
    authorized_facts = {"identifier": AUTHORIZED_ISSUE_SYNC_RELEASE, "operative_blob_sha": AUTHORIZED_ISSUE_SYNC_BLOB, "authority_scope_verified": True}
    assert temporary_issue_sync_authorized(authorized_facts)
    assert not temporary_issue_sync_authorized({**authorized_facts, "operative_blob_sha": "0" * 40})
    assert not temporary_issue_sync_authorized({**authorized_facts, "identifier": "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-DRAFT-154"})
    assert not temporary_issue_sync_authorized({**authorized_facts, "identifier": "ADOPTED-NEW-RELEASE", "operative_blob_sha": "1" * 40})
    assert not temporary_issue_sync_authorized({**authorized_facts, "authority_scope_verified": False})
    assert not temporary_issue_sync_authorized({})
    old_sha, sha = "a" * 40, "b" * 40
    facts = ("APPROVED AND OPERATIVE", "expected seal", "expected blob", "expected structure")
    historical = "\nold SHA " + old_sha + "\nلا تغيير في السجل التاريخي.\n"
    body = (
        "## CURRENT OPERATIVE CONSTITUTIONAL CONTROL\n"
        + "\n".join(facts) + "\n**Current main Commit SHA:** " + old_sha + "\n"
        + HISTORICAL_MARKER + historical
    )
    expected = body.replace("**Current main Commit SHA:** " + old_sha, "**Current main Commit SHA:** " + sha)
    assert prepare_control_patch(body, sha, facts) == expected
    assert prepare_control_patch(expected, sha, facts) == expected

    def rejects(call, exception):
        try:
            call()
        except exception:
            return
        raise AssertionError("Unsafe Issue #102 fixture was accepted")

    invalid_bodies = (
        body.replace(HISTORICAL_MARKER, ""),
        body + HISTORICAL_MARKER,
        body.replace("**Current main Commit SHA:** " + old_sha, ""),
        body.replace(HISTORICAL_MARKER, "**Current main Commit SHA:** " + old_sha + "\n" + HISTORICAL_MARKER),
        body.replace(old_sha, "bad-sha", 1),
        body.replace(facts[1], "stale seal"),
        body.replace("## CURRENT OPERATIVE CONSTITUTIONAL CONTROL", "## Wrong heading"),
    )
    for invalid in invalid_bodies:
        rejects(lambda: prepare_control_patch(invalid, sha, facts), ValueError)
    rejects(lambda: prepare_control_patch(body, "bad-sha", facts), ValueError)

    state = {"body": body}
    writes = []

    def write(value):
        writes.append(value)
        state["body"] = value

    assert sync_exact_issue(sha, lambda: sha, lambda: state["body"], write, facts) == "SYNC_VERIFIED"
    assert writes == [expected]
    assert sync_exact_issue(sha, lambda: sha, lambda: state["body"], write, facts) == "ALREADY_ALIGNED"
    assert writes == [expected]
    verify_exact_issue(sha, lambda: sha, lambda: state["body"], facts)
    rejects(lambda: verify_exact_issue(sha, lambda: sha, lambda: body, facts), RuntimeError)
    writes.clear()
    rejects(lambda: sync_exact_issue(sha, lambda: old_sha, lambda: body, writes.append, facts), RuntimeError)
    assert not writes
    main_snapshots = iter((sha, sha, old_sha))
    rejects(lambda: sync_exact_issue(sha, lambda: next(main_snapshots), lambda: body, writes.append, facts), RuntimeError)
    assert not writes
    body_snapshots = iter((body, body + "external edit"))
    rejects(lambda: sync_exact_issue(sha, lambda: sha, lambda: next(body_snapshots), writes.append, facts), RuntimeError)
    assert not writes
    rejects(lambda: sync_exact_issue(sha, lambda: sha, lambda: body, lambda value: None, facts), RuntimeError)
    state["body"] = body
    main_snapshots = iter((sha, sha, sha, old_sha))
    rejects(lambda: sync_exact_issue(sha, lambda: next(main_snapshots), lambda: state["body"], write, facts), RuntimeError)
    assert writes == [expected]
    rejects(lambda: verify_exact_issue(sha, lambda: old_sha, lambda: expected, facts), RuntimeError)
    body_snapshots = iter((expected, expected + "changed"))
    rejects(lambda: verify_exact_issue(sha, lambda: sha, lambda: next(body_snapshots), facts), RuntimeError)
    main_snapshots = iter((sha, old_sha))
    rejects(lambda: verify_exact_issue(sha, lambda: next(main_snapshots), lambda: expected, facts), RuntimeError)
    print("Issue #102 sync and independent verification self-tests: PASS")


if __name__ == "__main__":
    args = sys.argv[1:]
    from verify_approved_adoption import current_is_new, remote_mode, self_test as adoption_self_test
    if args == ["--self-test"]:
        adoption_self_test()
    else:
        try:
            new_lifecycle = current_is_new(subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip())
        except (ValueError, subprocess.CalledProcessError) as error:
            fail(str(error))
        if new_lifecycle:
            try:
                selected = {"--preflight-local":"preflight", "--sync-issue":"sync"}.get(args[0], "") if args else "verify"
                if not selected: fail("Unrecognized approved lifecycle operation.")
                remote_mode(selected)
            except (ValueError, OSError, subprocess.SubprocessError) as error:
                fail(str(error))
            sys.exit(0)
    if args == ["--self-test"]:
        self_test()
        issue_sync_self_test()
    elif args == ["--preflight-local"]:
        preflight_local()
    elif args == ["--sync-issue"]:
        sync_issue()
    elif not args:
        main()
    else:
        fail("Unrecognized governance operation.")
