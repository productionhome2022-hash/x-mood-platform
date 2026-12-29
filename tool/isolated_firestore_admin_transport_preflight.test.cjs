"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const {planAdminTransportRoute,validateDaemonEnvironment}=require("../functions/scripts/verified-firestore-admin-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("only exact registered project and Firestore loopback are accepted in planning",()=>{
 assert.equal(planAdminTransportRoute(good()).projectId,"mawda-app-2026");
 for(const env of [{},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"}])assert.throws(()=>planAdminTransportRoute(env));
});
test("actual host cannot enter Admin server probe and never imports SDK on refusal",()=>{
 const file=path.join(root,"functions/test/rules/firestore-admin-transport.test.js");
 const r=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_ADMIN_PREFLIGHT_PASS/);
});
test("spoofed launcher flags on the actual host fail same-process namespace proof",()=>{
 const file=path.join(root,"functions/test/rules/firestore-admin-transport.test.js");
 const env={...good(),XMOOD_FIRESTORE_ADMIN_TRANSPORT_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){
  const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];
  env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;
  env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;
 }
 const r=spawnSync(process.execPath,[file],{env,encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIRESTORE_ADMIN_PREFLIGHT_PASS/);
});
test("daemon environment and immutable source are constrained; no generic interlock bypass",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firestore-admin-transport.sh"),"utf8");
 assert.match(p,/FIRESTORE_SERVER_TRANSPORT_SAME_NAMESPACE_PASS_ONLY/);
 assert.match(p,/business_handler_injection=NOT_RUN/);
 assert.match(p,/release_authorized=false/);
 assert.match(p,/--project_id mawda-app-2026 --single_project_mode true/);
 assert.match(p,/--net --mount --pid --ipc --uts --fork/);
 assert.ok(p.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS")<p.indexOf("-jar /runtime/firestore.jar"));
});
