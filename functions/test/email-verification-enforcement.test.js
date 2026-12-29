const test = require("node:test");
const assert = require("node:assert/strict");
const {
  EMAIL_VERIFICATION_GRACE_PERIOD_MS,
  emailVerificationGraceEndsAtMs,
  resolveEmailVerificationEnforcement,
  emailVerificationNoticeBody,
  EMAIL_VERIFICATION_WARNING_BODY,
  EMAIL_VERIFICATION_BLOCKED_BODY,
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

test("renewal notice copy requires sovereign appeal after actual suspension in every supported locale", () => {
  const warningType = "email_verification_renewal_required";
  const blockedType = "email_verification_access_blocked";
  for (const locale of ["ar", "en", "es", "fr"]) {
    const warning = emailVerificationNoticeBody(warningType, locale);
    const blocked = emailVerificationNoticeBody(blockedType, locale);
    assert.equal(warning, EMAIL_VERIFICATION_WARNING_BODY[locale]);
    assert.equal(blocked, EMAIL_VERIFICATION_BLOCKED_BODY[locale]);
    assert.match(warning, /72/);
    assert.match(warning, /Super Owner/);
    assert.match(blocked, /Super Owner/);
    assert.notEqual(blocked, warning);
  }
  assert.equal(emailVerificationNoticeBody(blockedType, "unsupported"), EMAIL_VERIFICATION_BLOCKED_BODY.ar);
  assert.equal(emailVerificationNoticeBody("unrelated_type", "en"), undefined);
  assert.match(EMAIL_VERIFICATION_WARNING_BODY.en, /from the email cycle expiry/);
  assert.match(EMAIL_VERIFICATION_BLOCKED_BODY.en, /explicit approval of the appeal/);
  assert.match(EMAIL_VERIFICATION_BLOCKED_BODY.en, /Verification alone does not restore access/);
});
