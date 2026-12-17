const test = require("node:test");
const assert = require("node:assert/strict");
const {
  canUseTimedAdRewardEvidence,
  defaultAttendanceRewardPolicy,
  validateAttendanceRewardPolicy,
  utcRewardPeriod,
  validateTimedAdCampaignInput,
  eligibleHeartbeatDelta,
  TIMED_AD_MAX_CLAIMS_PER_CAMPAIGN_MEMBER,
  MEMBER_PRESENCE_REQUIRED_MS,
  splitVerifiedPresenceInterval,
  findWeeklyAttendanceCycle,
  weeklyAttendanceStreakDays,
} = require("../lib/engagement-rewards");

test("attendance policy defaults closed and rejects malformed or unsafe reward amounts", () => {
  assert.deepEqual(defaultAttendanceRewardPolicy(), {
    hourly: { enabled: false, amountCoins: 0 },
    daily: { enabled: false, amountCoins: 0 },
    weekly: { enabled: false, amountCoins: 0 },
  });
  assert.deepEqual(validateAttendanceRewardPolicy({
    hourly: { enabled: true, amountCoins: 5 },
    daily: { enabled: false, amountCoins: 0 },
    weekly: { enabled: true, amountCoins: 25 },
  }).weekly, { enabled: true, amountCoins: 25 });
  assert.throws(() => validateAttendanceRewardPolicy({
    hourly: { enabled: true, amountCoins: 0 },
    daily: { enabled: false, amountCoins: 0 },
    weekly: { enabled: false, amountCoins: 0 },
  }), /ATTENDANCE_RULE_INVALID/);
  assert.throws(() => validateAttendanceRewardPolicy({
    hourly: { enabled: true, amountCoins: 1.5 },
    daily: { enabled: false, amountCoins: 0 },
    weekly: { enabled: false, amountCoins: 0 },
  }), /ATTENDANCE_RULE_INVALID/);
});

test("UTC hourly and daily reward periods are deterministic", () => {
  const instant = Date.UTC(2026, 0, 1, 0, 5);
  assert.equal(utcRewardPeriod("hourly", instant), "20260101T00");
  assert.equal(utcRewardPeriod("daily", instant), "20260101");
  // Device timezone is never an input; the same UTC instant has one stable key.
  assert.equal(utcRewardPeriod("daily", instant), "20260101");
});

test("timed-ad campaign validation bounds duration, rewards, dates and budget", () => {
  const valid = {
    title: "X-Mood-Platform launch campaign",
    sponsorLabel: "X-Mood-Platform Partner",
    body: "A test-only sponsored message for the reward center.",
    placement: "reward_center",
    durationSeconds: 30,
    rewardCoins: 10,
    startsAtMs: 1000,
    endsAtMs: 100000,
    maxClaimsPerMember: 1,
    rewardBudgetCoins: 1000,
  };
  assert.equal(validateTimedAdCampaignInput(valid).rewardCoins, 10);
  assert.equal(TIMED_AD_MAX_CLAIMS_PER_CAMPAIGN_MEMBER, 3);
  assert.equal(validateTimedAdCampaignInput({ ...valid, maxClaimsPerMember: 3 }).maxClaimsPerMember, 3);
  assert.throws(() => validateTimedAdCampaignInput({ ...valid, maxClaimsPerMember: 4 }), /AD_CAMPAIGN_INVALID/);
  const standard = validateTimedAdCampaignInput({
    ...valid, adType: "standard", geographicTargets: ["syria"],
  });
  assert.equal(standard.adType, "standard");
  assert.deepEqual(standard.geographicTargets, ["syria"]);
  const featured = validateTimedAdCampaignInput({
    ...valid, maxClaimsPerMember: undefined, placement: "home", adType: "featured", geographicTargets: [],
    maxDailyClaimsPerMember: 10, featuredPlacement: "priority", priorityOrder: 2,
  });
  assert.equal(featured.adType, "featured");
  assert.equal(featured.maxDailyClaimsPerMember, 10);
  assert.equal(featured.maxClaimsPerMember, Number.MAX_SAFE_INTEGER);
  assert.throws(() => validateTimedAdCampaignInput({
    ...valid, adType: "featured", geographicTargets: ["gcc"],
    placement: "home", maxDailyClaimsPerMember: 11,
  }));
  assert.throws(() => validateTimedAdCampaignInput({
    ...valid, adType: "standard", geographicTargets: [],
  }));
  assert.throws(() => validateTimedAdCampaignInput({ ...valid, durationSeconds: 5 }));
  assert.throws(() => validateTimedAdCampaignInput({ ...valid, rewardBudgetCoins: 9 }));
  assert.throws(() => validateTimedAdCampaignInput({ ...valid, endsAtMs: 1000 }));
});

test("timed-ad heartbeat credits only sequential, visible foreground intervals", () => {
  assert.deepEqual(eligibleHeartbeatDelta(null, 5000, 1, 1, true, true), {
    deltaMs: 0, nextHeartbeatAtMs: 5000, nextSequence: 2, paused: false,
  });
  assert.deepEqual(eligibleHeartbeatDelta(1000, 6000, 1, 1, true, true), {
    deltaMs: 5000, nextHeartbeatAtMs: 6000, nextSequence: 2, paused: false,
  });
  assert.equal(eligibleHeartbeatDelta(1000, 6000, 1, 1, false, true).deltaMs, 0);
  assert.equal(eligibleHeartbeatDelta(1000, 6000, 1, 1, true, false).nextHeartbeatAtMs, null);
  assert.equal(eligibleHeartbeatDelta(1000, 30000, 1, 1, true, true).deltaMs, 0);
  assert.throws(() => eligibleHeartbeatDelta(1000, 6000, 2, 1, true, true), /SEQUENCE/);
  assert.throws(() => eligibleHeartbeatDelta(6000, 6000, 1, 1, true, true), /TIME/);
});

const { timedAdMemberCounterId } = require("../lib/engagement-rewards");

test("timed-ad member counters are collision-resistant across underscore-separated identities", () => {
  const first = timedAdMemberCounterId("member_a", "campaign_123456");
  const second = timedAdMemberCounterId("member", "a_campaign_123456");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.match(second, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
  assert.equal(first, timedAdMemberCounterId("member_a", "campaign_123456"));
});

test("timed-ad counter identity rejects invalid member and campaign identifiers", () => {
  assert.throws(() => timedAdMemberCounterId("", "campaign_123456"), /TIMED_AD_COUNTER_ID_INVALID/);
  assert.throws(() => timedAdMemberCounterId("member", "short"), /TIMED_AD_COUNTER_ID_INVALID/);
  assert.throws(() => timedAdMemberCounterId("x".repeat(129), "campaign_123456"), /TIMED_AD_COUNTER_ID_INVALID/);
});


test("timed-ad counter ID remains stable across display-brand changes", () => {
  assert.equal(
    timedAdMemberCounterId("member_1", "campaign_2026"),
    "4d189a560ef63c6635296c672ef4366c2c42d224f3e1869c51bf0dc458f6ea2e",
  );
});

test("server presence accumulates intermittent intervals and splits at UTC midnight", () => {
  const start = Date.UTC(2026, 0, 1, 23, 59, 30);
  assert.deepEqual(splitVerifiedPresenceInterval(start, start + 60_000), [
    { dayKey: "2026-01-01", durationMs: 30_000 },
    { dayKey: "2026-01-02", durationMs: 30_000 },
  ]);
  assert.deepEqual(splitVerifiedPresenceInterval(start, start + 90_001), []);
  assert.deepEqual(splitVerifiedPresenceInterval(start, start + 90_000), [
    { dayKey: "2026-01-01", durationMs: 30_000 },
    { dayKey: "2026-01-02", durationMs: 60_000 },
  ]);
  assert.deepEqual(splitVerifiedPresenceInterval(start + 10_000, start), []);
  assert.equal(MEMBER_PRESENCE_REQUIRED_MS, 180 * 60 * 1000);
});

test("weekly attendance requires seven consecutive UTC days each meeting three hours", () => {
  const records = Array.from({ length: 7 }, (_, index) => ({
    dayKey: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
    presenceMs: MEMBER_PRESENCE_REQUIRED_MS,
  }));
  assert.deepEqual(findWeeklyAttendanceCycle(records, null, "2026-01-07"), {
    startDayKey: "2026-01-01", endDayKey: "2026-01-07",
  });
  assert.equal(weeklyAttendanceStreakDays(records, null, "2026-01-07"), 7);
  const shortDay = records.map((record, index) =>
    index === 5 ? { ...record, presenceMs: MEMBER_PRESENCE_REQUIRED_MS - 1 } : record);
  assert.equal(findWeeklyAttendanceCycle(shortDay, null, "2026-01-07"), null);
  assert.equal(weeklyAttendanceStreakDays(shortDay, null, "2026-01-07"), 1);
  assert.equal(findWeeklyAttendanceCycle(records, "2026-01-03", "2026-01-07"), null);
  assert.equal(findWeeklyAttendanceCycle([...records.slice(0, 3), ...records.slice(4)], null, "2026-01-07"), null);
});

test("weekly attendance cannot borrow unused minutes from another UTC day", () => {
  const records = Array.from({ length: 7 }, (_, index) => ({
    dayKey: new Date(Date.UTC(2026, 1, 1 + index)).toISOString().slice(0, 10),
    presenceMs: index === 0 ? 24 * 60 * 60 * 1000 : 179 * 60 * 1000,
  }));
  assert.equal(findWeeklyAttendanceCycle(records, null, "2026-02-07"), null);
});

test("timed-ad client heartbeat evidence is test-emulator-only", () => {
  assert.equal(canUseTimedAdRewardEvidence(false, false), false);
  assert.equal(canUseTimedAdRewardEvidence(false, true), false);
  assert.equal(canUseTimedAdRewardEvidence(true, false), false);
  assert.equal(canUseTimedAdRewardEvidence(true, true), true);
});
