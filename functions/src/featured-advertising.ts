export const DEFAULT_FEATURED_AD_ROTATION_INTERVAL_MS = 1_000;

export type FeaturedAdCampaignCandidate = {
  campaignId: string;
  status: string;
  ownerApproved: boolean;
  ownerWithdrawn: boolean;
  paymentConfirmed: boolean;
  creativeApproved: boolean;
  startsAtMs: number;
  endsAtMs: number;
  featuredPlacement: "rotation" | "priority";
  /** Owner-assigned order within approved priority placements; lower comes first. */
  priorityOrder?: number;
};

export type FeaturedAdSelection = {
  mode: "priority" | "rotation" | "empty";
  campaignIds: string[];
  rotationIntervalMs: number;
  /** Caller controls whether the selected campaign is a rewarded viewing placement. */
  rewardEligible: false;
};

/** Shared geographic gate for showcase, session creation and reward settlement. */
export function featuredAdTargetsGeography(
  geographicTargets: unknown,
  audienceGeography: string,
): boolean {
  return Array.isArray(geographicTargets) &&
    typeof audienceGeography === "string" && audienceGeography.length > 0 &&
    (geographicTargets.includes(audienceGeography) ||
      geographicTargets.includes("all_arab_countries"));
}

function isEligible(
  campaign: FeaturedAdCampaignCandidate,
  nowMs: number,
): boolean {
  if (!campaign || typeof campaign !== "object") return false;
  return typeof campaign.campaignId === "string" &&
    campaign.campaignId.trim().length > 0 &&
    campaign.status === "published" &&
    campaign.ownerApproved === true &&
    campaign.ownerWithdrawn === false &&
    campaign.paymentConfirmed === true &&
    campaign.creativeApproved === true &&
    (campaign.featuredPlacement === "rotation" ||
      campaign.featuredPlacement === "priority") &&
    Number.isSafeInteger(campaign.startsAtMs) &&
    Number.isSafeInteger(campaign.endsAtMs) &&
    campaign.startsAtMs <= nowMs &&
    campaign.endsAtMs > nowMs;
}

/** Fisher-Yates shuffle with injectable RNG so the fallback can be tested deterministically. */
function randomized<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new Error("FEATURED_AD_RANDOM_SOURCE_INVALID");
    }
    const swapIndex = Math.floor(value * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

/**
 * Selects ordering for the independent featured showcase only. Preview selection
 * never creates or authorizes a rewarded session; the featured lifecycle owns that flow.
 */
export function selectFeaturedAdShowcase(args: {
  campaigns: FeaturedAdCampaignCandidate[];
  nowMs: number;
  rotationIntervalMs?: number;
  random?: () => number;
}): FeaturedAdSelection {
  if (!args || typeof args !== "object" || !Array.isArray(args.campaigns)) {
    throw new Error("FEATURED_AD_SELECTION_INPUT_INVALID");
  }
  const interval = args.rotationIntervalMs ?? DEFAULT_FEATURED_AD_ROTATION_INTERVAL_MS;
  if (!Number.isSafeInteger(args.nowMs) || args.nowMs < 0 ||
      !Number.isSafeInteger(interval) || interval < 1) {
    throw new Error("FEATURED_AD_SELECTION_INPUT_INVALID");
  }

  // Campaign identifiers must resolve to one unambiguous record. Exclude every
  // occurrence of a duplicated ID rather than selecting an arbitrary record.
  const campaignIdCounts = new Map<string, number>();
  for (const campaign of args.campaigns) {
    const campaignId = campaign && typeof campaign === "object"
      ? campaign.campaignId
      : undefined;
    if (typeof campaignId === "string" && campaignId.trim().length > 0) {
      campaignIdCounts.set(campaignId, (campaignIdCounts.get(campaignId) ?? 0) + 1);
    }
  }

  const eligible = args.campaigns.filter((campaign) =>
    isEligible(campaign, args.nowMs) &&
    campaignIdCounts.get(campaign.campaignId) === 1);

  const priority = eligible
    .filter((campaign) => campaign.featuredPlacement === "priority")
    .sort((left, right) => {
      const leftOrder = Number.isSafeInteger(left.priorityOrder) ? left.priorityOrder! : Number.MAX_SAFE_INTEGER;
      const rightOrder = Number.isSafeInteger(right.priorityOrder) ? right.priorityOrder! : Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder || left.campaignId.localeCompare(right.campaignId);
    });

  if (priority.length > 0) {
    return {
      mode: "priority",
      campaignIds: priority.map((campaign) => campaign.campaignId),
      rotationIntervalMs: interval,
      rewardEligible: false,
    };
  }

  if (eligible.length === 0) {
    return {
      mode: "empty",
      campaignIds: [],
      rotationIntervalMs: interval,
      rewardEligible: false,
    };
  }

  return {
    mode: "rotation",
    campaignIds: randomized(
      eligible.map((campaign) => campaign.campaignId),
      args.random ?? Math.random,
    ),
    rotationIntervalMs: interval,
    rewardEligible: false,
  };
}
