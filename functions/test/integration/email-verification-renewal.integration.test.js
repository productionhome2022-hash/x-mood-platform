"use strict";
// Exact-source auth-firestore email renewal lane only. Verify same-process isolation before
// any SDK import, then inject the official default app/Firestore instance
// before loading the actual production index module. No generic bypass.
const {requireVerifiedAuthFirestoreRoute}=require("../../scripts/verified-auth-firestore-business-preflight.cjs");
const route=requireVerifiedAuthFirestoreRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackage=(p)=>assert.equal(read(p+"/package.json").version,lock.packages[p].version);
for(const p of ["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library"])exactPackage(p);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080},auth:{host:"127.0.0.1",port:9099}});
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
for(const mod of ["firebase-admin/app","firebase-admin/auth","firebase-admin/firestore","@google-cloud/firestore","@google-cloud/firestore-api","google-gax","google-auth-library"]){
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
const localFetch=globalThis.fetch.bind(globalThis);
Object.defineProperty(globalThis,"fetch",{value:async(url,init)=>{
 const parsed=new URL(typeof url==="string"||url instanceof URL?String(url):url.url);
 if(parsed.protocol!=="http:"||parsed.hostname!=="127.0.0.1"||!["8080","9099"].includes(parsed.port)||parsed.username||parsed.password){networkAttempts++;throw Error("FORBIDDEN_PROVIDER_FETCH");}
 return localFetch(url,{...init,redirect:"error"});
},writable:false,configurable:false});
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates auth-firestore email renewal integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("AUTH_FIRESTORE_EMAIL_RENEWAL_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const { getAuth } = require("firebase-admin/auth");
const { Timestamp } = require("firebase-admin/firestore");
const {
  startEmailVerificationRenewal,
  completeEmailVerificationRenewal,
  enforceEmailVerificationRenewal,
  getMyNotifications,
} = require("../../lib/index");
const { isMemberAccountInGoodStanding } = require("../../lib/member-access");
const { EMAIL_VERIFICATION_GRACE_PERIOD_MS } = require("../../lib/email-verification-enforcement");
const { EMAIL_VERIFICATION_CYCLE_MS } = require("../../lib/verification-reward-policy");


const db = getFirestore();
assert.strictEqual(db,injectedDb,"Actual index must reuse independently configured default Firestore");
const auth = getAuth();assert.strictEqual(auth,getAuth(app));
const enforcementCursorRef = db.collection("platformJobs").doc("emailVerificationEnforcementCursor");
const request = (uid) => ({
  data: {},
  auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});
const suffix = () => `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
// The pinned official local Auth daemon ignores the required nonempty key
// argument and routes to its one exact configured project. This is expressly
// not a Firebase production API key, credential or alternate project ID.
// Real local password sign-in + Admin SDK verification supply the decoded
// Auth claims to .run(); Callable transport and real email delivery remain NOT_RUN.
// BEGIN_LOCAL_RENEWAL_CLAIM_VALIDATION
function assertVerifiedLocalRenewalClaims(token,uid,email,expectedVerified,projectId) {
  assert.equal(projectId,"mawda-app-2026");
  assert.equal(token.uid,uid);assert.equal(token.sub,uid);assert.equal(token.aud,projectId);
  assert.equal(token.iss,"https://securetoken.google.com/"+projectId);
  assert.equal(token.email,email);assert.equal(token.email_verified,expectedVerified);
  assert.equal(token.firebase?.sign_in_provider,"password");
}
// END_LOCAL_RENEWAL_CLAIM_VALIDATION
async function freshLocalAuthRequest(uid, email, password, expectedVerified, data = {}) {
  assert.deepEqual(route.endpoints.auth, {host:"127.0.0.1",port:9099});
  const response = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=isolated-emulator-required-placeholder", {
    method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({email,password,returnSecureToken:true}), redirect:"error",
  });
  assert.equal(response.status,200,"Local Auth password sign-in must succeed");
  const result=await response.json();
  assert.equal(result.localId,uid);assert.ok(typeof result.idToken==="string" && result.idToken.length>0,"Local Auth issued token required");
  const token=await auth.verifyIdToken(result.idToken,true);
  assertVerifiedLocalRenewalClaims(token,uid,email,expectedVerified,route.projectId);
  // The actual current emulator account and the verified fresh token must agree.
  const account=await auth.getUser(uid);
  assert.equal(account.uid,uid);assert.equal(account.email,email);assert.equal(account.emailVerified,expectedVerified);assert.equal(account.disabled,false);
  return {data,auth:{uid,token}};
}

test("actual server renewal credits 500 BetaCoins once on changed local Auth verification state and starts the next 90-day cycle", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, "Auth emulator is required");
  const tag = suffix();
  const uid = `email_renewal_${tag}`;
  const email = `renewal_${tag}@example.invalid`;
  const userRef = db.collection("users").doc(uid);
  const expiryMs = Date.now() - 1000;
  const lastVerifiedAtMs = expiryMs - EMAIL_VERIFICATION_CYCLE_MS;
  const password = randomUUID() + "!LocalOnly";
  const ledgerIdPrefix = "email_verification_";
  let cycleRef;
  let ledgerRef;
  let auditRef;

  await auth.createUser({ uid, email, emailVerified: true, password });
  await userRef.set({
    uid,
    email,
    emailVerified: true,
    emailVerifiedAt: Timestamp.fromMillis(lastVerifiedAtMs),
    emailVerificationSequence: 1,
    emailVerificationCycleId: "initial-cycle",
    emailVerificationCycleStartedAt: Timestamp.fromMillis(lastVerifiedAtMs),
    emailVerificationCycleExpiresAt: Timestamp.fromMillis(expiryMs),
    coins: 250,
    profileCompleted: true,
    accountStatus: "active",
  });

  const warningNotificationRef = userRef.collection("notifications").doc("email_verification_renewal_" + expiryMs);
  const blockedNotificationRef = userRef.collection("notifications").doc("email_verification_blocked_" + expiryMs);

  try {
    await enforcementCursorRef.delete().catch(() => undefined);
    await enforceEmailVerificationRenewal.run();
    const warnedMember = (await userRef.get()).data();
    assert.equal(warnedMember.emailVerificationEnforcementStatus, "grace");
    assert.equal(warnedMember.emailVerificationGraceEndsAt.toMillis(), expiryMs + EMAIL_VERIFICATION_GRACE_PERIOD_MS);
    assert.equal((await warningNotificationRef.get()).data().type, "email_verification_renewal_required");
    assert.equal(warnedMember.emailVerificationCycleExpiresAt.toMillis()-warnedMember.emailVerifiedAt.toMillis(),EMAIL_VERIFICATION_CYCLE_MS);
    // Use real, newly verified local Auth evidence, not the legacy UID-only
    // synthetic request envelope. A protected notification must reject that
    // obsolete envelope rather than relaxing the stricter member guard.
    await assert.rejects(getMyNotifications.run(request(uid)),error=>error?.code==="permission-denied");
    const englishNotifications = await getMyNotifications.run(await freshLocalAuthRequest(uid,email,password,true,{locale:"en"}));
    const englishWarning = englishNotifications.notifications.find(
      (item) => item.notificationId === warningNotificationRef.id,
    );
    assert.equal(englishWarning.title, "Email verification cycle has expired");
    assert.match(englishWarning.body, /72 hours/);

    const started = await startEmailVerificationRenewal.run(request(uid));
    assert.equal(started.email, email);
    assert.equal(started.alreadyPending, false);
    assert.equal(started.sendVerificationEmail, true);

    const authAfterStart = await auth.getUser(uid);
    assert.equal(authAfterStart.emailVerified, false);
    const unverifiedRequest=await freshLocalAuthRequest(uid,email,password,false,{locale:"en"});
    await assert.rejects(getMyNotifications.run(unverifiedRequest),error=>error?.code==="permission-denied");
    cycleRef = db.collection("emailVerificationCycles").doc(`${uid}_${started.cycleId}`);
    const pending = (await cycleRef.get()).data();
    assert.equal(pending.status, "pending");
    assert.ok(pending.authResetAt);

    await assert.rejects(
      () => completeEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await userRef.get()).data().coins, 250);

    // Local emulator fixture changes verified state. No actual action link, email delivery or sign-in is tested.
    await auth.updateUser(uid, { emailVerified: true });
    const completed = await completeEmailVerificationRenewal.run(request(uid));
    assert.equal(completed.rewardGranted, true);
    assert.equal(completed.rewardAmount, 500);
    assert.equal(completed.newBalance, 750);

    const member = (await userRef.get()).data();
    assert.equal(member.coins, 750);
    assert.equal(member.emailVerified, true);
    assert.equal(member.emailVerificationSequence, 2);
    assert.equal(member.emailVerificationCycleId, started.cycleId);
    assert.equal(member.emailVerificationRenewalPendingCycleId, undefined);
    assert.ok(member.emailVerificationCycleExpiresAt.toMillis() > Date.now());
    assert.equal(member.emailVerificationEnforcementStatus, "active");
    assert.equal(member.emailVerificationWarningIssuedAt, undefined);
    assert.equal(member.emailVerificationGraceEndsAt, undefined);
    assert.equal(member.emailVerificationBlockedAt, undefined);
    assert.equal(member.emailVerificationCycleStartedAt.toMillis(), completed.verifiedAtMs);
    assert.equal(member.emailVerificationCycleExpiresAt.toMillis(), completed.nextRenewalAtMs);
    assert.equal(completed.nextRenewalAtMs, completed.verifiedAtMs + 90 * 24 * 60 * 60 * 1000);
    assert.equal((await warningNotificationRef.get()).data().isRead, true);
    const renewedNotifications=await getMyNotifications.run(await freshLocalAuthRequest(uid,email,password,true,{locale:"en"}));
    const renewedWarning=renewedNotifications.notifications.find(item=>item.notificationId===warningNotificationRef.id);
    assert.ok(renewedWarning,"Successful renewal preserves the notification read history");
    assert.equal(renewedWarning.title,"Email verification cycle has expired");assert.equal(renewedWarning.isRead,true);assert.match(renewedWarning.body,/72 hours/);

    const cycle = (await cycleRef.get()).data();
    assert.equal(cycle.status, "rewarded");
    ledgerRef = userRef.collection("walletLedger").doc(ledgerIdPrefix + started.cycleId);
    auditRef = db.collection("verificationAuditLogs").doc(ledgerIdPrefix + started.cycleId);
    assert.equal((await ledgerRef.get()).data().amount, 500);
    assert.equal((await auditRef.get()).data().action, "email_verification_cycle_rewarded");

    await assert.rejects(
      () => completeEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "failed-precondition",
    );
    await assert.rejects(
      () => startEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await userRef.get()).data().coins, 750);
  } finally {
    await Promise.all([
      cycleRef?.delete().catch(() => undefined),
      ledgerRef?.delete().catch(() => undefined),
      auditRef?.delete().catch(() => undefined),
      warningNotificationRef.delete().catch(() => undefined),
      blockedNotificationRef.delete().catch(() => undefined),
      enforcementCursorRef.delete().catch(() => undefined),
      userRef.delete().catch(() => undefined),
      auth.deleteUser(uid).catch(() => undefined),
    ]);
  }
});


test("email renewal suspends after the full grace period and cannot self-restore without sovereign appeal", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, "Auth emulator is required");
  const tag = suffix();
  const uid = `email_block_${tag}`;
  const email = `blocked_${tag}@example.invalid`;
  const password = randomUUID() + "!LocalOnly";
  const userRef = db.collection("users").doc(uid);
  const expiryMs = Date.now() - EMAIL_VERIFICATION_GRACE_PERIOD_MS - 1000;
  const warningNotificationRef = userRef.collection("notifications").doc("email_verification_renewal_" + expiryMs);
  const blockedNotificationRef = userRef.collection("notifications").doc("email_verification_blocked_" + expiryMs);

  await auth.createUser({ uid, email, emailVerified: true, password });
  await userRef.set({
    uid, email, emailVerified: true,
    emailVerifiedAt: Timestamp.fromMillis(expiryMs - 90 * 24 * 60 * 60 * 1000),
    emailVerificationSequence: 1,
    emailVerificationCycleId: "initial-cycle",
    emailVerificationCycleStartedAt: Timestamp.fromMillis(expiryMs - 90 * 24 * 60 * 60 * 1000),
    emailVerificationCycleExpiresAt: Timestamp.fromMillis(expiryMs),
    emailVerificationEnforcementStatus: "active",
    coins: 250, profileCompleted: true, accountStatus: "active",
  });

  try {
    await enforcementCursorRef.delete().catch(() => undefined);
    await enforceEmailVerificationRenewal.run();
    const blockedMember = (await userRef.get()).data();
    assert.equal(blockedMember.emailVerificationEnforcementStatus, "blocked");
    assert.equal(isMemberAccountInGoodStanding(blockedMember), false);
    assert.equal((await warningNotificationRef.get()).exists, true);
    assert.equal((await blockedNotificationRef.get()).exists, true);

    // A valid provider email is not permission to reopen the suspended account.
    const authBefore = await auth.getUser(uid);
    assert.equal(authBefore.emailVerified, true);
    const verifiedBlockedRequest=await freshLocalAuthRequest(uid,email,password,true,{locale:"en"});
    await assert.rejects(getMyNotifications.run(verifiedBlockedRequest),error=>error?.code==="permission-denied");
    await assert.rejects(
      () => startEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => completeEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "permission-denied",
    );
    const after = (await userRef.get()).data();
    assert.equal(after.emailVerificationEnforcementStatus, "blocked");
    assert.equal(isMemberAccountInGoodStanding(after), false);
    assert.equal(after.emailVerificationRenewalPendingCycleId, undefined);
    assert.equal(after.emailVerificationSequence, 1);
    assert.equal(after.coins, 250);
    assert.equal((await auth.getUser(uid)).emailVerified, true);
    assert.notEqual((await blockedNotificationRef.get()).data().isRead, true);
    assert.equal((await userRef.collection("walletLedger").get()).empty, true);
    assert.equal((await db.collection("emailVerificationCycles").where("uid", "==", uid).get()).empty, true);
  } finally {
    await Promise.all([
      warningNotificationRef.delete().catch(() => undefined),
      blockedNotificationRef.delete().catch(() => undefined),
      enforcementCursorRef.delete().catch(() => undefined),
      userRef.delete().catch(() => undefined),
      auth.deleteUser(uid).catch(() => undefined),
    ]);
  }
});

test("a challenge started during grace cannot restore or reward a suspended account after the deadline", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, "Auth emulator is required");
  const tag = suffix();
  const uid = `email_pending_deadline_${tag}`;
  const email = `pending_deadline_${tag}@example.invalid`;
  const userRef = db.collection("users").doc(uid);
  const graceExpiry = Date.now() - 1000;
  const suspendedExpiry = Date.now() - EMAIL_VERIFICATION_GRACE_PERIOD_MS - 1000;
  const notificationRef = (kind, expiry) => userRef.collection("notifications").doc(`email_verification_${kind}_${expiry}`);
  let cycleRef;
  let ledgerRef;
  let auditRef;
  try {
    await auth.createUser({ uid, email, emailVerified: true });
    await userRef.set({
      uid, email, emailVerified: true,
      emailVerifiedAt: Timestamp.fromMillis(graceExpiry - 90 * 24 * 60 * 60 * 1000),
      emailVerificationSequence: 1,
      emailVerificationCycleId: "initial-cycle",
      emailVerificationCycleStartedAt: Timestamp.fromMillis(graceExpiry - 90 * 24 * 60 * 60 * 1000),
      emailVerificationCycleExpiresAt: Timestamp.fromMillis(graceExpiry),
      emailVerificationEnforcementStatus: "grace",
      coins: 250, profileCompleted: true, accountStatus: "active",
    });
    const started = await startEmailVerificationRenewal.run(request(uid));
    assert.equal(started.alreadyPending, false);
    assert.equal((await auth.getUser(uid)).emailVerified, false);
    cycleRef = db.collection("emailVerificationCycles").doc(uid + "_" + started.cycleId);
    ledgerRef = userRef.collection("walletLedger").doc("email_verification_" + started.cycleId);
    auditRef = db.collection("verificationAuditLogs").doc("email_verification_" + started.cycleId);
    const pendingBefore = (await cycleRef.get()).data();
    assert.equal(pendingBefore.status, "pending");

    // Simulate crossing the server-owned grace deadline before redeeming the
    // already-issued challenge, without waiting 72 actual hours.
    await userRef.update({
      emailVerificationCycleExpiresAt: Timestamp.fromMillis(suspendedExpiry),
    });
    await auth.updateUser(uid, { emailVerified: true });
    // The status has not yet been reconciled by the scheduler, so both
    // callables must independently enforce the timestamp boundary.
    assert.equal((await userRef.get()).data().emailVerificationEnforcementStatus, "grace");
    await assert.rejects(
      () => startEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => completeEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "permission-denied",
    );
    await enforcementCursorRef.delete().catch(() => undefined);
    await enforceEmailVerificationRenewal.run();
    const after = (await userRef.get()).data();
    assert.equal(after.emailVerificationEnforcementStatus, "blocked");
    assert.equal(isMemberAccountInGoodStanding(after), false);
    assert.equal(after.emailVerificationRenewalPendingCycleId, started.cycleId);
    assert.equal(after.emailVerificationSequence, 2);
    assert.equal(after.coins, 250);
    assert.equal((await cycleRef.get()).data().status, "pending");
    assert.equal((await ledgerRef.get()).exists, false);
    assert.equal((await auditRef.get()).exists, false);
  } finally {
    await Promise.all([
      cycleRef?.delete().catch(() => undefined),
      ledgerRef?.delete().catch(() => undefined),
      auditRef?.delete().catch(() => undefined),
      notificationRef("renewal", graceExpiry).delete().catch(() => undefined),
      notificationRef("renewal", suspendedExpiry).delete().catch(() => undefined),
      notificationRef("blocked", suspendedExpiry).delete().catch(() => undefined),
      enforcementCursorRef.delete().catch(() => undefined),
      userRef.delete().catch(() => undefined),
      auth.deleteUser(uid).catch(() => undefined),
    ]);
  }
});
