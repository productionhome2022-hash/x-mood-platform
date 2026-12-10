const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");
const packageJson = require("../package.json");

test("safe emulator runner covers the canonical manifest without invoking protected live suites", () => {
  const runner = path.join(__dirname, "../scripts/run-all-safe-emulator-tests.cjs");
  const result = spawnSync(process.execPath, [runner, "--list"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(result.stdout);
  assert.ok(plan.safeTests.includes("test"));
  assert.ok(plan.safeTests.includes("test:seeded-persona-interaction"));
  assert.ok(plan.safeTests.includes("test:store-catalog-integration"));
  assert.deepEqual(plan.protectedNotRun, [
    "test:media-signed-urls-http",
    "test:signed-urls-http",
    "test:retention-gcs",
    "test:media-scanner-live-e2e",
  ]);
  assert.ok(plan.safeTests.every((name) => typeof packageJson.scripts[name] === "string"));
  assert.ok(plan.safeTests.every((name) => !plan.protectedNotRun.includes(name)));
});
