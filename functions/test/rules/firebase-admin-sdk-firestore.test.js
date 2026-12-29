"use strict";
// Actual same-process kernel, daemon, mount, routing and credential exclusion
// proof MUST precede any Firebase/Google SDK imports.
const {requireVerifiedAdminSdkRoute}=require("../../scripts/verified-firebase-admin-sdk-preflight.cjs");
const route=requireVerifiedAdminSdkRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackage=(p)=>assert.equal(read(p+"/package.json").version,lock.packages[p].version);
for(const p of ["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library"])exactPackage(p);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
let credentialAttempts=0;
function denyAttempt(){credentialAttempts+=1;throw new Error("FORBIDDEN_CREDENTIAL_DISCOVERY_OR_TOKEN_ATTEMPT");}
// Throw-only sentinels detect an attempted credential discovery or fetch.
// They never manufacture credentials, change the provider endpoint, return a
// token or alter Admin SDK's official credential type. No fallback is allowed.
const seen=new Set();
for(const mod of ["firebase-admin/app","firebase-admin/firestore","@google-cloud/firestore","google-gax"]){
 const req=createRequire(require.resolve(mod));
 const resolved=req.resolve("google-auth-library");
 if(seen.has(resolved))continue;
 seen.add(resolved);
 const {GoogleAuth}=req("google-auth-library");
 for(const method of ["getApplicationDefault","getApplicationDefaultAsync","getClient","getAccessToken","getCredentials","getProjectId","getIdTokenClient","_getApplicationDefaultAsync"]){
  if(typeof GoogleAuth.prototype[method]==="function")Object.defineProperty(GoogleAuth.prototype,method,{value:denyAttempt,writable:false,configurable:false});
 }
}
assert.equal(seen.size,3,"All locked Firebase Admin/Firestore/GAX auth-library families must be guarded");
const {initializeApp,applicationDefault,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
test("actual Firebase Admin SDK wrapper performs Firestore local CRUD with zero credential attempts",async()=>{
 const credential=applicationDefault();
 for(const method of ["getAccessToken","getProjectId","getIDToken","getServiceAccountEmail","isComputeEngineCredential"]){
  if(typeof credential[method]==="function")Object.defineProperty(credential,method,{value:denyAttempt,writable:false,configurable:false});
 }
 // Official ApplicationDefaultCredential object remains intact; no fabricated
 // private key, credential implementation, token or ADC file is supplied.
 const app=initializeApp({projectId:route.projectId,credential});
 let db;
 try {
  db=getFirestore(app);
  assert.equal(app.options.projectId,route.projectId);
  const ref=db.collection("_xmood_isolated_admin_sdk_probe").doc(randomUUID());
  await ref.create({value:1,scope:"isolated-synthetic-admin-sdk-probe"});
  assert.equal((await ref.get()).data().value,1);
  await db.runTransaction(async tx=>{const snap=await tx.get(ref);assert.equal(snap.data().value,1);tx.update(ref,{value:2});});
  assert.equal((await ref.get()).data().value,2);
  await ref.delete();
  assert.equal((await ref.get()).exists,false);
 } finally {
  if(db)await db.terminate();
  await deleteApp(app);
  assert.equal(credentialAttempts,0,"Credential attempt invalidates whole isolated Admin SDK probe");
 }
 console.log("FIREBASE_ADMIN_SDK_CREDENTIAL_ATTEMPTS_ZERO");
});
