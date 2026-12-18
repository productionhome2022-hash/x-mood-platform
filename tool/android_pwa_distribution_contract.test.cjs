const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const exists = (relative) => fs.existsSync(path.join(root, relative));
const packageId = "com.mawdda.platform.app";

test("Android package identity and Production Firebase registration are valid", () => {
  const gradle = read("android/app/build.gradle.kts");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const activity = read("android/app/src/main/kotlin/com/mawdda/platform/app/MainActivity.kt");
  const android = JSON.parse(read("android/app/google-services.json"));
  assert.ok(gradle.includes('namespace = "' + packageId + '"'));
  assert.ok(gradle.includes('applicationId = "' + packageId + '"'));
  assert.match(gradle, /minSdk\s*=\s*23\b/, "Android 6.0 (API 23) must remain the supported minimum");
  assert.ok(activity.includes("package " + packageId));
  assert.ok(manifest.includes('android:label="X-MOOD PLATFORM"'));
  assert.equal(android.project_info.project_id, "mawda-app-2026");
  assert.equal(android.project_info.project_number, "697303475139");
  assert.equal(android.client[0].client_info.mobilesdk_app_id, "1:697303475139:android:0aad1a52d2276f273ed376");
  assert.equal(android.client[0].client_info.android_client_info.package_name, packageId);
  assert.ok(android.client[0].api_key[0].current_key.includes("PRODUCTION_ANDROID_API_KEY_INJECTED_FROM_SECRET_STORE_AT_BUILD"));
});


test("Android launcher icon outputs exist for all supported densities", () => {
  for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    const icon = "android/app/src/main/res/mipmap-" + density + "/ic_launcher.png";
    assert.ok(exists(icon), "Missing Android launcher icon: " + icon);
  }
});

test("PWA manifest, standard icons, maskable icon and touch icon are present", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  assert.equal(manifest.name, "X-MOOD PLATFORM");
  assert.equal(manifest.short_name, "X-MOOD PLATFORM");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some(icon => icon.sizes === "192x192" && icon.purpose === "any"));
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.purpose === "any"));
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith("/"));
    assert.ok(exists("web/" + icon.src.slice(1)), "Missing PWA icon: " + icon.src);
  }
  assert.ok(exists("web/icons/apple-touch-icon.png"));
});

test("PWA install bridge and background notification worker are wired", () => {
  const html = read("web/index.html");
  const prompt = read("web/install-prompt.js");
  const worker = read("web/firebase-messaging-sw.js");
  assert.ok(html.includes('<link rel="manifest" href="/manifest.json">'));
  assert.ok(html.includes('<script src="/install-prompt.js" defer></script>'));
  assert.ok(prompt.includes('window.addEventListener("beforeinstallprompt"'));
  assert.ok(prompt.includes("window.XMoodInstall"));
  assert.ok(worker.includes("icon: '/icons/x-mood-192.png'"));
});

test("Android APK downloads are restricted to the official website origin", () => {
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
  assert.ok(downloads.includes("final officialWebsite = _webFallbackUri;"));
  assert.ok(downloads.includes("apkUri.host.toLowerCase() == officialWebsite.host.toLowerCase()"));
  assert.ok(downloads.includes("isApprovedAndroidDownloadUrl(androidUrl, androidAllowedHosts)"));
});

test("icon generator is scoped to Android and PWA, not native iOS", () => {
  const generator = read("tool/generate_native_app_icons.py");
  assert.ok(generator.includes('SOURCE = ROOT / "assets" / "Xmodule platform logo web.webp"'));
  assert.ok(generator.includes("complete supplied logo"));
  assert.ok(!generator.includes("IOS_CATALOG"));
  assert.ok(!generator.includes("ios/Runner"));
});


test("real Production-connected Android Release builds only after same-commit CI gates pass", () => {
  const workflow = read(".github/workflows/android-signed-release.yml");
  const retiredWorkflow = read(".github/workflows/android-test-signed-release.yml");
  const flutterWorkflow = read(".github/workflows/flutter-ci.yml");
  assert.match(workflow, /^  push:\n    branches:\s*\[main\](?:\n|$)/m, "push trigger must be restricted to main; optional path filters may follow");
  assert.match(workflow, /workflow_dispatch:/, "manual dispatch remains available for explicit retries");
  assert.match(workflow, /Wait for all required same-commit CI gates/);
  for (const required of [
    "Constitution Governance Gate",
    "X-MOOD Platform economy regression",
    "X-MOOD Platform domain regression",
    "Flutter CI",
    "Full Safe Functions Emulator Regression",
    "CodeQL Static Security Analysis (read-only)",
    "Dependency Security Audit",
    "Flutter lockfile validation",
    "X-MOOD media scanner regression",
  ]) {
    assert.ok(workflow.includes(required), "Missing mandatory pre-release gate: " + required);
  }
  assert.ok(workflow.includes("head_sha: context.sha"));
  assert.ok(workflow.includes("run.event === \'push\'"));
  assert.ok(workflow.includes("run.conclusion !== \'success\'"));
  assert.ok(workflow.includes("flutter build apk --release"));
  assert.match(workflow, /--dart-define=x_mood_FIREBASE_ENV=production/);
  assert.match(workflow, /--dart-define=x_mood_FIREBASE_API_KEY/);
  assert.match(workflow, /retention-days: 45/);
  assert.match(workflow, /Require private repository before uploading Production-connected trial APK/);
  assert.match(workflow, /repository.private !== true/);
  assert.match(workflow, /repository.visibility !== 'private'/);
  assert.match(workflow, /MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64/);
  assert.match(workflow, /1:697303475139:android:0aad1a52d2276f273ed376/);
  assert.doesNotMatch(workflow, /MAWDDA_NONPROD|mawda-platform-nonprod-2026|x_mood_FIREBASE_ENV=nonprod/);
  assert.match(retiredWorkflow, /if: false/);
  assert.doesNotMatch(retiredWorkflow, /MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY|flutter build apk/);
  assert.ok(flutterWorkflow.includes("python3 -m unittest discover -s tool -p 'test_patch_android_plugin_compile_sdk.py' -v"));
  assert.ok(flutterWorkflow.includes("python3 tool/patch_android_plugin_compile_sdk.py"));
  assert.ok(flutterWorkflow.includes("Test and align resolved Android plugin compile SDK"), "Android plugin compile-SDK alignment must run in Flutter CI before the signed-release workflow is allowed through its Flutter CI gate");
  assert.ok(!workflow.includes("publishBundle") && !workflow.includes("play.google.com") && !workflow.includes("upload-to-play"));
});
