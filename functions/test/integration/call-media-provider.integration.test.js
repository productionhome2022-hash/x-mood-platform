const test = require("node:test");
const assert = require("node:assert/strict");
const { initializeApp, getApps } = require("firebase-admin/app");
if (getApps().length === 0) initializeApp();
const { getFirestore } = require("firebase-admin/firestore");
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
  });
  try {
    const connected = providerEvent(base, "participant_connected", base.eventId, now);
    const opened = await applyCallMediaProviderEvent({ event: connected, payloadHash: "a".repeat(64) });
    assert.deepEqual(opened, { accepted: true, duplicate: false });
    const intervalRef = callRef.collection("providerMediaIntervals")
      .doc(callMediaProviderIntervalDocumentId(connected));
    assert.equal((await intervalRef.get()).data().status, "connected");
    assert.equal((await callRef.get()).data().providerMediaConnectedUids.includes(memberUid), true);

    const leftAtMs = now + 1000;
    await callRef.update({
      acceptedUids: [], leftUids: [memberUid],
      participantLeftAtMs: { [memberUid]: leftAtMs },
    });
    const disconnect = providerEvent(base, "participant_disconnected", "event_" + tag + "_0002", now + 3000);
    const closed = await applyCallMediaProviderEvent({ event: disconnect, payloadHash: "b".repeat(64) });
    assert.deepEqual(closed, { accepted: true, duplicate: false });
    const interval = (await intervalRef.get()).data();
    assert.equal(interval.status, "disconnected");
    assert.equal(interval.endedAtMs, leftAtMs);
    assert.equal((await callRef.get()).data().providerMediaConnectedUids.includes(memberUid), false);

    const duplicate = await applyCallMediaProviderEvent({ event: disconnect, payloadHash: "b".repeat(64) });
    assert.deepEqual(duplicate, { accepted: true, duplicate: true });
    const conflict = providerEvent(base, "participant_disconnected", "event_" + tag + "_0002", now + 4000);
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
      "participant_connected", "event_" + tag + "_0003", now + 5000,
    );
    await assert.rejects(
      () => applyCallMediaProviderEvent({ event: wrongDeployment, payloadHash: "d".repeat(64) }),
      /CALL_PARTICIPANT_NOT_ACTIVE_OR_MEDIA_DEPLOYMENT_MISMATCH/,
    );

    const audits = await db.collection("callMediaProviderAudit").where("callId", "==", callId).get();
    assert.equal(audits.size, 2);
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
