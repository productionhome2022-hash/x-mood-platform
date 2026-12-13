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

if (process.argv.includes("--list")) {
  process.stdout.write(JSON.stringify({ safeTests, protectedNotRun }, null, 2) + "\n");
  process.exit(0);
}

const results = [];
for (const name of safeTests) {
  console.log("\n=== RUN " + name + " ===");
  const result = spawnSync("npm", ["run", name], { stdio: "inherit", env: process.env });
  const exitCode = Number.isInteger(result.status) ? result.status : 1;
  results.push({ name, exitCode, signal: result.signal || null, error: result.error ? result.error.message : null });
  console.log((exitCode === 0 ? "PASS " : "FAIL ") + name + " (exit " + exitCode + ")");
}

const failures = results.filter((result) => result.exitCode !== 0);
console.log(JSON.stringify({
  total: results.length,
  passed: results.length - failures.length,
  failed: failures.length,
  results,
  protectedNotRun,
}, null, 2));
process.exitCode = failures.length > 0 ? 1 : 0;
