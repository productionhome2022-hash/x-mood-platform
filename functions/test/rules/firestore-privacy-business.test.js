"use strict";
// Reject before importing any SDK/business implementation. This lane does not
// test Firebase Auth/AppCheck token transport, only the real business handler
// with a synthetic already-authenticated local request envelope.
const { requireVerifiedPrivacyBusinessRoute } = require("../../scripts/verified-firestore-privacy-business-preflight.cjs");
const route = requireVerifiedPrivacyBusinessRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackages=["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library","node_modules/typescript","node_modules/firebase-functions"];
for(const pkg of exactPackages) assert.equal(read(pkg+"/package.json").version,lock.packages[pkg].version);
assert.equal(route.projectId,"mawda-app-2026");assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
// Compile the exact mounted TypeScript source in memory and compare every
// emitted byte against the independently staged, immutable build products.
const ts=require("typescript");
const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,strict:true};
for(const file of ["privacy-acknowledgement-callables","privacy-acknowledgement","shared/p02SecurityGuards"]){
  const source=fs.readFileSync(path.join(root,"src",file+".ts"),"utf8");
  const result=ts.transpileModule(source,{compilerOptions,fileName:file+".ts",reportDiagnostics:true});
  assert.equal(result.diagnostics.length,0);assert.equal(result.outputText,fs.readFileSync(path.join(root,"lib",file+".js"),"utf8"));
}
// Same throw-only detection family as the actual successful bdf58 Admin SDK
// probe. No fake credentials, token, endpoint change or fallback is supplied.
let credentialAttempts=0;const attemptedMethods=[];
function denyAttempt(label){return function(){credentialAttempts++;attemptedMethods.push(label);throw Error("FORBIDDEN_CREDENTIAL_DISCOVERY_OR_TOKEN_ATTEMPT");};}
const seen=new Set();
for(const mod of ["firebase-admin/app","firebase-admin/firestore","@google-cloud/firestore","@google-cloud/firestore-api","google-gax"]){
 const req=createRequire(require.resolve(mod));const resolved=req.resolve("google-auth-library");
 if(seen.has(resolved))continue;seen.add(resolved);
 const {GoogleAuth}=req("google-auth-library");
 for(const method of ["getApplicationDefault","getApplicationDefaultAsync","getClient","getAccessToken","getCredentials","getProjectId","getIdTokenClient","_getApplicationDefaultAsync"]){
  if(typeof GoogleAuth.prototype[method]==="function")Object.defineProperty(GoogleAuth.prototype,method,{value:denyAttempt("GoogleAuth:"+mod+":"+method),writable:false,configurable:false});
 }
}
assert.equal(seen.size,3,"All locked Firebase Admin/Firestore/GAX auth-library families must be guarded");
test.after(()=>{if(credentialAttempts!==0)console.log("FORBIDDEN_CREDENTIAL_METHODS "+JSON.stringify(attemptedMethods));assert.equal(credentialAttempts,0,"Credential attempt invalidates whole isolated privacy probe");console.log("FIRESTORE_PRIVACY_BUSINESS_CREDENTIAL_ATTEMPTS_ZERO");});
const {Firestore,FieldValue,Timestamp}=require("@google-cloud/firestore");
const {makePrivacyAcknowledgementCallables}=require("../../lib/privacy-acknowledgement-callables");
const {PRIVACY_POLICY_VERSION,PRIVACY_POLICY_HASH}=require("../../lib/privacy-acknowledgement");
const current={policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH,actorType:"member",locale:"ar",appVersion:"1.0"};
function req(uid,provider="google.com",data={}){return {auth:uid?{uid,token:{firebase:{sign_in_provider:provider}}}:null,data,rawRequest:{}};}
const code=name=>error=>error?.code===name;
async function fixture(run){
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const uid="local-privacy-"+randomUUID(), foreign="local-privacy-"+randomUUID();
 const own=db.doc("privacyAcknowledgements/"+uid+"_"+PRIVACY_POLICY_VERSION),other=db.doc("privacyAcknowledgements/"+foreign+"_"+PRIVACY_POLICY_VERSION);
 const handlers=makePrivacyAcknowledgementCallables({db,serverTimestamp:()=>FieldValue.serverTimestamp()});
 const api={record:handlers.recordPrivacyAcknowledgement,status:handlers.getPrivacyAcknowledgementStatus};
 try {
  assert.equal((await own.get()).exists,false);assert.equal((await other.get()).exists,false);
  await run({uid,foreign,own,other,api});
 }finally{try{await Promise.all([own.delete(),other.delete()]);}finally{await db.terminate();}}
}
test("canonical privacy transaction creates only caller record, preserves server timestamps and idempotent replay",async()=>fixture(async({uid,foreign,own,other,api})=>{
 assert.equal((await api.status.run(req(uid))).acknowledged,false);
 assert.deepEqual(await api.record.run(req(uid,"google.com",{...current,uid:foreign})),{acknowledged:true,policyVersion:PRIVACY_POLICY_VERSION,idempotentReplay:false});
 const first=(await own.get()).data();assert.equal(first.uid,uid);assert.equal(first.policyHash,PRIVACY_POLICY_HASH);
 assert.ok(first.createdAt instanceof Timestamp);assert.ok(first.acknowledgedAt instanceof Timestamp);assert.equal((await other.get()).exists,false);
 assert.equal((await api.record.run(req(uid,"google.com",current))).idempotentReplay,true);
 assert.deepEqual((await own.get()).data(),first);assert.equal((await api.status.run(req(uid))).acknowledged,true);
 assert.equal((await api.status.run(req(foreign,"google.com",{uid}))).acknowledged,false);
}));
test("invalid identity, actor, old revision and inconsistent canonical acknowledgements deny",async()=>fixture(async({uid,foreign,own,other,api})=>{
 await assert.rejects(api.record.run(req(null,"google.com",current)),code("unauthenticated"));
 await assert.rejects(api.status.run(req(null)),code("unauthenticated"));
 await assert.rejects(api.record.run(req(uid,"anonymous",current)),code("permission-denied"));
 await assert.rejects(api.record.run(req(uid,"google.com",{...current,actorType:"guest"})),code("permission-denied"));
 await assert.rejects(api.record.run(req(uid,"google.com",{...current,policyVersion:"old"})),code("failed-precondition"));
 assert.equal((await own.get()).exists,false);
 await own.create({...current,uid,policyVersion:"wrong"});
 assert.equal((await api.status.run(req(uid))).acknowledged,false);
 await assert.rejects(api.record.run(req(uid,"google.com",current)),code("failed-precondition"));
 assert.equal((await own.get()).data().policyVersion,"wrong");assert.equal((await other.get()).exists,false);
}));
test("guest acknowledgement does not authorize member status or reuse another actor record",async()=>fixture(async({uid,own,api})=>{
 await api.record.run(req(uid,"anonymous",{...current,actorType:"guest"}));
 assert.equal((await api.status.run(req(uid,"anonymous"))).acknowledged,true);
 assert.equal((await api.status.run(req(uid,"google.com"))).acknowledged,false);
 await assert.rejects(api.record.run(req(uid,"google.com",current)),code("failed-precondition"));
 assert.equal((await own.get()).data().actorType,"guest");
}));
