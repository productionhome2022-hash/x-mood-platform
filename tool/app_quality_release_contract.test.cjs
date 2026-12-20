const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const constitutionPath = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md";

test("application quality and parallel platform requirements remain in the current Constitution", () => {
  const constitution = read(constitutionPath);
  for (const phrase of [
    "معيار الجودة التشغيلية والأداء لتطبيق Android",
    "Core Web Vitals",
    "بوابة جودة التطبيقات والبناء والتوزيع متعددة المنصات",
    "مصفوفة القبول الإلزامية لكل حزمة إصدار",
    "معيار هندسة الإصدار الموحد ومنع تكرار فشل البناء عبر التطبيقات",
    "عدم ضمان الخلو المطلق من الأعطال",
    "واجهتان لتطبيق واحد",
    "Web/PWA وAndroid Native وiOS Native بالتوازي",
    "أجهزة فعلية",
    "X-MOOD PLATFORM",
    "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-20261221-FINAL",
  ]) assert.ok(constitution.includes(phrase), "Missing current constitutional requirement: " + phrase);
  assert.doesNotMatch(constitution, /بعد قبول المرحلة الأولى|المرحلة الثانية فقط|المرحلة الثالثة|PHASE_[123]_/i);
});

test("Web/PWA CI performs locked dependency, analysis, test and production web build", () => {
  const ci = read(".github/workflows/flutter-ci.yml");
  assert.match(ci, /Web and PWA validation only/);
  assert.match(ci, /flutter pub get --enforce-lockfile/);
  assert.match(ci, /flutter analyze --no-fatal-infos/);
  assert.match(ci, /flutter test --no-pub/);
  assert.match(ci, /flutter build web --release/);
  assert.doesNotMatch(ci, /phase-gated|Phase 1/i);
});

test("PWA release declares standalone installation and safe install/update assets", () => {
  const manifest = JSON.parse(read("web/manifest.json"));
  const html = read("web/index.html");
  const prompt = read("web/install-prompt.js");
  const downloads = read("lib/widgets/x_mood_app_downloads.dart");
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
  assert.ok(!prompt.includes("showAutomaticPrompt"));
  assert.ok(!prompt.includes('position:"fixed"'));
  assert.ok(downloads.includes("_installPromptAvailable"));
  assert.ok(downloads.includes("Install the platform on my device"));
  assert.ok(html.includes('id="x-mood-web-bootstrap"'));
  assert.ok(html.includes("flutter-first-frame"));
});

test("Android and iOS native builds are separate, parallel, and protected", () => {
  const android = read(".github/workflows/android-signed-release.yml");
  const ios = read(".github/workflows/ios-native-build.yml");
  assert.ok(android.includes("flutter build apk --release"));
  assert.ok(android.includes("MAWDDA_IDENTITY_KEY_B64"));
  assert.ok(ios.includes("flutter build ios --release --no-codesign"));
});
