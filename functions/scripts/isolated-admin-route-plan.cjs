"use strict";

// Planning only. This module imports no Admin SDK, opens no sockets and issues
// no authorization. Existing Rules-only launcher and all Admin gates are unchanged.
const { PROJECT_ID, validateRouting } = require("./local-emulator-routing.cjs");
const EXACT = Object.freeze({ firestore: "127.0.0.1:8080", auth: "127.0.0.1:9099" });
const VALID = new Set(Object.keys(EXACT));
function block(reason) { throw new Error("ISOLATED_ADMIN_PLAN_BLOCKED:" + reason); }
function planAdminRoute(env, services) {
  if (!Array.isArray(services) || services.length === 0 || !services.includes("firestore") ||
      new Set(services).size !== services.length) block("INVALID_SERVICE_SCOPE");
  if (services.includes("storage")) block("PRODUCTION_STORAGE_RESOURCE_ID_UNVERIFIED");
  if (services.some(service=>!VALID.has(service))) block("UNSUPPORTED_SERVICE");
  if (env.FIREBASE_STORAGE_EMULATOR_HOST !== undefined || env.STORAGE_EMULATOR_HOST !== undefined ||
      env.FUNCTIONS_EMULATOR_HOST !== undefined || env.FIREBASE_FUNCTIONS_EMULATOR_HOST !== undefined) block("NON_SCOPE_ENDPOINT");
  if (env.FIREBASE_CONFIG !== undefined) {
    let c;
    try { c=JSON.parse(env.FIREBASE_CONFIG); } catch { block("INVALID_CONFIG"); }
    if (!c || typeof c!=="object" || Object.hasOwn(c,"storageBucket")) block("STORAGE_CONFIGURATION_FORBIDDEN");
  }
  if (!services.includes("auth") && env.FIREBASE_AUTH_EMULATOR_HOST !== undefined) block("NON_SCOPE_ENDPOINT");
  if (env.FIRESTORE_ENABLE_TRACING !== "off") block("TRACING_NOT_DISABLED");
  const route=validateRouting(env,services);
  if (route.projectId!==PROJECT_ID || Object.keys(route.endpoints).length!==services.length) block("EXACT_SCOPE_REQUIRED");
  for (const service of services) {
    const endpoint=route.endpoints[service];
    if (!endpoint || endpoint.host+":"+endpoint.port!==EXACT[service]) block("NON_EXACT_ENDPOINT");
  }
  return Object.freeze({
    projectId:PROJECT_ID, database:"(default)", endpoints:route.endpoints,
    actualRuntime:"NOT_RUN", adminClient:"BLOCKED", releaseAuthorized:false,
    prerequisites:[
      "EXACT_SOURCE_BOUND_SAME_PROCESS_OFFLINE_NAMESPACE_AND_DAEMONS",
      "EXPLICIT_CREDENTIAL_FREE_ADMIN_SERVICE_INJECTION",
      "PROVIDER_UNSUPPORTED_SERVICES_FAIL_CLOSED",
    ],
  });
}
function inspectAdminManifest(scripts) {
  const inventory = [];
  for (const [name,command] of Object.entries(scripts)) {
    if (typeof command !== "string" || !/\bfirebase\s+emulators:(?:exec|start)\b/.test(command)) continue;
    if (!command.startsWith("node scripts/verify-local-emulator-launch.cjs && ") ||
        scripts["pre"+name]!=="node scripts/verify-local-emulator-launch.cjs") block("MISSING_EXISTING_INTERLOCK:"+name);
    const project=[...command.matchAll(/--project\s+([^\s"']+)/g)];
    const scope=[...command.matchAll(/--only\s+([a-z,]+)/g)];
    if (project.length!==1 || project[0][1]!==PROJECT_ID || scope.length!==1) block("UNVERIFIED_COMMAND:"+name);
    const services=scope[0][1].split(",").sort();
    if (new Set(services).size!==services.length || !services.includes("firestore")) block("UNVERIFIED_SCOPE:"+name);
    const storage=services.includes("storage");
    if (services.some(s=>!VALID.has(s)&&s!=="storage")) block("UNVERIFIED_SCOPE:"+name);
    inventory.push({name,services,status:"BLOCKED",actualRuntime:"NOT_RUN",
      reason:storage?"PRODUCTION_STORAGE_RESOURCE_ID_UNVERIFIED":"VERIFIED_ADMIN_INJECTION_NOT_IMPLEMENTED",
      storageIndependent:!storage,releaseAuthorized:false});
  }
  if (!inventory.length) block("NO_EMULATOR_COMMANDS");
  return inventory.sort((a,b)=>a.name.localeCompare(b.name));
}
module.exports={planAdminRoute,inspectAdminManifest};
