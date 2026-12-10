const test = require("node:test");
const assert = require("node:assert/strict");
const {
  EMAIL_VERIFICATION_CYCLE_DAYS,
  EMAIL_VERIFICATION_REWARD_COINS,
  createEmailVerificationCycle,
  isEmailVerificationCycleDue,
  canRewardEmailVerificationCycle,
  emailVerificationRewardLedgerId,
} = require("../lib/email-verification-cycle");

const NOW = Date.UTC(2026, 0, 31, 12, 0, 0);
const NINETY_DAYS_LATER = NOW + 90 * 24 * 60 * 60 * 1000;

test("creates deterministic server-clocked 90-day cycle bound to normalized email", () => {
  const input = { uid: "member-1", email: " Member@Example.com ", sequence: 2, serverNowMs: NOW };
  const first = createEmailVerificationCycle(input);
  assert.deepEqual(first, createEmailVerificationCycle(input));
  assert.equal(first.cycleId, "85749c8f17cff21015fc459e99964604ac4517618b56091251ccd551373eb4b2");
  assert.equal(first.email, "member@example.com");
  assert.equal(first.startedAtMs, NOW);
  assert.equal(first.expiresAtMs, NINETY_DAYS_LATER);
  assert.equal(EMAIL_VERIFICATION_CYCLE_DAYS, 90);
  assert.equal(first.status, "pending");
});

test("rejects invalid identity, email, sequence and server clock", () => {
  for (const input of [
    { uid: "", email: "a@b.com", sequence: 1, serverNowMs: NOW },
    { uid: "u", email: "not-an-email", sequence: 1, serverNowMs: NOW },
    { uid: "u", email: "a@b.com", sequence: 0, serverNowMs: NOW },
    { uid: "u", email: "a@b.com", sequence: 1, serverNowMs: -1 },
  ]) assert.throws(() => createEmailVerificationCycle(input));
});

test("renewal becomes due at exactly 90 complete days using server time", () => {
  assert.equal(isEmailVerificationCycleDue(NOW, NINETY_DAYS_LATER - 1), false);
  assert.equal(isEmailVerificationCycleDue(NOW, NINETY_DAYS_LATER), true);
  assert.equal(isEmailVerificationCycleDue(NOW, NOW + 90 * 24 * 60 * 60 * 1000), true);
});

test("reward requires pending cycle, verified Auth state, unchanged email and unexpired cycle", () => {
  const cycle = createEmailVerificationCycle({
    uid: "member-1", email: "member@example.com", sequence: 1, serverNowMs: NOW,
  });
  const base = { cycle, currentEmail: "MEMBER@example.com", authEmailVerified: true, serverNowMs: NOW + 1 };
  assert.equal(canRewardEmailVerificationCycle(base), true);
  assert.equal(canRewardEmailVerificationCycle({ ...base, currentEmail: "changed@example.com" }), false);
  assert.equal(canRewardEmailVerificationCycle({ ...base, authEmailVerified: false }), false);
  assert.equal(canRewardEmailVerificationCycle({ ...base, serverNowMs: cycle.expiresAtMs }), false);
  assert.equal(canRewardEmailVerificationCycle({ ...base, cycle: { ...cycle, status: "rewarded" } }), false);
  assert.equal(canRewardEmailVerificationCycle({ ...base, cycle: { ...cycle, status: "revoked" } }), false);
});

test("cycle-specific ledger identity prevents reward collisions and validates ids", () => {
  const cycle = createEmailVerificationCycle({
    uid: "member-1", email: "member@example.com", sequence: 1, serverNowMs: NOW,
  });
  assert.equal(emailVerificationRewardLedgerId(cycle.cycleId), "email_verification_" + cycle.cycleId);
  assert.throws(() => emailVerificationRewardLedgerId("bad-id"));
  assert.equal(EMAIL_VERIFICATION_REWARD_COINS, 500);
});

test("90-day cycle is a fixed elapsed UTC duration across month-end and leap-day boundaries", () => {
  const anchors = [
    Date.UTC(2026, 0, 31, 12, 0, 0),
    Date.UTC(2024, 1, 29, 23, 59, 59),
    Date.UTC(2026, 2, 31, 0, 0, 0),
    Date.UTC(2026, 11, 31, 23, 59, 59),
  ];
  const exactNinetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  anchors.forEach((serverNowMs, index) => {
    const cycle = createEmailVerificationCycle({
      uid: "boundary-member-" + index,
      email: "boundary" + index + "@example.com",
      sequence: 1,
      serverNowMs,
    });
    assert.equal(cycle.expiresAtMs - serverNowMs, exactNinetyDaysMs);
    assert.equal(isEmailVerificationCycleDue(serverNowMs, cycle.expiresAtMs - 1), false);
    assert.equal(isEmailVerificationCycleDue(serverNowMs, cycle.expiresAtMs), true);
  });
});
