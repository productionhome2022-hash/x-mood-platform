"use strict";
// Exact verified Firestore-only actual member wallet-transfer callables, no provider operation.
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
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates wallet-transfer-member integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("WALLET_TRANSFER_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {transferCoins}=require("../../lib/index");
const db=getFirestore();
assert.strictEqual(db,injectedDb,"Actual index reuses independently configured official Admin Firestore");
const memberRequest=(uid,data)=>({data,auth:{uid,token:{firebase:{sign_in_provider:"password"}}}});
const suffix=()=>`${Date.now()}_${Math.random().toString(36).slice(2,10)}`;

// Exactly the three member-only legacy cases; eleven owner-dependent cases remain BLOCKED.
test("coin transfer atomically writes both wallet ledgers and platform commission; retries are idempotent", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const senderUid = `sender_${tag}`;
  const recipientUid = `recipient_${tag}`;
  const requestId = `transfer_${tag}`;
  const transferId = `${senderUid}_${requestId}`;
  const senderRef = db.collection("users").doc(senderUid);
  const recipientRef = db.collection("users").doc(recipientUid);
  const settingsRef = db.doc("platformSettings/coinTransfers");
  const transferRef = db.collection("coinTransfers").doc(transferId);
  const senderLedgerRef = senderRef.collection("walletLedger").doc(transferId);
  const recipientLedgerRef = recipientRef.collection("walletLedger").doc(transferId);
  const platformLedgerRef = db.collection("platformWalletLedger").doc(transferId);

  await Promise.all([
    senderRef.set({ coins: 5000, profileCompleted: true, accountStatus: "active" }),
    recipientRef.set({ coins: 200, profileCompleted: true, accountStatus: "active" }),
    settingsRef.set({ enabled: true, commissionBps: 2000, version: 1 }),
  ]);

  try {
    const request = memberRequest(senderUid, {
      recipientUid, amount: 1000, requestId, expectedCommissionBps: 2000,
    });
    const concurrentResults = await Promise.all([
      transferCoins.run(request),
      transferCoins.run(request),
    ]);
    assert.equal(concurrentResults.filter((value) => value.idempotentReplay === false).length, 1);
    assert.equal(concurrentResults.filter((value) => value.idempotentReplay === true).length, 1);
    const result = concurrentResults.find((value) => value.idempotentReplay === false);
    assert.ok(result);
    assert.equal(result.grossAmount, 1000);
    assert.equal(result.commissionAmount, 200);
    assert.equal(result.netAmount, 800);

    const [sender, recipient, senderLedger, recipientLedger, platformLedger, transfer] =
      await Promise.all([
        senderRef.get(), recipientRef.get(), senderLedgerRef.get(),
        recipientLedgerRef.get(), platformLedgerRef.get(), transferRef.get(),
      ]);
    assert.equal(sender.data().coins, 4000);
    assert.equal(recipient.data().coins, 1000);
    assert.equal(senderLedger.data().amount, -1000);
    assert.equal(senderLedger.data().balanceBefore, 5000);
    assert.equal(senderLedger.data().balanceAfter, 4000);
    assert.equal(recipientLedger.data().balanceBefore, 200);
    assert.equal(recipientLedger.data().balanceAfter, 1000);
    assert.equal(transfer.data().senderBalanceBefore, 5000);
    assert.equal(transfer.data().senderBalanceAfter, 4000);
    assert.equal(transfer.data().recipientBalanceBefore, 200);
    assert.equal(transfer.data().recipientBalanceAfter, 1000);
    assert.equal(senderLedger.data().commissionAmount, 200);
    assert.equal(senderLedger.data().recipientUid, recipientUid);
    assert.equal(senderLedger.data().recipientNetAmount, 800);
    assert.equal(recipientLedger.data().amount, 800);
    assert.equal(recipientLedger.data().senderUid, senderUid);
    assert.equal(recipientLedger.data().transferId, transferId);
    assert.equal(platformLedger.data().amount, 200);
    assert.equal(platformLedger.data().transferId, transferId);
    assert.equal(transfer.data().status, "completed");

    const replay = await transferCoins.run(request);
    assert.equal(replay.idempotentReplay, true);
    assert.equal((await senderRef.get()).data().coins, 4000);
    assert.equal((await recipientRef.get()).data().coins, 1000);
    await platformLedgerRef.delete();
    await assert.rejects(
      () => transferCoins.run(request),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await senderRef.get()).data().coins, 4000);
    assert.equal((await recipientRef.get()).data().coins, 1000);

    await assert.rejects(
      () => transferCoins.run(memberRequest(senderUid, {
        recipientUid, amount: 1000, requestId: `other_${tag}`, expectedCommissionBps: 1500,
      })),
      (error) => error && error.code === "failed-precondition",
    );
  } finally {
    await Promise.all([
      senderLedgerRef.delete().catch(() => undefined),
      recipientLedgerRef.delete().catch(() => undefined),
      platformLedgerRef.delete().catch(() => undefined),
      transferRef.delete().catch(() => undefined),
      senderRef.delete().catch(() => undefined),
      recipientRef.delete().catch(() => undefined),
      // Restore shared test setting to a disabled state, not a production value.
      settingsRef.set({ enabled: false, commissionBps: 0, version: 0 }),
    ]);
  }
});

test("coin transfer rejects a suspended account and leaves both balances unchanged", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const senderUid = `suspended_sender_${tag}`;
  const recipientUid = `active_recipient_${tag}`;
  const senderRef = db.collection("users").doc(senderUid);
  const recipientRef = db.collection("users").doc(recipientUid);
  await Promise.all([
    senderRef.set({ coins: 1000, isSuspended: true }),
    recipientRef.set({ coins: 100 }),
    db.doc("platformSettings/coinTransfers").set({ enabled: true, commissionBps: 1000 }),
  ]);
  try {
    await assert.rejects(
      () => transferCoins.run(memberRequest(senderUid, {
        recipientUid, amount: 100, requestId: `suspended_${tag}`, expectedCommissionBps: 1000,
      })),
      (error) => error && error.code === "permission-denied",
    );
    assert.equal((await senderRef.get()).data().coins, 1000);
    assert.equal((await recipientRef.get()).data().coins, 100);
  } finally {
    await Promise.all([
      senderRef.delete().catch(() => undefined),
      recipientRef.delete().catch(() => undefined),
      db.doc("platformSettings/coinTransfers").set({ enabled: false, commissionBps: 0, version: 0 }),
    ]);
  }
});

test("coin transfer rejects an ineligible recipient and insufficient sender balance without partial writes", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const senderUid = `eligible_sender_${tag}`;
  const blockedRecipientUid = `blocked_recipient_${tag}`;
  const poorSenderUid = `poor_sender_${tag}`;
  const eligibleRecipientUid = `eligible_recipient_${tag}`;
  const refs = [
    db.collection("users").doc(senderUid),
    db.collection("users").doc(blockedRecipientUid),
    db.collection("users").doc(poorSenderUid),
    db.collection("users").doc(eligibleRecipientUid),
  ];
  await Promise.all([
    refs[0].set({ coins: 1000, accountStatus: "active" }),
    refs[1].set({ coins: 100, accountStatus: "disabled" }),
    refs[2].set({ coins: 10, accountStatus: "active" }),
    refs[3].set({ coins: 50, accountStatus: "active" }),
    db.doc("platformSettings/coinTransfers").set({ enabled: true, commissionBps: 1000 }),
  ]);
  try {
    await assert.rejects(
      () => transferCoins.run(memberRequest(senderUid, {
        recipientUid: blockedRecipientUid, amount: 100,
        requestId: `blocked_recipient_${tag}`, expectedCommissionBps: 1000,
      })),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => transferCoins.run(memberRequest(poorSenderUid, {
        recipientUid: eligibleRecipientUid, amount: 100,
        requestId: `insufficient_${tag}`, expectedCommissionBps: 1000,
      })),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await refs[0].get()).data().coins, 1000);
    assert.equal((await refs[1].get()).data().coins, 100);
    assert.equal((await refs[2].get()).data().coins, 10);
    assert.equal((await refs[3].get()).data().coins, 50);
    const failedTransfers = await db.collection("coinTransfers")
      .where("senderUid", "in", [senderUid, poorSenderUid]).get();
    assert.equal(failedTransfers.empty, true);
  } finally {
    await Promise.all([
      ...refs.map((ref) => ref.delete().catch(() => undefined)),
      db.doc("platformSettings/coinTransfers").set({ enabled: false, commissionBps: 0, version: 0 }),
    ]);
  }
});
