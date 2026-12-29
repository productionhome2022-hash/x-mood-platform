"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {planRulesRoute}=require("../scripts/verified-firestore-rules-preflight.cjs");
const good=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("pure isolated Rules route accepts only actual project and numeric Firestore loopback",()=>{
  assert.deepEqual(planRulesRoute(good()),{projectId:"mawda-app-2026",endpoints:{firestore:{host:"127.0.0.1",port:8080}}});
});
test("reject missing or invalid project identity, wrong port, wildcard host, other emulator endpoints and tracing",()=>{
  for (const env of [{},{...good(),GCLOUD_PROJECT:null},{...good(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIRESTORE_EMULATOR_HOST:"0.0.0.0:8080"},{...good(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},{...good(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},{...good(),FIRESTORE_ENABLE_TRACING:"on"}]) assert.throws(()=>planRulesRoute(env));
});
test("exact routing alone cannot start a test process without verified runtime isolation",()=>{
  const {spawnSync}=require("node:child_process");
  const p=require.resolve("../scripts/verified-firestore-rules-preflight.cjs");
  const r=spawnSync(process.execPath,["-e","require("+JSON.stringify(p)+").requireVerifiedRulesRoute()"],{env:good(),encoding:"utf8"});
  assert.equal(r.status,1);assert.match(r.stderr,/LAUNCHER_MODE_MISSING/);assert.doesNotMatch(r.stdout,/PREFLIGHT_PASS/);
});
