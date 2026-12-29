const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const wd = path.join(root, ".github", "workflows");
const web = fs.readFileSync(path.join(wd, "flutter-ci.yml"), "utf8");
const android = fs.readFileSync(path.join(wd, "android-signed-release.yml"), "utf8");
const metadata = fs.readFileSync(path.join(wd, "android-release-metadata-tests.yml"), "utf8");
const ios = fs.readFileSync(path.join(wd, "ios-native-build.yml"), "utf8");
const hosting = fs.readFileSync(path.join(wd, "firebase-hosting-merge.yml"), "utf8");
const executionGate = fs.readFileSync(path.join(wd, "execution-verification-gate.yml"), "utf8");

test("Web/PWA CI tests the immutable pre-test candidate without rebuilding", () => {
  assert.match(web, /Web and PWA validation only/);
  assert.doesNotMatch(web, /flutter build web --release/);
  assert.match(executionGate, /name: Build X-MOOD PLATFORM Web\/PWA[\s\S]*?flutter build web --release/);
  assert.doesNotMatch(hosting, /flutter build web --release/);
  assert.match(web, /Download exact immutable candidate/);
  assert.match(web, /node --test tool\/pwa_build_output_contract.test.cjs tool\/branded_pwa_build_contract.test.cjs/);
  assert.match(web, /flutter analyze --no-fatal-infos/);
  assert.match(web, /flutter test --no-pub/);
  assert.doesNotMatch(web, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|xcodebuild|flutter build ios/i);
  assert.doesNotMatch(web, /MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64|XMOOD_PRODUCTION_ANDROID_FIREBASE_API_KEY/);
});

test("Android Release and metadata workflows remain blocked until explicit UI acceptance", () => {
  assert.match(android, /branches:\s*\[main\]/);
  assert.match(android, /ci-acceptance-gate:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
  assert.match(android, /signed-release:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
  assert.match(android, /flutter build apk --release/);
  assert.match(android, /flutter build appbundle --release/);
  assert.match(metadata, /metadata:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
});

test("iOS Native target remains blocked until explicit UI acceptance", () => {
  assert.match(ios, /runs-on: macos-15/);
  assert.match(ios, /ios:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
  assert.match(ios, /flutter build ios --release --no-codesign/);
});

test("workflow permissions are read-only except the explicitly gated Android release publisher", () => {
  const files = fs.readdirSync(wd).filter(name => /\.ya?ml$/.test(name));
  for (const name of files) {
    const source = fs.readFileSync(path.join(wd, name), "utf8");
    assert.match(source, /^permissions:\s*\n(?:^[ \t].*\n)+/m, name);
    assert.match(source, /^  contents:\s*read\s*$/m, name);
    if (name === "android-signed-release.yml") {
      const releaseJob = source.slice(source.indexOf("  signed-release:"));
      assert.match(releaseJob, /if: github\.actor == 'productionhome2022-hash' && github\.ref == 'refs\/heads\/main' && vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'[\s\S]*?contents: write/);
    } else {
      assert.doesNotMatch(source, /^\s+contents:\s*write\s*$/m, name);
    }
  }
});

test("Firebase Hosting uses one aggregate exact-SHA test gate and remains independent of deferred Native workflows", () => {
  assert.match(hosting, /workflows:\s*\n\s+- "Test Verification Gate"/);
  assert.match(hosting, /"Constitution Governance Gate\|push"/);
  assert.match(hosting, /TEST_GATE_RUN_ID/);
  assert.match(hosting, /test_gate_jobs/);
  assert.ok(hosting.includes("github.event.workflow_run.head_sha"));
  assert.ok(hosting.includes("BLOCKED_STALE_SHA"));
  const testGate = fs.readFileSync(path.join(wd, "test-verification-gate.yml"), "utf8");
  for (const required of [
    "Web/PWA CI — responsive validation and tests",
    "Full Safe Functions Emulator Regression",
    "X-MOOD Platform domain regression",
    "X-MOOD Platform economy regression",
    "X-MOOD media scanner regression",
  ]) assert.ok(testGate.includes('"' + required + '"'), "Test gate missing exact-SHA prerequisite: " + required);
  const staticGate = fs.readFileSync(path.join(wd, "execution-verification-gate.yml"), "utf8");
  for (const required of ["Dependency Security Audit", "Flutter lockfile validation", "CodeQL Static Security Analysis (read-only)"]) {
    assert.ok(staticGate.includes('"' + required + '"'), "Static gate missing exact-SHA prerequisite: " + required);
  }
  assert.doesNotMatch(hosting, /Android Signed Release|Android Release Metadata|iOS Native Build/);
});
