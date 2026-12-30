"use strict";
// Exact-source owner-control-negative lane only. Verify same-process isolation before
// any SDK import, then inject the official default app/Firestore instance
// before loading the actual production index module. No generic bypass.
const {requireVerifiedAdminSdkRoute}=require("../../scripts/verified-firebase-admin-sdk-preflight.cjs");
const route=requireVerifiedAdminSdkRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackage=(p)=>assert.equal(read(p+"/package.json").version,lock.packages[p].version);
for(const p of ["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library"])exactPackage(p);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
let credentialAttempts=0;
const attemptedMethods=[];
function denyAttempt(label) {
 return function() {
  credentialAttempts+=1;
  attemptedMethods.push(label);
  throw new Error("FORBIDDEN_CREDENTIAL_DISCOVERY_OR_TOKEN_ATTEMPT");
 };
}
// Throw-only sentinels detect an attempted credential discovery or fetch.
// They never manufacture credentials, change the provider endpoint, return a
// token or alter Admin SDK's official credential type. No fallback is allowed.
const seen=new Set();
for(const mod of ["firebase-admin/app","firebase-admin/firestore","@google-cloud/firestore","@google-cloud/firestore-api","google-gax"]){
 const req=createRequire(require.resolve(mod));
 const resolved=req.resolve("google-auth-library");
 if(seen.has(resolved))continue;
 seen.add(resolved);
 const {GoogleAuth}=req("google-auth-library");
 for(const method of ["getApplicationDefault","getApplicationDefaultAsync","getClient","getAccessToken","getCredentials","getProjectId","getIdTokenClient","_getApplicationDefaultAsync"]){
  if(typeof GoogleAuth.prototype[method]==="function")Object.defineProperty(GoogleAuth.prototype,method,{value:denyAttempt("GoogleAuth:"+mod+":"+method),writable:false,configurable:false});
 }
}
assert.equal(seen.size,3,"All locked Firebase Admin/Firestore/GAX auth-library families must be guarded");
const {initializeApp,applicationDefault,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getApps}=require("firebase-admin/app");
assert.equal(getApps().length,0,"No existing Admin client may be inherited");
const credential=applicationDefault();
for(const method of ["getAccessToken","getProjectId","getIDToken","getServiceAccountEmail","isComputeEngineCredential"]){
 if(typeof credential[method]==="function")Object.defineProperty(credential,method,{value:denyAttempt("AdminADC:"+method),writable:false,configurable:false});
}
const app=initializeApp({projectId:route.projectId,credential});
const injectedDb=getFirestore(app);
injectedDb.settings({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
let networkAttempts=0;
Object.defineProperty(globalThis,"fetch",{value:async()=>{networkAttempts++;throw Error("FORBIDDEN_PROVIDER_FETCH");},writable:false,configurable:false});
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates owner-control-negative integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("OWNER_CONTROL_NEGATIVE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const production=require("../../lib/index");
const {getAuth}=require("firebase-admin/auth");
const db=getFirestore();assert.strictEqual(db,injectedDb,"Actual index must reuse independently configured default Firestore");
const auth=getAuth(app);assert.strictEqual(auth,getAuth());
// No documents are seeded/read, no real owner UID/account/token is used.
// A deny-before-access test fails if the actual handler even attempts a
// Firestore read/write, provider lookup, or auth token verification. These
// sentinels only throw; never substitute SDK responses or invent authority.
let accessAttempts=0;const attemptedAccess=[];
const refuseAccess=label=>function(){accessAttempts++;attemptedAccess.push(label);throw Error("FORBIDDEN_OWNER_NEGATIVE_DATA_OR_PROVIDER_ATTEMPT");};
function tripwire(target,label,methods){
 for(const name of methods)if(typeof target[name]==="function")Object.defineProperty(target,name,{value:refuseAccess(label+":"+name),writable:false,configurable:false});
}
const sampleDoc=db.doc("_isolated_owner_negative_tripwire/record"),sampleCollection=db.collection("_isolated_owner_negative_tripwire"),sampleQuery=sampleCollection.where("x","==",true),sampleAggregate=sampleQuery.count();
const refMethods=["get","onSnapshot","create","set","update","delete","stream","count","aggregate","listCollections","listDocuments","add","where","orderBy","limit"];
// Actual SDK prototype tripwires also guard module-level refs captured before
// denial checks; instance tripwires cover all new references/transactions.
for(const [target,label] of [[Object.getPrototypeOf(sampleDoc),"DocumentReference"],[Object.getPrototypeOf(sampleCollection),"CollectionReference"],[Object.getPrototypeOf(sampleQuery),"Query"],[Object.getPrototypeOf(sampleAggregate),"AggregateQuery"]])tripwire(target,label,refMethods);
tripwire(db,"Firestore",["doc","collection","collectionGroup","getAll","runTransaction","batch","bulkWriter","listCollections","recursiveDelete"]);
tripwire(auth,"FirebaseAuth",["getUser","getUserByEmail","listUsers","verifyIdToken","verifySessionCookie","createUser","updateUser","setCustomUserClaims","revokeRefreshTokens","deleteUser"]);
test.after(()=>{if(accessAttempts)console.log("FORBIDDEN_OWNER_NEGATIVE_METHODS "+JSON.stringify(attemptedAccess));assert.equal(accessAttempts,0,"No owner-negative request may read/write data or contact provider");console.log("OWNER_CONTROL_NEGATIVE_ZERO_DATA_PROVIDER_ATTEMPTS");});
const uid="local-nonowner-"+randomUUID(),now=Math.floor(Date.now()/1000),website="1:697303475139:web:8869603bda6f1a3c3ed376";
const ordinary={firebase:{sign_in_provider:"password"},email_verified:true};
const ownerLike={platformOwner:true,platformOwnerUid:uid,email_verified:true,auth_time:now,firebase:{sign_in_provider:"password",sign_in_second_factor:"totp"}};
const request=(token,data={})=>({auth:{uid,token},data,rawRequest:{headers:{}}});
const code=name=>err=>err?.code===name;
const readNames=["getOwnerOperationsOverview","getOwnerMemberSummary","getOwnerWalletReconciliation","getOwnerStoreCatalog","getOwnerEconomyPricing","getOwnerSpecializedRoleCapacity","getOwnerAdvertisingRoleGrants"];
const mutationNames=["setOwnerSpecializedRoleCapacity","setOwnerEconomyPricing","setOwnerAdvertisingRoleGrant"];
test("actual owner controls refuse unauthenticated, regular member, forged role and claim-only actors before any data access",async()=>{
 for(const name of [...readNames,...mutationNames]){
  const handler=production[name];assert.equal(typeof handler?.run,"function",name);
  await assert.rejects(handler.run({auth:null,data:{}}),code("unauthenticated"),name);
  for(const token of [ordinary,{...ordinary,platformOwner:false,platformAdmin:true,role:"super_owner"},{...ownerLike,platformOwnerUid:"wrong-local-uid"},{...ownerLike,firebase:{sign_in_provider:"password",sign_in_second_factor:"phone"}},ownerLike]){
   await assert.rejects(handler.run(request(token,{memberUid:uid,targetUid:uid,capacity:10,expectedVersion:1})),code("permission-denied"),name);
  }
 }
 assert.equal(accessAttempts,0);
});
test("actual protected owner admission status refuses wrong app, unverified, ordinary, wrong owner claims and stale metadata before any lookup",async()=>{
 const admission=production.getOwnerAdmissionStatus;assert.equal(typeof admission?.run,"function");
 await assert.rejects(admission.run({auth:null,data:{},app:{appId:website}}),code("unauthenticated"));
 for(const [token,appId] of [[ownerLike,"non-registered-local-app"],[ordinary,website],[{...ownerLike,email_verified:false},website],[{...ownerLike,platformOwnerUid:"other-local-uid"},website],[{...ownerLike,auth_time:now-3600},website]]){
  await assert.rejects(admission.run({...request(token),app:{appId}}),code("permission-denied"));
 }
 assert.equal(accessAttempts,0);
});
test("actual owner admission diagnostic refuses synthetic full-looking metadata without bearer before provider or registry/profile access",async()=>{
 const admission=production.getOwnerAdmissionStatus;
 for(const headers of [{},{authorization:"not-a-bearer"},{authorization:"Bearer invalid"}]){
  const result=await admission.run({...request(ownerLike),app:{appId:website},rawRequest:{headers}});
  assert.deepEqual(result,{admitted:false,status:"CANONICAL_OWNER_ADMISSION_UNAVAILABLE"});
 }
 assert.equal(accessAttempts,0);
});
