const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..");
const wd = path.join(root, ".github", "workflows");
const web = fs.readFileSync(path.join(wd, "flutter-ci.yml"), "utf8");
const release = fs.readFileSync(path.join(wd, "android-signed-release.yml"), "utf8");
const metadata = fs.readFileSync(path.join(wd, "android-release-metadata-tests.yml"), "utf8");
test("active Flutter CI is Web/PWA-only", () => {
  assert.match(web, /Web and PWA validation only/);
  assert.match(web, /flutter build web --release/);
  assert.doesNotMatch(web, /flutter build apk|flutter build appbundle|gradle|aapt|apksigner|generate_native_app_icons|patch_android_plugin/i);
  assert.doesNotMatch(web, /flutter build ios|xcodebuild|codesign|provisioning/i);
});
test("Android workflows are disabled under the owner freeze", () => {
  for (const source of [release, metadata]) {
    assert.match(source, /DISABLED.*FROZEN_BY_SUPER_OWNER/);
    assert.match(source, /if:\s*false/);
    assert.doesNotMatch(source, /flutter build apk|flutter build appbundle|gradle assemble|gradle bundle|apksigner/i);
  }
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

const hosting = fs.readFileSync(path.join(wd, "firebase-hosting-merge.yml"), "utf8");
test("Firebase Hosting release is active but production deployment requires separate Super Owner approval", () => {
  assert.ok(hosting.includes("workflow_dispatch:"));
  assert.ok(hosting.includes("confirm_production_deploy:"));
  assert.ok(hosting.includes("default: false"));
  assert.ok(hosting.includes("github.actor == 'productionhome2022-hash'"));
  assert.ok(hosting.includes("github.ref == 'refs/heads/main'"));
  assert.ok(hosting.includes("firebase deploy --only hosting --project mawda-app-2026"));
  assert.ok(hosting.includes("secrets.FIREBASE_TOKEN"));
  assert.doesNotMatch(hosting, /^  push:/m);
  assert.doesNotMatch(hosting, /firebase deploy --only (?:functions|firestore|storage)/);
  assert.equal(fs.existsSync(path.join(wd, "firebase-hosting-merge.yml.locked-super-owner-only")), false);
});
