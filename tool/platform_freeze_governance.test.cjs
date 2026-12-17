const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const wd = path.join(root, ".github", "workflows");
test("frozen Android release workflows cannot execute", () => {
  for (const name of ["android-signed-release.yml", "android-release-metadata-tests.yml"]) {
    const source = fs.readFileSync(path.join(wd, name), "utf8");
    assert.match(source, /DISABLED.*FROZEN_BY_SUPER_OWNER/);
    assert.match(source, /if:\\s*false/);
    assert.doesNotMatch(source, /flutter build apk|apksigner|upload-artifact|create-release/i);
  }
});
test("Web/PWA workflow contains no native build or signing path", () => {
  const source = fs.readFileSync(path.join(wd, "flutter-ci.yml"), "utf8");
  assert.match(source, /Web and PWA validation only/);
  assert.doesNotMatch(source, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|xcodebuild|flutter build ios|generate_native_app_icons|patch_android_plugin/i);
});
