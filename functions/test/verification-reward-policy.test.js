const test = require("node:test");
const assert = require("node:assert/strict");
const policy = require("../lib/verification-reward-policy");
const { defaultEmailVerificationRewardPolicy } = require("../lib/economy-pricing");
const { EMAIL_VERIFICATION_CYCLE_DAYS, EMAIL_VERIFICATION_REWARD_COINS } = require("../lib/email-verification-cycle");
const { BIOMETRIC_REWARD_COINS } = require("../lib/biometric-evidence");
const { EMAIL_VERIFICATION_INTERVAL_MS, BIOMETRIC_VERIFICATION_INTERVAL_MS } = require("../lib/verification-calendar");

test("canonical verification reward policy matches the approved 8 December rules", () => {
  assert.equal(policy.VERIFICATION_REWARD_POLICY_VERSION, "2026-12-08-v1");
  assert.deepEqual(policy.VERIFICATION_REWARD_POLICY.email, {
    rewardCoins: 500,
    renewalDays: 90,
    grantOnInitialVerification: false,
    grantOnEverySuccessfulRenewal: true,
  });
  assert.deepEqual(policy.VERIFICATION_REWARD_POLICY.biometric, {
    rewardCoins: 1500,
    renewalDays: 30,
    grantOnSuperOwnerAcceptance: true,
    grantOnEverySuccessfulRenewal: true,
    badgeWhileActive: true,
    requiresSuperOwnerReview: true,
  });
  assert.equal(EMAIL_VERIFICATION_CYCLE_DAYS, 90);
  assert.equal(EMAIL_VERIFICATION_REWARD_COINS, 500);
  assert.equal(EMAIL_VERIFICATION_INTERVAL_MS, 90 * 24 * 60 * 60 * 1000);
  assert.equal(BIOMETRIC_REWARD_COINS, 1500);
  assert.equal(BIOMETRIC_VERIFICATION_INTERVAL_MS, 30 * 24 * 60 * 60 * 1000);
  assert.deepEqual(defaultEmailVerificationRewardPolicy(), {
    enabled: true, rewardCoins: 500, cycleDays: 90,
  });
});
