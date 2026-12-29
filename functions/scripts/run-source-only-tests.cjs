"use strict";

// No emulator or release authorization. Enumerate existing local unit tests
// separately from the Firebase SDK integration entrypoints that intentionally
// require a proven launcher and injected Admin client.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const names = fs.readdirSync(path.join(root, "test"))
  .filter(name => name.endsWith(".test.js")).sort();
const expectedBlocked = [
  "p02-cross-feature-integration.test.js",
  "p02-end-to-end-cross-feature.test.js",
  "p02-entrypoints-audit.test.js",
  "p02-full-platform-integration.test.js",
  "p02-handlers-and-workflows.test.js",
  "p02-real-callable-handlers.test.js",
  "p02a-real-handlers-audit.test.js",
].sort();
const directAdminGuard = /^localRouting\.requireInjectedAdminClient\(\["firestore"\]\);$/m;
const blocked = names.filter(name => directAdminGuard.test(fs.readFileSync(path.join(root, "test", name), "utf8")));
if (JSON.stringify(blocked) !== JSON.stringify(expectedBlocked)) {
  throw new Error("Unreviewed source-only integration inventory; no tests invoked");
}
const protectedLive = ["gcs-signed-url.http.test.js"];
if (!protectedLive.every(name => names.includes(name))) {
  throw new Error("Unreviewed protected live test inventory; no tests invoked");
}
const sourceTests = names.filter(name => !blocked.includes(name) && !protectedLive.includes(name));
if (sourceTests.length === 0) throw new Error("Empty source test inventory");
// A newly added test is not automatically safe merely because it lacks an
// integration guard. Review its dependency and side-effect boundaries before
// adding it to this independently committed source-only manifest.
const reviewed = JSON.parse(fs.readFileSync(path.join(__dirname, "source-only-test-inventory.json"), "utf8"));
if (!Array.isArray(reviewed) || JSON.stringify(reviewed) !== JSON.stringify(sourceTests)) {
  throw new Error("Unreviewed source-only test inventory; no tests invoked");
}
const plan = {
  scope: "SOURCE_ONLY",
  sourceTests,
  blocked: blocked.map(file => ({file, status:"BLOCKED", reason:"verified isolated Admin client injection unavailable", actualRuntime:"NOT_RUN"})),
  protectedNotRun: protectedLive.map(file => ({file, status:"BLOCKED", reason:"protected live probe", actualRuntime:"NOT_RUN"})),
  releaseAuthorized: false,
};
if (process.argv.includes("--list")) {
  console.log(JSON.stringify(plan, null, 2));
} else {
  console.log(JSON.stringify(plan, null, 2));
  const result = spawnSync(process.execPath, ["--test", ...sourceTests.map(name => path.join("test", name))], {
    cwd: root, stdio: "inherit", env: process.env,
  });
  const resultCode = Number.isInteger(result.status) ? result.status : 1;
  console.log(JSON.stringify({
    scope: "SOURCE_ONLY", sourceStatus: resultCode === 0 ? "PASS" : "FAIL",
    sourceExitCode: resultCode, blocked: plan.blocked, protectedNotRun: plan.protectedNotRun, releaseAuthorized: false,
  }, null, 2));
  process.exitCode = resultCode;
}
