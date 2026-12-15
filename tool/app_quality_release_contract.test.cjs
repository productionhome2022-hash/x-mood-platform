const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

test("constitutional application quality requirements remain embedded in the current governing articles", () => {
  const constitution = read("docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md");
  for (const phrase of [
    "معيار الجودة التشغيلية والأداء لتطبيق Android",
    "Core Web Vitals",
    "بوابة جودة التطبيقات والبناء والتوزيع متعددة المنصات",
    "مصفوفة القبول الإلزامية لكل حزمة إصدار",
    "معيار هندسة الإصدار الموحد ومنع تكرار فشل البناء عبر التطبيقات",
    "عدم ضمان الخلو المطلق من الأعطال",
  ]) {
    assert.ok(constitution.includes(phrase), "Missing constitutional quality requirement: " + phrase);
  }
  assert.ok(constitution.includes("XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL"));
});

test("Android release configuration preserves platform identity, API floor and owner signing", () => {
  const gradle = read("android/app/build.gradle.kts");
  assert.match(gradle, /compileSdk\s*=\s*36\b/);
  assert.match(gradle, /minSdk\s*=\s*23\b/);
  assert.match(gradle, /applicationId\s*=\s*"com\.mawdda\.platform\.app"/);
  assert.match(gradle, /JavaVersion\.VERSION_17/);
  assert.match(gradle, /signingConfig\s*=\s*signingConfigs\.getByName\("release"\)/);
  assert.ok(!gradle.includes("signingConfigs.getByName(\"debug\")"));
});

test("Flutter CI and signed Release use the same pinned Flutter toolchain and plugin SDK normalization", () => {
  const ci = read(".github/workflows/flutter-ci.yml");
  const release = read(".github/workflows/android-signed-release.yml");
  assert.match(ci, /flutter-version:\s*"3\.47\.9"/);
  assert.match(release, /flutter-version:\s*'3\.47\.9'/);
  assert.ok(ci.includes("flutter pub get --enforce-lockfile"));
  assert.ok(release.includes("flutter pub get --enforce-lockfile"));
  assert.ok(ci.includes("tool/patch_android_plugin_compile_sdk.py"));
  assert.ok(release.includes("tool/patch_android_plugin_compile_sdk.py"));
  assert.ok(ci.includes("flutter analyze --no-fatal-infos"));
  assert.ok(ci.includes("flutter test --no-pub"));
  assert.ok(ci.includes("flutter build web --release"));
  assert.ok(release.includes("flutter build apk --release"));
  assert.ok(release.includes("flutter build appbundle --release"));
  assert.ok(release.includes("retention-days: 45"));
});

test("PWA release declares standalone installation and safe install/update assets", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  const html = read("web/index.html");
  const prompt = read("web/install-prompt.js");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.ok(html.includes('name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"'));
  assert.ok(html.includes('<link rel="manifest" href="/manifest.json">'));
  assert.ok(prompt.includes("beforeinstallprompt"));
  assert.ok(prompt.includes("appinstalled"));
  assert.ok(prompt.includes("isStandalone"));
  assert.ok(prompt.includes("sessionStorage"));
});

test("built Web/PWA artifacts have a dedicated post-build verification gate", () => {
  const ci = read(".github/workflows/flutter-ci.yml");
  const verifier = read("tool/pwa_build_output_contract.test.cjs");
  assert.ok(ci.includes("node --test tool/pwa_build_output_contract.test.cjs"));
  assert.ok(verifier.includes("Missing compiled Flutter web entry point"));
  assert.ok(verifier.includes("Missing built PWA manifest"));
  assert.ok(verifier.includes("Missing built PWA icon"));
  assert.ok(verifier.includes("Missing Firebase background messaging worker"));
});
