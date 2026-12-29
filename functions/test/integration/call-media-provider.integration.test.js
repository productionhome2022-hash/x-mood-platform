const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac, randomUUID } = require("node:crypto");
const { getApps } = require("firebase-admin/app");
if (getApps().length === 0) throw new Error("ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { receiveCallMediaProviderEvent, endCall } = require("../../lib/index");
const { GROUP_CALL_BILLING_COLLECTION_ENABLED } = require("../../lib/group-call-settlement");
const {
  CALL_MEDIA_PROVIDER_ID,
  CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
  parseCallMediaProviderEvent,
  applyCallMediaProviderEvent,
  callMediaProviderEventDocumentId,
  callMediaProviderIntervalDocumentId,
} = require("../../lib/call-media-provider");

const db = getFirestore();

function providerEvent(base, eventType, eventId, occurredAtMs, deploymentId = CALL_MEDIA_EMULATOR_DEPLOYMENT_ID) {
  return parseCallMediaProviderEvent({
    ...base, eventType, eventId, occurredAtMs, deploymentId,
  }, CALL_MEDIA_PROVIDER_ID, occurredAtMs);
}

test("emulator-bound call media provider persists intervals, handles departed members and rejects replay/deployment conflicts", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const callId = "call_media_" + tag;
  const callerUid = "call_media_owner_" + tag;
  const memberUid = "call_media_member_" + tag;
  const callRef = db.collection("callSessions").doc(callId);
  const now = Date.now();
  const base = {
    provider: CALL_MEDIA_PROVIDER_ID,
    deploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
    eventId: "event_" + tag + "_0001",
    eventType: "participant_connected",
    callId,
    participantUid: memberUid,
    connectionId: "connection_" + tag + "_01",
    occurredAtMs: now,
  };
  await callRef.set({
    callId, scope: "room", mode: "audio", status: "accepted",
    callerUid, participantUids: [callerUid, memberUid],
    acceptedUids: [memberUid], leftUids: [], rejectedUids: [],
    mediaPlaneProvider: CALL_MEDIA_PROVIDER_ID,
    mediaPlaneEnvironment: "emulator",
    mediaPlaneDeploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
    providerMediaConnectedUids: [],
    usagePolicySnapshot: { active: true, quotaWindowMs: 86400000, audioCallsPerWindow: 5, videoCallsPerWindow: 3, maxCallDurationMs: 300000 },
  });
  try {
    const callerConnected = providerEvent(
      { ...base, participantUid: callerUid, connectionId: "connection_" + tag + "_00" },
      "participant_connected", "event_" + tag + "_0001", now + 1000,
    );
    await applyCallMediaProviderEvent({ event: callerConnected, payloadHash: "0".repeat(64) });
    assert.equal((await callRef.get()).data().maxDurationEndsAt, undefined,
      "one connected endpoint must not start the group-call timer");
    const connected = providerEvent(base, "participant_connected", "event_" + tag + "_0002", now + 500);
    const opened = await applyCallMediaProviderEvent({ event: connected, payloadHash: "a".repeat(64) });
    assert.deepEqual(opened, { accepted: true, duplicate: false });
    const intervalRef = callRef.collection("providerMediaIntervals")
      .doc(callMediaProviderIntervalDocumentId(connected));
    assert.equal((await intervalRef.get()).data().status, "connected");
    const connectedCall = (await callRef.get()).data();
    assert.equal(connectedCall.providerMediaConnectedUids.includes(memberUid), true);
    assert.equal(connectedCall.connectedAt.toMillis(), now + 1000);
    assert.equal(connectedCall.maxDurationEndsAt.toMillis(), now + 1000 + 5 * 60 * 1000);
    assert.equal(connectedCall.durationStartSource, "signed_media_provider");

    const leftAtMs = now + 2000;
    await callRef.update({
      acceptedUids: [], leftUids: [memberUid],
      participantLeftAtMs: { [memberUid]: leftAtMs },
    });
    const disconnect = providerEvent(base, "participant_disconnected", "event_" + tag + "_0003", now + 3000);
    const closed = await applyCallMediaProviderEvent({ event: disconnect, payloadHash: "b".repeat(64) });
    assert.deepEqual(closed, { accepted: true, duplicate: false });
    const interval = (await intervalRef.get()).data();
    assert.equal(interval.status, "disconnected");
    assert.equal(interval.endedAtMs, leftAtMs);
    assert.equal((await callRef.get()).data().providerMediaConnectedUids.includes(memberUid), false);

    const duplicate = await applyCallMediaProviderEvent({ event: disconnect, payloadHash: "b".repeat(64) });
    assert.deepEqual(duplicate, { accepted: true, duplicate: true });
    const conflict = providerEvent(base, "participant_disconnected", "event_" + tag + "_0003", now + 4000);
    await assert.rejects(
      () => applyCallMediaProviderEvent({ event: conflict, payloadHash: "c".repeat(64) }),
      /CALL_MEDIA_EVENT_ID_CONFLICT/,
    );

    await callRef.update({
      mediaPlaneProvider: "untrusted_provider",
      mediaPlaneDeploymentId: "different_emulator_deployment",
    });
    const wrongDeployment = providerEvent(
      { ...base, participantUid: callerUid, connectionId: "connection_" + tag + "_02" },
      "participant_connected", "event_" + tag + "_0004", now + 5000,
    );
    await assert.rejects(
      () => applyCallMediaProviderEvent({ event: wrongDeployment, payloadHash: "d".repeat(64) }),
      /CALL_PARTICIPANT_NOT_ACTIVE_OR_MEDIA_DEPLOYMENT_MISMATCH/,
    );

    const audits = await db.collection("callMediaProviderAudit").where("callId", "==", callId).get();
    assert.equal(audits.size, 3);
    assert.equal((await callRef.collection("providerMediaEvents")
      .doc(callMediaProviderEventDocumentId(connected)).get()).exists, true);
  } finally {
    const [events, intervals, audits] = await Promise.all([
      callRef.collection("providerMediaEvents").get(),
      callRef.collection("providerMediaIntervals").get(),
      db.collection("callMediaProviderAudit").where("callId", "==", callId).get(),
    ]);
    await Promise.all([
      ...events.docs.map((doc) => doc.ref.delete().catch(() => undefined)),
      ...intervals.docs.map((doc) => doc.ref.delete().catch(() => undefined)),
      ...audits.docs.map((doc) => doc.ref.delete().catch(() => undefined)),
      callRef.delete().catch(() => undefined),
    ]);
  }
});


test("HTTP call-media provider receiver is exported and accepts signed emulator events only", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const priorFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;
  const priorSecret = process.env.x_mood_CALL_MEDIA_EVENT_SECRET;
  const secret = "local-call-media-provider-secret-32-characters";
  const headers = {};
  let callRef = null;
  const makeRequest = (rawBody) => ({ method: "POST", rawBody, get: (name) => headers[name.toLowerCase()] ?? null });
  const makeResponse = () => ({ statusCode: 0, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
  try {
    process.env.FUNCTIONS_EMULATOR = "false";
    process.env.x_mood_CALL_MEDIA_EVENT_SECRET = secret;
    const blockedResponse = makeResponse();
    await receiveCallMediaProviderEvent(makeRequest(Buffer.from("{}")), blockedResponse);
    assert.equal(blockedResponse.statusCode, 403);

    process.env.FUNCTIONS_EMULATOR = "true";
    const tag = randomUUID().replace(/-/g, "");
    const callId = "call_media_http_" + tag;
    const callerUid = "call_media_http_owner_" + tag;
    const memberUid = "call_media_http_member_" + tag;
    callRef = db.collection("callSessions").doc(callId);
    const now = Date.now();
    await callRef.set({
      callId, scope: "room", mode: "audio", status: "accepted", callerUid,
      participantUids: [callerUid, memberUid], acceptedUids: [memberUid],
      leftUids: [], rejectedUids: [],
      mediaPlaneProvider: CALL_MEDIA_PROVIDER_ID,
      mediaPlaneEnvironment: "emulator",
      mediaPlaneDeploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
      providerMediaConnectedUids: [],
    });
    const event = {
      provider: CALL_MEDIA_PROVIDER_ID, deploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
      eventId: "provider_event_" + randomUUID(), eventType: "participant_connected", callId,
      participantUid: memberUid, connectionId: "connection_" + randomUUID().replace(/-/g, ""), occurredAtMs: now,
    };
    const rawBody = Buffer.from(JSON.stringify(event));
    const timestamp = String(Math.floor(now / 1000));
    headers["content-type"] = "application/json";
    headers["x-x-mood-platform-media-timestamp"] = timestamp;
    headers["x-x-mood-platform-media-signature"] = createHmac("sha256", secret).update(timestamp + ".").update(rawBody).digest("hex");
    const response = makeResponse();
    await receiveCallMediaProviderEvent(makeRequest(rawBody), response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.accepted, true);
    assert.equal((await callRef.get()).data().providerMediaConnectedUids.includes(memberUid), true);
    assert.equal((await callRef.collection("providerMediaIntervals").get()).size, 1);
  } finally {
    if (callRef) await db.recursiveDelete(callRef).catch(() => undefined);
    if (priorFunctionsEmulator === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = priorFunctionsEmulator;
    if (priorSecret === undefined) delete process.env.x_mood_CALL_MEDIA_EVENT_SECRET;
    else process.env.x_mood_CALL_MEDIA_EVENT_SECRET = priorSecret;
  }
});


test("signed media-provider intervals settle an ended room call once in the emulator wallet ledger", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.equal(GROUP_CALL_BILLING_COLLECTION_ENABLED, false, "production group-call collection must remain disabled");
  const priorFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;
  const priorSecret = process.env.x_mood_CALL_MEDIA_EVENT_SECRET;
  const secret = "local-call-media-settlement-secret-32-characters";
  const tag = randomUUID().replace(/-/g, "");
  const callId = "call_media_settlement_" + tag;
  const callerUid = "call_settlement_owner_" + tag;
  const memberUid = "call_settlement_member_" + tag;
  const callRef = db.collection("callSessions").doc(callId);
  const callerRef = db.collection("users").doc(callerUid);
  const memberRef = db.collection("users").doc(memberUid);
  const receiptRef = db.collection("groupCallSettlementReceipts").doc("emulator_call_" + callId);
  const callerConnectedAtMs = Date.now() - 30_000;
  const connectedAtMs = Date.now() - 20_000;
  const disconnectedAtMs = Date.now() - 1_000;
  const policy = {
    policyId: "owner-policy-emulator-settlement", version: 7, active: true,
    audioCoinsPerMinute: 60, videoCoinsPerMinute: 120, updatedAtMs: connectedAtMs - 60_000,
  };
  const connectionIds = {
    caller: "connection_" + tag + "_caller",
    member: "connection_" + tag + "_member",
  };
  const consents = {
    [callerUid]: { consented: true, policyId: policy.policyId, policyVersion: policy.version,
      consentedAt: Timestamp.fromMillis(connectedAtMs - 10_000) },
    [memberUid]: { consented: true, policyId: policy.policyId, policyVersion: policy.version,
      consentedAt: Timestamp.fromMillis(connectedAtMs - 10_000) },
  };
  const ledgerRefs = [callerUid, memberUid].map(uid =>
    db.collection("users").doc(uid).collection("walletLedger")
      .doc("emulator_call_" + callId + "_" + uid));
  const auditQuery = () => db.collection("callMediaProviderAudit").where("callId", "==", callId);
  try {
    process.env.FUNCTIONS_EMULATOR = "true";
    process.env.x_mood_CALL_MEDIA_EVENT_SECRET = secret;
    await Promise.all([
      callerRef.set({ uid: callerUid, coins: 100, accountStatus: "active" }),
      memberRef.set({ uid: memberUid, coins: 100, accountStatus: "active" }),
    ]);
    await callRef.set({
      callId, scope: "room", mode: "audio", status: "accepted", callerUid,
      participantUids: [callerUid, memberUid], acceptedUids: [memberUid],
      leftUids: [], rejectedUids: [], billingConsents: consents,
      groupCallPricingSnapshot: policy,
      usagePolicySnapshot: {
        active: true, quotaWindowMs: 86_400_000, audioCallsPerWindow: 5,
        videoCallsPerWindow: 3, maxCallDurationMs: 300_000,
      },
      mediaPlaneProvider: CALL_MEDIA_PROVIDER_ID,
      mediaPlaneEnvironment: "emulator",
      mediaPlaneDeploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
      providerMediaConnectedUids: [],
    });

    const sendSignedEvent = async (eventType, participantUid, connectionId, eventId, occurredAtMs) => {
      const event = {
        provider: CALL_MEDIA_PROVIDER_ID,
        deploymentId: CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,
        eventId, eventType, callId, participantUid, connectionId, occurredAtMs,
      };
      const rawBody = Buffer.from(JSON.stringify(event));
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", secret).update(timestamp + ".").update(rawBody).digest("hex");
      const headers = {
        "content-type": "application/json",
        "x-x-mood-platform-media-timestamp": timestamp,
        "x-x-mood-platform-media-signature": signature,
      };
      const request = { method: "POST", rawBody, get: name => headers[name.toLowerCase()] ?? null };
      const response = {
        statusCode: 0, body: null, headers: {},
        status(code) { this.statusCode = code; return this; },
        set(name, value) { this.headers[name.toLowerCase()] = value; return this; },
        json(body) { this.body = body; return this; },
        send(body) { this.body = body; return this; },
      };
      await receiveCallMediaProviderEvent(request, response);
      assert.equal(response.statusCode, 200, JSON.stringify(response.body));
      assert.equal(response.body.accepted, true);
    };

    await sendSignedEvent("participant_connected", callerUid, connectionIds.caller, "event_" + tag + "_caller_on", callerConnectedAtMs);
    await sendSignedEvent("participant_connected", memberUid, connectionIds.member, "event_" + tag + "_member_on", connectedAtMs);
    const connectedCall = (await callRef.get()).data();
    assert.equal(connectedCall.connectedAt.toMillis(), connectedAtMs);
    assert.equal(connectedCall.durationStartSource, "signed_media_provider");
    assert.equal(connectedCall.maxDurationEndsAt.toMillis(), connectedAtMs + 300_000);
    assert.deepEqual([...connectedCall.providerMediaConnectedUids].sort(), [callerUid, memberUid].sort());

    await sendSignedEvent("participant_disconnected", callerUid, connectionIds.caller, "event_" + tag + "_caller_off", disconnectedAtMs);
    await sendSignedEvent("participant_disconnected", memberUid, connectionIds.member, "event_" + tag + "_member_off", disconnectedAtMs);
    const intervals = await callRef.collection("providerMediaIntervals").get();
    assert.equal(intervals.size, 2);
    assert.ok(intervals.docs.every(doc => doc.data().status === "disconnected"));
    assert.deepEqual((await callRef.get()).data().providerMediaConnectedUids, []);

    const ended = await endCall.run({
      data: { callId },
      auth: { uid: callerUid, token: { firebase: { sign_in_provider: "password" } } },
    });
    assert.equal(ended.status, "ended");
    const endedCall = (await callRef.get()).data();
    assert.equal(endedCall.billingSettlementStatus, "emulator_simulated");
    assert.equal(endedCall.billingSettlementReceiptId, receiptRef.id);

    const receipt = (await receiptRef.get()).data();
    assert.equal(receipt.status, "simulated_settled");
    assert.equal(receipt.environment, "emulator");
    assert.equal(receipt.provider, CALL_MEDIA_PROVIDER_ID);
    assert.equal(receipt.deploymentId, CALL_MEDIA_EMULATOR_DEPLOYMENT_ID);
    assert.equal(receipt.totalAmount, 60);
    assert.equal(receipt.billableMinutes, 1);
    assert.deepEqual(receipt.participants.map(item => item.amount), [30, 30]);
    assert.ok(receipt.participants.every(item => item.connectedDurationMs === disconnectedAtMs - connectedAtMs));

    const [caller, member, callerLedger, memberLedger] = await Promise.all([
      callerRef.get(), memberRef.get(), ledgerRefs[0].get(), ledgerRefs[1].get(),
    ]);
    assert.equal(caller.data().coins, 70);
    assert.equal(member.data().coins, 70);
    assert.equal(callerLedger.data().type, "group_call_usage_emulator");
    assert.equal(memberLedger.data().type, "group_call_usage_emulator");
    assert.equal(callerLedger.data().amount, -30);
    assert.equal(memberLedger.data().amount, -30);
    assert.equal(callerLedger.data().environment, "emulator");
    assert.equal(memberLedger.data().environment, "emulator");

    const replay = await endCall.run({
      data: { callId },
      auth: { uid: callerUid, token: { firebase: { sign_in_provider: "password" } } },
    });
    assert.equal(replay.idempotentReplay, true);
    assert.equal((await callerRef.get()).data().coins, 70);
    assert.equal((await memberRef.get()).data().coins, 70);
    assert.equal((await receiptRef.get()).data().status, "simulated_settled");
    assert.equal((await Promise.all(ledgerRefs.map(ref => ref.get()))).filter(doc => doc.exists).length, 2);
  } finally {
    const audits = await auditQuery().get();
    await Promise.all([
      db.recursiveDelete(callRef).catch(() => undefined),
      db.recursiveDelete(callerRef).catch(() => undefined),
      db.recursiveDelete(memberRef).catch(() => undefined),
      receiptRef.delete().catch(() => undefined),
      ...audits.docs.map(doc => doc.ref.delete().catch(() => undefined)),
    ]);
    if (priorFunctionsEmulator === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = priorFunctionsEmulator;
    if (priorSecret === undefined) delete process.env.x_mood_CALL_MEDIA_EVENT_SECRET;
    else process.env.x_mood_CALL_MEDIA_EVENT_SECRET = priorSecret;
  }
});
