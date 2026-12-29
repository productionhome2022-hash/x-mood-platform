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

test("unverified emulator preflight refuses before invoking npm or running dependent suites", () => {
  const runner = path.join(__dirname, "../scripts/run-all-safe-emulator-tests.cjs");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmood-safe-runner-"));
  const npmPath = path.join(tempDir, "npm");
  const logPath = path.join(tempDir, "npm-invocations.log");
  fs.writeFileSync(npmPath, [
    "#!/usr/bin/env node",
    "require('node:fs').appendFileSync(process.env.XMOOD_NPM_LOG, 'unexpected npm invocation\\n');",
    "process.exit(23);",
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
    assert.match(result.stderr, /EMULATOR_EXECUTION_BLOCKED/);
    assert.match(result.stderr, /SAME_PROCESS_OFFLINE_ISOLATION_LAUNCHER_NOT_IMPLEMENTED_AND_VERIFIED/);
    assert.match(result.stderr, /PRODUCTION_STORAGE_RESOURCE_ID_UNVERIFIED/);
    assert.match(result.stderr, /ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED/);
    assert.equal(fs.existsSync(logPath), false, "preflight must not invoke even the fake npm");
    assert.doesNotMatch(result.stdout, /BUILD PREFLIGHT|=== RUN|PASS /);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("source-only runner inventories blocked integration and protected live probes separately", () => {
  const script = path.join(__dirname, "../scripts/run-source-only-tests.cjs");
  const result = spawnSync(process.execPath, [script, "--list"], {encoding:"utf8"});
  assert.equal(result.status, 0, result.stderr);
  const plan=JSON.parse(result.stdout);
  assert.equal(plan.scope,"SOURCE_ONLY");
  assert.equal(plan.releaseAuthorized,false);
  assert.equal(plan.blocked.length,7);
  assert.deepEqual(plan.protectedNotRun.map(x=>x.file),["gcs-signed-url.http.test.js"]);
  for(const entry of [...plan.blocked,...plan.protectedNotRun]){
    assert.equal(entry.status,"BLOCKED");
    assert.equal(entry.actualRuntime,"NOT_RUN");
    assert.ok(!plan.sourceTests.includes(entry.file));
  }
  assert.ok(plan.sourceTests.includes("safe-emulator-suite-runner.test.js"));
  assert.match(packageJson.scripts.test,/verify-local-emulator-launch\.cjs && node --test/);
  assert.match(packageJson.scripts["test:source-only"],/run-source-only-tests\.cjs/);
  assert.doesNotMatch(packageJson.scripts["test:all"],/source-only/);
});
test("protected GCS test denies a caller-supplied bucket before an SDK request",()=>{
  const protectedFile=path.join(__dirname,"gcs-signed-url.http.test.js");
  const result=spawnSync(process.execPath,["--test",protectedFile],{
    env:{x_mood_GCS_HTTP_TEST_BUCKET:"unit-negative-only"},encoding:"utf8",
  });
  assert.equal(result.status,1);
  assert.match(result.stdout + result.stderr,/PROTECTED_LIVE_PROBE_REQUIRES_SEPARATE_VERIFIED_AUTHORIZATION_AND_RESOURCE/);
});
