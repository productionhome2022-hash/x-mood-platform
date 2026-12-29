export const CHAT_MEDIA_RETENTION_MS = 4 * 60 * 60 * 1000;
export const TEMPORARY_CHAT_RETENTION_MS = 4 * 60 * 60 * 1000;
export const NORMAL_CHAT_TEXT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const IMPORTANT_CHAT_TEXT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const CHAT_RETENTION_MODES = ["temporary", "normal", "important"] as const;
export type ChatRetentionMode = typeof CHAT_RETENTION_MODES[number];

export function isChatRetentionMode(value: unknown): value is ChatRetentionMode {
  return typeof value === "string" &&
    (CHAT_RETENTION_MODES as readonly string[]).includes(value);
}

/** The first successful sender-selected mode is immutable for the conversation. */
export function resolveChatRetentionMode(
  persistedMode: unknown,
  requestedMode?: unknown,
): ChatRetentionMode {
  if (persistedMode !== undefined && persistedMode !== null) {
    if (!isChatRetentionMode(persistedMode)) throw new Error("CHAT_RETENTION_MODE_CORRUPT");
    return persistedMode;
  }
  if (requestedMode === undefined || requestedMode === null) return "normal";
  if (!isChatRetentionMode(requestedMode)) throw new Error("CHAT_RETENTION_MODE_INVALID");
  return requestedMode;
}

export function chatTextRetentionMs(mode: ChatRetentionMode): number | null {
  if (mode === "temporary") return null;
  return mode === "important"
    ? IMPORTANT_CHAT_TEXT_RETENTION_MS
    : NORMAL_CHAT_TEXT_RETENTION_MS;
}

export function chatTextExpiryAtMs(createdAtMs: number, mode: ChatRetentionMode): number | null {
  const lifetimeMs = chatTextRetentionMs(mode);
  if (lifetimeMs === null) return null;
  if (!Number.isSafeInteger(createdAtMs) || createdAtMs < 0) {
    throw new Error("INVALID_RETENTION_CLOCK");
  }
  return createdAtMs + lifetimeMs;
}

/** Temporary expiry is anchored to the first successful message, never last activity. */
export function temporaryChatExpiryAtMs(firstMessageAtMs: number): number {
  if (!Number.isSafeInteger(firstMessageAtMs) || firstMessageAtMs < 0) {
    throw new Error("INVALID_RETENTION_CLOCK");
  }
  return firstMessageAtMs + TEMPORARY_CHAT_RETENTION_MS;
}

export function isTemporaryChatDeletionDue(
  mode: unknown,
  firstMessageAtMs: number,
  nowMs: number,
): boolean {
  if (mode !== "temporary") return false;
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error("INVALID_RETENTION_CLOCK");
  return temporaryChatExpiryAtMs(firstMessageAtMs) <= nowMs;
}

export function isChatTextDeletionDue(
  createdAtMs: number,
  mode: ChatRetentionMode,
  nowMs: number,
): boolean {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error("INVALID_RETENTION_CLOCK");
  const expiry = chatTextExpiryAtMs(createdAtMs, mode);
  return expiry !== null && expiry <= nowMs;
}

/** Exact server-clock expiry for a linked chat/room media instance.
 * Upload creation, client times, and persisted later expiry are never authority.
 * A malformed/missing authoritative clock denies access and requires repair.
 */
export function chatMediaExpiryAtMs(input: {
  scope: "direct" | "room";
  mediaSentAtMs: unknown;
  retentionMode?: unknown;
  temporaryFirstMessageAtMs?: unknown;
}): number | null {
  const valid = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - CHAT_MEDIA_RETENTION_MS;
  if (!valid(input.mediaSentAtMs)) return null;
  if (input.scope !== "direct" && input.scope !== "room") return null;
  const mediaDeadline = input.mediaSentAtMs + CHAT_MEDIA_RETENTION_MS;
  if (input.scope === "room") return mediaDeadline;
  if (input.retentionMode !== undefined && input.retentionMode !== null && !isChatRetentionMode(input.retentionMode)) return null;
  if (input.retentionMode !== "temporary") return mediaDeadline;
  if (!valid(input.temporaryFirstMessageAtMs) || input.temporaryFirstMessageAtMs > input.mediaSentAtMs) return null;
  return Math.min(mediaDeadline, temporaryChatExpiryAtMs(input.temporaryFirstMessageAtMs));
}

/** An earlier stored access cap may never be reopened; a later cap cannot extend the canonical clock. */
export function chatMediaDeliveryExpiryAtMs(canonical: number | null, ...storedCaps: unknown[]): number | null {
  if (canonical === null || !Number.isSafeInteger(canonical) || canonical < 0) return null;
  return Math.min(canonical, ...storedCaps.filter((value): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0));
}

/** Server timestamps must agree to nanosecond precision and not be in the future. */
export function authoritativeSendClockMatches(
  sent: { seconds: number; nanoseconds: number } | null | undefined,
  message: { seconds: number; nanoseconds: number } | null | undefined,
  nowMs: number,
): boolean {
  if (!sent || !message || !Number.isSafeInteger(nowMs) || nowMs < 0 ||
      !Number.isSafeInteger(sent.seconds) || sent.seconds < 0 ||
      !Number.isInteger(sent.nanoseconds) || sent.nanoseconds < 0 || sent.nanoseconds >= 1e9) return false;
  return sent.seconds === message.seconds && sent.nanoseconds === message.nanoseconds &&
    (sent.seconds < Math.floor(nowMs / 1000) ||
     (sent.seconds === Math.floor(nowMs / 1000) && sent.nanoseconds <= (nowMs % 1000) * 1e6));
}

/** A temporary clock is authoritative only if it exists and is not future-dated. */
export function temporaryChatAccessDeadlineAtMs(firstMs: number, nowMs: number, storedCap?: unknown): number | null {
  if (!Number.isSafeInteger(firstMs) || firstMs < 0 || !Number.isSafeInteger(nowMs) ||
      nowMs < 0 || firstMs > nowMs || firstMs > Number.MAX_SAFE_INTEGER - TEMPORARY_CHAT_RETENTION_MS) return null;
  return chatMediaDeliveryExpiryAtMs(temporaryChatExpiryAtMs(firstMs), storedCap);
}
