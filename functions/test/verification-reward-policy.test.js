const test = require("node:test");
const assert = require("node:assert/strict");
const policy = require("../lib/verification-reward-policy");
const { defaultEmailVerificationRewardPolicy, validateEmailVerificationRewardPolicy } = require("../lib/economy-pricing");
const { EMAIL_VERIFICATION_CYCLE_MONTHS, EMAIL_VERIFICATION_REWARD_COINS } = require("../lib/email-verification-cycle");
const { BIOMETRIC_REWARD_COINS } = require("../lib/biometric-evidence");
const { BIOMETRIC_VERIFICATION_INTERVAL_MS } = require("../lib/verification-calendar");

test("canonical verification reward policy matches the approved 8 December constitution", () => {
  assert.equal(policy.VERIFICATION_REWARD_POLICY_VERSION, "2026-12-08-v2");
  assert.deepEqual(policy.VERIFICATION_REWARD_POLICY.email, {
    rewardCoins: 500,
    renewalMonths: 3,
    grantOnInitialVerification: true,
    grantOnEverySuccessfulRenewal: true,
  });
  assert.deepEqual(policy.VERIFICATION_REWARD_POLICY.biometric, {
    rewardCoins: 1500,
    renewalDays: 30,
    audioMaxDurationMs: 20_000,
    videoMinDurationMs: 3_000,
    videoMaxDurationMs: 5_000,
    grantOnSuperOwnerAcceptance: true,
    grantOnEverySuccessfulRenewal: true,
    badgeWhileActive: true,
    freeBenefitsWhileActive: true,
    requiresSuperOwnerReview: true,
  });
  assert.equal(EMAIL_VERIFICATION_CYCLE_MONTHS, 3);
  assert.equal(EMAIL_VERIFICATION_REWARD_COINS, 500);
  assert.equal(BIOMETRIC_REWARD_COINS, 1500);
  assert.equal(BIOMETRIC_VERIFICATION_INTERVAL_MS, 30 * 24 * 60 * 60 * 1000);
  assert.deepEqual(defaultEmailVerificationRewardPolicy(), {
    enabled: true, rewardCoins: 500, cycleMonths: 3,
  });
  assert.throws(() => validateEmailVerificationRewardPolicy({
    enabled: true, rewardCoins: 500, cycleMonths: 2,
  }));
});
