"use strict";

const fs = require("node:fs");
const os = require("node:os");
const { PROJECT_ID, validateRouting } = require("./local-emulator-routing.cjs");
const PORT = 8080;
function fail(reason) { throw new Error("ISOLATED_AUTH_FIRESTORE_BUSINESS_BLOCKED:" + reason); }
function planAuthFirestoreRoute(env) {
  if (env.FIREBASE_CONFIG !== undefined || env.FIREBASE_DATABASE_EMULATOR_HOST !== undefined) fail("NON_SCOPE_CONFIGURATION_FORBIDDEN");
  const route = validateRouting(env, ["firestore", "auth"]);
  if (route.projectId !== PROJECT_ID || route.endpoints.firestore.host !== "127.0.0.1" || route.endpoints.firestore.port !== PORT || route.endpoints.auth.host !== "127.0.0.1" || route.endpoints.auth.port !== 9099 || Object.keys(route.endpoints).length !== 2) fail("ENDPOINT_NOT_EXACT");
  if (["FIREBASE_STORAGE_EMULATOR_HOST","STORAGE_EMULATOR_HOST","FUNCTIONS_EMULATOR_HOST","FIREBASE_FUNCTIONS_EMULATOR_HOST"].some(name=>env[name]!==undefined)) fail("NON_AUTH_FIRESTORE_EMULATOR_FORBIDDEN");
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
// The exact hash-verified Firestore 1.22.0 JAR's GrpcServer.start() creates
// an internal server on InetSocketAddress(configuredHost, 0), then routes the
// fixed proxy to that kernel-assigned port. Hosted observation confirmed it;
// no new SDK route or arbitrary loopback listener may be admitted.
function parseKernelEphemeralRange(rangeRaw,reservedRaw) {
  const match=typeof rangeRaw==="string"&&rangeRaw.match(/^([1-9]\d{0,4})[ \t]+([1-9]\d{0,4})\n?$/);
  if(!match)fail("KERNEL_EPHEMERAL_RANGE_INVALID");
  const lower=Number(match[1]),upper=Number(match[2]);
  if(lower<1024||upper>65535||lower>upper)fail("KERNEL_EPHEMERAL_RANGE_INVALID");
  if(typeof reservedRaw!=="string"||!/^([1-9]\d{0,4}(-[1-9]\d{0,4})?(,[1-9]\d{0,4}(-[1-9]\d{0,4})?)*)?\n?$/.test(reservedRaw))fail("KERNEL_RESERVED_PORTS_INVALID");
  const reserved=reservedRaw.trim()?reservedRaw.trim().split(",").map(token=>{
    const [a,b]=token.split("-").map(Number),end=b===undefined?a:b;
    if(a<1||end>65535||a>end)fail("KERNEL_RESERVED_PORTS_INVALID");
    return [a,end];
  }):[];
  return {lower,upper,reserved};
}
function validateListenerInventory(tcp4Raw, tcp6Raw, javaSockets, authSockets,rangeRaw,reservedRaw,expectedBackendPort) {
  const rows = raw => raw.split("\n").slice(1).filter(Boolean).map(line=>line.trim().split(/\s+/)).filter(fields=>fields[3]==="0A");
  const tcp4 = rows(tcp4Raw), tcp6 = rows(tcp6Raw);
  const expected = new Map([
    ["0100007F:1F90",javaSockets], // Java Firestore 8080
    ["0100007F:238B",authSockets], // Node Auth 9099
    ["0100007F:23BE",javaSockets], // Java WebSocket 9150
    ["0100007F:23BF",javaSockets], // Java WebChannel 9151
  ]);
  if (tcp6.length || tcp4.length!==expected.size+1 || tcp4.some(row=>!/^0100007F:[0-9A-F]{4}$/.test(row[1]||""))) fail("EMULATOR_LISTENER_SCOPE_NOT_EXACT");
  const extra=tcp4.filter(row=>!expected.has(row[1]));
  if(extra.length!==1)fail("EMULATOR_LISTENER_SCOPE_NOT_EXACT");
  const backendPort=Number.parseInt(extra[0][1].slice(9),16),kernel=parseKernelEphemeralRange(rangeRaw,reservedRaw);
  if(backendPort<kernel.lower||backendPort>kernel.upper||kernel.reserved.some(([a,b])=>backendPort>=a&&backendPort<=b))fail("INTERNAL_GRPC_PORT_OUTSIDE_KERNEL_RANGE");
  if(String(backendPort)!==expectedBackendPort)fail("INTERNAL_GRPC_PORT_CHANGED");
  expected.set(extra[0][1],javaSockets);
  const inodes=new Set();
  for(const [address,ownerSockets] of expected){
    const matches=tcp4.filter(row=>row[1]===address);
    if(matches.length!==1||!/^[1-9]\d*$/.test(matches[0][9]||"")||inodes.has(matches[0][9])) fail("DAEMON_LISTENER_INODE_MISSING");
    const inode=matches[0][9];inodes.add(inode);
    if(!ownerSockets.has("socket:["+inode+"]")) fail("DAEMON_LISTENER_NOT_OWNED");
    if((ownerSockets===javaSockets?authSockets:javaSockets).has("socket:["+inode+"]")) fail("DAEMON_LISTENER_OWNER_AMBIGUOUS");
  }
  return backendPort;
}
// Diagnostic-only projection of actual kernel LISTEN rows. Never expose
// raw addresses, inodes, descriptors, PIDs, or credentials. This cannot admit
// any listener or affect validateListenerInventory's deny-by-default contract.
function describeListenerInventory(tcp4Raw,tcp6Raw,javaSockets,authSockets) {
  const result=[];
  for(const [family,raw,n] of [["ipv4",tcp4Raw,8],["ipv6",tcp6Raw,32]]){
    const rows=raw.split("\n").slice(1).filter(Boolean).map(line=>line.trim().split(/\s+/)).filter(fields=>fields[3]==="0A");
    if(rows.length>16) return ["LISTENER_DIAGNOSTIC inventory=WITHHELD_EXCESS_COUNT"];
    for(const fields of rows){
      const match=fields[1]?.match(new RegExp("^([A-F0-9]{"+n+"}):([A-F0-9]{4})$"));
      const port=match?Number.parseInt(match[2],16):0;
      if(!match||port<1||!/^[1-9]\d*$/.test(fields[9]||""))return ["LISTENER_DIAGNOSTIC inventory=MALFORMED_OR_UNAVAILABLE"];
      const address=match[1];
      const addressClass=/^0+$/.test(address)?"wildcard":
        family==="ipv4"?(address.endsWith("7F")?"loopback":"other"):
        address==="00000000000000000000000001000000"?"loopback":
        /^0000000000000000FFFF0000[0-9A-F]{6}7F$/.test(address)?"mapped_loopback":"other";
      const socket="socket:["+fields[9]+"]",java=javaSockets.has(socket),auth=authSockets.has(socket);
      const owner=java?(auth?"both":"firestore_only"):(auth?"auth_only":"unknown");
      result.push(`LISTENER_DIAGNOSTIC family=${family} address_class=${addressClass} port=${port} owner=${owner}`);
    }
  }
  return result.length?result:["LISTENER_DIAGNOSTIC inventory=EMPTY"];
}
function diagnoseActualListeners(javaPid,authPid) {
  try {
    if(![javaPid,authPid].every(p=>/^[1-9]\d*$/.test(p||""))||javaPid===authPid)fail("DIAGNOSTIC_PID_INVALID");
    for(const name of namespaces){
      const current=inode("self",name);
      if(!current||inode(javaPid,name)!==current||inode(authPid,name)!==current)fail("DIAGNOSTIC_NAMESPACE_MISMATCH");
    }
    const uid=String(process.getuid());
    if(uid==="0")fail("DIAGNOSTIC_UID_INVALID");
    for(const p of [javaPid,authPid]){
      const ids=fs.readFileSync("/proc/"+p+"/status","utf8").match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/m)?.slice(1);
      if(!ids||ids.some(id=>id!==uid))fail("DIAGNOSTIC_UID_MISMATCH");
    }
    return describeListenerInventory(fs.readFileSync("/proc/net/tcp","utf8"),fs.readFileSync("/proc/net/tcp6","utf8"),daemonSockets(javaPid),daemonSockets(authPid));
  }catch{return ["LISTENER_DIAGNOSTIC inventory=UNAVAILABLE"];}
}
function daemonSockets(pid) {
  return new Set(fs.readdirSync("/proc/"+pid+"/fd").flatMap(fd=>{try{return [fs.readlinkSync("/proc/"+pid+"/fd/"+fd)];}catch{return [];}}));
}
function requireVerifiedAuthFirestoreRoute() {
  const route = planAuthFirestoreRoute(process.env);
  if (process.env.XMOOD_AUTH_FIRESTORE_BUSINESS_MODE !== "same-process-local-only") fail("LAUNCHER_MODE_MISSING");
  const emulatorPid = process.env.XMOOD_FIRESTORE_JAVA_PID, authPid = process.env.XMOOD_AUTH_DAEMON_PID;
  if (![emulatorPid,authPid].every(p=>/^[1-9]\d*$/.test(p||"")) || emulatorPid===authPid) fail("EMULATOR_PID_MISSING_OR_SAME");
  for (const name of namespaces) {
    const tag = name.toUpperCase();
    const current = inode("self", name), daemon = inode(emulatorPid, name), authDaemon=inode(authPid,name);
    const outer = process.env["XMOOD_PROOF_OUTER_" + tag], expected = process.env["XMOOD_PROOF_INNER_" + tag];
    if (!current || !daemon || !authDaemon || !outer || !expected || current !== expected || daemon !== expected || authDaemon !== expected || current === outer) fail("NAMESPACE_NOT_SHARED_AND_FRESH:" + name);
  }
  if (!process.getuid || process.getuid() === 0 || String(process.getuid()) !== process.env.XMOOD_PROOF_UID) fail("UID_NOT_ISOLATED");
  for (const pid of ["self", emulatorPid, authPid]) {
    const status = fs.readFileSync("/proc/" + pid + "/status", "utf8");
    const uids=status.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/m)?.slice(1);
    if (!uids || uids.some(uid=>uid!==process.env.XMOOD_PROOF_UID)) fail("DAEMON_OR_PROCESS_UID_MISMATCH");
    for (const field of ["CapInh","CapPrm","CapEff","CapBnd","CapAmb"]) {
      if (!new RegExp("^" + field + ":\\s+0+$","m").test(status)) fail("CAPABILITIES_NOT_DROPPED");
    }
    if (!/^NoNewPrivs:\s+1$/m.test(status)) fail("NEW_PRIVILEGES_NOT_BLOCKED");
  }
  const allowed = new Set(["PATH","HOME","LC_ALL","PWD","SHLVL","_","GCLOUD_PROJECT","FIREBASE_PROJECT_ID","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST","FIRESTORE_ENABLE_TRACING","XMOOD_AUTH_FIRESTORE_BUSINESS_MODE","XMOOD_FIRESTORE_JAVA_PID","XMOOD_AUTH_DAEMON_PID","XMOOD_PROOF_INTERNAL_GRPC_PORT","XMOOD_PROOF_UID","XMOOD_PROOF_OUTER_NET","XMOOD_PROOF_OUTER_MNT","XMOOD_PROOF_OUTER_PID","XMOOD_PROOF_INNER_NET","XMOOD_PROOF_INNER_MNT","XMOOD_PROOF_INNER_PID","NODE_TEST_CONTEXT"]);
  for (const name of Object.keys(process.env)) if (!allowed.has(name)) fail("UNEXPECTED_ENV_NAME");
  validateDaemonEnvironment(fs.readFileSync("/proc/" + emulatorPid + "/environ","utf8"));
  validateDaemonEnvironment(fs.readFileSync("/proc/" + authPid + "/environ","utf8"));
  const authCmd=fs.readFileSync("/proc/"+authPid+"/cmdline","utf8").split("\0");
  const expectedAuth=["/runtime/node","/work/functions/scripts/isolated-auth-daemon.cjs",process.env.XMOOD_PROOF_OUTER_NET,process.env.XMOOD_PROOF_OUTER_MNT,process.env.XMOOD_PROOF_OUTER_PID,process.env.XMOOD_PROOF_UID,""];
  if(JSON.stringify(authCmd)!==JSON.stringify(expectedAuth)||fs.readlinkSync("/proc/"+authPid+"/exe")!=="/runtime/node")fail("AUTH_DAEMON_COMMAND_MISMATCH");
  const javaCmd=fs.readFileSync("/proc/"+emulatorPid+"/cmdline","utf8").split("\0");
  const expectedJava=["/runtime/java/bin/java","-Djava.net.preferIPv4Stack=true","-Duser.language=en","-Duser.home=/home/sandbox","-Djava.io.tmpdir=/tmp","-jar","/runtime/firestore.jar","--host","127.0.0.1","--port","8080","--websocket_port","9150","--webchannel_port","9151","--project_id","mawda-app-2026","--single_project_mode","true","--rules","/work/firestore.rules",""];
  if(JSON.stringify(javaCmd)!==JSON.stringify(expectedJava)||fs.readlinkSync("/proc/"+emulatorPid+"/exe")!=="/runtime/java/bin/java")fail("JAVA_DAEMON_COMMAND_MISMATCH");
  if (process.env.HOME !== "/home/sandbox") fail("HOME_NOT_ISOLATED");
  for (const forbidden of ["/workspace","/github","/home/runner","/var","/opt","/usr/local","/root/.config","/home/sandbox/.config","/etc/gcloud","/run/docker.sock"]) {
    if (fs.existsSync(forbidden)) fail("CREDENTIAL_PATH_NOT_ISOLATED");
  }
  const mounts = fs.readFileSync("/proc/self/mountinfo", "utf8").split("\n").map(line=>line.split(" "));
  for (const target of ["/","/tmp","/run","/home","/root","/work","/input","/runtime","/etc","/dev"]) {
    if (!mounts.some(fields=>fields[4]===target && fields[fields.indexOf("-")+1]==="tmpfs")) fail("TMPFS_MOUNT_NOT_PROVEN");
  }
  for (const target of ["/runtime/node","/runtime/java","/runtime/firestore.jar","/work/functions/node_modules","/work/firestore.rules","/work/functions/test/integration/email-verification-renewal.integration.test.js","/work/functions/lib","/work/functions/scripts/local-emulator-routing.cjs","/work/functions/scripts/verified-auth-firestore-business-preflight.cjs","/work/functions/scripts/isolated-auth-daemon.cjs"]) {
    if (!mounts.some(fields=>fields[4]===target && fields[5].split(",").includes("ro"))) fail("READONLY_INPUT_NOT_PROVEN");
  }
  const interfaces = os.networkInterfaces();
  if (Object.keys(interfaces).length !== 1 || !interfaces.lo?.some(x=>x.address==="127.0.0.1")) fail("NOT_LOOPBACK_ONLY");
  const route4 = fs.readFileSync("/proc/net/route","utf8").split("\n").slice(1).filter(Boolean);
  if (route4.some(line=>{const [iface,dest,gateway]=line.trim().split(/\s+/);return iface!=="lo"||dest==="00000000"||gateway!=="00000000";})) fail("NONLOCAL_IPV4_ROUTE");
  const route6 = fs.readFileSync("/proc/net/ipv6_route","utf8").split("\n").filter(Boolean);
  if (route6.some(line=>line.trim().split(/\s+/).at(-1)!=="lo")) fail("NONLOCAL_IPV6_ROUTE");
  const backendPort=validateListenerInventory(fs.readFileSync("/proc/net/tcp","utf8"),fs.readFileSync("/proc/net/tcp6","utf8"),daemonSockets(emulatorPid),daemonSockets(authPid),fs.readFileSync("/proc/sys/net/ipv4/ip_local_port_range","utf8"),fs.readFileSync("/proc/sys/net/ipv4/ip_local_reserved_ports","utf8"),process.env.XMOOD_PROOF_INTERNAL_GRPC_PORT);
  console.log("PINNED_FIRESTORE_INTERNAL_GRPC_SOCKET_PROVEN port="+backendPort+" owner=firestore_only family=ipv4 address_class=loopback");
  console.log("SAME_PROCESS_AUTH_FIRESTORE_BUSINESS_PREFLIGHT_PASS");
  return route;
}
module.exports = { planAuthFirestoreRoute, validateDaemonEnvironment, parseKernelEphemeralRange, validateListenerInventory, describeListenerInventory, diagnoseActualListeners, requireVerifiedAuthFirestoreRoute };
