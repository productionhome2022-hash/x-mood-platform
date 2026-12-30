import { providerEmulatorSessionAvailable, featuredAdEmulatorSessionAvailable } from "./production-resource-admission";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { callMaxDurationEnd, validateCallUsagePolicy } from "./call-usage-policy";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret, defineString } from "firebase-functions/params";
import { CALL_MEDIA_PROVIDER_ID, CALL_MEDIA_EMULATOR_DEPLOYMENT_ID } from "./call-media-constants";
import { settleEndedGroupCallInEmulator } from "./group-call-settlement";

export { CALL_MEDIA_PROVIDER_ID, CALL_MEDIA_EMULATOR_DEPLOYMENT_ID } from "./call-media-constants";
const callMediaProviderSecret = defineSecret("x_mood_CALL_MEDIA_EVENT_SECRET");
const callMediaProviderName = defineString("x_mood_CALL_MEDIA_PROVIDER", {
  default: CALL_MEDIA_PROVIDER_ID,
});
const MAX_EVENT_BYTES = 16 * 1024;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export type CallMediaProviderEvent = {
  provider: string;
  deploymentId: string;
  eventId: string;
  eventType: "participant_connected" | "participant_disconnected";
  callId: string;
  participantUid: string;
  connectionId: string;
  occurredAtMs: number;
};

export type CallMediaInterval = {
  connectionId: string;
  participantUid: string;
  status: "connected" | "disconnected";
  startedAtMs: number;
  endedAtMs?: number;
};

export function verifyCallMediaProviderSignature(args: {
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
      typeof args.timestampHeader !== "string" ||
      !/^\d{10}$/.test(args.timestampHeader) ||
      typeof args.signatureHeader !== "string" ||
      !/^[a-f0-9]{64}$/i.test(args.signatureHeader) ||
      typeof args.secret !== "string" || args.secret.length < 32 ||
      !Number.isSafeInteger(args.nowMs) || args.nowMs < 0 ||
      !Number.isSafeInteger(toleranceMs) || toleranceMs < 1) return false;

  const timestampMs = Number(args.timestampHeader) * 1000;
  if (Math.abs(args.nowMs - timestampMs) > toleranceMs) return false;
  const expected = createHmac("sha256", args.secret)
    .update(args.timestampHeader + ".")
    .update(args.rawBody)
    .digest();
  const supplied = Buffer.from(args.signatureHeader, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function parseCallMediaProviderEvent(
  value: unknown,
  expectedProvider: string,
  nowMs: number,
): CallMediaProviderEvent {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      typeof expectedProvider !== "string" || !/^[a-z0-9_-]{8,80}$/.test(expectedProvider) ||
      !Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new Error("CALL_MEDIA_EVENT_INVALID");
  }
  const input = value as Record<string, unknown>;
  if (input.provider !== expectedProvider ||
      typeof input.deploymentId !== "string" || !/^[A-Za-z0-9_-]{8,100}$/.test(input.deploymentId) ||
      typeof input.eventId !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(input.eventId) ||
      (input.eventType !== "participant_connected" && input.eventType !== "participant_disconnected") ||
      typeof input.callId !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(input.callId) ||
      typeof input.participantUid !== "string" || input.participantUid.length < 1 ||
      input.participantUid.length > 128 || input.participantUid.includes("/") ||
      typeof input.connectionId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.connectionId) ||
      !Number.isSafeInteger(input.occurredAtMs) || (input.occurredAtMs as number) < 1 ||
      Math.abs(nowMs - (input.occurredAtMs as number)) > MAX_CLOCK_SKEW_MS) {
    throw new Error("CALL_MEDIA_EVENT_INVALID");
  }
  return {
    provider: input.provider,
    deploymentId: input.deploymentId,
    eventId: input.eventId,
    eventType: input.eventType,
    callId: input.callId,
    participantUid: input.participantUid,
    connectionId: input.connectionId,
    occurredAtMs: input.occurredAtMs as number,
  };
}

export function callMediaProviderEventDocumentId(event: Pick<CallMediaProviderEvent, "provider" | "eventId">): string {
  return createHash("sha256").update(event.provider + ":" + event.eventId).digest("hex");
}

export function callMediaProviderIntervalDocumentId(
  event: Pick<CallMediaProviderEvent, "participantUid" | "connectionId">,
): string {
  return createHash("sha256").update(event.participantUid + ":" + event.connectionId).digest("hex");
}

export function transitionCallMediaInterval(
  current: CallMediaInterval | null,
  event: CallMediaProviderEvent,
): CallMediaInterval {
  if (event.eventType === "participant_connected") {
    if (current) throw new Error("CALL_MEDIA_CONNECTION_ALREADY_RECORDED");
    return {
      participantUid: event.participantUid,
      connectionId: event.connectionId,
      status: "connected",
      startedAtMs: event.occurredAtMs,
    };
  }
  if (!current || current.status !== "connected" ||
      current.participantUid !== event.participantUid ||
      current.connectionId !== event.connectionId ||
      event.occurredAtMs <= current.startedAtMs) {
    throw new Error("CALL_MEDIA_DISCONNECT_WITHOUT_OPEN_INTERVAL");
  }
  return { ...current, status: "disconnected", endedAtMs: event.occurredAtMs };
}

/**
 * A provider event ID may be replayed only with the exact same signed payload.
 * Reusing an event ID for different content is a conflict, never a duplicate.
 */
/** Provider callbacks are accepted only for the deployment pinned to the call. */
export function isCallMediaDeploymentBound(
  expectedDeploymentId: unknown,
  eventDeploymentId: unknown,
): boolean {
  const valid = (value: unknown): value is string =>
    typeof value === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(value);
  return valid(expectedDeploymentId) && valid(eventDeploymentId) &&
    expectedDeploymentId === eventDeploymentId;
}

export function classifyCallMediaProviderReplay(
  priorPayloadHash: unknown,
  incomingPayloadHash: unknown,
): "duplicate" | "conflict" {
  const isSha256 = (value: unknown): value is string =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  return isSha256(priorPayloadHash) && isSha256(incomingPayloadHash) &&
    priorPayloadHash === incomingPayloadHash ? "duplicate" : "conflict";
}

/** A signed disconnect may arrive after endCall; cap its trusted interval at the server terminal time. */
export function resolveCallMediaDisconnectEvent(
  callStatus: unknown,
  event: CallMediaProviderEvent,
  current: CallMediaInterval | null,
  endedAtMs: unknown,
  participantLeftAtMs?: unknown,
): CallMediaProviderEvent | null {
  if (callStatus === "accepted" && participantLeftAtMs === undefined) return event;

  const terminalAtMs = callStatus === "ended" ? endedAtMs : participantLeftAtMs;
  if ((callStatus !== "ended" && callStatus !== "accepted") ||
      event.eventType !== "participant_disconnected" ||
      !current || current.status !== "connected" ||
      !Number.isSafeInteger(terminalAtMs) ||
      (terminalAtMs as number) <= current.startedAtMs) {
    return null;
  }
  const occurredAtMs = Math.min(event.occurredAtMs, terminalAtMs as number);
  if (occurredAtMs <= current.startedAtMs) return null;
  return { ...event, occurredAtMs };
}

const db = () => getFirestore();

/**
 * Signed, replay-protected SFU callback. This is the only source allowed to
 * write provider-verified call-media intervals; client signaling never does.
 */

export async function applyCallMediaProviderEvent(args: {
  event: CallMediaProviderEvent;
  payloadHash: string;
}): Promise<{ accepted: true; duplicate: boolean }> {
  const { event, payloadHash } = args;
  if (!providerEmulatorSessionAvailable(process.env)) throw new Error("CALL_MEDIA_PROVIDER_EMULATOR_ONLY");
  if (!/^[a-f0-9]{64}$/.test(payloadHash)) throw new Error("CALL_MEDIA_EVENT_INVALID");
  const callRef = db().collection("callSessions").doc(event.callId);
  const eventRef = callRef.collection("providerMediaEvents").doc(callMediaProviderEventDocumentId(event));
  const intervalRef = callRef.collection("providerMediaIntervals").doc(callMediaProviderIntervalDocumentId(event));
  const result = await db().runTransaction(async (transaction) => {
    const [callSnapshot, priorEvent, intervalSnapshot] = await Promise.all([
      transaction.get(callRef), transaction.get(eventRef), transaction.get(intervalRef),
    ]);
    if (priorEvent.exists) {
      const prior = priorEvent.data() ?? {};
      if (classifyCallMediaProviderReplay(prior.payloadHash, payloadHash) === "conflict") {
        throw new Error("CALL_MEDIA_EVENT_ID_CONFLICT");
      }
      return { accepted: true as const, duplicate: true };
    }
    if (!callSnapshot.exists) throw new Error("CALL_NOT_FOUND");
    const call = callSnapshot.data() ?? {};
    const participants = Array.isArray(call.participantUids) ? call.participantUids : [];
    const accepted = Array.isArray(call.acceptedUids) ? call.acceptedUids : [];
    const left = Array.isArray(call.leftUids) ? call.leftUids : [];
    const rejected = Array.isArray(call.rejectedUids) ? call.rejectedUids : [];
    const current = intervalSnapshot.exists ? intervalSnapshot.data() as CallMediaInterval : null;
    const acceptedOrCaller = event.participantUid === call.callerUid || accepted.includes(event.participantUid);
    const departedDisconnect = event.eventType === "participant_disconnected" && left.includes(event.participantUid);
    const memberBound = participants.includes(event.participantUid) &&
      (acceptedOrCaller || departedDisconnect) && !rejected.includes(event.participantUid);
    const activeParticipant = call.status === "accepted" && !left.includes(event.participantUid);
    const participantLeftAtMs = left.includes(event.participantUid)
      ? (call.participantLeftAtMs && typeof call.participantLeftAtMs === "object" &&
        !Array.isArray(call.participantLeftAtMs)
        ? call.participantLeftAtMs[event.participantUid] ?? null : null)
      : undefined;
    const disconnectAfterEnd = resolveCallMediaDisconnectEvent(
      call.status, event, current,
      call.endedAt instanceof Date ? call.endedAt.getTime() :
        call.endedAt && typeof call.endedAt.toMillis === "function" ? call.endedAt.toMillis() : null,
      participantLeftAtMs,
    );
    const providerIdentityBound = call.scope === "room" &&
      call.mediaPlaneProvider === event.provider &&
      call.mediaPlaneEnvironment === "emulator";
    if (!memberBound || (!activeParticipant && !disconnectAfterEnd) ||
        (event.eventType === "participant_connected" && !activeParticipant) ||
        !providerIdentityBound ||
        !isCallMediaDeploymentBound(call.mediaPlaneDeploymentId, event.deploymentId)) {
      throw new Error("CALL_PARTICIPANT_NOT_ACTIVE_OR_MEDIA_DEPLOYMENT_MISMATCH");
    }
    const acceptedEvent = disconnectAfterEnd ?? event;
    const next = transitionCallMediaInterval(current, acceptedEvent);
    transaction.create(eventRef, {
      ...event, payloadHash, receivedAt: FieldValue.serverTimestamp(),
    });
    if (event.eventType === "participant_connected") {
      transaction.create(intervalRef, {
        ...next, provider: event.provider, deploymentId: event.deploymentId,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
      const connectedUids = new Set([
        ...(Array.isArray(call.providerMediaConnectedUids)
          ? call.providerMediaConnectedUids.filter((uid: unknown): uid is string => typeof uid === "string")
          : []),
        event.participantUid,
      ]);
      const connectedAtMsByUid: Record<string, unknown> = {
        ...(call.providerMediaConnectedAtMs && typeof call.providerMediaConnectedAtMs === "object" &&
            !Array.isArray(call.providerMediaConnectedAtMs)
          ? call.providerMediaConnectedAtMs : {}),
        [event.participantUid]: acceptedEvent.occurredAtMs,
      };
      const callerConnectedAtMs = connectedUids.has(String(call.callerUid))
        ? connectedAtMsByUid[String(call.callerUid)] : null;
      const acceptedConnectedAtMs = accepted
        .filter((uid: unknown): uid is string => typeof uid === "string" &&
          !left.includes(uid) && !rejected.includes(uid) && connectedUids.has(uid))
        .map((uid: string) => connectedAtMsByUid[uid])
        .filter((value: unknown): value is number =>
          typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
      const callerAndAcceptedConnected = typeof callerConnectedAtMs === "number" &&
        Number.isSafeInteger(callerConnectedAtMs) && callerConnectedAtMs >= 0 &&
        acceptedConnectedAtMs.length > 0;
      const trustedConnectedAtMs = callerAndAcceptedConnected
        ? Math.max(callerConnectedAtMs as number, ...acceptedConnectedAtMs) : null;
      let trustedDurationFields: Record<string, unknown> = {};
      if (call.status === "accepted" && trustedConnectedAtMs !== null &&
          !(call.durationStartSource === "signed_media_provider" &&
            call.maxDurationEndsAt instanceof Timestamp)) {
        let usagePolicy;
        try {
          usagePolicy = validateCallUsagePolicy(call.usagePolicySnapshot);
        } catch {
          throw new Error("CALL_USAGE_POLICY_INVALID");
        }
        const maxDurationEndsAtMs = callMaxDurationEnd(
          trustedConnectedAtMs, usagePolicy, "room", call.mode,
        );
        if (maxDurationEndsAtMs === null || !Number.isSafeInteger(maxDurationEndsAtMs) ||
            maxDurationEndsAtMs <= trustedConnectedAtMs) {
          throw new Error("CALL_GROUP_DURATION_DEADLINE_INVALID");
        }
        trustedDurationFields = {
          connectedAt: Timestamp.fromMillis(trustedConnectedAtMs),
          maxDurationEndsAt: Timestamp.fromMillis(maxDurationEndsAtMs),
          durationStartSource: "signed_media_provider",
        };
      }
      transaction.update(callRef, {
        providerMediaConnectedUids: FieldValue.arrayUnion(event.participantUid),
        providerMediaConnectedAtMs: {
          ...(call.providerMediaConnectedAtMs && typeof call.providerMediaConnectedAtMs === "object"
            ? call.providerMediaConnectedAtMs : {}),
          [event.participantUid]: acceptedEvent.occurredAtMs,
        },
        ...trustedDurationFields,
        lastTrustedMediaEventAtMs: acceptedEvent.occurredAtMs,
        lastActivityAt: FieldValue.serverTimestamp(),
      });
    } else {
      transaction.update(intervalRef, {
        status: "disconnected", endedAtMs: next.endedAtMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.update(callRef, {
        providerMediaConnectedUids: FieldValue.arrayRemove(event.participantUid),
        providerMediaDisconnectedAtMs: {
          ...(call.providerMediaDisconnectedAtMs && typeof call.providerMediaDisconnectedAtMs === "object"
            ? call.providerMediaDisconnectedAtMs : {}),
          [event.participantUid]: acceptedEvent.occurredAtMs,
        },
        lastTrustedMediaEventAtMs: acceptedEvent.occurredAtMs,
        lastActivityAt: FieldValue.serverTimestamp(),
      });
    }
    transaction.create(db().collection("callMediaProviderAudit").doc(), {
      callId: event.callId, participantUid: event.participantUid,
      provider: event.provider, deploymentId: event.deploymentId,
      eventId: event.eventId, eventType: event.eventType,
      connectionId: event.connectionId, payloadHash,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { accepted: true as const, duplicate: false };
  });
  if (event.eventType === "participant_disconnected") {
    try { await settleEndedGroupCallInEmulator(event.callId); }
    catch (error) { logger.error("Emulator group-call settlement retry deferred after provider disconnect", { callId: event.callId, error: String(error) }); }
  }
  return result;
}

export const receiveCallMediaProviderEvent = onRequest(
  { secrets: [callMediaProviderSecret], timeoutSeconds: 30, memory: "256MiB" },
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).json({ error: "method_not_allowed" });
      return;
    }
    if (!featuredAdEmulatorSessionAvailable(process.env)) {
      response.status(403).json({ error: "emulator_only" });
      return;
    }
    const contentType = request.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      response.status(415).json({ error: "application_json_required" });
      return;
    }
    const rawBody = request.rawBody;
    const secret = process.env.x_mood_CALL_MEDIA_EVENT_SECRET ?? callMediaProviderSecret.value();
    const configuredProviderName = process.env.x_mood_CALL_MEDIA_PROVIDER ||
      callMediaProviderName.value() || CALL_MEDIA_PROVIDER_ID;
    if (configuredProviderName !== CALL_MEDIA_PROVIDER_ID) {
      response.status(503).json({ error: "provider_identity_not_configured" });
      return;
    }
    if (!rawBody || rawBody.length > MAX_EVENT_BYTES || !secret) {
      response.status(503).json({ error: "provider_not_configured" });
      return;
    }
    const now = Date.now();
    const timestampHeader = request.get("x-x-mood-platform-media-timestamp");
    const signatureHeader = request.get("x-x-mood-platform-media-signature");
    if (!verifyCallMediaProviderSignature({
      rawBody, timestampHeader, signatureHeader, secret, nowMs: now,
    })) {
      response.status(401).json({ error: "invalid_provider_signature" });
      return;
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(rawBody.toString("utf8"));
    } catch {
      response.status(400).json({ error: "invalid_json" });
      return;
    }

    let event: CallMediaProviderEvent;
    try {
      event = parseCallMediaProviderEvent(decoded, CALL_MEDIA_PROVIDER_ID, now);
    } catch {
      response.status(400).json({ error: "invalid_provider_event" });
      return;
    }

    const callRef = db().collection("callSessions").doc(event.callId);
    const eventRef = callRef.collection("providerMediaEvents").doc(
      callMediaProviderEventDocumentId(event),
    );
    const intervalRef = callRef.collection("providerMediaIntervals").doc(
      callMediaProviderIntervalDocumentId(event),
    );
    const payloadHash = createHash("sha256").update(rawBody).digest("hex");

    try {
      const result = await applyCallMediaProviderEvent({ event, payloadHash });
      response.status(200).json(result);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "CALL_MEDIA_PROVIDER_EVENT_FAILED";
      logger.warn("Trusted call media provider event rejected", {
        callId: event.callId, eventId: event.eventId, reason,
      });
      response.status(reason === "CALL_NOT_FOUND" ? 404 : 409).json({ error: reason });
    }
  },
);
