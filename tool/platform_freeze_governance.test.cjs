const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const wd = path.join(root, ".github", "workflows");

test("Android Native Release builds are active on main and owner-key protected", () => {
  const source = fs.readFileSync(path.join(wd, "android-signed-release.yml"), "utf8");
  assert.match(source, /branches:\s*\[main\]/);
  assert.match(source, /flutter build apk --release/);
  assert.match(source, /MAWDDA_IDENTITY_KEY_B64/);
  assert.match(source, /EXPECTED_CERT_SHA256/);
  assert.doesNotMatch(source, /DISABLED|PHASE_2_NOT_ACTIVE|if:\s*false/);
});

test("Web/PWA workflow has a focused web build and does not replace native builds", () => {
  const source = fs.readFileSync(path.join(wd, "flutter-ci.yml"), "utf8");
  assert.match(source, /Web and PWA validation only/);
  assert.match(source, /flutter build web --release/);
  assert.doesNotMatch(source, /phase-gated|Phase 1/i);
  assert.doesNotMatch(source, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|xcodebuild|flutter build ios/i);
});

test("iOS native compile proceeds on macOS without requiring store signing", () => {
  const source = fs.readFileSync(path.join(wd, "ios-native-build.yml"), "utf8");
  assert.match(source, /runs-on: macos-15/);
  assert.match(source, /flutter build ios --release --no-codesign/);
});
