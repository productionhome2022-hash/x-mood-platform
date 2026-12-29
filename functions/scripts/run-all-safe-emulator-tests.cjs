"use strict";

const { spawnSync } = require("node:child_process");
const path = require("node:path");

const packageJson = require(path.join(__dirname, "..", "package.json"));
const manifest = packageJson.scripts && packageJson.scripts["test:all"];
if (typeof manifest !== "string") {
  throw new Error("functions/package.json must define the canonical test:all manifest.");
}

const commands = manifest.split(/\s*&&\s*/);
const manifestTests = commands.map((command) => {
  if (command === "npm test") return "test";
  const match = command.match(/^npm run ([A-Za-z0-9:_-]+)$/);
  if (!match) throw new Error("Unsupported command in test:all manifest: " + command);
  return match[1];
});

const additionalSafeTests = ["test:store-catalog-integration"];
const safeTests = [...new Set([...manifestTests, ...additionalSafeTests])];
const buildIndependentTests = ["test:rules", "test:seed-accounts"];
const sourceOnlyChecks = [
  "scripts/bootstrap-owner.cjs",
  "scripts/test-signed-urls-http.cjs",
  "scripts/test-retention-storage.cjs",
  "scripts/test-live-media-scanner-e2e.cjs",
  "scripts/scanner-callback-target.cjs",
];
const protectedNotRun = [
  "test:media-signed-urls-http",
  "test:signed-urls-http",
  "test:retention-gcs",
  "test:media-scanner-live-e2e",
];

const missingScripts = safeTests.filter((name) => typeof packageJson.scripts[name] !== "string");
if (missingScripts.length > 0) {
  throw new Error("Missing npm scripts: " + missingScripts.join(", "));
}
const accidentalProtectedTests = safeTests.filter((name) => protectedNotRun.includes(name));
if (accidentalProtectedTests.length > 0) {
  throw new Error("Protected live tests must not enter the safe emulator suite: " + accidentalProtectedTests.join(", "));
}
const missingIndependentTests = buildIndependentTests.filter((name) =>
  !safeTests.includes(name) || typeof packageJson.scripts[name] !== "string");
if (missingIndependentTests.length > 0) {
  throw new Error("Build-independent fallback tests must exist in the canonical safe manifest: " + missingIndependentTests.join(", "));
}

if (process.argv.includes("--list")) {
  process.stdout.write(JSON.stringify({
    buildPreflight: "npm run build",
    safeTests,
    buildIndependentTests,
    buildDependentTests: safeTests.filter((name) => !buildIndependentTests.includes(name)),
    sourceOnlyChecks,
    protectedNotRun,
  }, null, 2) + "\n");
  process.exit(0);
}

require("./verify-local-emulator-launch.cjs").assertSafe();

function runNpmTest(name) {
  console.log("\n=== RUN " + name + " ===");
  const result = spawnSync("npm", ["run", name], { stdio: "inherit", env: process.env });
  const exitCode = Number.isInteger(result.status) ? result.status : 1;
  console.log((exitCode === 0 ? "PASS " : "FAIL ") + name + " (exit " + exitCode + ")");
  return { name, exitCode, signal: result.signal || null, error: result.error ? result.error.message : null };
}

// Compile once before any test that imports generated Functions output. A failed
// compile must never allow emulator suites to execute against stale lib/ files.
console.log("\n=== BUILD PREFLIGHT: npm run build ===");
const build = spawnSync("npm", ["run", "build"], { stdio: "inherit", env: process.env });
const buildExitCode = Number.isInteger(build.status) ? build.status : 1;
if (buildExitCode !== 0) {
  console.log("FAIL build preflight (exit " + buildExitCode + ")");
  const independentResults = [];
  for (const script of sourceOnlyChecks) {
    console.log("\n=== SOURCE-ONLY CHECK: " + script + " ===");
    const result = spawnSync(process.execPath, ["--check", path.join(__dirname, "..", script)], {
      stdio: "inherit",
      env: process.env,
    });
    const exitCode = Number.isInteger(result.status) ? result.status : 1;
    independentResults.push({ name: "node --check " + script, exitCode, signal: result.signal || null });
  }
  for (const name of buildIndependentTests) independentResults.push(runNpmTest(name));
  const skipped = safeTests.filter((name) => !buildIndependentTests.includes(name));
  console.log(JSON.stringify({
    preflight: { name: "build", exitCode: buildExitCode, signal: build.signal || null },
    total: safeTests.length,
    passed: independentResults.filter((result) => result.exitCode === 0).length,
    failed: 1 + independentResults.filter((result) => result.exitCode !== 0).length,
    results: independentResults,
    skipped,
    skippedReason: "TypeScript build prerequisite failed; dependent tests were not run.",
    protectedNotRun,
  }, null, 2));
  process.exit(1);
}

const results = [];
for (const name of safeTests) results.push(runNpmTest(name));

const failures = results.filter((result) => result.exitCode !== 0);
console.log(JSON.stringify({
  preflight: { name: "build", exitCode: 0 },
  total: results.length,
  passed: results.length - failures.length,
  failed: failures.length,
  results,
  skipped: [],
  protectedNotRun,
}, null, 2));
process.exitCode = failures.length > 0 ? 1 : 0;
