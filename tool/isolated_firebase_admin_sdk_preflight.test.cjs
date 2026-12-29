"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const {planAdminSdkRoute,validateDaemonEnvironment}=require("../functions/scripts/verified-firebase-admin-sdk-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("only exact registered project and Firestore loopback are accepted in planning",()=>{
 assert.equal(planAdminSdkRoute(good()).projectId,"mawda-app-2026");
 for(const env of [{},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),GOOGLE_APPLICATION_CREDENTIALS:"present"},{...good(),FIREBASE_CONFIG:"{}"},{...good(),FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000"}])assert.throws(()=>planAdminSdkRoute(env));
});
test("actual host cannot enter Admin server probe and never imports SDK on refusal",()=>{
 const file=path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js");
 const r=spawnSync(process.execPath,[file],{env:good(),encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS/);
});
test("spoofed launcher flags on the actual host fail same-process namespace proof",()=>{
 const file=path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js");
 const env={...good(),XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE:"same-process-local-only",XMOOD_FIRESTORE_JAVA_PID:String(process.pid),XMOOD_PROOF_UID:String(process.getuid())};
 for(const n of ["net","mnt","pid"]){
  const inode=fs.readlinkSync("/proc/self/ns/"+n).match(/^\w+:\[(\d+)\]$/)[1];
  env["XMOOD_PROOF_OUTER_"+n.toUpperCase()]=inode;
  env["XMOOD_PROOF_INNER_"+n.toUpperCase()]=inode;
 }
 const r=spawnSync(process.execPath,[file],{env,encoding:"utf8"});
 assert.notEqual(r.status,0);assert.match(r.stderr,/NAMESPACE_NOT_SHARED_AND_FRESH/);assert.doesNotMatch(r.stdout,/SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS/);
});
test("daemon environment and immutable source are constrained; no generic interlock bypass",()=>{
 const minimal="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>validateDaemonEnvironment(minimal));assert.throws(()=>validateDaemonEnvironment(minimal+"EXTRA=present\0"));
 const p=fs.readFileSync(path.join(root,"scripts/run-isolated-firebase-admin-sdk-firestore.sh"),"utf8");
 assert.match(p,/FIREBASE_ADMIN_SDK_FIRESTORE_SAME_NAMESPACE_PASS_ONLY/);
 assert.match(p,/business_handler_injection=NOT_RUN/);
 assert.match(p,/release_authorized=false/);
 assert.match(p,/--project_id mawda-app-2026 --single_project_mode true/);
 assert.match(p,/--net --mount --pid --ipc --uts --fork/);
 assert.ok(p.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS")<p.indexOf("-jar /runtime/firestore.jar"));
});

test("official wrapper is used only after preflight; token sentinels throw, never provide credentials",()=>{
 const p=fs.readFileSync(path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js"),"utf8");
 assert.ok(p.indexOf("requireVerifiedAdminSdkRoute()")<p.indexOf('require("firebase-admin/app")'));
 assert.match(p,/const credential=applicationDefault\(\)/);
 assert.match(p,/initializeApp\(\{projectId:route.projectId,credential\}\)/);
 assert.match(p,/db=getFirestore\(app\)/);
 assert.match(p,/credentialAttempts,0/);
 assert.match(p,/credentialAttempts\+=1;[\s\S]*throw new Error/);
 assert.doesNotMatch(p,/privateKey:|clientEmail:|access_token:|cert\(/);
});

test("explicit standard universe metadata retains exact loopback and is configured before SDK operations",()=>{
 const p=fs.readFileSync(path.join(root,"functions/test/rules/firebase-admin-sdk-firestore.test.js"),"utf8");
 assert.match(p,/db.settings\(\{projectId:route.projectId,databaseId:"\(default\)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"\}\)/);
 assert.ok(p.indexOf("db.settings(")>p.indexOf("db=getFirestore(app)")&&p.indexOf("db.settings(")<p.indexOf("await ref.create("));
 assert.match(p,/attemptedMethods.push\(label\)/);
 assert.match(p,/FORBIDDEN_CREDENTIAL_METHODS/);
 assert.match(p,/credentialAttempts,0/);
 assert.doesNotMatch(p,/getUniverseDomain\s*=|defineProperty\([^,]+,["']getUniverseDomain["']/);
});
