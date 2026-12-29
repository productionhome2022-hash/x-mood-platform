"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const p=require("../scripts/verified-rtdb-rules-preflight.cjs");
const binding=JSON.parse(fs.readFileSync(path.resolve(__dirname,"rules/rtdb-runtime-binding.json"),"utf8"));
const rules=JSON.parse(fs.readFileSync(path.resolve(__dirname,"rules/rtdb-locked.rules.json"),"utf8"));
const env={GCLOUD_PROJECT:"mawda-app-2026",FIREBASE_PROJECT_ID:"mawda-app-2026",FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:9000",XMOOD_RTDB_INSTANCE:"mawda-app-2026-default-rtdb"};

test("exact actual project and registered RTDB namespace, numeric loopback only",()=>{
 assert.deepEqual(p.planRtdbRulesRoute(env,binding),{projectId:"mawda-app-2026",namespace:"mawda-app-2026-default-rtdb",host:"127.0.0.1",port:9000,databaseURL:"http://127.0.0.1:9000/?ns=mawda-app-2026-default-rtdb"});
 assert.equal(p.validateLockedRules(rules),true);
});

test("no synthetic, project-only, wrong region, alternate namespace, host, port or jar",()=>{
 for(const patch of [
  {projectId:"demo-x"},{namespace:"mawda-app-2026"},{namespace:"other"},
  {productionDatabaseURL:"https://mawda-app-2026-default-rtdb.firebaseio.com"},
  {localDatabaseURL:"http://localhost:9000/?ns=mawda-app-2026-default-rtdb"},
  {localDatabaseURL:"https://mawda-app-2026-default-rtdb.europe-west1.firebasedatabase.app"},
  {emulator:{...binding.emulator,port:8080}},
  {emulator:{...binding.emulator,host:"0.0.0.0"}},
  {emulator:{...binding.emulator,sha256:"0".repeat(64)}},
  {emulator:{...binding.emulator,onlyService:"firestore"}},
  {rules:"database.rules.json"},{storageBucket:"generic-bucket"},
 ])assert.throws(()=>p.validateBinding({...binding,...patch}),/BINDING_NOT_EXACT/);
 for(const patch of [
  {GCLOUD_PROJECT:"demo-x"},{FIREBASE_PROJECT_ID:"other"},{XMOOD_RTDB_INSTANCE:"mawda-app-2026"},
  {FIREBASE_DATABASE_EMULATOR_HOST:"localhost:9000"},
  {FIREBASE_DATABASE_EMULATOR_HOST:"127.0.0.1:8080"},
  {FIREBASE_DATABASE_EMULATOR_HOST:"mawda-app-2026-default-rtdb.europe-west1.firebasedatabase.app"},
 ])assert.throws(()=>p.planRtdbRulesRoute({...env,...patch},binding),/ENV_IDENTITY_NOT_EXACT/);
});

test("other Firebase services and credential or proxy environment rejected even when empty",()=>{
 for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST","FIREBASE_STORAGE_EMULATOR_HOST","STORAGE_EMULATOR_HOST","FUNCTIONS_EMULATOR_HOST","FIREBASE_FUNCTIONS_EMULATOR_HOST","FIREBASE_EMULATOR_HUB","FIREBASE_CONFIG","GOOGLE_APPLICATION_CREDENTIALS","HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","http_proxy","https_proxy","all_proxy"])
  assert.throws(()=>p.planRtdbRulesRoute({...env,[key]:""},binding),/OTHER_RESOURCE_OR_CREDENTIAL_ENV/);
});

test("locked root rules cannot contain a permissive child, string truthy values or extra fields",()=>{
 for(const invalid of [
  {rules:{".read":true,".write":false}},{rules:{".read":"false",".write":false}},
  {rules:{".read":false,".write":false,users:{".read":true}}},
  {rules:{".read":false}},{rules:{".read":false,".write":true}},
  {rules:{".read":false,".write":false},other:{}}
 ])assert.throws(()=>p.validateLockedRules(invalid),/RULES_NOT_DENY_ALL/);
});

test("local REST paths allow only exact namespace and numeric loopback",()=>{
 for(const path of ["/.settings/rules.json","/.json","/__xmood_isolated_rules_fixture__/sentinel.json"]){
  const u=new URL(p.rtdbLocalEndpoint(path));
  assert.equal(u.origin,"http://127.0.0.1:9000");
  assert.equal(u.pathname,path);assert.equal(u.search,"?ns=mawda-app-2026-default-rtdb");
 }
 for(const path of ["/.json?ns=other","https://mawda-app-2026-default-rtdb.europe-west1.firebasedatabase.app/.json","//external.invalid/.json","/users/sensitive.json"])
  assert.throws(()=>p.rtdbLocalEndpoint(path),/LOCAL_PATH_NOT_ALLOWED/);
});

test("daemon argv exact path and single RTDB service; no alternate flags",()=>{
 const argv=["/runtime/java/bin/java","-Djava.net.preferIPv4Stack=true","-Duser.language=en","-Duser.home=/home/sandbox","-Djava.io.tmpdir=/tmp","-jar","/runtime/rtdb.jar","--host","127.0.0.1","--port","9000","--single_project_mode","Error"];
 assert.doesNotThrow(()=>p.validateDaemonCommand(argv.join("\0")+"\0"));
 for(const bad of [argv.slice(0,-1),argv.map(x=>x==="9000"?"8080":x),argv.map(x=>x==="127.0.0.1"?"0.0.0.0":x),[...argv,"--functions_emulator_host","127.0.0.1"],argv.map(x=>x==="/runtime/rtdb.jar"?"/runtime/firestore.jar":x),argv.map(x=>x==="Error"?"true":x),argv.map(x=>x==="Error"?"Warning":x)])
  assert.throws(()=>p.validateDaemonCommand(bad.join("\0")+"\0"),/DAEMON_COMMAND_NOT_EXACT/);
});

test("daemon process env exact; no inherited OLDPWD, credential or proxy",()=>{
 const exact="PATH=/usr/sbin:/usr/bin\0HOME=/home/sandbox\0LC_ALL=C\0";
 assert.doesNotThrow(()=>p.validateDaemonEnvironment(exact));
 for(const invalid of [exact+"OLDPWD=/host\0",exact+"GOOGLE_APPLICATION_CREDENTIALS=/host\0",exact+"HTTP_PROXY=proxy\0",exact+"PATH=/usr/sbin:/usr/bin\0",exact.replace("HOME=/home/sandbox","HOME=/host"),exact.slice(0,-1)])
  assert.throws(()=>p.validateDaemonEnvironment(invalid),/DAEMON_ENV/);
});

test("unproved host cannot import or run actual RTDB Rules lane",()=>{
 assert.throws(()=>p.requireVerifiedRtdbRulesRoute(),/LAUNCHER_MODE_MISSING|BINDING_NOT_EXACT|ENV_IDENTITY_NOT_EXACT|ENOENT/);
});
