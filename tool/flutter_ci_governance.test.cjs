const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/flutter-ci.yml"), "utf8");
const generator = fs.readFileSync(path.join(__dirname, "generate_native_app_icons.py"), "utf8");

test("Flutter CI is read-only and cannot create or push repository commits", () => {
  assert.match(workflow, /permissions:\s*\n\s+contents:\s*read\b/);
  assert.doesNotMatch(workflow, /contents:\s*write\b/);
  assert.doesNotMatch(workflow, /\bgit\s+(?:commit|push)\b/);
  assert.doesNotMatch(workflow, /Commit generated native launcher icons/);
  assert.doesNotMatch(workflow, /Commit refreshed Flutter dependency lockfile/);
});

test("Flutter CI enforces the committed lockfile and checks Android/PWA icon parity only", () => {
  assert.match(workflow, /flutter pub get --enforce-lockfile/);
  assert.match(workflow, /git diff --exit-code -- android\/app\/src\/main\/res web\/icons/);
  assert.doesNotMatch(workflow, /ios-simulator|flutter build ios|xcodebuild|Build iOS|Run iOS|iOS test/i);
});

test("Android and Web/PWA verification remain active while native iOS stays frozen", () => {
  assert.match(workflow, /flutter analyze --no-fatal-infos/);
  assert.match(workflow, /flutter test --no-pub/);
  assert.match(workflow, /flutter build apk --debug/);
  assert.match(workflow, /flutter build web --release/);
  assert.match(workflow, /android_pwa_distribution_contract\.test\.cjs/);
  assert.match(workflow, /pwa_build_output_contract\.test\.cjs/);
  assert.doesNotMatch(workflow, /flutter build ios|xcodebuild|ios-simulator/);
});

test("Android/PWA icon generation uses the complete approved logo and cannot touch iOS assets", () => {
  assert.match(generator, /SOURCE = ROOT \/ "assets" \/ "Xmodule platform logo web\.webp"/);
  assert.match(generator, /Image\.open\(SOURCE\)\.convert\("RGBA"\)/);
  assert.match(generator, /artwork\.resize\(output_size, Image\.Resampling\.LANCZOS\)/);
  assert.doesNotMatch(generator, /\.crop\s*\(/);
  assert.doesNotMatch(generator, /IOS_CATALOG|ios\/Runner|AppIcon\.appiconset/);
});

test("all active GitHub Actions workflows are repository-read-only", () => {
  const workflowsDirectory = path.join(root, ".github", "workflows");
  const workflowFiles = fs.readdirSync(workflowsDirectory)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();
  assert.ok(workflowFiles.length > 0, "active workflow files must exist");

  for (const name of workflowFiles) {
    const activeWorkflow = fs.readFileSync(path.join(workflowsDirectory, name), "utf8");
    const permissions = activeWorkflow.match(/^permissions:\s*\n((?:^[ \t].*\n)+)/m);
    assert.ok(permissions, name + " must declare explicit top-level permissions");
    assert.match(permissions[1], /^\s+contents:\s*read\s*$/m, name + " must set contents: read");
    assert.doesNotMatch(activeWorkflow, /^\s+contents:\s*write\s*$/m, name + " must not request contents: write");
    assert.doesNotMatch(activeWorkflow, /\bgit\s+(?:commit|push)\b/i, name + " must not commit or push");
    assert.doesNotMatch(activeWorkflow, /peter-evans\/create-pull-request|softprops\/action-gh-release|gh\s+release\s+create/i, name + " must not publish repository changes or releases");
  }
});
