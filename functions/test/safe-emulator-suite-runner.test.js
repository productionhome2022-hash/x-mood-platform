const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const packageJson = require("../package.json");

test("safe emulator runner covers the canonical manifest without invoking protected live suites", () => {
  const runner = path.join(__dirname, "../scripts/run-all-safe-emulator-tests.cjs");
  const result = spawnSync(process.execPath, [runner, "--list"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(result.stdout);
  assert.equal(plan.buildPreflight, "npm run build");
  assert.ok(plan.safeTests.includes("test"));
  assert.ok(plan.safeTests.includes("test:seeded-persona-interaction"));
  assert.ok(plan.safeTests.includes("test:store-catalog-integration"));
  assert.deepEqual(plan.buildIndependentTests, ["test:rules", "test:seed-accounts"]);
  assert.ok(plan.buildIndependentTests.every((name) => plan.safeTests.includes(name)));
  assert.ok(plan.buildDependentTests.every((name) => !plan.buildIndependentTests.includes(name)));
  assert.deepEqual(plan.protectedNotRun, [
    "test:media-signed-urls-http",
    "test:signed-urls-http",
    "test:retention-gcs",
    "test:media-scanner-live-e2e",
  ]);
  assert.ok(plan.safeTests.every((name) => typeof packageJson.scripts[name] === "string"));
  assert.ok(plan.safeTests.every((name) => !plan.protectedNotRun.includes(name)));
});

test("a failed TypeScript preflight skips dependent emulator suites but preserves independent checks", () => {
  const runner = path.join(__dirname, "../scripts/run-all-safe-emulator-tests.cjs");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmood-safe-runner-"));
  const npmPath = path.join(tempDir, "npm");
  const logPath = path.join(tempDir, "npm-invocations.log");
  fs.writeFileSync(npmPath, [
    "#!/usr/bin/env node",
    "const fs = require('node:fs');",
    "const args = process.argv.slice(2).join(' ');",
    "fs.appendFileSync(process.env.XMOOD_NPM_LOG, args + '\\n');",
    "process.exit(args === 'run build' ? 23 : 0);",
    "",
  ].join("\n"), { mode: 0o755 });
  try {
    const result = spawnSync(process.execPath, [runner], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: tempDir + path.delimiter + process.env.PATH,
        XMOOD_NPM_LOG: logPath,
      },
    });
    assert.equal(result.status, 1, result.stderr);
    const invocations = fs.readFileSync(logPath, "utf8").trim().split("\n");
    assert.deepEqual(invocations, [
      "run build",
      "run test:rules",
      "run test:seed-accounts",
    ]);
    const summaryStart = result.stdout.lastIndexOf("\n{");
    assert.notEqual(summaryStart, -1, result.stdout);
    const summary = JSON.parse(result.stdout.slice(summaryStart + 1));
    assert.equal(summary.preflight.exitCode, 23);
    assert.equal(summary.skippedReason,
      "TypeScript build prerequisite failed; dependent tests were not run.");
    assert.ok(summary.skipped.includes("test:featured-ad-reward-settlement-integration"));
    assert.ok(!summary.skipped.includes("test:rules"));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
