"use strict";
// Independent RTDB-only same-process proof. No Firebase SDK, Admin SDK,
// provider request, credentials or emulator launch in this module.
const fs=require("node:fs");
const os=require("node:os");
const PROJECT_ID="mawda-app-2026";
const NAMESPACE="mawda-app-2026-default-rtdb";
const PRODUCTION_URL="https://mawda-app-2026-default-rtdb.europe-west1.firebasedatabase.app";
const LOCAL_URL="http://127.0.0.1:9000/?ns=mawda-app-2026-default-rtdb";
const HOST="127.0.0.1",PORT=9000;
const RULES_PATH="/work/functions/test/rules/rtdb-locked.rules.json";
const BINDING_PATH="/work/functions/test/rules/rtdb-runtime-binding.json";
const JAR_SHA="b70d99344caf17c98b6f910fa8f6edf32a7c016cb1035e8915f70d38901eb97f";
const JAR_SIZE=34495935;
function fail(reason){throw new Error("ISOLATED_RTDB_RULES_BLOCKED:"+reason)}
function exactKeys(v,keys){return v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join("|")===keys.slice().sort().join("|")}
function validateBinding(v){
 if(!exactKeys(v,["projectId","namespace","productionDatabaseURL","localDatabaseURL","emulator","rules"])||
  v.projectId!==PROJECT_ID||v.namespace!==NAMESPACE||v.productionDatabaseURL!==PRODUCTION_URL||
  v.localDatabaseURL!==LOCAL_URL||v.rules!=="functions/test/rules/rtdb-locked.rules.json"||
  !exactKeys(v.emulator,["host","port","onlyService","version","size","sha256"])||
  v.emulator.host!==HOST||v.emulator.port!==PORT||v.emulator.onlyService!=="database"||
  v.emulator.version!=="4.11.2"||v.emulator.size!==JAR_SIZE||v.emulator.sha256!==JAR_SHA) fail("BINDING_NOT_EXACT");
 return Object.freeze({projectId:PROJECT_ID,namespace:NAMESPACE,databaseURL:LOCAL_URL,host:HOST,port:PORT});
}
function validateLockedRules(v){
 if(!exactKeys(v,["rules"])||!exactKeys(v.rules,[".read",".write"])||v.rules[".read"]!==false||v.rules[".write"]!==false)fail("RULES_NOT_DENY_ALL");
 return true;
}
function planRtdbRulesRoute(env,binding){
 const result=validateBinding(binding);
 if(env.GCLOUD_PROJECT!==PROJECT_ID||env.FIREBASE_PROJECT_ID!==PROJECT_ID||
   env.FIREBASE_DATABASE_EMULATOR_HOST!==HOST+":"+PORT||env.XMOOD_RTDB_INSTANCE!==NAMESPACE)fail("ENV_IDENTITY_NOT_EXACT");
 for(const name of ["FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST","FIREBASE_STORAGE_EMULATOR_HOST","STORAGE_EMULATOR_HOST","FUNCTIONS_EMULATOR_HOST","FIREBASE_FUNCTIONS_EMULATOR_HOST","FIREBASE_EMULATOR_HUB","FIREBASE_CONFIG","GOOGLE_APPLICATION_CREDENTIALS","HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","http_proxy","https_proxy","all_proxy"])
  if(Object.hasOwn(env,name))fail("OTHER_RESOURCE_OR_CREDENTIAL_ENV");
 return result;
}
const allowedPaths=new Set(["/.settings/rules.json","/.json","/__xmood_isolated_rules_fixture__/sentinel.json"]);
function rtdbLocalEndpoint(path){
 if(!allowedPaths.has(path))fail("LOCAL_PATH_NOT_ALLOWED");
 const u=new URL("http://"+HOST+":"+PORT+path);
 u.searchParams.set("ns",NAMESPACE);
 if(u.origin!=="http://127.0.0.1:9000"||u.searchParams.get("ns")!==NAMESPACE)fail("LOCAL_URL_NOT_EXACT");
 return u.href;
}
const names=["net","mnt","pid"];
function inode(pid,name){return fs.readlinkSync("/proc/"+pid+"/ns/"+name).match(/^\w+:\[(\d+)\]$/)?.[1]}
function validateDaemonEnvironment(raw){
 const expected={PATH:"/usr/sbin:/usr/bin",HOME:"/home/sandbox",LC_ALL:"C"};
 const seen=new Set();
 if(typeof raw!=="string"||!raw.endsWith("\0"))fail("DAEMON_ENV_MALFORMED");
 for(const row of raw.slice(0,-1).split("\0")){
  const i=row.indexOf("="),name=row.slice(0,i);
  if(i<=0||!Object.hasOwn(expected,name)||seen.has(name)||row.slice(i+1)!==expected[name])fail("DAEMON_ENV_NOT_EXACT");
  seen.add(name);
 }
 if(Object.keys(expected).some(k=>!seen.has(k)))fail("DAEMON_ENV_MISSING");
}
const exactDaemonArgv=["/runtime/java/bin/java","-Djava.net.preferIPv4Stack=true","-Duser.language=en","-Duser.home=/home/sandbox","-Djava.io.tmpdir=/tmp","-jar","/runtime/rtdb.jar","--host","127.0.0.1","--port","9000","--single_project_mode","Error"];
function validateDaemonCommand(raw){
 if(typeof raw!=="string"||!raw.endsWith("\0")||JSON.stringify(raw.slice(0,-1).split("\0"))!==JSON.stringify(exactDaemonArgv))fail("DAEMON_COMMAND_NOT_EXACT");
}
function requireVerifiedRtdbRulesRoute(){
 const env=process.env;
 if(env.XMOOD_RTDB_RULES_MODE!=="same-process-local-only")fail("LAUNCHER_MODE_MISSING");
 const route=planRtdbRulesRoute(env,JSON.parse(fs.readFileSync(BINDING_PATH,"utf8")));
 validateLockedRules(JSON.parse(fs.readFileSync(RULES_PATH,"utf8")));
 const pid=env.XMOOD_RTDB_JAVA_PID;
 if(!/^[1-9]\d*$/.test(pid||""))fail("EMULATOR_PID_MISSING");
 for(const name of names){
  const upper=name.toUpperCase(),current=inode("self",name),daemon=inode(pid,name),outer=env["XMOOD_PROOF_OUTER_"+upper],expected=env["XMOOD_PROOF_INNER_"+upper];
  if(!current||!daemon||!outer||!expected||current!==expected||daemon!==expected||current===outer)fail("NAMESPACE_NOT_SHARED_AND_FRESH");
 }
 if(!process.getuid||process.getuid()===0||String(process.getuid())!==env.XMOOD_PROOF_UID)fail("UID_NOT_ISOLATED");
 for(const target of ["self",pid]){
  const status=fs.readFileSync("/proc/"+target+"/status","utf8");
  const uid=status.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/m);
  if(!uid||uid.slice(1).some(v=>v!==env.XMOOD_PROOF_UID))fail("DAEMON_UID_NOT_ISOLATED");
  for(const field of ["CapInh","CapPrm","CapEff","CapBnd","CapAmb"])if(!new RegExp("^"+field+":\\s+0+$","m").test(status))fail("CAPABILITIES_NOT_DROPPED");
  if(!/^NoNewPrivs:\s+1$/m.test(status))fail("NEW_PRIVILEGES_NOT_BLOCKED");
 }
 const allowed=new Set(["PATH","HOME","LC_ALL","PWD","SHLVL","_","GCLOUD_PROJECT","FIREBASE_PROJECT_ID","FIREBASE_DATABASE_EMULATOR_HOST","XMOOD_RTDB_INSTANCE","XMOOD_RTDB_RULES_MODE","XMOOD_RTDB_JAVA_PID","XMOOD_PROOF_UID","XMOOD_PROOF_OUTER_NET","XMOOD_PROOF_OUTER_MNT","XMOOD_PROOF_OUTER_PID","XMOOD_PROOF_INNER_NET","XMOOD_PROOF_INNER_MNT","XMOOD_PROOF_INNER_PID","NODE_TEST_CONTEXT"]);
 for(const name of Object.keys(env))if(!allowed.has(name))fail("UNEXPECTED_ENV_NAME");
 validateDaemonEnvironment(fs.readFileSync("/proc/"+pid+"/environ","utf8"));
 validateDaemonCommand(fs.readFileSync("/proc/"+pid+"/cmdline","utf8"));
 if(fs.readlinkSync("/proc/"+pid+"/exe")!=="/runtime/java/bin/java")fail("DAEMON_EXECUTABLE_NOT_EXACT");
 if(env.HOME!=="/home/sandbox")fail("HOME_NOT_ISOLATED");
 for(const path of ["/workspace","/github","/home/runner","/var","/opt","/usr/local","/root/.config","/home/sandbox/.config","/etc/gcloud","/run/docker.sock"])
  if(fs.existsSync(path))fail("CREDENTIAL_PATH_NOT_ISOLATED");
 const mounts=fs.readFileSync("/proc/self/mountinfo","utf8").split("\n").map(line=>line.split(" "));
 for(const target of ["/","/tmp","/run","/home","/root","/work","/input","/runtime","/etc","/dev"])
  if(!mounts.some(f=>f[4]===target&&f[f.indexOf("-")+1]==="tmpfs"))fail("TMPFS_NOT_PROVEN");
 for(const target of ["/runtime/node","/runtime/java","/runtime/rtdb.jar","/work/functions/node_modules",RULES_PATH,BINDING_PATH,"/work/functions/test/rules/rtdb-locked.rules.test.js","/work/functions/scripts/verified-rtdb-rules-preflight.cjs"])
  if(!mounts.some(f=>f[4]===target&&f[5].split(",").includes("ro")))fail("READONLY_INPUT_NOT_PROVEN");
 const interfaces=os.networkInterfaces();
 if(Object.keys(interfaces).length!==1||!interfaces.lo?.some(x=>x.address==="127.0.0.1"))fail("NOT_LOOPBACK_ONLY");
 const route4=fs.readFileSync("/proc/net/route","utf8").split("\n").slice(1).filter(Boolean);
 if(route4.some(line=>{const [iface,dest,gateway]=line.trim().split(/\s+/);return iface!=="lo"||dest==="00000000"||gateway!=="00000000"}))fail("NONLOCAL_IPV4_ROUTE");
 const route6=fs.readFileSync("/proc/net/ipv6_route","utf8").split("\n").filter(Boolean);
 if(route6.some(line=>line.trim().split(/\s+/).at(-1)!=="lo"))fail("NONLOCAL_IPV6_ROUTE");
 const listens=file=>fs.readFileSync(file,"utf8").split("\n").slice(1).filter(Boolean).map(line=>line.trim().split(/\s+/)).filter(f=>f[3]==="0A");
 const v4=listens("/proc/net/tcp"),v6=listens("/proc/net/tcp6"),expected=v4.filter(f=>f[1]==="0100007F:2328");
 if(expected.length!==1||v4.some(f=>!f[1].startsWith("0100007F:"))||v6.length)fail("LISTENER_NOT_LOOPBACK_ONLY");
 // The expected socket must actually belong to the verified Java daemon.
 const socket="socket:["+expected[0][9]+"]";
 const fds=fs.readdirSync("/proc/"+pid+"/fd").flatMap(fd=>{try{return [fs.readlinkSync("/proc/"+pid+"/fd/"+fd)]}catch{return []}});
 if(!fds.includes(socket))fail("LISTENER_OWNER_NOT_DAEMON");
 console.log("SAME_PROCESS_RTDB_RULES_PREFLIGHT_PASS");
 return route;
}
module.exports={PROJECT_ID,NAMESPACE,LOCAL_URL,validateBinding,validateLockedRules,planRtdbRulesRoute,rtdbLocalEndpoint,validateDaemonEnvironment,validateDaemonCommand,requireVerifiedRtdbRulesRoute};
