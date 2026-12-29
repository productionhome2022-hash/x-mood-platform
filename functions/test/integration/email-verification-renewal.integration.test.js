const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore","auth"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const {
  startEmailVerificationRenewal,
  completeEmailVerificationRenewal,
  enforceEmailVerificationRenewal,
  getMyNotifications,
} = require("../../lib/index");
const { isMemberAccountInGoodStanding } = require("../../lib/member-access");
const { EMAIL_VERIFICATION_GRACE_PERIOD_MS } = require("../../lib/email-verification-enforcement");


const db = getFirestore();
const auth = getAuth();
const enforcementCursorRef = db.collection("platformJobs").doc("emailVerificationEnforcementCursor");
const request = (uid) => ({
  data: {},
  auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});
const suffix = () => `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

test("fresh email link renewal credits 500 BetaCoins once and starts the next 90-day cycle", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, "Auth emulator is required");
  const tag = suffix();
  const uid = `email_renewal_${tag}`;
  const email = `renewal_${tag}@example.test`;
  const userRef = db.collection("users").doc(uid);
  const lastVerifiedAtMs = Date.now() - 1000;
  const ledgerIdPrefix = "email_verification_";
  let cycleRef;
  let ledgerRef;
  let auditRef;

  await auth.createUser({ uid, email, password: "Test-only-password-123!", emailVerified: true });
  await userRef.set({
    uid,
    email,
    emailVerified: true,
    emailVerifiedAt: Timestamp.fromMillis(lastVerifiedAtMs - 3 * 31 * 24 * 60 * 60 * 1000),
    emailVerificationSequence: 1,
    emailVerificationCycleId: "initial-cycle",
    emailVerificationCycleStartedAt: Timestamp.fromMillis(lastVerifiedAtMs - 3 * 31 * 24 * 60 * 60 * 1000),
    emailVerificationCycleExpiresAt: Timestamp.fromMillis(lastVerifiedAtMs - 1),
    coins: 250,
    profileCompleted: true,
    accountStatus: "active",
  });

  const expiryMs = lastVerifiedAtMs - 1;
  const warningNotificationRef = userRef.collection("notifications").doc("email_verification_renewal_" + expiryMs);
  const blockedNotificationRef = userRef.collection("notifications").doc("email_verification_blocked_" + expiryMs);

  try {
    await enforcementCursorRef.delete().catch(() => undefined);
    await enforceEmailVerificationRenewal.run();
    const warnedMember = (await userRef.get()).data();
    assert.equal(warnedMember.emailVerificationEnforcementStatus, "grace");
    assert.equal(warnedMember.emailVerificationGraceEndsAt.toMillis(), expiryMs + EMAIL_VERIFICATION_GRACE_PERIOD_MS);
    assert.equal((await warningNotificationRef.get()).data().type, "email_verification_renewal_required");
    const englishNotifications = await getMyNotifications.run({
      ...request(uid),
      data: { locale: "en" },
    });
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
    cycleRef = db.collection("emailVerificationCycles").doc(`${uid}_${started.cycleId}`);
    const pending = (await cycleRef.get()).data();
    assert.equal(pending.status, "pending");
    assert.ok(pending.authResetAt);

    await assert.rejects(
      () => completeEmailVerificationRenewal.run(request(uid)),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await userRef.get()).data().coins, 250);

    // Simulate the Firebase Auth action link being redeemed by its owner.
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
  const email = `blocked_${tag}@example.test`;
  const userRef = db.collection("users").doc(uid);
  const expiryMs = Date.now() - EMAIL_VERIFICATION_GRACE_PERIOD_MS - 1000;
  const warningNotificationRef = userRef.collection("notifications").doc("email_verification_renewal_" + expiryMs);
  const blockedNotificationRef = userRef.collection("notifications").doc("email_verification_blocked_" + expiryMs);

  await auth.createUser({ uid, email, password: "Test-only-password-123!", emailVerified: true });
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
  const email = `pending_deadline_${tag}@example.test`;
  const userRef = db.collection("users").doc(uid);
  const graceExpiry = Date.now() - 1000;
  const suspendedExpiry = Date.now() - EMAIL_VERIFICATION_GRACE_PERIOD_MS - 1000;
  const notificationRef = (kind, expiry) => userRef.collection("notifications").doc(`email_verification_${kind}_${expiry}`);
  let cycleRef;
  let ledgerRef;
  let auditRef;
  try {
    await auth.createUser({ uid, email, password: "Test-only-password-123!", emailVerified: true });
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
