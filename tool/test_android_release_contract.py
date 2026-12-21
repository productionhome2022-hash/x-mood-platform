from pathlib import Path
import json
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github/workflows/android-signed-release.yml").read_text()
FLUTTER_CI = (ROOT / ".github/workflows/flutter-ci.yml").read_text()
MAIN_DART = (ROOT / "lib/main.dart").read_text()
FIREBASE_OPTIONS = (ROOT / "lib/firebase_options.dart").read_text()
ANDROID_JSON = json.loads((ROOT / "android/app/google-services.json").read_text())
ANDROID_GITIGNORE = (ROOT / "android/.gitignore").read_text()
RELEASE_METADATA = (ROOT / "tool/verify_android_release_metadata.py").read_text()
OLD_TEST_WORKFLOW = (ROOT / ".github/workflows/android-test-signed-release.yml").read_text()


class AndroidReleaseContractTests(unittest.TestCase):
    def test_real_application_runtime_is_pinned_to_production_firebase(self):
        self.assertIn("defaultValue: 'production'", MAIN_DART)
        self.assertIn("production_firebase.DefaultFirebaseOptions.currentPlatform", MAIN_DART)
        self.assertNotIn("firebase_options_nonprod.dart", MAIN_DART)
        self.assertNotIn("case 'nonprod'", MAIN_DART)
        self.assertIn("mawda-app-2026", FIREBASE_OPTIONS)
        self.assertIn("1:697303475139:android:0aad1a52d2276f273ed376", FIREBASE_OPTIONS)
        self.assertIn("1:697303475139:web:8869603bda6f1a3c3ed376", FIREBASE_OPTIONS)
        self.assertIn("1:697303475139:ios:7be58cfe1ac9c4c23ed376", FIREBASE_OPTIONS)

    def test_committed_android_google_services_identity_is_production(self):
        self.assertEqual(ANDROID_JSON["project_info"]["project_id"], "mawda-app-2026")
        self.assertEqual(ANDROID_JSON["project_info"]["project_number"], "697303475139")
        client = ANDROID_JSON["client"][0]
        self.assertEqual(client["client_info"]["mobilesdk_app_id"], "1:697303475139:android:0aad1a52d2276f273ed376")
        self.assertEqual(client["client_info"]["android_client_info"]["package_name"], "com.mawdda.platform.app")
        self.assertIn("PRODUCTION_ANDROID_API_KEY_INJECTED_FROM_SECRET_STORE_AT_BUILD", client["api_key"][0]["current_key"])

    def test_flutter_ci_uses_production_android_web_identities_and_keys(self):
        self.assertIn("MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64", FLUTTER_CI)
        self.assertIn("MAWDDA_PRODUCTION_WEB_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("MAWDA_PRODUCTION_APP_CHECK_WEB_SITE_KEY", FLUTTER_CI)
        self.assertIn("XMOOD_PRODUCTION_ANDROID_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("XMOOD_PRODUCTION_WEB_FIREBASE_API_KEY", FLUTTER_CI)
        self.assertIn("x_mood_FIREBASE_ENV=production", FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$XMOOD_PRODUCTION_ANDROID_FIREBASE_API_KEY"', FLUTTER_CI)
        self.assertIn('x_mood_FIREBASE_API_KEY="$XMOOD_PRODUCTION_WEB_FIREBASE_API_KEY"', FLUTTER_CI)
        self.assertNotIn("MAWDDA_NONPROD", FLUTTER_CI)
        self.assertNotIn("x_mood_FIREBASE_ENV=nonprod", FLUTTER_CI)
        self.assertNotIn("XMOOD_NONPROD", FLUTTER_CI)
        self.assertLess(
            FLUTTER_CI.index("Verify Android release identity and metadata contracts"),
            FLUTTER_CI.index("Prepare and validate platform-specific Production Firebase identities"),
        )
        self.assertLess(
            FLUTTER_CI.index("Prepare and validate platform-specific Production Firebase identities"),
            FLUTTER_CI.index("Build Android debug APK"),
        )

    def test_signed_release_is_production_connected_and_45_day_private_trial(self):
        self.assertIn("push:", WORKFLOW)
        self.assertIn("workflow_dispatch:", WORKFLOW)
        self.assertIn("needs: ci-acceptance-gate", WORKFLOW)
        self.assertIn("MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64", WORKFLOW)
        self.assertIn("mawda-app-2026", WORKFLOW)
        self.assertIn("1:697303475139:android:0aad1a52d2276f273ed376", WORKFLOW)
        self.assertIn("x_mood_FIREBASE_ENV=production", WORKFLOW)
        self.assertIn('x_mood_FIREBASE_API_KEY="$PRODUCTION_FIREBASE_API_KEY"', WORKFLOW)
        self.assertIn("retention-days: 45", WORKFLOW)
        self.assertIn("contents: write", WORKFLOW)
        self.assertIn("  signed-release:\n    needs: ci-acceptance-gate\n    if: github.actor == 'productionhome2022-hash' && github.ref == 'refs/heads/main'\n    runs-on: ubuntu-latest\n    timeout-minutes: 60\n    permissions:\n      actions: read\n      checks: read\n      contents: write", WORKFLOW)
        self.assertIn("contents: read", WORKFLOW.split("jobs:", 1)[0])
        self.assertIn("Publish verified standalone APK as a private GitHub Release asset", WORKFLOW)
        self.assertIn('apk_name="X-MOOD-PLATFORM.apk"', WORKFLOW)
        self.assertIn("gh release create", WORKFLOW)
        self.assertIn("gh release download", WORKFLOW)
        self.assertIn("downloaded_sha", WORKFLOW)
        self.assertIn("downloaded_size", WORKFLOW)
        self.assertIn("repository.visibility !== 'private'", WORKFLOW)
        self.assertIn("name: x-mood-platform-universal-release-apk", WORKFLOW)
        self.assertIn("path: release-output/x-mood-platform-universal-release.apk", WORKFLOW)
        upload_start = WORKFLOW.index("      - name: Publish standalone universal APK")
        upload_end = WORKFLOW.index("\\n      - name:", upload_start + 1)
        upload_step = WORKFLOW[upload_start:upload_end]
        privacy_gate = WORKFLOW.index("      - name: Confirm repository is private before release publication")
        self.assertLess(privacy_gate, upload_start, "private-repository gate must run before any APK artifact upload")
        self.assertIn("path: release-output/x-mood-platform-universal-release.apk", upload_step)
        self.assertNotIn("release-evidence", upload_step)
        self.assertNotIn("release-output/\\n", upload_step)
        self.assertIn("repository.visibility !== 'private'", WORKFLOW)
        self.assertNotIn("MAWDDA_NONPROD", WORKFLOW)
        self.assertNotIn("mawda-platform-nonprod-2026", WORKFLOW)
        self.assertNotIn("x_mood_FIREBASE_ENV=nonprod", WORKFLOW)

    def test_signed_release_aligns_resolved_android_plugin_compile_sdk_before_build(self):
        patch_step = "tool/patch_android_plugin_compile_sdk.py"
        self.assertIn("test_patch_android_plugin_compile_sdk.py", WORKFLOW)
        self.assertIn(patch_step, WORKFLOW)
        self.assertLess(
            WORKFLOW.index("Resolve locked Flutter dependencies"),
            WORKFLOW.index(patch_step),
        )
        self.assertLess(
            WORKFLOW.index(patch_step),
            WORKFLOW.index("Build universal release APK"),
        )
        gradle = (ROOT / "android/app/build.gradle.kts").read_text()
        self.assertIn("compileSdk = 36", gradle)

    def test_every_release_artifact_uses_production_api_key(self):
        self.assertIn("flutter build apk --release --dart-define=x_mood_FIREBASE_ENV=production --dart-define=x_mood_FIREBASE_API_KEY", WORKFLOW)
        self.assertIn("flutter build apk --release --split-per-abi --dart-define=x_mood_FIREBASE_ENV=production --dart-define=x_mood_FIREBASE_API_KEY", WORKFLOW)
        self.assertIn("flutter build appbundle --release --dart-define=x_mood_FIREBASE_ENV=production --dart-define=x_mood_FIREBASE_API_KEY", WORKFLOW)

    def test_release_package_and_original_signing_identity_are_preserved(self):
        gradle = (ROOT / "android/app/build.gradle.kts").read_text()
        self.assertIn('applicationId = "com.mawdda.platform.app"', gradle)
        self.assertIn('signingConfig = signingConfigs.getByName("release")', gradle)
        self.assertIn("MISSING_RELEASE_KEYSTORE_CONFIG", gradle)
        self.assertIn("MAWDDA_IDENTITY_KEY_B64", WORKFLOW)
        self.assertIn("MAWDDA_STORE_PASSWORD", WORKFLOW)
        self.assertIn("MAWDDA_KEY_ALIAS", WORKFLOW)
        self.assertIn("MAWDDA_KEY_PASSWORD", WORKFLOW)
        self.assertIn("21:F9:E6:01:80:E2:03:8D:DD:57:4E:DC:F1:2A:63:4B:C6:25:D9:BA:3F:65:53:B2:9D:61:70:62:C6:36:84:56", WORKFLOW)

    def test_artifacts_are_verified_and_scanned(self):
        self.assertIn('"$APKSIGNER" verify --verbose "$apk"', WORKFLOW)
        self.assertIn('"$APKSIGNER" verify --print-certs "$apk"', WORKFLOW)
        self.assertIn("jarsigner -verify -verbose -certs", WORKFLOW)
        self.assertIn("freshclam --stdout", WORKFLOW)
        self.assertIn("clamscan --infected --no-summary --alert-exceeds-max=yes", WORKFLOW)
        self.assertIn("tool/verify_android_release_metadata.py", WORKFLOW)
        self.assertIn("BUNDLETOOL_VERSION: '1.18.3'", WORKFLOW)
        self.assertIn("a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29", WORKFLOW)
        self.assertIn('--bundletool "$BUNDLETOOL_JAR"', WORKFLOW)
        self.assertIn("validate_aab_manifest", RELEASE_METADATA)
        self.assertNotIn("--bundle-metadata", WORKFLOW)
        self.assertIn('"app-arm64-v8a-release.apk": 2000', RELEASE_METADATA)

    def test_nonproduction_whole_app_release_workflow_is_disabled(self):
        self.assertIn("if: false", OLD_TEST_WORKFLOW)
        self.assertNotIn("MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY", OLD_TEST_WORKFLOW)
        self.assertNotIn("flutter build apk", OLD_TEST_WORKFLOW)

    def test_signing_material_is_excluded_from_source_control(self):
        self.assertIn("key.properties", ANDROID_GITIGNORE)
        self.assertIn("**/*.jks", ANDROID_GITIGNORE)


if __name__ == "__main__":
    unittest.main()
