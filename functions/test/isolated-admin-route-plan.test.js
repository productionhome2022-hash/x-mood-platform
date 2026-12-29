"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {planAdminRoute,inspectAdminManifest}=require("../scripts/isolated-admin-route-plan.cjs");
const {requireInjectedAdminClient}=require("../scripts/local-emulator-routing.cjs");
const exact=()=>({GCLOUD_PROJECT:"mawda-app-2026",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",FIRESTORE_ENABLE_TRACING:"off"});
test("Firestore and Auth can be planned with real production project and exact loopback, without Storage",()=>{
  const firestore=planAdminRoute(exact(),["firestore"]);
  const both=planAdminRoute({...exact(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},["firestore","auth"]);
  assert.deepEqual(firestore.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
  assert.deepEqual(both.endpoints,{firestore:{host:"127.0.0.1",port:8080},auth:{host:"127.0.0.1",port:9099}});
  for(const plan of [firestore,both]) {
    assert.equal(plan.projectId,"mawda-app-2026");
    assert.equal(plan.database,"(default)");
    assert.equal(plan.actualRuntime,"NOT_RUN");
    assert.equal(plan.adminClient,"BLOCKED");
    assert.equal(plan.releaseAuthorized,false);
  }
});
test("no Storage, alternate endpoints, credentials, proxy, Functions or unsupported service can enter the plan",()=>{
  for (const [env,services] of [
    [exact(),["firestore","storage"]],
    [exact(),["firestore","functions"]],
    [exact(),["firestore","firestore"]],
    [{...exact(),FIREBASE_STORAGE_EMULATOR_HOST:"127.0.0.1:9199"},["firestore"]],
    [{...exact(),FIREBASE_CONFIG:'{"projectId":"mawda-app-2026","storageBucket":null}'},["firestore"]],
    [{...exact(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},["firestore"]],
    [{...exact(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9199"},["firestore","auth"]],
    [{...exact(),FIRESTORE_EMULATOR_HOST:"127.0.0.1:9099"},["firestore"]],
    [{...exact(),GOOGLE_APPLICATION_CREDENTIALS:"present"},["firestore"]],
    [{...exact(),HTTPS_PROXY:"present"},["firestore"]],
    [{...exact(),FUNCTIONS_EMULATOR_HOST:"127.0.0.1:5001"},["firestore"]],
    [{...exact(),GCLOUD_PROJECT:""},["firestore"]],
  ]) assert.throws(()=>planAdminRoute(env,services),/BLOCKED/);
});
test("inventory keeps actual Storage-dependent commands separate without claiming other Admin commands can execute",()=>{
  const manifest=require("../package.json").scripts;
  const items=inspectAdminManifest(manifest);
  assert.equal(items.length,34);
  assert.equal(items.filter(x=>x.services.join(",")==="firestore").length,21);
  assert.equal(items.filter(x=>x.services.join(",")==="auth,firestore").length,6);
  assert.equal(items.filter(x=>!x.storageIndependent).length,7);
  assert.equal(items.find(x=>x.name==="test:email-renewal-integration").storageIndependent,true);
  assert.equal(items.find(x=>x.name==="test:rules").storageIndependent,false);
  assert.ok(items.every(x=>x.status==="BLOCKED"&&x.actualRuntime==="NOT_RUN"&&!x.releaseAuthorized));
  assert.throws(()=>inspectAdminManifest({...manifest,"pretest:email-renewal-integration":""}),/MISSING_EXISTING_INTERLOCK/);
});
test("pure route planning is not an Admin guard or runtime bypass",()=>{
  assert.equal(typeof requireInjectedAdminClient,"function");
  const {spawnSync}=require("node:child_process");
  const modulePath=require.resolve("../scripts/local-emulator-routing.cjs");
  const result=spawnSync(process.execPath,["-e","require("+JSON.stringify(modulePath)+").requireInjectedAdminClient(['firestore','auth'])"],{
    env:{...exact(),FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:9099"},encoding:"utf8",
  });
  assert.equal(result.status,1);
  assert.match(result.stderr,/ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED/);
});
