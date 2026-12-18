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
test("Firebase release gates exact-SHA resources and refuses stale or partial deployments", () => {
  assert.ok(hosting.includes("workflow_run:"));
  assert.ok(hosting.includes("github.event.workflow_run.head_sha"));
  assert.ok(hosting.includes("BLOCKED_STALE_SHA"));
  assert.ok(hosting.includes("echo \"baseline_sha=$baseline_sha\""));
  assert.ok(hosting.includes("candidate_sha"));
  assert.equal((hosting.match(/^jobs:/gm) || []).length, 1);
  assert.ok(hosting.includes("resource_plan:"));
  assert.ok(hosting.includes("deploy_firestore:"));
  assert.equal((hosting.match(/^  build_web:$/gm) || []).length, 1);
  assert.equal((hosting.match(/^  deploy_production:$/gm) || []).length, 1);
  assert.equal((hosting.match(/^  verify_all_gates:$/gm) || []).length, 1);
  assert.ok(hosting.includes("git merge-base --is-ancestor"));
  assert.ok(hosting.includes("firestore_safe=false"));
  assert.ok(hosting.includes("fetch-depth: 0"));
  assert.ok(hosting.includes("baseline_sha"));
  assert.ok(hosting.includes("Last successfully deployed Hosting SHA"));
  assert.ok(hosting.includes('git diff --name-only "$BASELINE_SHA" "$SHA"'));
  assert.doesNotMatch(hosting, /git diff --name-only "\\$SHA\\^" "\\$SHA"/);
  assert.ok(hosting.includes("cancel-in-progress: false"));
  assert.ok(hosting.includes("current_main"));
  assert.ok(hosting.includes("Plan resource changes since the last successful deployment"));
  assert.ok(hosting.includes("Classify all changed production resources"));
  assert.ok(hosting.includes("BLOCKED_DEPENDENCY_COHERENCE"));
  assert.ok(hosting.includes("needs.resource_plan.outputs.hosting_changed == 'true'"));
  assert.ok(hosting.includes("needs.resource_plan.outputs.firestore_changed == 'true'"));
  assert.ok(hosting.includes("needs.resource_plan.outputs.hosting_safe == 'true'"));
  assert.ok(hosting.includes("needs.deploy_firestore.result == 'success'"));
  for (const required of [
    "Constitution Governance Gate", "Flutter Web and PWA CI (Native platforms frozen)",
    "Full Safe Functions Emulator Regression", "X-MOOD Platform domain regression",
    "X-MOOD Platform economy regression", "X-MOOD media scanner regression",
    "Dependency Security Audit", "Flutter lockfile validation",
    "CodeQL Static Security Analysis (read-only)", "CodeQL", "Push on main",
  ]) assert.ok(hosting.includes(required), "Missing exact-SHA prerequisite: " + required);
  assert.ok(hosting.includes("firebase deploy --only hosting --project mawda-app-2026"));
  assert.ok(hosting.includes("firestore:rules") && hosting.includes("firestore:indexes"));
  assert.ok(hosting.includes("BLOCKED_COST_OR_BILLING") && hosting.includes("BLOCKED_UNKNOWN_RESOURCE_ID"));
  assert.ok(hosting.includes("secrets.FIREBASE_TOKEN"));
  assert.ok(hosting.includes("Install pinned Firebase CLI"));
  assert.doesNotMatch(hosting, /confirm_production_deploy|workflow_dispatch:/);
  assert.equal(fs.existsSync(path.join(wd, "firebase-hosting-merge.yml.locked-super-owner-only")), false);
});
