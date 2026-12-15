const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const exists = (relative) => fs.existsSync(path.join(root, relative));
const packageId = "com.mawdda.platform.app";

test("Android package identity and non-production Firebase registration are valid", () => {
  const gradle = read("android/app/build.gradle.kts");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const activity = read("android/app/src/main/kotlin/com/mawdda/platform/app/MainActivity.kt");
  const android = JSON.parse(read("android/app/google-services.json"));
  assert.ok(gradle.includes('namespace = "' + packageId + '"'));
  assert.ok(gradle.includes('applicationId = "' + packageId + '"'));
  assert.match(gradle, /minSdk\s*=\s*23\b/, "Android 6.0 (API 23) must remain the supported minimum");
  assert.ok(activity.includes("package " + packageId));
  assert.ok(manifest.includes('android:label="X-MOOD PLATFORM"'));
  assert.equal(android.project_info.project_id, "mawda-platform-nonprod-2026");
  assert.equal(android.client[0].client_info.android_client_info.package_name, packageId);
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


test("signed Android TEST Release builds automatically only after same-commit CI gates pass", () => {
  const workflow = read(".github/workflows/android-test-signed-release.yml");
  assert.match(workflow, /push:\s*\n\s+branches:\s*\n\s+- main/);
  assert.match(workflow, /paths:\s*[\s\S]*- 'android\/\*\*'/);
  assert.match(workflow, /workflow_dispatch:/, "manual dispatch may remain only as an explicit retry path");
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
  assert.match(workflow, /run\.head_sha === context\.sha/);
  assert.match(workflow, /run\.conclusion !== 'success'/);
  assert.match(workflow, /flutter build apk --release\\b/);
  assert.match(workflow, /--no-pub\\s+--verbose/);
  assert.match(workflow, /--dart-define=x_mood_FIREBASE_ENV=nonprod/);
  assert.match(workflow, /retention-days: 45/);
  assert.ok(workflow.includes("python3 -m unittest discover -s tool -p 'test_patch_android_plugin_compile_sdk.py' -v"));
  assert.ok(workflow.includes("python3 tool/patch_android_plugin_compile_sdk.py"));
  assert.ok(workflow.indexOf("Test and align resolved Android plugin compile SDK") < workflow.indexOf("Build signed Release APK against TEST Firebase only"));
  assert.match(workflow, /Require private repository before uploading signed APK or evidence/);
  assert.match(workflow, /repository.private !== true/);
  assert.match(workflow, /repository.visibility !== 'private'/);
  assert.match(workflow, /Refusing to upload signed APK or build evidence/);
  assert.doesNotMatch(workflow, /MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64|firebase_options\.dart|appbundle|publishBundle|play\.google\.com/);
});
