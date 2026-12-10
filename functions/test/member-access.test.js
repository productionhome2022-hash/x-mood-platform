const test = require("node:test");
const assert = require("node:assert/strict");
const { isMemberAccountInGoodStanding } = require("../lib/member-access");

test("active and legacy profiles are in good standing", () => {
  assert.equal(isMemberAccountInGoodStanding({ accountStatus: "active" }), true);
  assert.equal(isMemberAccountInGoodStanding({}), true);
});

test("suspended, banned, and unknown explicit states fail closed", () => {
  for (const accountStatus of ["suspended", "banned", "pending", "disabled", "unknown"]) {
    assert.equal(isMemberAccountInGoodStanding({ accountStatus }), false);
  }
  assert.equal(isMemberAccountInGoodStanding({ isBanned: true }), false);
  assert.equal(isMemberAccountInGoodStanding({ isSuspended: true }), false);
});

test("email expiry allows the full 72-hour grace period and blocks at its exact deadline", () => {
  const { EMAIL_VERIFICATION_GRACE_PERIOD_MS } = require("../lib/email-verification-enforcement");
  const expiresAtMs = 1_800_000_000_000;
  const member = { emailVerificationCycleExpiresAt: { toMillis: () => expiresAtMs } };
  assert.equal(isMemberAccountInGoodStanding(member, expiresAtMs - 1), true);
  assert.equal(isMemberAccountInGoodStanding(member, expiresAtMs), true);
  assert.equal(isMemberAccountInGoodStanding(member, expiresAtMs + EMAIL_VERIFICATION_GRACE_PERIOD_MS - 1), true);
  assert.equal(isMemberAccountInGoodStanding(member, expiresAtMs + EMAIL_VERIFICATION_GRACE_PERIOD_MS), false);
  assert.equal(isMemberAccountInGoodStanding({ ...member, emailVerificationEnforcementStatus: "blocked" }, expiresAtMs + 1), false);
  assert.equal(isMemberAccountInGoodStanding({ ...member, emailVerificationEnforcementStatus: "unexpected" }, expiresAtMs + 1), false);
});

test("legacy profiles without an email cycle remain eligible; malformed expiry fails closed", () => {
  assert.equal(isMemberAccountInGoodStanding({ profileCompleted: true }, 1_800_000_000_000), true);
  assert.equal(isMemberAccountInGoodStanding({ emailVerificationCycleExpiresAt: "not-a-timestamp" }), false);
  assert.equal(isMemberAccountInGoodStanding({}, Number.NaN), false);
});

test("malformed member records fail closed", () => {
  assert.equal(isMemberAccountInGoodStanding(null), false);
  assert.equal(isMemberAccountInGoodStanding("active"), false);
  assert.equal(isMemberAccountInGoodStanding([]), false);
});
