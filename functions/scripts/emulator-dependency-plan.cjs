"use strict";
// Inventory only: never starts an emulator, imports an SDK, uses credentials,
// or claims PASS. An absent provider resource only blocks affected tests;
// other independent checks remain runnable without opening any release gate.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const supported = new Set(["auth", "firestore", "storage", "functions", "database"]);
function plan(scripts) {
  const commands = (scripts["test:all"] || "").split(/\s*&&\s*/).map(cmd => {
    if (cmd === "npm test") return "test";
    const m = /^npm run ([A-Za-z0-9:_-]+)$/.exec(cmd);
    if (!m) throw Error("UNKNOWN_CANONICAL_TEST_COMMAND");
    return m[1];
  });
  const targets = [...new Set([...commands, "test:store-catalog-integration"])];
  const allEmulatorScripts = Object.keys(scripts).filter(n => /\bfirebase\s+emulators:(?:exec|start)\b/.test(scripts[n]));
  if (allEmulatorScripts.some(n => !targets.includes(n))) throw Error("UNINVENTORIED_EMULATOR_SCRIPT");
  const rows = targets.map(name => {
    const cmd = scripts[name];
    if (typeof cmd !== "string") throw Error("MISSING_CANONICAL_TEST:" + name);
    if (name === "test") {
      if (!cmd.includes("node --test test/*.test.js") || !cmd.includes("verify-local-emulator-launch.cjs")) throw Error("MIXED_SUITE_CHANGED");
      return {name, classification:"MIXED_REQUIRES_SPLIT", dependencies:["same-process-offline-launcher","injected-admin-client","review-individual-test-imports"], status:"BLOCKED"};
    }
    if (name === "test:emulator-backup-restore") {
      if (cmd !== "node scripts/test-emulator-backup-restore.cjs") throw Error("BACKUP_RESTORE_COMMAND_CHANGED");
      return {name,classification:"EMULATOR",services:["firestore","storage"],dependencies:["same-process-offline-launcher","verified-production-storage-id","review-backup-restore-isolation"],status:"BLOCKED"};
    }
    const match = /\bfirebase\s+emulators:exec\b[^"]*?--only\s+([a-z,]+)\s+--project\s+mawda-app-2026\b/.exec(cmd);
    if (!match || !cmd.includes("verify-local-emulator-launch.cjs") || scripts["pre"+name] !== "node scripts/verify-local-emulator-launch.cjs") throw Error("UNCLASSIFIED_OR_UNGUARDED_TEST:" + name);
    const services = match[1].split(",");
    if (new Set(services).size!==services.length || services.some(s=>!supported.has(s))) throw Error("UNKNOWN_SERVICE_DEPENDENCY:" + name);
    const dependencies = ["same-process-offline-launcher"];
    if (name!=="test:rules") dependencies.push("injected-admin-client");
    if (services.includes("storage")) dependencies.push("verified-production-storage-id");
    return {name,classification:"EMULATOR",services,dependencies,status:"BLOCKED"};
  });
  return {status:"INVENTORY_ONLY", releaseAuthorized:false, actualEmulatorExecuted:false, rows};
}
if (require.main===module) console.log(JSON.stringify(plan(JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).scripts),null,2));
module.exports={plan};
