const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FEATURED_AD_REWARD_DEFAULTS,
  defaultFeaturedAdRewardPolicy,
  validateFeaturedAdRewardPolicy,
  decideFeaturedAdReward,
  featuredAdCampaignRewardPolicy,
  featuredAdRewardBudgetAvailable,
  featuredAdCampaignMemberCounterId,
  createFeaturedAdRewardSnapshot,
  readFeaturedAdRewardSnapshot,
  featuredAdRewardSnapshotHash,
} = require("../lib/featured-ad-rewards");

const defaults = defaultFeaturedAdRewardPolicy();
// Values below are isolated test fixtures, not production defaults or owner policy.
const policy = validateFeaturedAdRewardPolicy({
  ...defaults,
  enabled: true,
  rewardCoinsPerView: 2,
  maxRewardedViewsPerUtcDay: 10,
  maxRewardCoinsPerUtcDay: 20,
  maxRewardsPerCampaignRolling24h: 3,
});
const base = {
  nowMs: 1_800_000_000_000,
  campaignEligible: true,
  rewardBudgetAvailable: true,
  foregroundAndVisibilityValidated: true,
  creativeType: "video",
  videoCompletionPercent: 95,
  continuousVisibleMs: 0,
  rewardedViewsToday: 0,
  rewardCoinsToday: 0,
  sameCampaignRewardedViewsToday: 0,
  sameCampaignRewardsInWindow: 0,
};

test("featured-ad rewards remain disabled and zero until the owner configures policy", () => {
  assert.deepEqual(defaults, FEATURED_AD_REWARD_DEFAULTS);
  assert.equal(defaults.enabled, false);
  assert.equal(defaults.rewardCoinsPerView, 0);
  assert.equal(defaults.maxRewardedViewsPerUtcDay, 0);
  assert.equal(defaults.maxRewardCoinsPerUtcDay, 0);
  assert.equal(defaults.maxRewardsPerCampaignRolling24h, 0);
  assert.deepEqual(validateFeaturedAdRewardPolicy(defaults), defaults);
});

test("validates and rejects unsafe owner reward policies", () => {
  assert.equal(validateFeaturedAdRewardPolicy(policy).rewardCoinsPerView, 2);
  assert.throws(() => validateFeaturedAdRewardPolicy({ ...policy, maxRewardCoinsPerUtcDay: 1 }));
  assert.throws(() => validateFeaturedAdRewardPolicy({ ...policy, videoCompletionPercent: 101 }));
  assert.throws(() => validateFeaturedAdRewardPolicy({ ...policy, maxRewardsPerCampaignRolling24h: 0 }));
});

test("rewards a qualifying visible video only under an enabled owner policy", () => {
  assert.deepEqual(decideFeaturedAdReward(policy, base), {
    eligible: true, amountCoins: 2, reason: "qualified",
  });
});

test("does not reward when policy is disabled", () => {
  assert.equal(decideFeaturedAdReward({ ...policy, enabled: false }, base).reason, "policy_disabled");
  assert.equal(decideFeaturedAdReward(defaults, base).reason, "policy_disabled");
});

test("does not reward withdrawn or otherwise ineligible campaigns", () => {
  assert.equal(decideFeaturedAdReward(policy, { ...base, campaignEligible: false }).reason, "campaign_ineligible");
});

test("does not reward when campaign reward budget is unavailable", () => {
  assert.equal(decideFeaturedAdReward(policy, { ...base, rewardBudgetAvailable: false }).reason, "budget_unavailable");
});

test("does not reward without server-validated foreground and visibility evidence", () => {
  assert.equal(decideFeaturedAdReward(policy, { ...base, foregroundAndVisibilityValidated: false }).reason, "foreground_evidence_missing");
});

test("enforces the video completion threshold", () => {
  assert.equal(decideFeaturedAdReward(policy, { ...base, videoCompletionPercent: 89.99 }).reason, "completion_not_met");
  assert.equal(decideFeaturedAdReward(policy, { ...base, videoCompletionPercent: 90 }).eligible, true);
});

test("enforces continuous visible time for static images", () => {
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, creativeType: "image", videoCompletionPercent: 0, continuousVisibleMs: 9_999,
  }).reason, "completion_not_met");
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, creativeType: "image", videoCompletionPercent: 0, continuousVisibleMs: 10_000,
  }).eligible, true);
});

test("enforces owner-configured daily rewarded-view and coin caps", () => {
  assert.equal(decideFeaturedAdReward(policy, { ...base, rewardedViewsToday: 10 }).reason, "daily_view_cap");
  assert.equal(decideFeaturedAdReward(policy, { ...base, rewardCoinsToday: 19 }).reason, "daily_coin_cap");
});

test("enforces the fixed ten-view per-campaign UTC-day ceiling", () => {
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, sameCampaignRewardedViewsToday: 9,
  }).eligible, true);
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, sameCampaignRewardedViewsToday: 10,
  }).reason, "campaign_daily_view_cap");
});

test("enforces the owner-configured per-campaign rolling window cap", () => {
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, sameCampaignRewardsInWindow: 2,
  }).eligible, true);
  assert.equal(decideFeaturedAdReward(policy, {
    ...base, sameCampaignRewardsInWindow: 3,
  }).reason, "campaign_rolling_cap");
});

test("rejects invalid server evidence rather than granting a reward", () => {
  assert.throws(() => decideFeaturedAdReward(policy, { ...base, rewardedViewsToday: -1 }));
});

test("requires strict boolean server proof fields and rejects missing or coerced values", () => {
  for (const field of [
    "campaignEligible",
    "rewardBudgetAvailable",
    "foregroundAndVisibilityValidated",
  ]) {
    for (const value of [undefined, null, 0, 1, "true", "false"]) {
      const evidence = { ...base, [field]: value };
      assert.throws(
        () => decideFeaturedAdReward(policy, evidence),
        /FEATURED_AD_REWARD_EVIDENCE_INVALID/,
        field + " must be a boolean; rejected value: " + String(value),
      );
    }
  }
  assert.throws(
    () => decideFeaturedAdReward(policy, null),
    /FEATURED_AD_REWARD_EVIDENCE_INVALID/,
  );
});

test("campaign reward cannot exceed the owner ceiling and must fit its remaining budget", () => {
  assert.equal(featuredAdCampaignRewardPolicy(policy, 2).rewardCoinsPerView, 2);
  assert.equal(featuredAdCampaignRewardPolicy(policy, 1).rewardCoinsPerView, 1);
  assert.equal(featuredAdCampaignRewardPolicy(policy, 3).rewardCoinsPerView, 0);
  assert.equal(featuredAdCampaignRewardPolicy(policy, "2").rewardCoinsPerView, 0);
  assert.equal(featuredAdRewardBudgetAvailable(100, 98, 2), true);
  assert.equal(featuredAdRewardBudgetAvailable(100, 99, 2), false);
  assert.equal(featuredAdRewardBudgetAvailable(100, 101, 1), false);
  assert.equal(featuredAdRewardBudgetAvailable(100, 0, 0), false);
});


test("rejects video completion evidence outside the valid 0–100 percent range", () => {
  for (const value of [-0.01, 100.01, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(
      decideFeaturedAdReward(policy, { ...base, videoCompletionPercent: value }).reason,
      "completion_not_met",
      "out-of-range or non-finite server completion evidence must never qualify",
    );
  }
});


test("featured-ad campaign/member counter IDs cannot collide across ambiguous legacy concatenations", () => {
  const first = featuredAdCampaignMemberCounterId("member_a_b", "campaign_c_123456");
  const second = featuredAdCampaignMemberCounterId("member_a", "b_campaign_c_123456");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.match(second, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
  assert.equal(first, featuredAdCampaignMemberCounterId("member_a_b", "campaign_c_123456"));
});

test("constitution 10.7.1: neither owner nor disabled-policy preconfiguration can lower proof floors", () => {
  for (const enabled of [true, false]) {
    for (const n of [1, 89]) assert.throws(() => validateFeaturedAdRewardPolicy({ ...policy, enabled, videoCompletionPercent: n }));
    for (const n of [1000, 9999]) assert.throws(() => validateFeaturedAdRewardPolicy({ ...policy, enabled, imageContinuousVisibleMs: n }));
  }
  assert.equal(validateFeaturedAdRewardPolicy({ ...policy, videoCompletionPercent: 90, imageContinuousVisibleMs: 10000 }).enabled, true);
  assert.equal(validateFeaturedAdRewardPolicy({ ...policy, videoCompletionPercent: 100, imageContinuousVisibleMs: 11000 }).enabled, true);
});

test("invalid campaign reward settings create a valid disabled policy and deterministic zero decision", () => {
  for (const value of [undefined, null, 0, -1, 3, "2", Number.NaN]) {
    const effective = featuredAdCampaignRewardPolicy(policy, value);
    assert.deepEqual(validateFeaturedAdRewardPolicy(effective), effective);
    assert.equal(effective.enabled, false);
    assert.deepEqual(decideFeaturedAdReward(effective, base), { eligible:false, amountCoins:0, reason:"policy_disabled" });
  }
});

test("corrupt settlement fields cannot reduce authoritative counters or coerce playback evidence", () => {
  for (const field of ["rewardedViewsToday", "rewardCoinsToday"]) {
    for (const value of ["0", null, Number.NaN, -1, 0.1]) {
      assert.throws(() => decideFeaturedAdReward(policy, { ...base, [field]: value }), /FEATURED_AD_REWARD_EVIDENCE_INVALID/);
    }
  }
  assert.equal(decideFeaturedAdReward(policy, { ...base, videoCompletionPercent: "95" }).reason, "completion_not_met");
  assert.equal(decideFeaturedAdReward(policy, { ...base, creativeType: "image", continuousVisibleMs: "10000" }).reason, "completion_not_met");
});

test("snapshot freezes exact server policy, creative, budget, identity and time; rejects legacy or mismatched data", () => {
  const snapshot = createFeaturedAdRewardSnapshot({
    schema: 1, policyVersion: 4, campaignId: "campaign-1", campaignVersion: 2,
    uid: "synthetic-member", sessionId: "00000000-0000-4000-8000-000000000001",
    serverNonce: "a".repeat(43), creativeType: "image", mediaId: "media-1",
    creativeGeneration: "123", creativeSha256: "a".repeat(64), budgetCoins: 20,
    startsAtMs: base.nowMs - 1000, expiresAtMs: base.nowMs + 10000,
    policy: { ...policy },
  });
  const sessionId = snapshot.sessionId;
  const session = {
    uid: snapshot.uid, campaignId: snapshot.campaignId, campaignVersion: snapshot.campaignVersion,
    creativeType: snapshot.creativeType, serverNonce: snapshot.serverNonce,
    startedAtMs: snapshot.startsAtMs, expiresAtMs: snapshot.expiresAtMs,
    rewardPolicySnapshot: snapshot, rewardPolicySnapshotHash: featuredAdRewardSnapshotHash(snapshot),
  };
  assert.deepEqual(readFeaturedAdRewardSnapshot(session, sessionId), snapshot);
  const updatedGlobalPolicy = { ...policy, rewardCoinsPerView: 1, videoCompletionPercent: 100 };
  assert.equal(decideFeaturedAdReward(updatedGlobalPolicy, base).amountCoins, 0);
  assert.equal(decideFeaturedAdReward(readFeaturedAdRewardSnapshot(session, sessionId).policy, base).amountCoins, 2);
  assert.throws(() => readFeaturedAdRewardSnapshot({}, sessionId), /SNAPSHOT/);
  for (const [field, value] of [["uid","other"],["campaignId","other-campaign"],
    ["campaignVersion",3],["serverNonce","b".repeat(43)],["creativeType","video"],
    ["startedAtMs",snapshot.startsAtMs + 1],["expiresAtMs",snapshot.expiresAtMs + 1]]) {
    assert.throws(() => readFeaturedAdRewardSnapshot({ ...session, [field]:value }, sessionId), /SNAPSHOT/);
  }
  for (const patch of [{ policyVersion: 5 }, { budgetCoins: 21 }, { creativeGeneration: "124" },
    { creativeSha256: "b".repeat(64) }, { policy: {...snapshot.policy,rewardCoinsPerView:1} }]) {
    assert.throws(() => readFeaturedAdRewardSnapshot({ ...session, rewardPolicySnapshot: {...snapshot,...patch} }, sessionId), /SNAPSHOT/);
  }
  assert.throws(() => createFeaturedAdRewardSnapshot({...snapshot, policyVersion:0}), /SNAPSHOT/);
  assert.throws(() => createFeaturedAdRewardSnapshot({...snapshot, creativeSha256:"bad"}), /SNAPSHOT/);
  assert.throws(() => createFeaturedAdRewardSnapshot({...snapshot, creativeType:"text", mediaId:null,creativeGeneration:null,creativeSha256:null}), /SNAPSHOT/);
});
