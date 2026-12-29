const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const wd = path.join(root, ".github", "workflows");

test("Android Native Release is mechanically gated on responsive Web/PWA acceptance", () => {
  const source = fs.readFileSync(path.join(wd, "android-signed-release.yml"), "utf8");
  assert.match(source, /branches:\s*\[main\]/);
  assert.match(source, /flutter build apk --release/);
  assert.match(source, /MAWDDA_IDENTITY_KEY_B64/);
  assert.match(source, /EXPECTED_CERT_SHA256/);
  assert.match(source, /ci-acceptance-gate:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
  assert.match(source, /signed-release:[\s\S]*?vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
});

test("Web/PWA CI is independent of Android and iOS native build toolchains", () => {
  const source = fs.readFileSync(path.join(wd, "flutter-ci.yml"), "utf8");
  assert.match(source, /Web and PWA validation only/);
  assert.doesNotMatch(source, /flutter build web --release/);
  const hosting = fs.readFileSync(path.join(wd, "firebase-hosting-merge.yml"), "utf8");
  const gate = fs.readFileSync(path.join(wd, "execution-verification-gate.yml"), "utf8");
  assert.match(gate, /name: Build X-MOOD PLATFORM Web\/PWA[\s\S]*?flutter build web --release/);
  assert.doesNotMatch(hosting, /flutter build web --release/);
  assert.doesNotMatch(source, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|xcodebuild|flutter build ios|GoogleService-Info\.plist|google-services\.json/i);
});

test("iOS Native build is mechanically gated on responsive Web/PWA acceptance", () => {
  const source = fs.readFileSync(path.join(wd, "ios-native-build.yml"), "utf8");
  assert.match(source, /runs-on: macos-15/);
  assert.match(source, /flutter build ios --release --no-codesign/);
  assert.match(source, /vars\.XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED == 'true'/);
});
