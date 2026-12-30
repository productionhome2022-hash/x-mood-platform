"use strict";
// Exact-source guest/privacy lane only. Verify same-process isolation before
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
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates guest/privacy integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("GUEST_PRIVACY_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {
  recordPrivacyAcknowledgement,
  getPrivacyAcknowledgementStatus,
} = require("../../lib/index");

const { PRIVACY_POLICY_VERSION, PRIVACY_POLICY_HASH } = require("../../lib/privacy-acknowledgement");

const db = getFirestore();
assert.strictEqual(db,injectedDb,"Actual index must reuse independently configured default Firestore");
const suffix = () => `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
const data = (actorType) => ({
  policyVersion: PRIVACY_POLICY_VERSION,
  policyHash: PRIVACY_POLICY_HASH,
  locale: "ar",
  actorType,
  appVersion: "1.0.0+1",
});
const request = (uid, provider, payload = {}) => ({
  data: payload,
  auth: { uid, token: { firebase: { sign_in_provider: provider } } },
});

test("anonymous guests must acknowledge as guests and cannot use member acknowledgement", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const uid = `guest_${suffix()}`;
  const memberUid = `member_independent_${suffix()}`;
  const ref = db.collection("privacyAcknowledgements").doc(`${uid}_${PRIVACY_POLICY_VERSION}`);
  const memberRef = db.collection("privacyAcknowledgements").doc(`${memberUid}_${PRIVACY_POLICY_VERSION}`);
  try {
    const accepted = await recordPrivacyAcknowledgement.run(request(uid, "anonymous", data("guest")));
    assert.equal(accepted.acknowledged, true);
    const status = await getPrivacyAcknowledgementStatus.run(request(uid, "anonymous"));
    assert.equal(status.acknowledged, true);
    assert.equal(status.policyVersion, PRIVACY_POLICY_VERSION);
    assert.equal(status.policyHash, PRIVACY_POLICY_HASH);
    await assert.rejects(
      () => recordPrivacyAcknowledgement.run(request(uid, "anonymous", data("member"))),
      (error) => error && error.code === "permission-denied",
    );
    const memberStatus = await getPrivacyAcknowledgementStatus.run(request(uid, "password"));
    assert.equal(memberStatus.acknowledged, false);
    await assert.rejects(
      () => recordPrivacyAcknowledgement.run(request(uid, "password", data("member"))),
      (error) => error && error.code === "failed-precondition",
      "a linked former guest UID cannot overwrite or reuse the guest acknowledgement",
    );
    assert.equal((await getPrivacyAcknowledgementStatus.run(request(memberUid, "password"))).acknowledged, false);
    const newMember = await recordPrivacyAcknowledgement.run(request(memberUid, "password", data("member")));
    assert.equal(newMember.acknowledged, true);
    assert.equal(newMember.idempotentReplay, false);
    assert.equal((await memberRef.get()).data().actorType, "member");
    assert.equal((await memberRef.get()).data().uid, memberUid);
    assert.equal((await ref.get()).data().uid, uid);
    const stored = (await ref.get()).data();
    assert.equal(stored.actorType, "guest");
    assert.equal(stored.policyVersion, PRIVACY_POLICY_VERSION);
    assert.equal(stored.policyHash, PRIVACY_POLICY_HASH);
  } finally {
    await Promise.all([ref.delete().catch(() => undefined), memberRef.delete().catch(() => undefined)]);
  }
});

test("password-authenticated members must acknowledge as members", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const uid = `member_${suffix()}`;
  const ref = db.collection("privacyAcknowledgements").doc(`${uid}_${PRIVACY_POLICY_VERSION}`);
  try {
    const accepted = await recordPrivacyAcknowledgement.run(request(uid, "password", data("member")));
    assert.equal(accepted.acknowledged, true);
    const status = await getPrivacyAcknowledgementStatus.run(request(uid, "password"));
    assert.equal(status.acknowledged, true);
    assert.equal(status.policyVersion, PRIVACY_POLICY_VERSION);
    assert.equal(status.policyHash, PRIVACY_POLICY_HASH);
    await assert.rejects(
      () => recordPrivacyAcknowledgement.run(request(uid, "password", data("guest"))),
      (error) => error && error.code === "permission-denied",
    );
    const stored = (await ref.get()).data();
    assert.equal(stored.actorType, "member");
    assert.equal(stored.policyVersion, PRIVACY_POLICY_VERSION);
    assert.equal(stored.policyHash, PRIVACY_POLICY_HASH);
  } finally {
    await ref.delete().catch(() => undefined);
  }
});
