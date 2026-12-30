"use strict";

const fs = require("node:fs");
const os = require("node:os");
const { PROJECT_ID, validateRouting } = require("./local-emulator-routing.cjs");
const PORT = 8080;
function fail(reason) { throw new Error("ISOLATED_FIRESTORE_PRIVATE_COMPOSITION_BLOCKED:" + reason); }
function planPrivateCompositionRoute(env) {
  if (env.FIREBASE_CONFIG !== undefined || env.FIREBASE_DATABASE_EMULATOR_HOST !== undefined) fail("NON_SCOPE_CONFIGURATION_FORBIDDEN");
  const route = validateRouting(env, ["firestore"]);
  if (route.projectId !== PROJECT_ID || route.endpoints.firestore.host !== "127.0.0.1" || route.endpoints.firestore.port !== PORT) fail("ENDPOINT_NOT_EXACT");
  if (env.FIREBASE_AUTH_EMULATOR_HOST || env.FIREBASE_STORAGE_EMULATOR_HOST || env.STORAGE_EMULATOR_HOST || env.FUNCTIONS_EMULATOR_HOST || env.FIREBASE_FUNCTIONS_EMULATOR_HOST) fail("NON_FIRESTORE_EMULATOR_FORBIDDEN");
  if (env.FIRESTORE_ENABLE_TRACING !== "off") fail("TRACING_NOT_DISABLED");
  return route;
}
const namespaces = ["net","mnt","pid"];
function inode(pid, name) {
  return fs.readlinkSync("/proc/" + pid + "/ns/" + name).match(/^\w+:\[(\d+)\]$/)?.[1];
}
function validateDaemonEnvironment(raw) {
  const expected = Object.freeze({ PATH: "/usr/sbin:/usr/bin", HOME: "/home/sandbox", LC_ALL: "C" });
  const seen = new Set();
  if (typeof raw !== "string" || !raw.endsWith("\0")) fail("DAEMON_ENV_MALFORMED");
  for (const entry of raw.slice(0,-1).split("\0")) {
    const separator = entry.indexOf("=");
    if (separator <= 0) fail("DAEMON_ENV_MALFORMED");
    const name = entry.slice(0, separator);
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(name)) fail("DAEMON_ENV_MALFORMED_NAME");
    if (!Object.hasOwn(expected, name)) fail("DAEMON_ENV_NOT_MINIMAL:" + name);
    if (seen.has(name)) fail("DAEMON_ENV_DUPLICATE:" + name);
    if (entry.slice(separator + 1) !== expected[name]) fail("DAEMON_ENV_VALUE_MISMATCH:" + name);
    seen.add(name);
  }
  for (const name of Object.keys(expected)) if (!seen.has(name)) fail("DAEMON_ENV_MISSING:" + name);
}
function requireVerifiedPrivateCompositionRoute() {
  const route = planPrivateCompositionRoute(process.env);
  if (process.env.XMOOD_FIRESTORE_PRIVATE_COMPOSITION_MODE !== "same-process-local-only") fail("LAUNCHER_MODE_MISSING");
  const emulatorPid = process.env.XMOOD_FIRESTORE_JAVA_PID;
  if (!/^[1-9]\d*$/.test(emulatorPid || "")) fail("EMULATOR_PID_MISSING");
  for (const name of namespaces) {
    const tag = name.toUpperCase();
    const current = inode("self", name), daemon = inode(emulatorPid, name);
    const outer = process.env["XMOOD_PROOF_OUTER_" + tag], expected = process.env["XMOOD_PROOF_INNER_" + tag];
    if (!current || !daemon || !outer || !expected || current !== expected || daemon !== expected || current === outer) fail("NAMESPACE_NOT_SHARED_AND_FRESH:" + name);
  }
  if (!process.getuid || process.getuid() === 0 || String(process.getuid()) !== process.env.XMOOD_PROOF_UID) fail("UID_NOT_ISOLATED");
  for (const pid of ["self", emulatorPid]) {
    const status = fs.readFileSync("/proc/" + pid + "/status", "utf8");
    const uids=status.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/m)?.slice(1);
    if (!uids || uids.some(uid=>uid!==process.env.XMOOD_PROOF_UID)) fail("DAEMON_OR_PROCESS_UID_MISMATCH");
    for (const field of ["CapInh","CapPrm","CapEff","CapBnd","CapAmb"]) {
      if (!new RegExp("^" + field + ":\\s+0+$","m").test(status)) fail("CAPABILITIES_NOT_DROPPED");
    }
    if (!/^NoNewPrivs:\s+1$/m.test(status)) fail("NEW_PRIVILEGES_NOT_BLOCKED");
  }
  const daemonCmd = fs.readFileSync("/proc/"+emulatorPid+"/cmdline","utf8").split("\0");
  const expectedCmd = ["/runtime/java/bin/java","-Djava.net.preferIPv4Stack=true","-Duser.language=en","-Duser.home=/home/sandbox","-Djava.io.tmpdir=/tmp","-jar","/runtime/firestore.jar","--host","127.0.0.1","--port","8080","--project_id",PROJECT_ID,"--single_project_mode","true","--rules","/work/firestore.rules",""];
  if (JSON.stringify(daemonCmd)!==JSON.stringify(expectedCmd) || fs.readlinkSync("/proc/"+emulatorPid+"/exe")!=="/runtime/java/bin/java") fail("DAEMON_COMMAND_MISMATCH");
  const allowed = new Set(["PATH","HOME","LC_ALL","PWD","SHLVL","_","GCLOUD_PROJECT","FIREBASE_PROJECT_ID","FIRESTORE_EMULATOR_HOST","FIRESTORE_ENABLE_TRACING","XMOOD_FIRESTORE_PRIVATE_COMPOSITION_MODE","XMOOD_FIRESTORE_JAVA_PID","XMOOD_PROOF_UID","XMOOD_PROOF_OUTER_NET","XMOOD_PROOF_OUTER_MNT","XMOOD_PROOF_OUTER_PID","XMOOD_PROOF_INNER_NET","XMOOD_PROOF_INNER_MNT","XMOOD_PROOF_INNER_PID","NODE_TEST_CONTEXT"]);
  for (const name of Object.keys(process.env)) if (!allowed.has(name)) fail("UNEXPECTED_ENV_NAME");
  validateDaemonEnvironment(fs.readFileSync("/proc/" + emulatorPid + "/environ","utf8"));
  if (process.env.HOME !== "/home/sandbox") fail("HOME_NOT_ISOLATED");
  for (const forbidden of ["/workspace","/github","/home/runner","/var","/opt","/usr/local","/root/.config","/home/sandbox/.config","/etc/gcloud","/run/docker.sock"]) {
    if (fs.existsSync(forbidden)) fail("CREDENTIAL_PATH_NOT_ISOLATED");
  }
  const mounts = fs.readFileSync("/proc/self/mountinfo", "utf8").split("\n").map(line=>line.split(" "));
  for (const target of ["/","/tmp","/run","/home","/root","/work","/input","/runtime","/etc","/dev"]) {
    if (!mounts.some(fields=>fields[4]===target && fields[fields.indexOf("-")+1]==="tmpfs")) fail("TMPFS_MOUNT_NOT_PROVEN");
  }
  for (const target of ["/runtime/node","/runtime/java","/runtime/firestore.jar","/work/functions/node_modules","/work/firestore.rules","/work/functions/test/rules/firestore-private-composition.test.js","/work/functions/scripts/local-emulator-routing.cjs","/work/functions/scripts/verified-firestore-private-composition-preflight.cjs","/work/functions/storage/private-storage.mjs","/work/functions/storage/firestore-quota-ledger.mjs","/work/functions/storage/supabase-private-service.mjs","/work/functions/storage/supabase-rest-transport.mjs","/work/functions/storage/supabase-workload-credential.mjs","/work/functions/storage/private-retention-worker.mjs","/work/functions/storage/retention-queue-ledger.mjs","/work/functions/storage/supplemental-queue-bridge.mjs","/work/functions/storage/supabase-canonical-adapter.mjs","/work/functions/src/media-quota.ts"]) {
    if (!mounts.some(fields=>fields[4]===target && fields[5].split(",").includes("ro"))) fail("READONLY_INPUT_NOT_PROVEN");
  }
  const interfaces = os.networkInterfaces();
  if (Object.keys(interfaces).length !== 1 || !interfaces.lo?.some(x=>x.address==="127.0.0.1")) fail("NOT_LOOPBACK_ONLY");
  const route4 = fs.readFileSync("/proc/net/route","utf8").split("\n").slice(1).filter(Boolean);
  if (route4.some(line=>{const [iface,dest,gateway]=line.trim().split(/\s+/);return iface!=="lo"||dest==="00000000"||gateway!=="00000000";})) fail("NONLOCAL_IPV4_ROUTE");
  const route6 = fs.readFileSync("/proc/net/ipv6_route","utf8").split("\n").filter(Boolean);
  if (route6.some(line=>line.trim().split(/\s+/).at(-1)!=="lo")) fail("NONLOCAL_IPV6_ROUTE");
  // Verify the actual listener is numeric IPv4 loopback, not wildcard.
  const listen = file => fs.readFileSync(file,"utf8").split("\n").slice(1).filter(Boolean).map(line=>line.trim().split(/\s+/)).filter(fields=>fields[3]==="0A").map(fields=>fields[1]);
  const tcp4=listen("/proc/net/tcp"), tcp6=listen("/proc/net/tcp6");
  if (!tcp4.includes("0100007F:1F90") || tcp4.some(addr=>!addr.startsWith("0100007F:")) || tcp6.length) fail("EMULATOR_LISTENER_NOT_LOOPBACK_ONLY");
  const rows=fs.readFileSync("/proc/net/tcp","utf8").split("\n").slice(1).filter(Boolean).map(line=>line.trim().split(/\s+/)).filter(fields=>fields[3]==="0A"&&fields[1]==="0100007F:1F90");
  if(rows.length!==1||!/^\d+$/.test(rows[0][9]||"")) fail("DAEMON_LISTENER_INODE_MISSING");
  const expectedSocket="socket:["+rows[0][9]+"]";
  const owned=fs.readdirSync("/proc/"+emulatorPid+"/fd").some(fd=>{try{return fs.readlinkSync("/proc/"+emulatorPid+"/fd/"+fd)===expectedSocket;}catch{return false;}});
  if(!owned)fail("DAEMON_LISTENER_NOT_OWNED");
  console.log("SAME_PROCESS_FIRESTORE_PRIVATE_COMPOSITION_PREFLIGHT_PASS");
  return route;
}
module.exports = { planPrivateCompositionRoute, validateDaemonEnvironment, requireVerifiedPrivateCompositionRoute };
