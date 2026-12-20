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

test("Web/PWA CI builds and validates the web surface without swallowing native work", () => {
  assert.match(web, /Web and PWA validation only/);
  assert.match(web, /flutter build web --release/);
  assert.match(web, /flutter analyze --no-fatal-infos/);
  assert.match(web, /flutter test --no-pub/);
  assert.doesNotMatch(web, /phase-gated|Phase 1/i);
  assert.doesNotMatch(web, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|xcodebuild|flutter build ios/i);
});

test("Android Release workflow runs from main and verifies the original production signing identity", () => {
  assert.match(android, /branches:\s*\[main\]/);
  assert.match(android, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(android, /flutter build apk --release/);
  assert.match(android, /flutter build appbundle --release/);
  assert.match(android, /MAWDDA_IDENTITY_KEY_B64/);
  assert.match(android, /EXPECTED_CERT_SHA256/);
  assert.match(android, /com\.mawdda\.platform\.app/);
  assert.doesNotMatch(android, /DISABLED|PHASE_2_NOT_ACTIVE|if:\s*false/);
});

test("Android metadata contract tests run independently of phase gates", () => {
  assert.match(metadata, /python3 -m unittest discover -s tool -p 'test_android_release\*\.py'/);
  assert.doesNotMatch(metadata, /PHASE_|phase-gated|if:\s*false/i);
});

test("iOS Native target compiles on macOS without requiring App Store signing", () => {
  assert.match(ios, /runs-on: macos-15/);
  assert.match(ios, /flutter build ios --release --no-codesign/);
  assert.match(ios, /flutter analyze/);
  assert.doesNotMatch(ios, /PHASE_|phase-gated|if:\s*false/i);
});

test("active workflow files retain read-only repository permissions", () => {
  const files = fs.readdirSync(wd).filter(name => /\.ya?ml$/.test(name));
  for (const name of files) {
    const source = fs.readFileSync(path.join(wd, name), "utf8");
    assert.match(source, /^permissions:\s*\n(?:^[ \t].*\n)+/m, name);
    assert.match(source, /^\s+contents:\s*read\s*$/m, name);
    assert.doesNotMatch(source, /^\s+contents:\s*write\s*$/m, name);
  }
});

test("Firebase release gate depends on the parallel cross-platform verification set", () => {
  for (const required of [
    "Constitution Governance Gate",
    "Web/PWA CI — production browser build and validation",
    "Android Signed Release — Production APK/AAB",
    "Android Release Metadata Contract Tests",
    "iOS Native Build — unsigned device-ready compile",
    "Full Safe Functions Emulator Regression",
    "X-MOOD Platform domain regression",
    "X-MOOD Platform economy regression",
    "X-MOOD media scanner regression",
    "Dependency Security Audit",
    "Flutter lockfile validation",
    "CodeQL Static Security Analysis (read-only)",
    "CodeQL",
    "Push on main",
  ]) assert.ok(hosting.includes(required), "Missing exact-SHA prerequisite: " + required);
  assert.ok(hosting.includes("github.event.workflow_run.head_sha"));
  assert.ok(hosting.includes("BLOCKED_STALE_SHA"));
});
