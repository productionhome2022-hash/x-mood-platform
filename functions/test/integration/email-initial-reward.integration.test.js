const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore","auth"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { completeMemberProfile } = require("../../lib/index");
const { PRIVACY_POLICY_HASH, PRIVACY_POLICY_VERSION } = require("../../lib/privacy-acknowledgement");

const db = getFirestore();
const auth = getAuth();
const request = (uid, username) => ({
  data: {
    fullName: "Initial Reward Test",
    username,
    age: 25,
    profession: "Engineer",
    country: "United Kingdom",
    region: "London",
    gender: "male",
    maritalStatus: "single",
    bio: "",
    interests: ["technology"],
    goals: ["friendship"],
  },
  auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});

test("first verified email grants 500 BetaCoins immediately and exactly once at profile creation", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, "Auth emulator is required");
  const uid = "initial_email_reward_" + Date.now();
  const email = uid + "@example.test";
  const username = "reward_" + Date.now().toString(36);
  const userRef = db.collection("users").doc(uid);
  const usernameRef = db.collection("usernameRegistry").doc(username);
  const cycleCollection = db.collection("emailVerificationCycles");
  const privacyRef = db.collection("privacyAcknowledgements").doc(uid + "_" + PRIVACY_POLICY_VERSION);
  const registrationRef = db.doc("platformSettings/registration");
  let cycleRef, ledgerRef, auditRef;

  const previousRegistration = await registrationRef.get();
  const previousRegistrationData = previousRegistration.exists ? previousRegistration.data() : null;
  await auth.createUser({ uid, email, password: "Test-only-password-123!", emailVerified: true });
  await registrationRef.set({ enabled: true, minimumAge: 18 });
  await privacyRef.set({
    uid, actorType: "member", policyHash: PRIVACY_POLICY_HASH,
    policyVersion: PRIVACY_POLICY_VERSION, acknowledgedAt: Timestamp.now(),
  });

  try {
    const result = await completeMemberProfile.run(request(uid, username));
    assert.equal(result.profileCompleted, true);
    assert.equal(result.rewardGranted, true);
    assert.equal(result.rewardAmount, 500);
    assert.equal(result.newBalance, 500);

    const member = (await userRef.get()).data();
    assert.equal(member.coins, 500);
    assert.equal(member.emailVerified, true);
    assert.ok(member.emailVerificationCycleId);
    cycleRef = cycleCollection.doc(uid + "_" + member.emailVerificationCycleId);
    const cycle = (await cycleRef.get()).data();
    assert.equal(cycle.status, "rewarded");
    assert.ok(cycle.rewardedAt);

    ledgerRef = userRef.collection("walletLedger").doc("email_verification_" + member.emailVerificationCycleId);
    const ledger = (await ledgerRef.get()).data();
    assert.equal(ledger.amount, 500);
    assert.equal(ledger.balanceBefore, 0);
    assert.equal(ledger.balanceAfter, 500);
    assert.equal(ledger.reason, "verified_email_initial_cycle");

    auditRef = db.collection("verificationAuditLogs").doc(ledgerRef.id);
    assert.equal((await auditRef.get()).data().action, "email_verification_initial_rewarded");

    const replay = await completeMemberProfile.run(request(uid, username));
    assert.equal(replay.rewardGranted, false);
    assert.equal((await userRef.get()).data().coins, 500);
  } finally {
    await Promise.all([
      cycleRef?.delete().catch(() => undefined),
      ledgerRef?.delete().catch(() => undefined),
      auditRef?.delete().catch(() => undefined),
      userRef.delete().catch(() => undefined),
      usernameRef.delete().catch(() => undefined),
      privacyRef.delete().catch(() => undefined),
      previousRegistrationData
        ? registrationRef.set(previousRegistrationData)
        : registrationRef.delete().catch(() => undefined),
      auth.deleteUser(uid).catch(() => undefined),
    ]);
  }
});
