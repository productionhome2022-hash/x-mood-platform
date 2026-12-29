const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getFirestore } = require("firebase-admin/firestore");
const {
  recordPrivacyAcknowledgement,
  getPrivacyAcknowledgementStatus,
} = require("../../lib/index");

const { PRIVACY_POLICY_VERSION, PRIVACY_POLICY_HASH } = require("../../lib/privacy-acknowledgement");

const db = getFirestore();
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
