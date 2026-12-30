"use strict";
// Exact verified Firestore-only actual callable lane; no FCM provider operation.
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
const {getMessaging}=require("firebase-admin/messaging");
assert.equal(getApps().length,0,"No existing Admin client may be inherited");
const credential=applicationDefault();
for(const method of ["getAccessToken","getProjectId","getIDToken","getServiceAccountEmail","isComputeEngineCredential"]){
 if(typeof credential[method]==="function")Object.defineProperty(credential,method,{value:denyAttempt("AdminADC:"+method),writable:false,configurable:false});
}
const app=initializeApp({projectId:route.projectId,credential});
const injectedDb=getFirestore(app);
injectedDb.settings({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
let networkAttempts=0;
const messaging=getMessaging(app);
for(const method of ["send","sendEach","sendEachForMulticast","subscribeToTopic","unsubscribeFromTopic"]){
 if(typeof messaging[method]==="function")Object.defineProperty(messaging,method,{value:()=>{networkAttempts++;throw Error("FORBIDDEN_REAL_FCM_OPERATION");},writable:false,configurable:false});
}
Object.defineProperty(globalThis,"fetch",{value:async()=>{networkAttempts++;throw Error("FORBIDDEN_PROVIDER_FETCH");},writable:false,configurable:false});
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates push-token integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("PUSH_TOKEN_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {createHash}=require("node:crypto");
const { registerPushToken, unregisterPushToken } = require("../../lib/index");

const db = getFirestore();
assert.strictEqual(db,injectedDb,"Actual Index must reuse exact official injected Firestore");
const memberRequest = (uid, data, provider="password") => ({ data, auth: { uid, token: { firebase: { sign_in_provider: provider } } } });

test("member FCM tokens are scoped, hashed, replaceable and deactivatable", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const uid = `push_member_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const token = `test_fcm_token_${"x".repeat(180)}`;
  const tokenId = createHash("sha256").update(token).digest("hex");
  const userRef = db.collection("users").doc(uid);
  const tokenRef = userRef.collection("pushTokens").doc(tokenId);
  await userRef.set({ profileCompleted: true, accountStatus: "active" });
  try {
    const registered = await registerPushToken.run(memberRequest(uid, { token, platform: "web" }));
    assert.equal(registered.registered, true);
    assert.equal(registered.tokenId, tokenId);
    const saved = await tokenRef.get();
    assert.equal(saved.data().token, token);
    assert.equal(saved.data().active, true);
    assert.equal(saved.data().platform, "web");

    const firstCreated=saved.data().createdAt, firstUpdated=saved.data().updatedAt;
    await registerPushToken.run(memberRequest(uid,{token,platform:"web"}));
    assert.ok((await tokenRef.get()).data().updatedAt.isEqual(firstUpdated));
    await registerPushToken.run(memberRequest(uid,{token,platform:"android"}));
    assert.ok((await tokenRef.get()).data().createdAt.isEqual(firstCreated));
    assert.equal((await tokenRef.get()).data().platform,"android");
    const removed = await unregisterPushToken.run(memberRequest(uid, { token }));
    assert.equal(removed.registered, false);
    const inactive=(await tokenRef.get()).data();
    assert.equal(inactive.active, false);
    await unregisterPushToken.run(memberRequest(uid,{token}));
    assert.ok((await tokenRef.get()).data().deactivatedAt.isEqual(inactive.deactivatedAt));
    await registerPushToken.run(memberRequest(uid,{token,platform:"web"}));
    const reactivated=(await tokenRef.get()).data();
    assert.equal(reactivated.active,true);
    assert.ok(reactivated.createdAt.isEqual(firstCreated));
    assert.equal(reactivated.deactivatedAt,undefined);

    await assert.rejects(
      () => registerPushToken.run(memberRequest(uid, { token: "short", platform: "web" })),
      (error) => error && error.code === "invalid-argument",
    );
  } finally {
    await tokenRef.delete().catch(() => undefined);
    await userRef.delete().catch(() => undefined);
  }
});

test("incomplete member profiles cannot register push tokens", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const uid = `push_incomplete_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const token = `test_fcm_token_${"y".repeat(180)}`;
  const userRef = db.collection("users").doc(uid);
  await userRef.set({ profileCompleted: false, accountStatus: "active" });
  try {
    await assert.rejects(
      () => registerPushToken.run(memberRequest(uid, { token, platform: "android" })),
      (error) => error && error.code === "permission-denied",
    );
  } finally {
    await userRef.delete().catch(() => undefined);
  }
});

test("unauthenticated, anonymous, absent and outsider revocation cannot create or change another token",async()=>{
 const uid="push_owner_"+randomUUID(),outside="push_outside_"+randomUUID(),missing="push_absent_"+randomUUID();
 const token="test_fcm_token_"+randomUUID()+"x".repeat(150),tokenId=createHash("sha256").update(token).digest("hex");
 const owner=db.collection("users").doc(uid),outsider=db.collection("users").doc(outside),absent=db.collection("users").doc(missing);
 const own=owner.collection("pushTokens").doc(tokenId),foreign=outsider.collection("pushTokens").doc(tokenId),orphan=absent.collection("pushTokens").doc(tokenId);
 const payload={token,platform:"web"};
 try{
  await owner.set({profileCompleted:true,accountStatus:"active"});await outsider.set({profileCompleted:true,accountStatus:"active"});
  await assert.rejects(()=>registerPushToken.run({data:payload}),e=>e.code==="unauthenticated");
  await assert.rejects(()=>registerPushToken.run(memberRequest(uid,payload,"anonymous")),e=>e.code==="permission-denied");
  await assert.rejects(()=>registerPushToken.run({data:payload,auth:{uid,token:{}}}),e=>e.code==="permission-denied");
  assert.equal((await own.get()).exists,false);
  await registerPushToken.run(memberRequest(uid,payload));
  await assert.rejects(()=>unregisterPushToken.run(memberRequest(uid,{token},"anonymous")),e=>e.code==="permission-denied");
  assert.equal((await own.get()).data().active,true);
  await unregisterPushToken.run(memberRequest(outside,{token}));
  await unregisterPushToken.run(memberRequest(missing,{token}));
  assert.equal((await foreign.get()).exists,false);assert.equal((await orphan.get()).exists,false);
  assert.equal((await absent.get()).exists,false);assert.equal((await own.get()).data().active,true);
 }finally{await Promise.all([own.delete(),foreign.delete(),orphan.delete(),owner.delete(),outsider.delete()]);}
});

test("suspension prevents registration after current transaction gate but existing token may be safely revoked",async()=>{
 const uid="push_suspension_"+randomUUID(),token="test_fcm_token_"+randomUUID()+"z".repeat(140);
 const ref=db.collection("users").doc(uid),tokenRef=ref.collection("pushTokens").doc(createHash("sha256").update(token).digest("hex"));
 const payload={token,platform:"android"};
 try{
  await ref.set({profileCompleted:true,accountStatus:"active"});
  await registerPushToken.run(memberRequest(uid,payload));
  await ref.update({accountStatus:"suspended"});
  await assert.rejects(()=>registerPushToken.run(memberRequest(uid,payload)),e=>e.code==="permission-denied");
  await unregisterPushToken.run(memberRequest(uid,{token}));
  const inactive=(await tokenRef.get()).data();assert.equal(inactive.active,false);
  await assert.rejects(()=>registerPushToken.run(memberRequest(uid,payload)),e=>e.code==="permission-denied");
  assert.deepEqual((await tokenRef.get()).data(),inactive);
 }finally{await Promise.all([tokenRef.delete(),ref.delete()]);}
});

test("conflicting registration identity fails closed while exact inactive legacy tombstone may be restored",async()=>{
 const uid="push_conflict_"+randomUUID(),token="test_fcm_token_"+randomUUID()+"w".repeat(140);
 const ref=db.collection("users").doc(uid),tokenRef=ref.collection("pushTokens").doc(createHash("sha256").update(token).digest("hex"));
 try{
  await ref.set({profileCompleted:true,accountStatus:"active"});
  await tokenRef.set({token:"different_test_token",active:true});
  await assert.rejects(()=>registerPushToken.run(memberRequest(uid,{token,platform:"web"})),e=>e.code==="failed-precondition");
  await assert.rejects(()=>unregisterPushToken.run(memberRequest(uid,{token})),e=>e.code==="failed-precondition");
  assert.deepEqual((await tokenRef.get()).data(),{token:"different_test_token",active:true});
  await tokenRef.set({active:false});
  await registerPushToken.run(memberRequest(uid,{token,platform:"web"}));
  assert.equal((await tokenRef.get()).data().token,token);
  assert.equal((await tokenRef.get()).data().active,true);
 }finally{await Promise.all([tokenRef.delete(),ref.delete()]);}
});
