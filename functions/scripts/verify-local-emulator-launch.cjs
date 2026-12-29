"use strict";

// Temporary fail-closed execution interlock. This reads tracked local configuration
// only; it never runs Firebase, imports the SDK, reads credentials, or accesses
// network resources. Removing this interlock requires the isolated launcher and
// its in-process proof to have been implemented and independently validated.
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..", "..");
const PRODUCTION_PROJECT_ID = "mawda-app-2026";

function inspect() {
  const reasons = [];
  const readJson = name => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8")); }
    catch { reasons.push("UNREADABLE_OR_INVALID_CONFIG:" + name); return {}; }
  };
  const manifest = readJson("functions/package.json");
  const alias = readJson(".firebaserc");
  const firebase = readJson("firebase.json");
  const scripts = manifest.scripts || {};
  const targets = Object.entries(scripts).filter(([, cmd]) =>
    typeof cmd === "string" && /\bfirebase\s+emulators:(?:exec|start)\b/.test(cmd));
  if (targets.length === 0) reasons.push("EMULATOR_SCRIPT_INVENTORY_MISSING");
  for (const [name, cmd] of targets) {
    if (!cmd.startsWith("node scripts/verify-local-emulator-launch.cjs && ") ||
        scripts["pre" + name] !== "node scripts/verify-local-emulator-launch.cjs") {
      reasons.push("EMULATOR_LIFECYCLE_INTERLOCK_MISSING:" + name);
    }
    const ids = [...cmd.matchAll(/--project(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s"']+))/g)]
      .map(match => match[1] || match[2] || match[3]);
    if (ids.length !== 1 || ids[0] !== PRODUCTION_PROJECT_ID) {
      // Report the affected script, never an alternate project identifier.
      reasons.push("EMULATOR_PROJECT_ID_NOT_EXACT_PRODUCTION:" + name);
    }
  }
  const aliases = Object.values(alias.projects || {});
  if (aliases.length === 0 || aliases.some(value => value !== PRODUCTION_PROJECT_ID)) {
    reasons.push("FIREBASE_PROJECT_ALIAS_NOT_EXACT_PRODUCTION");
  }
  try {
    const source = fs.readFileSync(path.join(ROOT, "functions/scripts/test-emulator-backup-restore.cjs"), "utf8");
    const match = source.match(/const\s+projectId\s*=\s*["']([^"']+)["']/);
    if (!match || match[1] !== PRODUCTION_PROJECT_ID) reasons.push("BACKUP_RESTORE_PROJECT_ID_NOT_EXACT_PRODUCTION");
  } catch { reasons.push("BACKUP_RESTORE_SOURCE_UNREADABLE"); }
  for (const name of ["auth", "firestore", "storage", "functions"]) {
    const host = firebase.emulators?.[name]?.host;
    if (host !== "127.0.0.1") reasons.push("EXPLICIT_LOOPBACK_HOST_UNVERIFIED:" + name);
  }

  // These are current, deliberately non-overridable prerequisites. A separate
  // workflow or env flag cannot attest to the network namespace of a later
  // emulator process. The current execution path does not provide a verified
  // same-process isolated launcher or an independently verified Storage resource.
  // No test is skipped and reported successful; this is an actual BLOCKED exit.
  reasons.push("SAME_PROCESS_OFFLINE_ISOLATION_LAUNCHER_NOT_IMPLEMENTED_AND_VERIFIED");
  reasons.push("PRODUCTION_STORAGE_RESOURCE_ID_UNVERIFIED");
  reasons.push("ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED");
  return { emulatorScripts: targets.length, reasons };
}

function assertSafe() {
  const { emulatorScripts, reasons } = inspect();
  if (reasons.length > 0) {
    const error = new Error(
      "EMULATOR_EXECUTION_BLOCKED: inspected " + emulatorScripts + " emulator commands; no emulator or dependent release is authorized.\n" +
      reasons.map(reason => "BLOCKED: " + reason).join("\n")
    );
    error.code = "EMULATOR_EXECUTION_BLOCKED";
    throw error;
  }
  // Defensive: this temporary interlock must not silently become permissive
  // simply because a list or condition was edited incorrectly.
  throw new Error("EMULATOR_EXECUTION_BLOCKED: runtime isolation interlock has not been replaced by an independently verified launcher.");
}

if (require.main === module) {
  try { assertSafe(); }
  catch (error) {
    console.error(error.message);
    process.exitCode = 78;
  }
}
module.exports = { inspect, assertSafe };
