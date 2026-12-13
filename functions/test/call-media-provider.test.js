const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const {
  verifyCallMediaProviderSignature,
  parseCallMediaProviderEvent,
  callMediaProviderEventDocumentId,
  callMediaProviderIntervalDocumentId,
  transitionCallMediaInterval,
  classifyCallMediaProviderReplay,
  isCallMediaDeploymentBound,
  resolveCallMediaDisconnectEvent,
} = require("../lib/call-media-provider");

const secret = "local-emulator-only-call-media-provider-secret";
const nowMs = 1_800_000_000_000;
const timestamp = String(Math.floor(nowMs / 1000));
const base = {
  provider: "x_mood_platform_sfu_v1",
  deploymentId: "x_mood_sfu_local_2026",
  eventId: "event_20261212_00000001",
  eventType: "participant_connected",
  callId: "call_20261212_00000001",
  participantUid: "member_001",
  connectionId: "connection_0001",
  occurredAtMs: nowMs,
};

function signature(body, ts = timestamp) {
  return createHmac("sha256", secret).update(ts + ".").update(body).digest("hex");
}

test("provider signature accepts only exact, fresh, bounded raw-body HMAC", () => {
  const body = Buffer.from(JSON.stringify(base));
  assert.equal(verifyCallMediaProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: signature(body),
    secret, nowMs,
  }), true);
  assert.equal(verifyCallMediaProviderSignature({
    rawBody: Buffer.from(body.toString() + " "), timestampHeader: timestamp,
    signatureHeader: signature(body), secret, nowMs,
  }), false);
  assert.equal(verifyCallMediaProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: signature(body),
    secret, nowMs: nowMs + 6 * 60 * 1000,
  }), false);
  assert.equal(verifyCallMediaProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: "bad",
    secret, nowMs,
  }), false);
  assert.equal(verifyCallMediaProviderSignature({
    rawBody: Buffer.alloc(0), timestampHeader: timestamp, signatureHeader: signature(Buffer.alloc(0)),
    secret, nowMs,
  }), false);
});

test("provider event parser rejects mismatched provider, malformed identity and stale event time", () => {
  assert.deepEqual(parseCallMediaProviderEvent(base, base.provider, nowMs), base);
  for (const altered of [
    { ...base, provider: "untrusted_provider" },
    { ...base, eventType: "client_connected" },
    { ...base, callId: "../other" },
    { ...base, participantUid: "member/other" },
    { ...base, connectionId: "short" },
    { ...base, occurredAtMs: nowMs - 6 * 60 * 1000 },
  ]) {
    assert.throws(() => parseCallMediaProviderEvent(altered, base.provider, nowMs), /CALL_MEDIA_EVENT_INVALID/);
  }
});

test("provider event and interval document IDs are deterministic hashes", () => {
  assert.equal(callMediaProviderEventDocumentId(base), callMediaProviderEventDocumentId({ ...base }));
  assert.match(callMediaProviderEventDocumentId(base), /^[a-f0-9]{64}$/);
  assert.match(callMediaProviderIntervalDocumentId(base), /^[a-f0-9]{64}$/);
  assert.notEqual(callMediaProviderEventDocumentId(base), callMediaProviderIntervalDocumentId(base));
});

test("trusted media interval opens once and closes only after a later provider disconnect", () => {
  const opened = transitionCallMediaInterval(null, base);
  assert.deepEqual(opened, {
    participantUid: base.participantUid,
    connectionId: base.connectionId,
    status: "connected",
    startedAtMs: nowMs,
  });
  assert.throws(() => transitionCallMediaInterval(opened, base), /ALREADY_RECORDED/);
  assert.throws(() => transitionCallMediaInterval(opened, {
    ...base, eventType: "participant_disconnected", occurredAtMs: nowMs,
  }), /WITHOUT_OPEN_INTERVAL/);
  const closed = transitionCallMediaInterval(opened, {
    ...base, eventId: "event_20261212_00000002",
    eventType: "participant_disconnected", occurredAtMs: nowMs + 1000,
  });
  assert.equal(closed.status, "disconnected");
  assert.equal(closed.startedAtMs, nowMs);
  assert.equal(closed.endedAtMs, nowMs + 1000);
  assert.throws(() => transitionCallMediaInterval(closed, {
    ...base, eventId: "event_20261212_00000003",
    eventType: "participant_disconnected", occurredAtMs: nowMs + 2000,
  }), /WITHOUT_OPEN_INTERVAL/);
});


test("provider event replay requires the exact original payload hash", () => {
  const original = "a".repeat(64);
  assert.equal(classifyCallMediaProviderReplay(original, original), "duplicate");
  assert.equal(classifyCallMediaProviderReplay(original, "b".repeat(64)), "conflict");
  assert.equal(classifyCallMediaProviderReplay(undefined, original), "conflict");
  assert.equal(classifyCallMediaProviderReplay("invalid", original), "conflict");
  assert.equal(classifyCallMediaProviderReplay(original, null), "conflict");
});


test("provider callback requires an exact, valid deployment binding on the call record", () => {
  assert.equal(isCallMediaDeploymentBound(base.deploymentId, base.deploymentId), true);
  assert.equal(isCallMediaDeploymentBound(undefined, base.deploymentId), false);
  assert.equal(isCallMediaDeploymentBound(null, base.deploymentId), false);
  assert.equal(isCallMediaDeploymentBound("another_sfu_2026", base.deploymentId), false);
  assert.equal(isCallMediaDeploymentBound(base.deploymentId, "../other"), false);
  assert.equal(isCallMediaDeploymentBound("", base.deploymentId), false);
});

test("signed provider disconnect closes an open interval after call termination, capped at server end", () => {
  const connected = { ...base, occurredAtMs: nowMs };
  const current = transitionCallMediaInterval(null, connected);
  const endedAtMs = nowMs + 5_000;
  const lateDisconnect = {
    ...base, eventType: "participant_disconnected",
    eventId: "event_20261212_00000009", occurredAtMs: nowMs + 8_000,
  };
  assert.equal(resolveCallMediaDisconnectEvent("accepted", lateDisconnect, current, endedAtMs), lateDisconnect);
  const resolved = resolveCallMediaDisconnectEvent("ended", lateDisconnect, current, endedAtMs);
  assert.equal(resolved.occurredAtMs, endedAtMs);
  assert.equal(transitionCallMediaInterval(current, resolved).endedAtMs, endedAtMs);
  assert.equal(resolveCallMediaDisconnectEvent("ended", {
    ...lateDisconnect, eventType: "participant_connected",
  }, current, endedAtMs), null);
  assert.equal(resolveCallMediaDisconnectEvent("ended", lateDisconnect, null, endedAtMs), null);
  assert.equal(resolveCallMediaDisconnectEvent("ended", lateDisconnect, current, nowMs), null);
  assert.equal(resolveCallMediaDisconnectEvent("cancelled", lateDisconnect, current, endedAtMs), null);
});


test("late signed disconnect after participant departure is capped at the server leave time", () => {
  const connected = { ...base, occurredAtMs: nowMs };
  const current = transitionCallMediaInterval(null, connected);
  const leftAtMs = nowMs + 5_000;
  const lateDisconnect = {
    ...base, eventType: "participant_disconnected",
    eventId: "event_20261212_00000010", occurredAtMs: nowMs + 8_000,
  };
  const resolved = resolveCallMediaDisconnectEvent(
    "accepted", lateDisconnect, current, null, leftAtMs,
  );
  assert.equal(resolved.occurredAtMs, leftAtMs);
  assert.equal(transitionCallMediaInterval(current, resolved).endedAtMs, leftAtMs);
  assert.equal(resolveCallMediaDisconnectEvent(
    "accepted", { ...lateDisconnect, eventType: "participant_connected" },
    current, null, leftAtMs,
  ), null);
  assert.equal(resolveCallMediaDisconnectEvent(
    "accepted", lateDisconnect, current, null, nowMs,
  ), null);
});
