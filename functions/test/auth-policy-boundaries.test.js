const test = require("node:test");
const assert = require("node:assert/strict");
const { hasCurrentPrivacyAcknowledgement, PRIVACY_POLICY_VERSION, PRIVACY_POLICY_HASH } = require("../lib/privacy-acknowledgement");
const { isEmailVerificationAccessBlocked, EMAIL_VERIFICATION_GRACE_PERIOD_MS } = require("../lib/email-verification-enforcement");

const ack = { uid: "unit-test", actorType: "guest", policyVersion: PRIVACY_POLICY_VERSION, policyHash: PRIVACY_POLICY_HASH };
for (const [name, value, uid, actor, expected] of [
  ["guest-current", ack, "unit-test", "guest", true],
  ["guest-to-member", ack, "unit-test", "member", false],
  ["different-uid", ack, "other", "guest", false],
  ["wrong-hash", { ...ack, policyHash: "wrong" }, "unit-test", "guest", false],
  ["old-version", { ...ack, policyVersion: "old" }, "unit-test", "guest", false],
  ["missing", undefined, "unit-test", "guest", false],
  ["member-current", { ...ack, actorType: "member" }, "unit-test", "member", true],
]) test(name, () => assert.equal(hasCurrentPrivacyAcknowledgement(value, uid, actor), expected));

const expiry = 1000000000;
const deadline = expiry + EMAIL_VERIFICATION_GRACE_PERIOD_MS;
const state = { emailVerificationEnforcementStatus: "grace", emailVerificationCycleExpiresAt: expiry };
for (const [name, value, now, expected] of [
  ["last-millisecond-of-grace", state, deadline - 1, false],
  ["deadline", state, deadline, true],
  ["explicitly-blocked", { ...state, emailVerificationEnforcementStatus: "blocked" }, expiry - 1, true],
  ["expired-stale-active", { ...state, emailVerificationEnforcementStatus: "active" }, deadline + 1, true],
]) test(name, () => assert.equal(isEmailVerificationAccessBlocked(value, now), expected));
