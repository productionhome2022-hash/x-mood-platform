import { createHash } from "node:crypto";

export const ATTENDANCE_REWARD_TYPES = ["hourly", "daily", "weekly"] as const;
export type AttendanceRewardType = typeof ATTENDANCE_REWARD_TYPES[number];

export interface AttendanceRewardRule {
  enabled: boolean;
  amountCoins: number;
}

export type AttendanceRewardPolicy = Record<AttendanceRewardType, AttendanceRewardRule>;

export type TimedAdType = "standard" | "featured";
export type TimedAdGeographicTarget =
  | "all_arab_countries" | "syria" | "lebanon_palestine" | "iraq_jordan"
  | "gcc" | "egypt" | "tunisia_libya_sudan" | "algeria_morocco"
  | "europe_turkey" | "asia_middle_east";

export interface TimedAdCampaignInput {
  title: string;
  sponsorLabel: string;
  body: string;
  placement: "reward_center" | "home";
  adType?: TimedAdType;
  geographicTargets: TimedAdGeographicTarget[];
  featuredPlacement: "rotation" | "priority";
  priorityOrder: number;
  maxDailyClaimsPerMember?: number;
  durationSeconds: number;
  rewardCoins: number;
  startsAtMs: number;
  endsAtMs: number;
  maxClaimsPerMember: number;
  rewardBudgetCoins: number;
}

const MAX_REWARD_COINS = 100_000;
const MAX_AD_DURATION_SECONDS = 15 * 60;
const MAX_AD_BUDGET_COINS = 100_000_000;
const AD_HEARTBEAT_MAX_GAP_MS = 15_000;

// Owner-approved experimental ceiling for standard campaigns; no global daily quota is implied.
export const TIMED_AD_MAX_CLAIMS_PER_CAMPAIGN_MEMBER = 3;

export function validateAttendanceRewardPolicy(value: unknown): AttendanceRewardPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ATTENDANCE_POLICY_INVALID");
  }
  const input = value as Record<string, unknown>;
  const result = {} as AttendanceRewardPolicy;
  for (const type of ATTENDANCE_REWARD_TYPES) {
    const rule = input[type];
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
      throw new Error("ATTENDANCE_RULE_INVALID");
    }
    const candidate = rule as Record<string, unknown>;
    if (typeof candidate.enabled !== "boolean" ||
        typeof candidate.amountCoins !== "number" ||
        !Number.isSafeInteger(candidate.amountCoins) ||
        candidate.amountCoins < 0 || candidate.amountCoins > MAX_REWARD_COINS ||
        (candidate.enabled && candidate.amountCoins < 1)) {
      throw new Error("ATTENDANCE_RULE_INVALID");
    }
    result[type] = { enabled: candidate.enabled, amountCoins: candidate.amountCoins };
  }
  return result;
}

export function defaultAttendanceRewardPolicy(): AttendanceRewardPolicy {
  return {
    hourly: { enabled: false, amountCoins: 0 },
    daily: { enabled: false, amountCoins: 0 },
    weekly: { enabled: false, amountCoins: 0 },
  };
}


/**
 * Server-timed authenticated foreground presence. Intermittent intervals are
 * accumulated, but an unverified gap earns no time.
 */
export const MEMBER_PRESENCE_REQUIRED_MS = 3 * 60 * 60 * 1000;
export const MEMBER_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS = 45_000;
export const MEMBER_PRESENCE_MAX_HEARTBEAT_GAP_MS = 90_000;
export const UTC_DAY_MS = 24 * 60 * 60 * 1000;

export interface VerifiedPresenceSlice { dayKey: string; durationMs: number; }
export interface AttendancePresenceDay { dayKey: string; presenceMs: number; }
export interface WeeklyAttendanceCycle { startDayKey: string; endDayKey: string; }

export function utcDayKey(nowMs: number): string {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isFinite(new Date(nowMs).getTime())) {
    throw new Error("PRESENCE_TIME_INVALID");
  }
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Split one short, successful server-heartbeat interval across UTC day boundaries. */
export function splitVerifiedPresenceInterval(
  previousHeartbeatAtMs: number | null,
  nowMs: number,
): VerifiedPresenceSlice[] {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isFinite(new Date(nowMs).getTime())) {
    throw new Error("PRESENCE_TIME_INVALID");
  }
  if (previousHeartbeatAtMs === null ||
      !Number.isSafeInteger(previousHeartbeatAtMs) ||
      previousHeartbeatAtMs < 0 ||
      !Number.isFinite(new Date(previousHeartbeatAtMs).getTime()) ||
      nowMs <= previousHeartbeatAtMs ||
      nowMs - previousHeartbeatAtMs > MEMBER_PRESENCE_MAX_HEARTBEAT_GAP_MS) return [];

  const slices: VerifiedPresenceSlice[] = [];
  let cursor = previousHeartbeatAtMs;
  while (cursor < nowMs) {
    const date = new Date(cursor);
    const nextUtcDayStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
    const end = Math.min(nowMs, nextUtcDayStart);
    if (end > cursor) slices.push({ dayKey: utcDayKey(cursor), durationMs: end - cursor });
    cursor = end;
  }
  return slices;
}

export function findWeeklyAttendanceCycle(
  records: AttendancePresenceDay[],
  lastClaimedDayKey: string | null,
  todayDayKey: string,
): WeeklyAttendanceCycle | null {
  const qualified = records
    .filter((record) =>
      /^\d{4}-\d{2}-\d{2}$/.test(record.dayKey) &&
      record.dayKey <= todayDayKey &&
      (!lastClaimedDayKey || record.dayKey > lastClaimedDayKey) &&
      Number.isSafeInteger(record.presenceMs) &&
      record.presenceMs >= MEMBER_PRESENCE_REQUIRED_MS)
    .sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  let startDayKey: string | null = null;
  let previousDayMs: number | null = null;
  let consecutiveDays = 0;
  for (const record of qualified) {
    const dayMs = Date.parse(record.dayKey + "T00:00:00.000Z");
    if (!Number.isFinite(dayMs)) continue;
    if (previousDayMs === null || dayMs - previousDayMs !== UTC_DAY_MS) {
      startDayKey = record.dayKey;
      consecutiveDays = 1;
    } else consecutiveDays += 1;
    if (consecutiveDays >= 7 && startDayKey) {
      return { startDayKey, endDayKey: record.dayKey };
    }
    previousDayMs = dayMs;
  }
  return null;
}

export function weeklyAttendanceStreakDays(
  records: AttendancePresenceDay[],
  lastClaimedDayKey: string | null,
  todayDayKey: string,
): number {
  const qualified = records
    .filter((record) =>
      /^\d{4}-\d{2}-\d{2}$/.test(record.dayKey) &&
      record.dayKey <= todayDayKey &&
      (!lastClaimedDayKey || record.dayKey > lastClaimedDayKey) &&
      Number.isSafeInteger(record.presenceMs) &&
      record.presenceMs >= MEMBER_PRESENCE_REQUIRED_MS)
    .sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  let consecutiveDays = 0;
  let previousDayMs: number | null = null;
  for (const record of qualified) {
    const dayMs = Date.parse(record.dayKey + "T00:00:00.000Z");
    if (!Number.isFinite(dayMs)) continue;
    consecutiveDays = previousDayMs !== null && dayMs - previousDayMs === UTC_DAY_MS
      ? consecutiveDays + 1 : 1;
    previousDayMs = dayMs;
  }
  return consecutiveDays;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** UTC-only periods prevent device timezone and DST changes from multiplying claims. */
export function utcRewardPeriod(type: AttendanceRewardType, nowMs: number): string {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error("REWARD_TIME_INVALID");
  const date = new Date(nowMs);
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  if (type === "hourly") return `${year}${month}${day}T${pad(date.getUTCHours())}`;
  if (type === "daily") return `${year}${month}${day}`;

  // ISO-8601 week number and week-year, calculated in UTC.
  const isoDay = date.getUTCDay() || 7;
  const thursday = new Date(Date.UTC(year, date.getUTCMonth(), date.getUTCDate() + 4 - isoDay));
  const weekYear = thursday.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(weekYear, 0, 4));
  const firstIsoDay = firstThursday.getUTCDay() || 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 4 - firstIsoDay);
  const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / 604800000);
  return `${weekYear}-W${pad(week)}`;
}

export function validateTimedAdCampaignInput(value: unknown): TimedAdCampaignInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("AD_CAMPAIGN_INVALID");
  }
  const input = value as Record<string, unknown>;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const sponsorLabel = typeof input.sponsorLabel === "string" ? input.sponsorLabel.trim() : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  const placement = input.placement;
  const adTypeWasProvided = input.adType !== undefined;
  const adType = input.adType ?? "standard";
  const geographicTargetsInput = input.geographicTargets ?? [];
  const allowedTargets: TimedAdGeographicTarget[] = [
    "all_arab_countries", "syria", "lebanon_palestine", "iraq_jordan",
    "gcc", "egypt", "tunisia_libya_sudan", "algeria_morocco",
    "europe_turkey", "asia_middle_east",
  ];
  const geographicTargets = Array.isArray(geographicTargetsInput)
    ? [...new Set(geographicTargetsInput)]
    : [];
  const featuredPlacement = input.featuredPlacement ?? "rotation";
  const priorityOrder = input.priorityOrder ?? 0;
  const maxDailyClaimsPerMember = input.maxDailyClaimsPerMember;
  const durationSeconds = input.durationSeconds;
  const rewardCoins = input.rewardCoins;
  const startsAtMs = input.startsAtMs;
  const endsAtMs = input.endsAtMs;
  const maxClaimsPerMember = input.maxClaimsPerMember ??
    (adType === "featured" ? Number.MAX_SAFE_INTEGER : undefined);
  const rewardBudgetCoins = input.rewardBudgetCoins;

  if (title.length < 3 || title.length > 80 ||
      sponsorLabel.length < 2 || sponsorLabel.length > 60 ||
      body.length < 10 || body.length > 1200 ||
      (placement !== "reward_center" && placement !== "home") ||
      (adType !== "standard" && adType !== "featured") ||
      !Array.isArray(geographicTargetsInput) ||
      geographicTargets.some((target) => !allowedTargets.includes(target as TimedAdGeographicTarget)) ||
      (adTypeWasProvided && adType === "standard" && geographicTargets.length === 0) ||
      (adType === "featured" && geographicTargets.length !== 0) ||
      (adType === "featured" && placement !== "home") ||
      (adType === "standard" && placement !== "reward_center") ||
      (featuredPlacement !== "rotation" && featuredPlacement !== "priority") ||
      typeof priorityOrder !== "number" || !Number.isSafeInteger(priorityOrder) || priorityOrder < 0 ||
      (adType === "featured" &&
        (typeof maxDailyClaimsPerMember !== "number" || !Number.isSafeInteger(maxDailyClaimsPerMember) ||
         maxDailyClaimsPerMember < 1 || maxDailyClaimsPerMember > 10)) ||
      (maxDailyClaimsPerMember !== undefined &&
        (typeof maxDailyClaimsPerMember !== "number" || !Number.isSafeInteger(maxDailyClaimsPerMember) ||
         maxDailyClaimsPerMember < 1 || maxDailyClaimsPerMember > 10)) ||
      typeof durationSeconds !== "number" || !Number.isSafeInteger(durationSeconds) ||
      durationSeconds < 15 || durationSeconds > MAX_AD_DURATION_SECONDS ||
      typeof rewardCoins !== "number" || !Number.isSafeInteger(rewardCoins) ||
      rewardCoins < 0 || rewardCoins > MAX_REWARD_COINS ||
      typeof startsAtMs !== "number" || !Number.isSafeInteger(startsAtMs) || startsAtMs < 0 ||
      typeof endsAtMs !== "number" || !Number.isSafeInteger(endsAtMs) || endsAtMs <= startsAtMs ||
      typeof maxClaimsPerMember !== "number" || !Number.isSafeInteger(maxClaimsPerMember) ||
      maxClaimsPerMember < 1 ||
      (adType === "standard" && maxClaimsPerMember > TIMED_AD_MAX_CLAIMS_PER_CAMPAIGN_MEMBER) ||
      typeof rewardBudgetCoins !== "number" || !Number.isSafeInteger(rewardBudgetCoins) ||
      rewardBudgetCoins < rewardCoins || rewardBudgetCoins > MAX_AD_BUDGET_COINS) {
    throw new Error("AD_CAMPAIGN_INVALID");
  }
  return {
    title, sponsorLabel, body,
    placement, ...(adTypeWasProvided ? { adType: adType as TimedAdType } : {}),
    geographicTargets: geographicTargets as TimedAdGeographicTarget[],
    featuredPlacement, priorityOrder,
    ...(maxDailyClaimsPerMember === undefined ? {} : { maxDailyClaimsPerMember: maxDailyClaimsPerMember as number }),
    durationSeconds,
    rewardCoins,
    startsAtMs,
    endsAtMs,
    maxClaimsPerMember,
    rewardBudgetCoins,
  };
}

/** Only short, sequential foreground intervals may add eligible viewing time. */
export function eligibleHeartbeatDelta(
  previousHeartbeatAtMs: number | null,
  nowMs: number,
  sequence: number,
  expectedSequence: number,
  foreground: boolean,
  visible: boolean,
): { deltaMs: number; nextHeartbeatAtMs: number | null; nextSequence: number; paused: boolean } {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 ||
      !Number.isSafeInteger(sequence) || sequence < 1 ||
      sequence !== expectedSequence) {
    throw new Error("AD_HEARTBEAT_SEQUENCE_INVALID");
  }
  if (!foreground || !visible) {
    return { deltaMs: 0, nextHeartbeatAtMs: null, nextSequence: sequence + 1, paused: true };
  }
  if (previousHeartbeatAtMs === null) {
    return { deltaMs: 0, nextHeartbeatAtMs: nowMs, nextSequence: sequence + 1, paused: false };
  }
  const elapsed = nowMs - previousHeartbeatAtMs;
  if (elapsed <= 0) throw new Error("AD_HEARTBEAT_TIME_INVALID");
  if (elapsed > AD_HEARTBEAT_MAX_GAP_MS) {
    // A missed/late heartbeat earns no time; a fresh foreground interval must begin.
    return { deltaMs: 0, nextHeartbeatAtMs: nowMs, nextSequence: sequence + 1, paused: true };
  }
  return { deltaMs: elapsed, nextHeartbeatAtMs: nowMs, nextSequence: sequence + 1, paused: false };
}
/**
 * Collision-resistant per-member/per-campaign counter identity.
 * The former concatenated UID/campaign key was ambiguous when both contained underscores.
 */
export function timedAdMemberCounterId(uid: string, campaignId: string): string {
  if (typeof uid !== "string" || uid.length < 1 || uid.length > 128 ||
      typeof campaignId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(campaignId)) {
    throw new Error("TIMED_AD_COUNTER_ID_INVALID");
  }
  return createHash("sha256")
    .update("X-MOOD PLATFORM-timed-ad-member-counter-v1:" + uid + ":" + campaignId)
    .digest("hex");
}

/** Client heartbeat data is accepted as reward evidence only in an explicitly enabled test emulator. */
export function canUseTimedAdRewardEvidence(
  firestoreEmulatorConfigured: boolean,
  explicitEmulatorProviderEnabled: boolean,
): boolean {
  return firestoreEmulatorConfigured === true && explicitEmulatorProviderEnabled === true;
}
