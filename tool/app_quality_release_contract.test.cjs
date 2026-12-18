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
    "المرحلة الأولى: Web/PWA",
    "المرحلة الثانية: Android Native",
    "المرحلة الثالثة: iOS Native",
    "واجهتان لتطبيق واحد",
    "Web/PWA فقط",
  ]) assert.ok(constitution.includes(phrase), "Missing constitutional quality requirement: " + phrase);
  assert.ok(constitution.includes("XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL"));
});

test("active Flutter CI is isolated to Web/PWA during native-platform freeze", () => {
  const ci = read(".github/workflows/flutter-ci.yml");
  assert.match(ci, /Web and PWA validation only/);
  assert.match(ci, /flutter pub get --enforce-lockfile/);
  assert.match(ci, /flutter analyze --no-fatal-infos/);
  assert.match(ci, /flutter test --no-pub/);
  assert.match(ci, /flutter build web --release/);
  assert.doesNotMatch(ci, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|generate_native_app_icons|patch_android_plugin|xcodebuild|flutter build ios/i);
});

test("PWA release declares standalone installation and safe install/update assets", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  const html = read("web/index.html");
  const prompt = read("web/install-prompt.js");
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
  const html = read("web/index.html");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.ok(html.includes('name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"'));
  assert.ok(html.includes('<link rel="manifest" href="/manifest.json">'));
  assert.ok(prompt.includes("beforeinstallprompt"));
  assert.ok(prompt.includes("appinstalled"));
  assert.ok(prompt.includes("isStandalone"));
  assert.ok(prompt.includes("requestInstall"));
  assert.ok(prompt.includes("promptResult = event.prompt();"));
  assert.ok(prompt.includes("navigator.getInstalledRelatedApps"));
  assert.ok(prompt.includes('window.addEventListener("appinstalled"'));
  assert.ok(downloads.includes("_installPromptAvailable"));
  assert.ok(downloads.includes("Install the platform on my device"));
  assert.ok(!prompt.includes("showAutomaticPrompt"));
  assert.ok(!prompt.includes('position:"fixed"'));
  assert.ok(html.includes('id="x-mood-web-bootstrap"'));
  assert.ok(html.includes('flutter-first-frame'));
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
