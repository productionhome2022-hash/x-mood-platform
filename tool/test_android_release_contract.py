from pathlib import Path
import json
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github/workflows/android-signed-release.yml").read_text()
FLUTTER_CI = (ROOT / ".github/workflows/flutter-ci.yml").read_text()
PRODUCTION_FIREBASE_OPTIONS = (ROOT / "lib/firebase_options.dart").read_text()
NONPROD_FIREBASE_OPTIONS = (ROOT / "lib/firebase_options_nonprod.dart").read_text()
MAIN_DART = (ROOT / "lib/main.dart").read_text()
GRADLE = (ROOT / "android/app/build.gradle.kts").read_text()
ANDROID_GITIGNORE = (ROOT / "android/.gitignore").read_text()
RELEASE_METADATA = (ROOT / "tool/verify_android_release_metadata.py").read_text()


class AndroidReleaseContractTests(unittest.TestCase):
    def test_test_release_uses_dedicated_android_firebase_key_and_never_reads_ios_plist(self):
        test_release = (ROOT / ".github/workflows/android-test-signed-release.yml").read_text()
        self.assertIn("MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY", test_release)
        self.assertIn("ANDROID_FIREBASE_API_KEY", test_release)
        self.assertIn("1:12102454568:android:5f8907b71af845cfa2141d", test_release)
        self.assertIn("com.mawdda.platform.app", test_release)
        self.assertNotIn("plistlib", test_release)
        self.assertNotIn("GoogleService-Info.plist", test_release)
        self.assertNotIn("MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64", test_release)
        self.assertIn("retention-days: 45", test_release)
        self.assertIn("apksigner verify --verbose", test_release)

    def test_flutter_ci_uses_distinct_android_and_web_firebase_keys(self):
        self.assertIn("MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("MAWDDA_NONPROD_WEB_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("XMOOD_NONPROD_ANDROID_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("XMOOD_NONPROD_WEB_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertNotIn("plistlib", FLUTTER_CI)
        self.assertNotIn("GoogleService-Info.plist", FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$XMOOD_NONPROD_ANDROID_FIREBASE_API_KEY"', FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$XMOOD_NONPROD_WEB_FIREBASE_API_KEY"', FLUTTER_CI)

    def test_firebase_api_keys_are_injected_at_build_time(self):
        expected = "String.fromEnvironment('x_mood_FIREBASE_API_KEY', defaultValue: '')"
        self.assertIn(expected, PRODUCTION_FIREBASE_OPTIONS)
        self.assertIn(expected, NONPROD_FIREBASE_OPTIONS)
        self.assertNotIn("[REDACTED_SECRET_MOVED_TO_ENV_OR_GITHUB_SECRETS]", PRODUCTION_FIREBASE_OPTIONS + NONPROD_FIREBASE_OPTIONS)
        self.assertIn("options.apiKey.startsWith('AIza')", MAIN_DART)
        self.assertIn("XMOOD_NONPROD_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$XMOOD_NONPROD_FIREBASE_API_KEY"', FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$PRODUCTION_FIREBASE_API_KEY"', WORKFLOW)
        self.assertIn("PRODUCTION_FIREBASE_API_KEY", WORKFLOW)
        self.assertIn('env.write(f"PRODUCTION_FIREBASE_API_KEY={api_key}\\n")', WORKFLOW)
        self.assertNotIn('env.write(f"PRODUCTION_FIREBASE_API_KEY={api_key}\\\\n")', WORKFLOW)

    def test_application_id_and_release_signing_identity_are_fixed(self):
        self.assertIn('applicationId = "com.mawdda.platform.app"', GRADLE)
        self.assertIn('signingConfig = signingConfigs.getByName("release")', GRADLE)
        self.assertIn("MISSING_RELEASE_KEYSTORE_CONFIG", GRADLE)

    def test_release_checkout_is_pinned_to_dispatch_commit(self):
        self.assertIn("ref: ${{ github.sha }}", WORKFLOW)
        self.assertNotIn("ref: codex/X-MOOD PLATFORM-full-platform-implementation", WORKFLOW)

    def test_release_workflow_builds_apk_and_aab(self):
        self.assertIn("flutter build apk --release", WORKFLOW)
        self.assertIn("flutter build apk --release --split-per-abi", WORKFLOW)
        self.assertIn("flutter build appbundle --release --dart-define=x_mood_FIREBASE_ENV=production", WORKFLOW)
        self.assertIn("MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64", WORKFLOW)
        self.assertEqual(WORKFLOW.count("--dart-define=x_mood_FIREBASE_ENV=production"), 3)
        self.assertIn("x-mood-platform-google-play-release.aab", WORKFLOW)
        self.assertIn("x-mood-platform-universal-release.apk", WORKFLOW)

    def test_release_workflow_validates_aab_and_apk_package_versions(self):
        self.assertIn("tool/verify_android_release_metadata.py", WORKFLOW)
        self.assertIn("--bundle-metadata build/app/outputs/bundle/release/output-metadata.json", WORKFLOW)
        self.assertIn("android-artifact-metadata.txt", WORKFLOW)
        self.assertIn("sizeBytes=", WORKFLOW)

    def test_release_metadata_validator_accounts_for_flutter_abi_version_offsets(self):
        self.assertIn('"app-armeabi-v7a-release.apk": 1000', RELEASE_METADATA)
        self.assertIn('"app-arm64-v8a-release.apk": 2000', RELEASE_METADATA)
        self.assertIn('"app-x86_64-release.apk": 4000', RELEASE_METADATA)
        self.assertIn("actual_names != expected_names", RELEASE_METADATA)
        self.assertIn('PACKAGE_ID = "com.mawdda.platform.app"', RELEASE_METADATA)

    def test_signed_artifacts_are_scanned_with_fresh_clamav_signatures(self):
        self.assertIn("freshclam --stdout", WORKFLOW)
        self.assertIn("clamscan --infected --no-summary --alert-exceeds-max=yes", WORKFLOW)
        self.assertIn("clamav-release-scan.log", WORKFLOW)
        self.assertIn("--scan-archive=yes", WORKFLOW)

    def test_nonproduction_is_the_safe_default_and_android_registration_stays_isolated(self):
        main = (ROOT / "lib/main.dart").read_text()
        android = json.loads((ROOT / "android/app/google-services.json").read_text())
        self.assertIn("defaultValue: 'nonprod'", main)
        self.assertEqual(android["project_info"]["project_id"], "mawda-platform-nonprod-2026")
        self.assertEqual(android["project_info"]["project_number"], "12102454568")
        android_app = android["client"][0]["client_info"]
        self.assertEqual(android_app["mobilesdk_app_id"], "1:12102454568:android:5f8907b71af845cfa2141d")
        self.assertEqual(android_app["android_client_info"]["package_name"], "com.mawdda.platform.app")

    def test_both_artifact_types_are_verified_against_the_owner_certificate(self):
        self.assertIn('"$APKSIGNER" verify --verbose', WORKFLOW)
        self.assertIn("jarsigner -verify -verbose -certs", WORKFLOW)
        self.assertIn("keytool -printcert -jarfile", WORKFLOW)
        self.assertIn("21:F9:E6:01:80:E2:03:8D:DD:57:4E:DC:F1:2A:63:4B:C6:25:D9:BA:3F:65:53:B2:9D:61:70:62:C6:36:84:56", WORKFLOW)

    def test_production_build_cannot_fall_back_to_nonproduction_firebase(self):
        self.assertIn("refusing to build a production release with non-production Firebase settings", WORKFLOW)
        self.assertIn("mawda-app-2026", WORKFLOW)
        self.assertIn('"697303475139"', WORKFLOW)
        self.assertNotIn('"697303675139"', WORKFLOW)
        self.assertNotIn("abcdef|697303475139|actualapikey", WORKFLOW)
        self.assertIn("placeholder|replace|your_|abcdef|actualapikey", WORKFLOW)
        self.assertIn("x-mood-platform-release-artifact-scanner:ci", WORKFLOW)
        self.assertIn("Verified production Android Firebase project", WORKFLOW)

    def test_signing_material_is_excluded_from_source_control(self):
        self.assertIn("key.properties", ANDROID_GITIGNORE)
        self.assertIn("**/*.jks", ANDROID_GITIGNORE)
        self.assertIn("MAWDDA_IDENTITY_KEY_B64", WORKFLOW)
        self.assertIn("MAWDDA_STORE_PASSWORD", WORKFLOW)
        self.assertIn("MAWDDA_KEY_ALIAS", WORKFLOW)
        self.assertIn("MAWDDA_KEY_PASSWORD", WORKFLOW)

    def test_workflow_is_manual_and_does_not_publish_to_google_play(self):
        self.assertIn("workflow_dispatch:", WORKFLOW)
        self.assertIn("if: github.actor == 'productionhome2022-hash' && github.ref == 'refs/heads/main'", WORKFLOW)
        self.assertNotIn("gradle-play-publisher", WORKFLOW)
        self.assertNotIn("publishBundle", WORKFLOW)
        self.assertNotIn("play.google.com", WORKFLOW)


if __name__ == "__main__":
    unittest.main()
