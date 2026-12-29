import { createHash } from "node:crypto";

export const FEATURED_AD_REWARD_DEFAULTS = {
  // No reward amount or quota is assumed until the owner explicitly configures it.
  enabled: false,
  rewardCoinsPerView: 0,
  maxRewardedViewsPerUtcDay: 0,
  maxRewardCoinsPerUtcDay: 0,
  maxRewardsPerCampaignRolling24h: 0,
  sameCampaignWindowMs: 24 * 60 * 60 * 1000,
  videoCompletionPercent: 90,
  imageContinuousVisibleMs: 10_000,
} as const;

export interface FeaturedAdRewardPolicy {
  enabled: boolean;
  rewardCoinsPerView: number;
  maxRewardedViewsPerUtcDay: number;
  maxRewardCoinsPerUtcDay: number;
  maxRewardsPerCampaignRolling24h: number;
  sameCampaignWindowMs: number;
  videoCompletionPercent: number;
  imageContinuousVisibleMs: number;
}

export type FeaturedAdRewardDecision =
  | { eligible: true; amountCoins: number; reason: "qualified" }
  | {
      eligible: false;
      amountCoins: 0;
      reason:
        | "policy_disabled"
        | "campaign_ineligible"
        | "budget_unavailable"
        | "foreground_evidence_missing"
        | "completion_not_met"
        | "daily_view_cap"
        | "daily_coin_cap"
        | "campaign_daily_view_cap"
        | "campaign_rolling_cap";
    };

function integerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function validateFeaturedAdRewardPolicy(value: unknown): FeaturedAdRewardPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("FEATURED_AD_REWARD_POLICY_INVALID");
  }
  const input = value as Record<string, unknown>;
  if (typeof input.enabled !== "boolean" ||
      !integerInRange(input.rewardCoinsPerView, 0, 100_000) ||
      !integerInRange(input.maxRewardedViewsPerUtcDay, 0, 10_000) ||
      !integerInRange(input.maxRewardCoinsPerUtcDay, 0, 1_000_000) ||
      !integerInRange(input.maxRewardsPerCampaignRolling24h, 0, 1000) ||
      !integerInRange(input.sameCampaignWindowMs, 1, 31 * 24 * 60 * 60 * 1000) ||
      !integerInRange(input.videoCompletionPercent, FEATURED_AD_REWARD_DEFAULTS.videoCompletionPercent, 100) ||
      !integerInRange(input.imageContinuousVisibleMs, FEATURED_AD_REWARD_DEFAULTS.imageContinuousVisibleMs, 60 * 60 * 1000) ||
      (input.enabled && (input.rewardCoinsPerView < 1 ||
        input.maxRewardedViewsPerUtcDay < 1 ||
        input.maxRewardCoinsPerUtcDay < input.rewardCoinsPerView ||
        input.maxRewardsPerCampaignRolling24h < 1))) {
    throw new Error("FEATURED_AD_REWARD_POLICY_INVALID");
  }
  return {
    enabled: input.enabled,
    rewardCoinsPerView: input.rewardCoinsPerView,
    maxRewardedViewsPerUtcDay: input.maxRewardedViewsPerUtcDay,
    maxRewardCoinsPerUtcDay: input.maxRewardCoinsPerUtcDay,
    maxRewardsPerCampaignRolling24h: input.maxRewardsPerCampaignRolling24h,
    sameCampaignWindowMs: input.sameCampaignWindowMs,
    videoCompletionPercent: input.videoCompletionPercent,
    imageContinuousVisibleMs: input.imageContinuousVisibleMs,
  };
}

export function defaultFeaturedAdRewardPolicy(): FeaturedAdRewardPolicy {
  return { ...FEATURED_AD_REWARD_DEFAULTS };
}

/** Collision-resistant campaign/member counter identity with an explicit namespace. */
export function featuredAdCampaignMemberCounterId(uid: string, campaignId: string): string {
  if (typeof uid !== "string" || uid.length < 1 || uid.length > 128 || uid.includes("/") ||
      typeof campaignId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(campaignId)) {
    throw new Error("FEATURED_AD_CAMPAIGN_MEMBER_ID_INVALID");
  }
  return createHash("sha256")
    .update("X-MOOD PLATFORM-featured-ad-member-counter-v1:" + JSON.stringify([uid, campaignId]))
    .digest("hex");
}

/** Resolve an immutable campaign reward under the owner's global per-view ceiling. */
export function featuredAdCampaignRewardPolicy(
  policyInput: unknown,
  campaignRewardCoins: unknown,
): FeaturedAdRewardPolicy {
  const policy = validateFeaturedAdRewardPolicy(policyInput);
  const configured = integerInRange(campaignRewardCoins, 1, 100_000) &&
    campaignRewardCoins <= policy.rewardCoinsPerView;
  return {
    ...policy,
    // Invalid/missing campaign reward must be a valid disabled policy so
    // settlement records a deterministic no-reward rather than throwing.
    enabled: policy.enabled && configured,
    rewardCoinsPerView: configured ? campaignRewardCoins : 0,
  };
}

export function featuredAdRewardBudgetAvailable(
  budgetCoins: unknown,
  spentCoins: unknown,
  rewardCoins: unknown,
): boolean {
  return integerInRange(budgetCoins, 0, Number.MAX_SAFE_INTEGER) &&
    integerInRange(spentCoins, 0, Number.MAX_SAFE_INTEGER) &&
    integerInRange(rewardCoins, 1, 100_000) &&
    spentCoins <= budgetCoins &&
    budgetCoins - spentCoins >= rewardCoins;
}

export interface FeaturedAdRewardEvidence {
  nowMs: number;
  campaignEligible: boolean;
  rewardBudgetAvailable: boolean;
  foregroundAndVisibilityValidated: boolean;
  creativeType: "video" | "image";
  videoCompletionPercent: number;
  continuousVisibleMs: number;
  rewardedViewsToday: number;
  rewardCoinsToday: number;
  sameCampaignRewardedViewsToday: number;
  sameCampaignRewardsInWindow: number;
}

export function decideFeaturedAdReward(
  policyInput: unknown,
  evidence: FeaturedAdRewardEvidence,
): FeaturedAdRewardDecision {
  const policy = validateFeaturedAdRewardPolicy(policyInput);
  if (!policy.enabled || policy.rewardCoinsPerView === 0) {
    return { eligible: false, amountCoins: 0, reason: "policy_disabled" };
  }
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence) ||
      typeof evidence.campaignEligible !== "boolean" ||
      typeof evidence.rewardBudgetAvailable !== "boolean" ||
      typeof evidence.foregroundAndVisibilityValidated !== "boolean" ||
      !Number.isSafeInteger(evidence.nowMs) || evidence.nowMs < 0 ||
      !Number.isSafeInteger(evidence.rewardedViewsToday) || evidence.rewardedViewsToday < 0 ||
      !Number.isSafeInteger(evidence.rewardCoinsToday) || evidence.rewardCoinsToday < 0 ||
      !Number.isSafeInteger(evidence.sameCampaignRewardedViewsToday) ||
      evidence.sameCampaignRewardedViewsToday < 0 ||
      !Number.isSafeInteger(evidence.sameCampaignRewardsInWindow) || evidence.sameCampaignRewardsInWindow < 0) {
    throw new Error("FEATURED_AD_REWARD_EVIDENCE_INVALID");
  }
  if (!evidence.campaignEligible) {
    return { eligible: false, amountCoins: 0, reason: "campaign_ineligible" };
  }
  if (!evidence.rewardBudgetAvailable) {
    return { eligible: false, amountCoins: 0, reason: "budget_unavailable" };
  }
  if (!evidence.foregroundAndVisibilityValidated) {
    return { eligible: false, amountCoins: 0, reason: "foreground_evidence_missing" };
  }
  if (evidence.creativeType === "video") {
    if (!Number.isFinite(evidence.videoCompletionPercent) ||
        evidence.videoCompletionPercent < 0 || evidence.videoCompletionPercent > 100 ||
        evidence.videoCompletionPercent < policy.videoCompletionPercent) {
      return { eligible: false, amountCoins: 0, reason: "completion_not_met" };
    }
  } else if (evidence.creativeType === "image") {
    if (!integerInRange(evidence.continuousVisibleMs, 0, Number.MAX_SAFE_INTEGER) ||
        evidence.continuousVisibleMs < policy.imageContinuousVisibleMs) {
      return { eligible: false, amountCoins: 0, reason: "completion_not_met" };
    }
  } else {
    throw new Error("FEATURED_AD_CREATIVE_TYPE_INVALID");
  }
  if (evidence.rewardedViewsToday >= policy.maxRewardedViewsPerUtcDay) {
    return { eligible: false, amountCoins: 0, reason: "daily_view_cap" };
  }
  if (evidence.rewardCoinsToday + policy.rewardCoinsPerView > policy.maxRewardCoinsPerUtcDay) {
    return { eligible: false, amountCoins: 0, reason: "daily_coin_cap" };
  }
  // The owner may configure a lower rolling-window cap, but cannot raise
  // the fixed product ceiling of ten rewarded views per member/campaign/UTC day.
  if (evidence.sameCampaignRewardedViewsToday >= 10) {
    return { eligible: false, amountCoins: 0, reason: "campaign_daily_view_cap" };
  }
  if (evidence.sameCampaignRewardsInWindow >= policy.maxRewardsPerCampaignRolling24h) {
    return { eligible: false, amountCoins: 0, reason: "campaign_rolling_cap" };
  }
  return { eligible: true, amountCoins: policy.rewardCoinsPerView, reason: "qualified" };
}

/** Server-only, versioned snapshot. The hash detects mismatch, not a signature;
 * Firestore access control and the signed provider nonce remain authoritative. */
export interface FeaturedAdRewardSnapshot {
  schema: 1;
  policyVersion: number;
  campaignId: string;
  campaignVersion: number;
  uid: string;
  sessionId: string;
  serverNonce: string;
  creativeType: "image" | "video" | "text";
  mediaId: string | null;
  creativeGeneration: string | null;
  creativeSha256: string | null;
  budgetCoins: number;
  startsAtMs: number;
  expiresAtMs: number;
  policy: FeaturedAdRewardPolicy;
}
export function createFeaturedAdRewardSnapshot(input: FeaturedAdRewardSnapshot): FeaturedAdRewardSnapshot {
  if (input.schema !== 1 || !integerInRange(input.policyVersion, 0, Number.MAX_SAFE_INTEGER) ||
      !integerInRange(input.campaignVersion, 1, Number.MAX_SAFE_INTEGER) ||
      !integerInRange(input.budgetCoins, 0, Number.MAX_SAFE_INTEGER) ||
      !integerInRange(input.startsAtMs, 1, Number.MAX_SAFE_INTEGER) ||
      !integerInRange(input.expiresAtMs, input.startsAtMs + 1, Number.MAX_SAFE_INTEGER) ||
      input.expiresAtMs - input.startsAtMs > 30 * 60 * 1000 ||
      typeof input.uid !== "string" || input.uid.length < 1 || input.uid.length > 128 ||
      typeof input.campaignId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(input.campaignId) ||
      typeof input.sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.sessionId) ||
      typeof input.serverNonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.serverNonce) ||
      !["image", "video", "text"].includes(input.creativeType)) {
    throw new Error("FEATURED_AD_SNAPSHOT_INVALID");
  }
  const policy = validateFeaturedAdRewardPolicy(input.policy);
  if ((policy.enabled && input.policyVersion < 1) ||
      (input.creativeType === "text"
        ? input.mediaId !== null || input.creativeGeneration !== null || input.creativeSha256 !== null || policy.enabled
        : typeof input.mediaId !== "string" || !input.mediaId || input.mediaId.includes("/") ||
          typeof input.creativeGeneration !== "string" || !/^[1-9][0-9]*$/.test(input.creativeGeneration) ||
          typeof input.creativeSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(input.creativeSha256))) {
    throw new Error("FEATURED_AD_SNAPSHOT_INVALID");
  }
  return {
    schema: 1, policyVersion: input.policyVersion, campaignId: input.campaignId,
    campaignVersion: input.campaignVersion, uid: input.uid, sessionId: input.sessionId,
    serverNonce: input.serverNonce, creativeType: input.creativeType, mediaId: input.mediaId,
    creativeGeneration: input.creativeGeneration, creativeSha256: input.creativeSha256,
    budgetCoins: input.budgetCoins, startsAtMs: input.startsAtMs, expiresAtMs: input.expiresAtMs,
    policy,
  };
}
export function featuredAdRewardSnapshotHash(snapshot: FeaturedAdRewardSnapshot): string {
  return createHash("sha256").update("X-MOOD PLATFORM-featured-ad-snapshot-v1:" +
    JSON.stringify(createFeaturedAdRewardSnapshot(snapshot))).digest("hex");
}
export function readFeaturedAdRewardSnapshot(session: Record<string, unknown>, sessionId: string): FeaturedAdRewardSnapshot {
  const raw = session.rewardPolicySnapshot;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("FEATURED_AD_SNAPSHOT_MISSING");
  const snapshot = createFeaturedAdRewardSnapshot(raw as FeaturedAdRewardSnapshot);
  if (featuredAdRewardSnapshotHash(snapshot) !== session.rewardPolicySnapshotHash ||
      snapshot.sessionId !== sessionId || snapshot.uid !== session.uid ||
      snapshot.campaignId !== session.campaignId || snapshot.campaignVersion !== session.campaignVersion ||
      snapshot.creativeType !== session.creativeType || snapshot.serverNonce !== session.serverNonce ||
      snapshot.startsAtMs !== session.startedAtMs || snapshot.expiresAtMs !== session.expiresAtMs) {
    throw new Error("FEATURED_AD_SNAPSHOT_BINDING_INVALID");
  }
  return snapshot;
}
