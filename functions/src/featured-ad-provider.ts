import { providerEmulatorSessionAvailable, featuredAdEmulatorSessionAvailable } from "./production-resource-admission";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import { isMemberAccountInGoodStanding } from "./member-access";
import {
  readFeaturedAdRewardSnapshot,
  featuredAdRewardSnapshotHash,
  type FeaturedAdRewardSnapshot,
} from "./featured-ad-rewards";

export const FEATURED_AD_PROVIDER_ID = "x_mood_platform_featured_ad_v1";
export const FEATURED_AD_PROVIDER_DEPLOYMENT_ID = "x_mood_featured_ad_emulator_2026";
export const FEATURED_AD_PROVIDER_ENVIRONMENT = "emulator";
export const FEATURED_AD_PROVIDER_CREDENTIAL_VERSION = "emulator-hmac-v1";

const MAX_EVENT_BYTES = 16 * 1024;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_VISIBLE_INTERVAL_MS = 15_000;
const EVENT_KEYS = [
  "providerId", "deploymentId", "environment", "credentialVersion",
  "eventId", "sequence", "sessionId", "campaignId", "memberId", "nonce",
  "issuedAtMs", "foregroundVisible", "visibleDurationMs", "progressPercent",
].sort();

export interface FeaturedAdProviderEvent {
  providerId: string;
  deploymentId: string;
  environment: string;
  credentialVersion: string;
  eventId: string;
  sequence: number;
  sessionId: string;
  campaignId: string;
  memberId: string;
  nonce: string;
  issuedAtMs: number;
  foregroundVisible: boolean;
  visibleDurationMs: number;
  progressPercent: number;
}

export class FeaturedAdProviderEventError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "FeaturedAdProviderEventError";
  }
}

/** A fresh 256-bit nonce; it is bound to one viewing session and never reused. */
export function createFeaturedAdProviderNonce(): string {
  return randomBytes(32).toString("base64url");
}

export function verifyFeaturedAdProviderSignature(args: {
  rawBody: Buffer;
  timestampHeader: unknown;
  signatureHeader: unknown;
  secret: string;
  nowMs: number;
  toleranceMs?: number;
}): boolean {
  const toleranceMs = args.toleranceMs ?? MAX_CLOCK_SKEW_MS;
  if (!Buffer.isBuffer(args.rawBody) || args.rawBody.length < 1 ||
      args.rawBody.length > MAX_EVENT_BYTES ||
      typeof args.timestampHeader !== "string" || !/^\d{10}$/.test(args.timestampHeader) ||
      typeof args.signatureHeader !== "string" || !/^[a-f0-9]{64}$/i.test(args.signatureHeader) ||
      typeof args.secret !== "string" || args.secret.length < 32 ||
      !Number.isSafeInteger(args.nowMs) || args.nowMs < 0 ||
      !Number.isSafeInteger(toleranceMs) || toleranceMs < 1) return false;

  const timestampMs = Number(args.timestampHeader) * 1000;
  if (!Number.isSafeInteger(timestampMs) ||
      Math.abs(args.nowMs - timestampMs) > toleranceMs) return false;
  const expected = createHmac("sha256", args.secret)
    .update(args.timestampHeader + ".")
    .update(args.rawBody)
    .digest();
  const supplied = Buffer.from(args.signatureHeader, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function parseFeaturedAdProviderEvent(
  value: unknown,
  nowMs: number,
): FeaturedAdProviderEvent {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new Error("FEATURED_AD_PROVIDER_EVENT_INVALID");
  }
  const input = value as Record<string, unknown>;
  const keys = Object.keys(input).sort();
  if (keys.length !== EVENT_KEYS.length || keys.some((key, index) => key !== EVENT_KEYS[index]) ||
      input.providerId !== FEATURED_AD_PROVIDER_ID ||
      input.deploymentId !== FEATURED_AD_PROVIDER_DEPLOYMENT_ID ||
      input.environment !== FEATURED_AD_PROVIDER_ENVIRONMENT ||
      input.credentialVersion !== FEATURED_AD_PROVIDER_CREDENTIAL_VERSION ||
      typeof input.eventId !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(input.eventId) ||
      !Number.isSafeInteger(input.sequence) || (input.sequence as number) < 1 ||
      typeof input.sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.sessionId) ||
      typeof input.campaignId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(input.campaignId) ||
      typeof input.memberId !== "string" || !/^[A-Za-z0-9:_-]{1,128}$/.test(input.memberId) ||
      typeof input.nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.nonce) ||
      !Number.isSafeInteger(input.issuedAtMs) || (input.issuedAtMs as number) < 1 ||
      (input.issuedAtMs as number) < nowMs - MAX_CLOCK_SKEW_MS ||
      (input.issuedAtMs as number) > nowMs + 1000 ||
      typeof input.foregroundVisible !== "boolean" ||
      !Number.isSafeInteger(input.visibleDurationMs) ||
      (input.visibleDurationMs as number) < 0 ||
      (input.visibleDurationMs as number) > MAX_VISIBLE_INTERVAL_MS ||
      typeof input.progressPercent !== "number" || !Number.isFinite(input.progressPercent) ||
      input.progressPercent < 0 || input.progressPercent > 100 ||
      (input.foregroundVisible === false && input.visibleDurationMs !== 0)) {
    throw new Error("FEATURED_AD_PROVIDER_EVENT_INVALID");
  }
  return {
    providerId: input.providerId as string,
    deploymentId: input.deploymentId as string,
    environment: input.environment as string,
    credentialVersion: input.credentialVersion as string,
    eventId: input.eventId as string,
    sequence: input.sequence as number,
    sessionId: input.sessionId as string,
    campaignId: input.campaignId as string,
    memberId: input.memberId as string,
    nonce: input.nonce as string,
    issuedAtMs: input.issuedAtMs as number,
    foregroundVisible: input.foregroundVisible as boolean,
    visibleDurationMs: input.visibleDurationMs as number,
    progressPercent: input.progressPercent as number,
  };
}

export function featuredAdProviderEventDocumentId(
  event: Pick<FeaturedAdProviderEvent, "providerId" | "eventId">,
): string {
  return createHash("sha256").update(event.providerId + ":" + event.eventId).digest("hex");
}

function readNonNegativeInteger(value: unknown, fallback: number, code: string): number {
  if (value === undefined || value === null) return fallback;
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new FeaturedAdProviderEventError(code);
  }
  return value as number;
}

/**
 * Applies a signed provider event to one active session. This write path is
 * intentionally unavailable outside a Firestore Emulator; production rewards
 * remain disabled until a separately approved provider deployment exists.
 */
export async function applyFeaturedAdProviderEvent(args: {
  event: FeaturedAdProviderEvent;
  payloadHash: string;
  nowMs: number;
}): Promise<{ accepted: true; duplicate: boolean; sequence: number }> {
  if (!providerEmulatorSessionAvailable(process.env)) {
    throw new FeaturedAdProviderEventError("provider_emulator_only");
  }
  if (!/^[a-f0-9]{64}$/.test(args.payloadHash) ||
      !Number.isSafeInteger(args.nowMs) || args.nowMs < 0) {
    throw new FeaturedAdProviderEventError("provider_payload_invalid");
  }

  const firestore = getFirestore();
  const sessionRef = firestore.collection("featuredAdViewingSessions").doc(args.event.sessionId);
  const eventRef = sessionRef.collection("providerEvents")
    .doc(featuredAdProviderEventDocumentId(args.event));
  const activeRef = firestore.collection("activeFeaturedAdViewingSessions").doc(args.event.memberId);
  const campaignRef = firestore.collection("featuredAdCampaigns").doc(args.event.campaignId);
  const userRef = firestore.collection("users").doc(args.event.memberId);
  return firestore.runTransaction(async (transaction) => {
    const [sessionSnapshot, activeSnapshot, campaignSnapshot, userSnapshot, priorEvent] =
      await Promise.all([
        transaction.get(sessionRef),
        transaction.get(activeRef),
        transaction.get(campaignRef),
        transaction.get(userRef),
        transaction.get(eventRef),
      ]);

    if (!sessionSnapshot.exists) {
      throw new FeaturedAdProviderEventError("provider_session_member_or_campaign_missing");
    }
    const session = sessionSnapshot.data() ?? {};
    let rewardSnapshot: FeaturedAdRewardSnapshot;
    try {
      rewardSnapshot = readFeaturedAdRewardSnapshot(session, args.event.sessionId);
    } catch {
      throw new FeaturedAdProviderEventError("provider_reward_snapshot_invalid");
    }
    const snapshotHash = featuredAdRewardSnapshotHash(rewardSnapshot);
    if (rewardSnapshot.uid !== args.event.memberId || rewardSnapshot.campaignId !== args.event.campaignId ||
        rewardSnapshot.serverNonce !== args.event.nonce) {
      throw new FeaturedAdProviderEventError("provider_reward_snapshot_binding_mismatch");
    }
    if (priorEvent.exists) {
      const prior = priorEvent.data() ?? {};
      if (prior.payloadHash === args.payloadHash && prior.rewardPolicySnapshotHash === snapshotHash) {
        return { accepted: true, duplicate: true, sequence: args.event.sequence };
      }
      throw new FeaturedAdProviderEventError("provider_event_id_conflict");
    }
    if (!campaignSnapshot.exists || !userSnapshot.exists) {
      throw new FeaturedAdProviderEventError("provider_session_member_or_campaign_missing");
    }

    const campaign = campaignSnapshot.data() ?? {};
    const user = userSnapshot.data() ?? {};
    const startedAtMs = Number(session.startedAtMs);
    const expiresAtMs = Number(session.expiresAtMs);
    if (session.status !== "active" ||
        !Number.isSafeInteger(startedAtMs) || startedAtMs < 1 ||
        !Number.isSafeInteger(expiresAtMs) || expiresAtMs <= args.nowMs ||
        args.nowMs - startedAtMs > 30 * 60 * 1000) {
      throw new FeaturedAdProviderEventError("provider_session_inactive_or_expired");
    }
    if (session.uid !== args.event.memberId ||
        session.campaignId !== args.event.campaignId ||
        session.serverNonce !== args.event.nonce ||
        !activeSnapshot.exists || activeSnapshot.data()?.sessionId !== args.event.sessionId) {
      throw new FeaturedAdProviderEventError("provider_session_binding_mismatch");
    }
    if (session.providerId !== args.event.providerId ||
        session.providerDeploymentId !== args.event.deploymentId ||
        session.providerEnvironment !== args.event.environment ||
        session.providerCredentialVersion !== args.event.credentialVersion) {
      throw new FeaturedAdProviderEventError("provider_deployment_binding_mismatch");
    }
    const campaignStartsAtMs = Number(campaign.startsAtMs);
    const campaignEndsAtMs = Number(campaign.endsAtMs);
    if (!Number.isSafeInteger(session.campaignVersion) || (session.campaignVersion as number) < 1 ||
        !Number.isSafeInteger(campaign.version) || campaign.version !== session.campaignVersion ||
        campaign.mediaId !== rewardSnapshot.mediaId || campaign.creativeType !== rewardSnapshot.creativeType ||
        campaign.status !== "published" || campaign.ownerWithdrawn === true ||
        campaign.ownerApproved !== true || campaign.paymentConfirmed !== true ||
        campaign.creativeApproved !== true ||
        !Number.isSafeInteger(campaign.startsAtMs) || !Number.isSafeInteger(campaign.endsAtMs) ||
        args.nowMs < campaignStartsAtMs || args.nowMs >= campaignEndsAtMs) {
      throw new FeaturedAdProviderEventError("provider_campaign_ineligible_or_changed");
    }
    if (user.profileCompleted !== true || !isMemberAccountInGoodStanding(user, args.nowMs)) {
      throw new FeaturedAdProviderEventError("provider_member_ineligible");
    }
    if (session.creativeType !== "image" && session.creativeType !== "video") {
      throw new FeaturedAdProviderEventError("provider_creative_not_rewardable");
    }

    const policy = rewardSnapshot.policy;

    const previousSequence = readNonNegativeInteger(
      session.lastProviderSequence, 0, "provider_session_sequence_corrupt",
    );
    const previousEventAtMs = readNonNegativeInteger(
      session.lastProviderEventAtMs, startedAtMs, "provider_session_event_time_corrupt",
    );
    if (args.event.sequence <= previousSequence ||
        args.event.issuedAtMs < startedAtMs ||
        args.event.issuedAtMs < previousEventAtMs ||
        args.event.issuedAtMs < args.nowMs - MAX_CLOCK_SKEW_MS ||
        args.event.issuedAtMs > args.nowMs + 1000) {
      throw new FeaturedAdProviderEventError("provider_event_replayed_or_out_of_order");
    }

    const elapsedMs = Math.max(0, args.event.issuedAtMs - previousEventAtMs);
    const maximumCreditableVisibleMs = Math.min(MAX_VISIBLE_INTERVAL_MS, elapsedMs + 1000);
    if (args.event.visibleDurationMs > maximumCreditableVisibleMs ||
        (!args.event.foregroundVisible && args.event.visibleDurationMs !== 0)) {
      throw new FeaturedAdProviderEventError("provider_visible_duration_impossible");
    }

    const previousContinuousMs = readNonNegativeInteger(
      session.serverValidatedContinuousVisibleMs, 0, "provider_session_visibility_corrupt",
    );
    const previousVisibleMs = readNonNegativeInteger(
      session.serverValidatedVisibleMs, 0, "provider_session_visibility_corrupt",
    );
    const previousProgressValue = session.serverValidatedProgressPercent;
    const previousProgress = previousProgressValue === undefined ? 0 : previousProgressValue;
    if (typeof previousProgress !== "number" || !Number.isFinite(previousProgress) ||
        previousProgress < 0 || previousProgress > 100) {
      throw new FeaturedAdProviderEventError("provider_session_progress_corrupt");
    }

    const continuousVisibleMs = args.event.foregroundVisible
      ? previousContinuousMs + args.event.visibleDurationMs
      : 0;
    const visibleMs = previousVisibleMs +
      (args.event.foregroundVisible ? args.event.visibleDurationMs : 0);
    const progressPercent = args.event.foregroundVisible
      ? Math.max(previousProgress, args.event.progressPercent)
      : previousProgress;
    if (!Number.isSafeInteger(continuousVisibleMs) || !Number.isSafeInteger(visibleMs)) {
      throw new FeaturedAdProviderEventError("provider_session_visibility_overflow");
    }

    const serverValidatedVisibility = args.event.foregroundVisible &&
      (session.creativeType === "video"
        ? args.event.visibleDurationMs > 0
        : continuousVisibleMs >= policy.imageContinuousVisibleMs);
    const serverValidatedPlayback = session.creativeType === "video" &&
      progressPercent >= policy.videoCompletionPercent;

    transaction.create(eventRef, {
      providerId: args.event.providerId,
      deploymentId: args.event.deploymentId,
      environment: args.event.environment,
      credentialVersion: args.event.credentialVersion,
      eventId: args.event.eventId,
      sequence: args.event.sequence,
      sessionId: args.event.sessionId,
      campaignId: args.event.campaignId,
      memberId: args.event.memberId,
      issuedAtMs: args.event.issuedAtMs,
      foregroundVisible: args.event.foregroundVisible,
      visibleDurationMs: args.event.visibleDurationMs,
      progressPercent: args.event.progressPercent,
      payloadHash: args.payloadHash,
      rewardPolicySnapshotHash: snapshotHash,
      policyVersion: rewardSnapshot.policyVersion,
      receivedAt: FieldValue.serverTimestamp(),
    });
    transaction.update(sessionRef, {
      lastProviderSequence: args.event.sequence,
      lastProviderEventAtMs: args.event.issuedAtMs,
      serverValidatedRewardPolicySnapshotHash: snapshotHash,
      serverValidatedVisibility,
      serverValidatedPlayback,
      serverValidatedContinuousVisibleMs: continuousVisibleMs,
      serverValidatedVisibleMs: visibleMs,
      serverValidatedProgressPercent: progressPercent,
      serverValidatedAtMs: args.nowMs,
      serverEvidenceProviderId: args.event.providerId,
      serverEvidenceDeploymentId: args.event.deploymentId,
      serverEvidenceEnvironment: args.event.environment,
      serverEvidenceCredentialVersion: args.event.credentialVersion,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { accepted: true, duplicate: false, sequence: args.event.sequence };
  });
}

/** Local emulator callback only. It never accepts a production or live Firebase event. */
export const receiveFeaturedAdProviderEvent = onRequest(
  { timeoutSeconds: 30, memory: "256MiB" },
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).json({ error: "method_not_allowed" });
      return;
    }
    if (!featuredAdEmulatorSessionAvailable(process.env)) {
      response.status(403).json({ error: "emulator_only" });
      return;
    }
    const secret = process.env.XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET ?? "";
    const rawBody = request.rawBody;
    if (secret.length < 32) {
      response.status(503).json({ error: "emulator_provider_not_configured" });
      return;
    }
    if (!Buffer.isBuffer(rawBody) || rawBody.length < 1 || rawBody.length > MAX_EVENT_BYTES) {
      response.status(413).json({ error: "invalid_event_body_size" });
      return;
    }
    const contentType = request.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      response.status(415).json({ error: "application_json_required" });
      return;
    }

    const nowMs = Date.now();
    const timestampHeader = request.get("x-x-mood-platform-featured-ad-timestamp");
    const signatureHeader = request.get("x-x-mood-platform-featured-ad-signature");
    if (!verifyFeaturedAdProviderSignature({
      rawBody, timestampHeader, signatureHeader, secret, nowMs,
    })) {
      response.status(401).json({ error: "invalid_provider_signature" });
      return;
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(rawBody.toString("utf8"));
    } catch {
      response.status(400).json({ error: "invalid_event_json" });
      return;
    }

    let event: FeaturedAdProviderEvent;
    try {
      event = parseFeaturedAdProviderEvent(decoded, nowMs);
    } catch {
      response.status(400).json({ error: "invalid_provider_event" });
      return;
    }

    const payloadHash = createHash("sha256").update(rawBody).digest("hex");
    try {
      const result = await applyFeaturedAdProviderEvent({ event, payloadHash, nowMs });
      response.status(200).json(result);
    } catch (error) {
      if (error instanceof FeaturedAdProviderEventError) {
        logger.warn("Featured-ad emulator provider event rejected", {
          sessionId: event.sessionId,
          eventId: event.eventId,
          reason: error.code,
        });
        response.status(409).json({ error: error.code });
        return;
      }
      logger.error("Featured-ad emulator provider event failed", {
        sessionId: event.sessionId,
        eventId: event.eventId,
      });
      response.status(500).json({ error: "provider_event_failed" });
    }
  },
);
