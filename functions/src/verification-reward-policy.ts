/**
 * Canonical server-side reward policy for independent account-verification tracks.
 * Keep all amounts and renewal intervals here so callables, validators and tests
 * cannot silently drift apart.
 */
export const EMAIL_VERIFICATION_REWARD_COINS = 500;
export const EMAIL_VERIFICATION_CYCLE_DAYS = 90;
export const EMAIL_VERIFICATION_CYCLE_MS = EMAIL_VERIFICATION_CYCLE_DAYS * 24 * 60 * 60 * 1000;

export const BIOMETRIC_VERIFICATION_REWARD_COINS = 1500;
export const BIOMETRIC_VERIFICATION_CYCLE_DAYS = 30;
export const BIOMETRIC_VERIFICATION_CYCLE_MS =
  BIOMETRIC_VERIFICATION_CYCLE_DAYS * 24 * 60 * 60 * 1000;

export const VERIFICATION_REWARD_POLICY_VERSION = "2026-12-10-v1";

export const VERIFICATION_REWARD_POLICY = Object.freeze({
  version: VERIFICATION_REWARD_POLICY_VERSION,
  email: Object.freeze({
    rewardCoins: EMAIL_VERIFICATION_REWARD_COINS,
    renewalDays: EMAIL_VERIFICATION_CYCLE_DAYS,
    grantOnInitialVerification: true,
    grantOnEverySuccessfulRenewal: true,
  }),
  biometric: Object.freeze({
    rewardCoins: BIOMETRIC_VERIFICATION_REWARD_COINS,
    renewalDays: BIOMETRIC_VERIFICATION_CYCLE_DAYS,
    audioMaxDurationMs: 20_000,
    videoMinDurationMs: 3_000,
    videoMaxDurationMs: 5_000,
    grantOnSuperOwnerAcceptance: true,
    grantOnEverySuccessfulRenewal: true,
    badgeWhileActive: true,
    freeBenefitsWhileActive: true,
    requiresSuperOwnerReview: true,
  }),
});
