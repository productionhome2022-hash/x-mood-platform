"use strict";

// Local-only routing preflight. No Firebase SDK, credentials, sockets, or network.
const fs = require("node:fs");
const os = require("node:os");
const PROJECT_ID = "mawda-app-2026";
const STORAGE_BUCKET = null; // No verified production bucket exists.
const PROJECT_VARS = ["GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT", "GCP_PROJECT", "FIREBASE_PROJECT", "FIREBASE_PROJECT_ID"];
const HOST_VARS = {
  firestore: ["FIRESTORE_EMULATOR_HOST"],
  auth: ["FIREBASE_AUTH_EMULATOR_HOST"],
  storage: ["FIREBASE_STORAGE_EMULATOR_HOST", "STORAGE_EMULATOR_HOST"],
  functions: ["FUNCTIONS_EMULATOR_HOST", "FIREBASE_FUNCTIONS_EMULATOR_HOST"],
};
const CLOUD_CREDENTIAL_VARS = ["GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_OAUTH_ACCESS_TOKEN", "CLOUDSDK_AUTH_ACCESS_TOKEN", "CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE", "FIREBASE_TOKEN", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"];
function refuse(reason) {
  const error = new Error("LOCAL_EMULATOR_BLOCKED:" + reason);
  error.code = "LOCAL_EMULATOR_BLOCKED";
  throw error;
}
function parseLoopback(value, variable) {
  if (typeof value !== "string") refuse(variable + "_MISSING");
  const scheme = variable === "STORAGE_EMULATOR_HOST" ? "http://" : "";
  if (!value.startsWith(scheme)) refuse(variable + "_NOT_LOOPBACK");
  const direct = value.slice(scheme.length);
  const m = /^127\.0\.0\.1:([1-9]\d{0,4})$/.exec(direct);
  if (!m || Number(m[1]) > 65535) refuse(variable + "_NOT_LOOPBACK");
  return Object.freeze({ host: "127.0.0.1", port: Number(m[1]) });
}
function validateRouting(env, services = []) {
  let sawProject = false;
  for (const name of PROJECT_VARS) {
    if (env[name] === undefined) continue;
    if (env[name] !== PROJECT_ID) refuse(name + "_PROJECT_MISMATCH");
    sawProject = true;
  }
  if (env.FIREBASE_CONFIG !== undefined) {
    let cfg;
    try { cfg = JSON.parse(env.FIREBASE_CONFIG); } catch { refuse("FIREBASE_CONFIG_INVALID"); }
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) refuse("FIREBASE_CONFIG_INVALID");
    for (const key of Object.keys(cfg)) {
      if (!["projectId", "project_id", "storageBucket"].includes(key)) refuse("FIREBASE_CONFIG_UNVERIFIED_FIELD");
    }
    for (const field of ["projectId", "project_id"]) {
      if (cfg[field] === undefined) continue;
      if (cfg[field] !== PROJECT_ID) refuse("FIREBASE_CONFIG_PROJECT_MISMATCH");
      sawProject = true;
    }
    if (cfg.storageBucket !== undefined && cfg.storageBucket !== STORAGE_BUCKET) refuse("STORAGE_BUCKET_UNVERIFIED");
  }
  if (!sawProject) refuse("PRODUCTION_PROJECT_ID_MISSING");
  for (const name of CLOUD_CREDENTIAL_VARS) if (env[name]) refuse(name + "_FORBIDDEN");
  for (const name of services) if (!Object.hasOwn(HOST_VARS, name)) refuse("UNKNOWN_SERVICE");
  if (services.includes("storage") && !STORAGE_BUCKET) refuse("PRODUCTION_STORAGE_BUCKET_UNVERIFIED");
  const endpoints = {};
  for (const [service, vars] of Object.entries(HOST_VARS)) {
    for (const variable of vars) {
      if (env[variable] === undefined) continue;
      const local = parseLoopback(env[variable], variable);
      if (endpoints[service] && endpoints[service].port !== local.port) refuse(service.toUpperCase() + "_HOST_MISMATCH");
      endpoints[service] = local;
    }
    if (services.includes(service) && !endpoints[service]) refuse(service.toUpperCase() + "_HOST_MISSING");
  }
  return Object.freeze({ projectId: PROJECT_ID, endpoints: Object.freeze(endpoints) });
}
function assertIsolation() {
  // The trusted launcher requires a new namespace, no external routes and no
  // capabilities. Recheck in each Node test process; do not trust a boolean flag.
  const outer = process.env.XMOOD_OUTER_NETNS;
  if (!outer || !/^\d+$/.test(outer)) refuse("OUTER_NAMESPACE_UNVERIFIED");
  const current = fs.readlinkSync("/proc/self/ns/net").match(/^net:\[(\d+)\]$/)?.[1];
  if (!current || current === outer) refuse("NETWORK_NAMESPACE_NOT_ISOLATED");
  const interfaces = fs.readFileSync("/proc/net/dev", "utf8").split("\n").slice(2)
    .map(line => line.split(":")[0].trim()).filter(Boolean);
  if (interfaces.length !== 1 || interfaces[0] !== "lo") refuse("NON_LOOPBACK_INTERFACE");
  if (!os.networkInterfaces().lo?.some(entry => entry.address === "127.0.0.1")) refuse("LOOPBACK_NOT_READY");
  const route4 = fs.readFileSync("/proc/net/route", "utf8").split("\n").slice(1).filter(Boolean);
  if (route4.some(line => { const [iface, dest, gateway] = line.trim().split(/\s+/); return iface !== "lo" || dest === "00000000" || gateway !== "00000000"; })) refuse("NONLOCAL_IPv4_ROUTE");
  const route6 = fs.readFileSync("/proc/net/ipv6_route", "utf8").split("\n").filter(Boolean);
  if (route6.some(line => line.trim().split(/\s+/).at(-1) !== "lo")) refuse("NONLOCAL_IPv6_ROUTE");
  const status = fs.readFileSync("/proc/self/status", "utf8");
  for (const key of ["CapEff", "CapBnd", "CapAmb"]) {
    if (!new RegExp("^" + key + ":\\s+0+$", "m").test(status)) refuse("CAPABILITIES_NOT_DROPPED");
  }
  if (!/^NoNewPrivs:\s+1$/m.test(status)) refuse("NEW_PRIVILEGES_NOT_BLOCKED");
  if (process.env.HOME !== "/home/sandbox" || fs.existsSync("/home/sandbox/.config/gcloud/application_default_credentials.json") || fs.existsSync("/root/.config/gcloud/application_default_credentials.json")) refuse("CREDENTIAL_FILES_NOT_ISOLATED");
}
function requireLocalRouting(services) {
  validateRouting(process.env, services);
  // Stage A only: proof helper is not a substitute for a verified launcher.
  // Never allow a direct test invocation or a spoofed environment flag to
  // authorize Firebase SDK imports until offline isolation is independently
  // verified on the actual execution runner.
  refuse("SAME_PROCESS_OFFLINE_ISOLATION_LAUNCHER_NOT_VERIFIED");
}
function requireVerifiedStorageBucket() {
  if (!STORAGE_BUCKET) refuse("PRODUCTION_STORAGE_BUCKET_UNVERIFIED");
  return STORAGE_BUCKET;
}
function requireInjectedAdminClient(services) {
  if (services.includes("storage")) requireVerifiedStorageBucket();
  validateRouting(process.env, services);
  // No ADC, service account credential or synthetic RSA signer is acceptable.
  // A provider-independent local client adapter/injection into the business
  // handlers is still required. Never fall back to initializeApp() or a live SDK.
  refuse("ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED");
}
function blockProtectedLiveProbe() {
  refuse("PROTECTED_LIVE_PROBE_REQUIRES_SEPARATE_VERIFIED_AUTHORIZATION_AND_RESOURCE");
}
module.exports = { PROJECT_ID, validateRouting, requireLocalRouting, requireVerifiedStorageBucket, requireInjectedAdminClient, blockProtectedLiveProbe };
