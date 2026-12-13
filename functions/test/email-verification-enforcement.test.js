const test = require("node:test");
const assert = require("node:assert/strict");
const {
  EMAIL_VERIFICATION_GRACE_PERIOD_MS,
  emailVerificationGraceEndsAtMs,
  resolveEmailVerificationEnforcement,
} = require("../lib/email-verification-enforcement");

const EXPIRY = Date.UTC(2026, 0, 1, 12);

test("email enforcement starts grace at exact 90-day expiry and warns once", () => {
  assert.deepEqual(resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: EXPIRY - 1, warningAlreadyIssued: false,
  }), {
    status: "active",
    graceEndsAtMs: EXPIRY + EMAIL_VERIFICATION_GRACE_PERIOD_MS,
    shouldIssueWarning: false,
    shouldBlock: false,
  });
  assert.deepEqual(resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: EXPIRY, warningAlreadyIssued: false,
  }), {
    status: "grace",
    graceEndsAtMs: EXPIRY + EMAIL_VERIFICATION_GRACE_PERIOD_MS,
    shouldIssueWarning: true,
    shouldBlock: false,
  });
  assert.equal(resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: EXPIRY + 1, warningAlreadyIssued: true,
  }).shouldIssueWarning, false);
});

test("email enforcement blocks exactly at expiry plus 72 hours", () => {
  const deadline = EXPIRY + EMAIL_VERIFICATION_GRACE_PERIOD_MS;
  assert.equal(resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: deadline - 1, warningAlreadyIssued: true,
  }).status, "grace");
  assert.deepEqual(resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: deadline, warningAlreadyIssued: true,
  }), {
    status: "blocked",
    graceEndsAtMs: deadline,
    shouldIssueWarning: false,
    shouldBlock: true,
  });
});

test("invalid expiry and server clocks are rejected", () => {
  assert.throws(() => emailVerificationGraceEndsAtMs(-1));
  assert.throws(() => emailVerificationGraceEndsAtMs(Number.MAX_SAFE_INTEGER));
  assert.throws(() => resolveEmailVerificationEnforcement({
    expiresAtMs: EXPIRY, serverNowMs: Number.NaN, warningAlreadyIssued: false,
  }));
});
