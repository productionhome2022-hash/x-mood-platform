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

test("Flutter CI enforces the committed lockfile and checks generated icon parity", () => {
  assert.match(workflow, /flutter pub get --enforce-lockfile/);
  assert.match(workflow, /git diff --exit-code -- android\/app\/src\/main\/res ios\/Runner\/Assets\.xcassets\/AppIcon\.appiconset web\/icons/);
});

test("native icon generation uses the complete approved source logo without cropping", () => {
  assert.match(generator, /SOURCE = ROOT \/ "assets" \/ "Xmodule platform logo web\.webp"/);
  assert.match(generator, /Image\.open\(SOURCE\)\.convert\("RGBA"\)/);
  assert.match(generator, /artwork\.resize\(output_size, Image\.Resampling\.LANCZOS\)/);
  assert.doesNotMatch(generator, /\.crop\s*\(/);
});

test("all active GitHub Actions workflows are repository-read-only", () => {
  const workflowsDirectory = path.join(root, ".github", "workflows");
  const workflowFiles = fs.readdirSync(workflowsDirectory)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();
  assert.ok(workflowFiles.length > 0, "active workflow files must exist");

  for (const name of workflowFiles) {
    const workflow = fs.readFileSync(path.join(workflowsDirectory, name), "utf8");
    const permissions = workflow.match(/^permissions:\s*\n((?:^[ \t].*\n)+)/m);
    assert.ok(permissions, name + " must declare explicit top-level permissions");
    assert.match(permissions[1], /^\s+contents:\s*read\s*$/m, name + " must set contents: read");
    assert.doesNotMatch(workflow, /^\s+contents:\s*write\s*$/m, name + " must not request contents: write");
    assert.doesNotMatch(workflow, /\bgit\s+(?:commit|push)\b/i, name + " must not commit or push");
    assert.doesNotMatch(workflow, /peter-evans\/create-pull-request|softprops\/action-gh-release|gh\s+release\s+create/i, name + " must not publish repository changes or releases");
  }
});
