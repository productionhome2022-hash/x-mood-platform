"use strict";
// Genuine isolated RTDB Rules tests only. No imports or network before the
// same-process proof. Never initialize a production URL, Auth, Firestore,
// Storage or the Firebase Admin SDK.
const {requireVerifiedRtdbRulesRoute,validateLockedRules,rtdbLocalEndpoint}=require("../../scripts/verified-rtdb-rules-preflight.cjs");
const local=requireVerifiedRtdbRulesRoute();
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {initializeTestEnvironment,assertFails}=require("@firebase/rules-unit-testing");
const locked=JSON.parse(fs.readFileSync(path.resolve(__dirname,"rtdb-locked.rules.json"),"utf8"));
validateLockedRules(locked);
const fixturePath="/__xmood_isolated_rules_fixture__/sentinel";
const fixtureREST=fixturePath+".json";
const sentinel=Object.freeze({purpose:"isolated-rtdb-namespace-proof",value:27});
let env,seeded=false;
async function localRequest(resource,method,body,emulatorOwner=false){
  const headers={"Accept":"application/json"};
  if(body!==undefined)headers["Content-Type"]="application/json";
  // Firebase's official emulator-only 'owner' sentinel, NOT a real owner
  // credential. It is allowed solely here, after the same-process proof,
  // to install/read back locked rules and seed/clean the synthetic fixture.
  if(emulatorOwner)headers.Authorization="Bearer owner";
  return fetch(rtdbLocalEndpoint(resource),{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
}
async function ownerResponse(resource,method="GET",body){
  const r=await localRequest(resource,method,body,true);
  assert.ok((method==="GET"?[200]:[200,204]).includes(r.status),"isolated emulator owner sentinel request must succeed");
  return r;
}
async function ownerJSON(resource,method="GET",body){return (await ownerResponse(resource,method,body)).json();}
function db(context){return context.database(local.databaseURL);}
test.before(async()=>{
  // The official SDK loadDatabaseRules defaults to projectId as namespace;
  // our actual RTDB instance is NOT equal to projectId. Install rules through
  // the exact numeric local endpoint with explicit ns, not SDK .rules config.
  await ownerResponse("/.settings/rules.json","PUT",locked);
  validateLockedRules(await ownerJSON("/.settings/rules.json"));
  assert.equal(await ownerJSON("/.json"),null,"fresh local namespace required; no existing data may be modified");
  await ownerResponse(fixtureREST,"PUT",sentinel);
  seeded=true;
  assert.deepEqual(await ownerJSON(fixtureREST),sentinel);
  env=await initializeTestEnvironment({projectId:local.projectId,database:{host:local.host,port:local.port}});
});
test.after(async()=>{
  try { if(env)await env.cleanup(); } finally {
    if(seeded){
      await ownerResponse(fixtureREST,"DELETE");
      assert.equal(await ownerJSON("/.json"),null,"only local synthetic fixture cleanup");
      validateLockedRules(await ownerJSON("/.settings/rules.json"));
    }
  }
});

test("positive control proves tested SDK namespace is the exact real registered local instance",async()=>{
  // Rules-disabled SDK sentinel confirms the explicit URL routes to the
  // identical local namespace seeded through REST (default projectId or
  // another namespace would return null, failing this proof).
  await env.withSecurityRulesDisabled(async context=>{
    const found=await db(context).ref(fixturePath).once("value");
    assert.deepEqual(found.val(),sentinel);
  });
});

test("unauthenticated client is denied root and existing fixture reads",async()=>{
  const client=db(env.unauthenticatedContext());
  await assertFails(client.ref("/").once("value"));
  await assertFails(client.ref(fixturePath).once("value"));
});

test("authenticated member or owner-claimed client cannot read any protected fixture",async()=>{
  for(const [uid,claims] of [
    ["synthetic-member",{email_verified:true,firebase:{sign_in_provider:"password"}}],
    ["synthetic-owner-claim",{email_verified:true,platformOwner:true,role:"Super Owner",firebase:{sign_in_provider:"password"}}],
  ]){
    const client=db(env.authenticatedContext(uid,claims));
    await assertFails(client.ref(fixturePath).once("value"));
  }
});

test("anonymous authenticated guest cannot read or write",async()=>{
  const client=db(env.authenticatedContext("synthetic-guest",{firebase:{sign_in_provider:"anonymous"}}));
  await assertFails(client.ref(fixturePath).once("value"));
  await assertFails(client.ref(fixturePath).set({value:999}));
});

test("all ordinary authenticated and unauthenticated create update delete operations fail",async()=>{
  for(const context of [env.unauthenticatedContext(),env.authenticatedContext("synthetic-member",{email_verified:true})]){
    const client=db(context);
    await assertFails(client.ref("/__xmood_isolated_rules_fixture__/new").set({value:1}));
    await assertFails(client.ref(fixturePath).update({value:99}));
    await assertFails(client.ref(fixturePath).remove());
  }
});

test("multipath update and transaction are not authorized through locked rules",async()=>{
  const client=db(env.authenticatedContext("synthetic-member",{email_verified:true}));
  await assertFails(client.ref("/").update({[fixturePath.slice(1)+"/value"]:99,"__xmood_isolated_rules_fixture__/new":true}));
  await assertFails(client.ref(fixturePath).transaction(()=>({value:100})));
});

test("unauthenticated REST data reads and writes remain denied; rules and fixture unchanged",async()=>{
  const read=await localRequest(fixtureREST,"GET");
  const write=await localRequest(fixtureREST,"PUT",{value:100});
  for(const r of [read,write])assert.ok([401,403].includes(r.status),"actual permission denial required");
  assert.deepEqual(await ownerJSON(fixtureREST),sentinel);
  validateLockedRules(await ownerJSON("/.settings/rules.json"));
});
