const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getApps } = require("firebase-admin/app");
if (getApps().length === 0) throw new Error("ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const {
  startCall, respondToCall, markCallConnected, sendCallSignal, getCallSignals, endCall, getActiveCall, getCallIceConfiguration,
  requestRoomCallJoin, respondToRoomCallJoinRequest, consentToRoomCallBilling,
  cleanupExpiredCallSignals,
} = require("../../lib/index");

const db = getFirestore();
const CALL_USAGE_POLICY_REF = db.doc("platformSettings/callUsagePolicy");
const CALL_USAGE_POLICY_FIXTURE = {
  version: 1,
  policy: {
    active: true, quotaWindowMs: 24 * 60 * 60 * 1000,
    audioCallsPerWindow: 5, videoCallsPerWindow: 3,
    maxCallDurationMs: 5 * 60 * 1000,
  },
};
let previousCallUsagePolicy = null;
test.before(async () => {
  previousCallUsagePolicy = await CALL_USAGE_POLICY_REF.get();
  await CALL_USAGE_POLICY_REF.set(CALL_USAGE_POLICY_FIXTURE);
});
test.after(async () => {
  if (previousCallUsagePolicy?.exists) await CALL_USAGE_POLICY_REF.set(previousCallUsagePolicy.data());
  else await CALL_USAGE_POLICY_REF.delete();
});
async function grantCallEntitlements(memberUids) {
  const expiresAt = Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const writes = [];
  for (const memberUid of memberUids) {
    for (const [itemId, category] of [
      ["voice_call_30d", "voice_call"],
      ["video_call_30d", "video_call"],
    ]) {
      writes.push(db.collection("users").doc(memberUid).collection("entitlements").doc(itemId).set({
        itemId, category, status: "active", expiresAt,
      }));
    }
  }
  await Promise.all(writes);
}
const call = (uid, data = {}) => ({ data, auth: { uid, token: {} } });
const uid = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

test("direct call lifecycle enforces membership, callee acceptance, sequenced signaling and termination", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const callerUid = uid("call_caller");
  const calleeUid = uid("call_callee");
  const outsiderUid = uid("call_outsider");
  const chatId = uid("call_chat");
  const callId = uid("call_session");
  const callerRef = db.collection("users").doc(callerUid);
  const calleeRef = db.collection("users").doc(calleeUid);
  const outsiderRef = db.collection("users").doc(outsiderUid);
  const chatRef = db.collection("directChats").doc(chatId);
  const callRef = db.collection("callSessions").doc(callId);

  await Promise.all([
    callerRef.set({ profileCompleted: true, accountStatus: "active", age: 29 }),
    calleeRef.set({ profileCompleted: true, accountStatus: "active", age: 31 }),
    outsiderRef.set({ profileCompleted: true, accountStatus: "active", age: 28 }),
    chatRef.set({ participantUids: [callerUid, calleeUid].sort() }),
  ]);
  await grantCallEntitlements([callerUid, calleeUid]);
  try {
    const started = await startCall.run(call(callerUid, {
      callId, scope: "direct", targetId: chatId, mode: "audio",
    }));
    assert.equal(started.status, "ringing");
    assert.equal((await getActiveCall.run(call(calleeUid))).active, true);
    await assert.rejects(
      () => getCallIceConfiguration.run(call(callerUid, { callId })),
      (error) => error && error.code === "failed-precondition",
      "ICE configuration must fail closed when platform TURN is not configured",
    );
    await assert.rejects(
      () => getCallIceConfiguration.run(call(outsiderUid, { callId })),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: uid("call_overlap"), scope: "direct", targetId: chatId, mode: "audio",
      })),
      (error) => error && error.code === "resource-exhausted",
      "a member cannot be reserved into overlapping active calls",
    );

    await assert.rejects(
      () => sendCallSignal.run(call(outsiderUid, {
        callId, toUid: calleeUid, signal: { kind: "offer", payload: JSON.stringify({ type: "offer", sdp: "v=0" }), sequence: 0 },
      })),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => sendCallSignal.run(call(callerUid, {
        callId, toUid: calleeUid, signal: { kind: "answer", payload: JSON.stringify({ type: "answer", sdp: "v=0" }), sequence: 0 },
      })),
      (error) => error && error.code === "failed-precondition",
    );

    await sendCallSignal.run(call(callerUid, {
      callId, toUid: calleeUid, signal: { kind: "offer", payload: JSON.stringify({ type: "offer", sdp: "v=0" }), sequence: 0 },
    }));
    await respondToCall.run(call(calleeUid, { callId, response: "accept" }));
    await sendCallSignal.run(call(calleeUid, {
      callId, toUid: callerUid, signal: { kind: "answer", payload: JSON.stringify({ type: "answer", sdp: "v=0" }), sequence: 0 },
    }));
    await sendCallSignal.run(call(calleeUid, {
      callId, toUid: callerUid, signal: { kind: "ice", payload: JSON.stringify({ candidate: "candidate:1" }), sequence: 1 },
    }));
    const received = await getCallSignals.run(call(callerUid, { callId, afterSequence: -1 }));
    assert.equal(received.status, "accepted");
    assert.deepEqual(received.signals.map((item) => item.kind), ["answer", "ice"]);
    assert.deepEqual(received.signals.map((item) => item.sequence), [0, 1]);
    const next = await getCallSignals.run(call(callerUid, { callId, afterSignalId: received.nextCursor }));
    assert.deepEqual(next.signals, []);
    assert.equal(next.nextCursor, received.nextCursor);
    const foreignCursor = (await getCallSignals.run(call(calleeUid, { callId }))).nextCursor;
    await assert.rejects(() => getCallSignals.run(call(callerUid, { callId, afterSignalId: foreignCursor })),
      (error) => error && error.code === "invalid-argument");
    await assert.rejects(() => getCallSignals.run(call(callerUid, { callId, afterSignalId: "a".repeat(64) + "_256" })),
      (error) => error && error.code === "invalid-argument");
    // Synthetic isolated Firestore fixture: 101 ordered received signals, so the
    // real callable must return two bounded pages without replaying the cursor.
    const streamId = received.nextCursor.split("_")[0];
    const batch = db.batch();
    const now = Timestamp.now();
    for (let sequence = 2; sequence <= 100; sequence++) {
      batch.create(callRef.collection("signals").doc(`${streamId}_${sequence}`), {
        senderUid: calleeUid, recipientUid: callerUid, kind: "ice", payload: JSON.stringify({candidate:"candidate:"+sequence}),
        sequence, createdAt: now, expiresAt: Timestamp.fromMillis(now.toMillis()+120000),
      });
    }
    await batch.commit();
    const pageOne = await getCallSignals.run(call(callerUid, {callId}));
    assert.equal(pageOne.signals.length,100);
    assert.equal(pageOne.hasMore,true);
    const pageTwo = await getCallSignals.run(call(callerUid, {callId,afterSignalId:pageOne.nextCursor}));
    assert.equal(pageTwo.signals.length,1);
    assert.equal(pageTwo.hasMore,false);
    assert.equal(new Set([...pageOne.signals,...pageTwo.signals].map(x=>x.signalId)).size,101);


    await assert.rejects(
      () => sendCallSignal.run(call(calleeUid, {
        callId, toUid: callerUid, signal: { kind: "ice", payload: JSON.stringify({ candidate: "replay" }), sequence: 1 },
      })),
      (error) => error && error.code === "already-exists",
    );
    const ended = await endCall.run(call(calleeUid, { callId }));
    assert.equal(ended.status, "ended");
    assert.equal((await getActiveCall.run(call(callerUid))).active, false);
    await assert.rejects(
      () => sendCallSignal.run(call(callerUid, {
        callId, toUid: calleeUid, signal: { kind: "ice", payload: JSON.stringify({ candidate: "late" }), sequence: 1 },
      })),
      (error) => error && error.code === "permission-denied",
    );
  } finally {
    await db.recursiveDelete(callRef).catch(() => undefined);
    await Promise.all([
      callerRef, calleeRef, outsiderRef, chatRef,
      db.collection("activeDirectCallMemberLocks").doc(callerUid),
      db.collection("activeDirectCallMemberLocks").doc(calleeUid),
    ].map((ref) => db.recursiveDelete(ref).catch(() => undefined)));
  }
});


test("room group calls reject client P2P signaling and preserve room member lifecycle", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore Emulator is required");
  const callerUid = uid("room_call_caller");
  const firstUid = uid("room_call_first");
  const secondUid = uid("room_call_second");
  const roomId = uid("room_call");
  const callId = uid("room_call_session");
  const roomRef = db.collection("rooms").doc(roomId);
  const rentalId = "rental_" + roomId;
  const rentalRef = db.collection("roomRentals").doc(rentalId);
  const memberRefs = [callerUid, firstUid, secondUid].map((memberUid) =>
    db.collection("users").doc(memberUid));
  const callRef = db.collection("callSessions").doc(callId);
  const roomExpiry = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
  await Promise.all([
    ...memberRefs.map((ref) => ref.set({
      profileCompleted: true, accountStatus: "active", age: 30,
    })),
    roomRef.set({
      roomId, name: "غرفة اختبار المكالمات", ownerUid: callerUid,
      kind: "private", audience: "adult", status: "active", capacity: 5,
      memberCount: 3, isRented: true, rentalId, expiresAt: roomExpiry,
    }),
    rentalRef.set({
      rentalId, roomId, ownerUid: callerUid, status: "active", expiresAt: roomExpiry,
    }),
    ...[callerUid, firstUid, secondUid].map((memberUid) =>
      roomRef.collection("members").doc(memberUid).set({ uid: memberUid, role: "member" })),
  ]);
  await grantCallEntitlements([callerUid, firstUid, secondUid]);
  try {
    const started = await startCall.run(call(callerUid, {
      callId, scope: "room", targetId: roomId, mode: "video",
    }));
    assert.equal(started.participantUids.length, 3);
    assert.equal((await callRef.get()).data().rentalId, rentalId, "group call persists only the exact verified rental identity");
    const acceptFirst = () => respondToCall.run(call(firstUid, {callId,response:"accept"}));
    const pendingMemberRef = roomRef.collection("members").doc(secondUid);
    const pendingUserRef = db.collection("users").doc(secondUid);
    await pendingMemberRef.delete();
    await assert.rejects(acceptFirst, error => error?.code === "permission-denied", "pending invitee membership must be rechecked");
    await pendingMemberRef.set({uid:secondUid,role:"member"});
    await pendingUserRef.update({accountStatus:"suspended"});
    await assert.rejects(acceptFirst, error => error?.code === "permission-denied", "pending invitee account must remain active");
    await pendingUserRef.update({accountStatus:"active"});
    await pendingUserRef.update({blockedUids:[callerUid]});
    await assert.rejects(acceptFirst, error => error?.code === "permission-denied", "updated block before acceptance must deny");
    await pendingUserRef.update({blockedUids:[]});
    await rentalRef.update({status:"closed"});
    await assert.rejects(acceptFirst, error => error?.code === "failed-precondition", "inactive exact rental must deny");
    await rentalRef.update({status:"active"});
    await roomRef.update({kind:"public"});
    await assert.rejects(acceptFirst, error => error?.code === "failed-precondition", "public room must deny acceptance");
    await roomRef.update({kind:"private"});
    await callRef.update({rentalId:"different_"+rentalId});
    await assert.rejects(acceptFirst, error => error?.code === "failed-precondition", "missing or nonmatching persisted rental must deny");
    await callRef.update({rentalId});
    assert.equal((await callRef.get()).data().status,"ringing");
    assert.deepEqual((await callRef.get()).data().acceptedUids,[]);

    await assert.rejects(
      () => sendCallSignal.run(call(callerUid, {
        callId, toUid: firstUid,
        signal: { kind: "offer", payload: JSON.stringify({ type: "offer", sdp: "v=0" }), sequence: 0 },
      })),
      (error) => error && error.code === "failed-precondition",
      "room calls must not create peer-to-peer SDP offers",
    );
    await respondToCall.run(call(firstUid, { callId, response: "accept" }));
    await respondToCall.run(call(secondUid, { callId, response: "accept" }));

    await assert.rejects(
      () => sendCallSignal.run(call(callerUid, {
        callId, toUid: secondUid,
        signal: { kind: "ice", payload: JSON.stringify({ candidate: "candidate:2" }), sequence: 0 },
      })),
      (error) => error && error.code === "failed-precondition",
      "room calls must not expose peer-to-peer ICE signaling",
    );
    await assert.rejects(
      () => getCallSignals.run(call(firstUid, { callId, afterSequence: -1 })),
      (error) => error && error.code === "failed-precondition",
      "room calls must not expose a client peer-signaling stream",
    );
    await assert.rejects(
      () => getCallIceConfiguration.run(call(firstUid, { callId })),
      (error) => error && error.code === "failed-precondition",
      "group ICE configuration is private to the platform-owned SFU",
    );
    await assert.rejects(
      () => markCallConnected.run(call(firstUid, { callId })),
      (error) => error && error.code === "failed-precondition",
      "client connectivity reports cannot start the group-call timer",
    );
    assert.equal((await callRef.collection("signals").get()).size, 0,
      "no room-call P2P signaling documents may be persisted");

    const left = await endCall.run(call(firstUid, { callId }));
    assert.equal(left.status, "accepted");
    const leftAtMs = (await callRef.get()).data()?.participantLeftAtMs?.[firstUid];
    assert.ok(Number.isSafeInteger(leftAtMs), "server leave timestamp is recorded for provider interval closure");
    assert.equal((await getActiveCall.run(call(firstUid))).active, false);
    assert.equal((await getActiveCall.run(call(secondUid))).active, true);
    assert.equal((await getActiveCall.run(call(callerUid))).active, true);
    await endCall.run(call(callerUid, { callId }));
    assert.equal((await getActiveCall.run(call(secondUid))).active, false);
  } finally {
    await db.recursiveDelete(callRef).catch(() => undefined);
    await db.recursiveDelete(roomRef).catch(() => undefined);
    await rentalRef.delete().catch(() => undefined);
    await Promise.all([
      ...memberRefs,
      ...[callerUid, firstUid, secondUid].map((memberUid) =>
        db.collection("activeRoomGroupCallMemberLocks").doc(memberUid)),
    ].map((ref) => db.recursiveDelete(ref).catch(() => undefined)));
  }
});

test("fixed group-call maxima ignore room capacity and group locks do not block direct calls", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const callerUid = uid("fixed_group_caller");
  const groupUids = Array.from({ length: 4 }, (_, index) => uid("fixed_group_member_" + index));
  const allGroupUids = [callerUid, ...groupUids];
  const directPeerOne = uid("fixed_direct_peer_one");
  const directPeerTwo = uid("fixed_direct_peer_two");
  const roomId = uid("fixed_group_room");
  const roomIdTwo = uid("fixed_second_group_room");
  const callId = uid("fixed_group_audio_call");
  const directCallId = uid("direct_during_group_call");
  const incomingDirectCallId = uid("incoming_direct_during_group_call");
  const secondGroupCallId = uid("second_group_call_blocked");
  const roomRef = db.collection("rooms").doc(roomId);
  const roomRefTwo = db.collection("rooms").doc(roomIdTwo);
  const rentalId = "rental_" + roomId;
  const rentalIdTwo = "rental_" + roomIdTwo;
  const rentalRef = db.collection("roomRentals").doc(rentalId);
  const rentalRefTwo = db.collection("roomRentals").doc(rentalIdTwo);
  const groupCallRef = db.collection("callSessions").doc(callId);
  const directChatOneId = uid("fixed_direct_chat_one");
  const directChatTwoId = uid("fixed_direct_chat_two");
  const directChatOne = db.collection("directChats").doc(directChatOneId);
  const directChatTwo = db.collection("directChats").doc(directChatTwoId);
  const allUsers = [...allGroupUids, directPeerOne, directPeerTwo];
  const userRefs = allUsers.map((memberUid) => db.collection("users").doc(memberUid));
  const roomExpiry = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
  await Promise.all([
    ...userRefs.map((ref) => ref.set({
      profileCompleted: true, accountStatus: "active", age: 30,
    })),
    // Deliberately keep room.capacity below the group-call maximum:
    // call admission is governed by the fixed call limit, not room.capacity.
    roomRef.set({
      roomId, name: "fixed-capacity-call-room", ownerUid: callerUid,
      kind: "private", audience: "adult", status: "active", capacity: 2,
      memberCount: 5, isRented: true, rentalId, expiresAt: roomExpiry,
    }),
    rentalRef.set({
      rentalId, roomId, ownerUid: callerUid, status: "active", expiresAt: roomExpiry,
    }),
    ...allGroupUids.map((memberUid) =>
      roomRef.collection("members").doc(memberUid).set({ uid: memberUid, role: "member" })),
    roomRefTwo.set({
      roomId: roomIdTwo, name: "second-group-room", ownerUid: directPeerTwo,
      kind: "private", audience: "adult", status: "active", capacity: 2,
      memberCount: 2, isRented: true, rentalId: rentalIdTwo, expiresAt: roomExpiry,
    }),
    rentalRefTwo.set({
      rentalId: rentalIdTwo, roomId: roomIdTwo, ownerUid: directPeerTwo,
      status: "active", expiresAt: roomExpiry,
    }),
    roomRefTwo.collection("members").doc(directPeerTwo).set({ uid: directPeerTwo, role: "owner" }),
    roomRefTwo.collection("members").doc(groupUids[0]).set({ uid: groupUids[0], role: "member" }),
    directChatOne.set({ participantUids: [groupUids[0], directPeerOne].sort() }),
    directChatTwo.set({ participantUids: [groupUids[1], directPeerTwo].sort() }),
  ]);
  await grantCallEntitlements(allUsers);
  try {
    const started = await startCall.run(call(callerUid, {
      callId, scope: "room", targetId: roomId, mode: "audio",
    }));
    assert.equal(started.participantUids.length, 5,
      "audio group call supports five participants even when room.capacity is two");
    await assert.rejects(() => startCall.run(call(groupUids[0], {
      callId: secondGroupCallId, scope: "room", targetId: roomIdTwo, mode: "audio",
    })), (error) => error && error.code === "resource-exhausted", "pending invitation reserves the group slot before acceptance");
    await respondToCall.run(call(groupUids[1], { callId, response: "accept" }));
    await assert.rejects(() => startCall.run(call(groupUids[0], {
      callId: secondGroupCallId, scope: "room", targetId: roomIdTwo, mode: "audio",
    })), (error) => error && error.code === "resource-exhausted", "another participant's acceptance does not release pending invitation");
    await respondToCall.run(call(groupUids[0], { callId, response: "accept" }));

    await assert.rejects(
      () => startCall.run(call(groupUids[0], {
        callId: secondGroupCallId, scope: "room", targetId: roomIdTwo, mode: "audio",
      })),
      (error) => error && error.code === "resource-exhausted",
      "a member already added to a group call cannot start or join another group call",
    );

    const outgoingDirect = await startCall.run(call(groupUids[0], {
      callId: directCallId, scope: "direct", targetId: directChatOneId, mode: "audio",
    }));
    assert.equal(outgoingDirect.status, "ringing",
      "group-call membership must not block an outgoing one-to-one call");
    await respondToCall.run(call(directPeerOne, { callId: directCallId, response: "accept" }));
    assert.equal((await getActiveCall.run(call(groupUids[0]))).scope, "direct");
    await endCall.run(call(groupUids[0], { callId: directCallId }));
    const groupAfterOutgoing = await getActiveCall.run(call(groupUids[0]));
    assert.equal(groupAfterOutgoing.active, true);
    assert.equal(groupAfterOutgoing.scope, "room");

    const incomingDirect = await startCall.run(call(directPeerTwo, {
      callId: incomingDirectCallId, scope: "direct", targetId: directChatTwoId, mode: "video",
    }));
    assert.equal(incomingDirect.status, "ringing");
    await respondToCall.run(call(groupUids[1], { callId: incomingDirectCallId, response: "accept" }));
    assert.equal((await getActiveCall.run(call(groupUids[1]))).scope, "direct",
      "a group-call participant may answer an incoming one-to-one call");
    await endCall.run(call(groupUids[1], { callId: incomingDirectCallId }));
    assert.equal((await getActiveCall.run(call(groupUids[1]))).scope, "room");

    await endCall.run(call(callerUid, { callId }));
    assert.equal((await getActiveCall.run(call(groupUids[0]))).active, false);
  } finally {
    await Promise.all([
      db.recursiveDelete(groupCallRef).catch(() => undefined),
      db.recursiveDelete(roomRef).catch(() => undefined),
      db.recursiveDelete(roomRefTwo).catch(() => undefined),
      rentalRef.delete().catch(() => undefined),
      rentalRefTwo.delete().catch(() => undefined),
      directChatOne.delete().catch(() => undefined),
      directChatTwo.delete().catch(() => undefined),
      ...allUsers.map((memberUid) => db.recursiveDelete(db.collection("users").doc(memberUid)).catch(() => undefined)),
      ...allUsers.flatMap((memberUid) => [
        db.collection("activeCallMemberLocks").doc(memberUid),
        db.collection("activeDirectCallMemberLocks").doc(memberUid),
        db.collection("activeRoomGroupCallMemberLocks").doc(memberUid),
      ].map((ref) => db.recursiveDelete(ref).catch(() => undefined))),
      ...[callId, directCallId, incomingDirectCallId, secondGroupCallId].map((id) =>
        db.recursiveDelete(db.collection("callSessions").doc(id)).catch(() => undefined)),
    ]);
  }
});

test("group room calls fail closed for public rooms and missing or expired rentals", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const callerUid = uid("room_call_rental_guard");
  const roomId = uid("room_call_rental_guard_room");
  const callIds = [
    uid("public_room_call"), uid("missing_rental_call"),
    uid("inactive_rental_call"), uid("expired_rental_call"),
  ];
  const callerRef = db.collection("users").doc(callerUid);
  const roomRef = db.collection("rooms").doc(roomId);
  const rentalId = "rental_" + roomId;
  const rentalRef = db.collection("roomRentals").doc(rentalId);
  await Promise.all([
    callerRef.set({ profileCompleted: true, accountStatus: "active", age: 30 }),
    roomRef.set({
      roomId, ownerUid: callerUid, kind: "public", status: "active",
      isRented: false, capacity: 5,
    }),
    roomRef.collection("members").doc(callerUid).set({ uid: callerUid, role: "owner" }),
  ]);
  try {
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: callIds[0], scope: "room", targetId: roomId, mode: "audio",
      })),
      (error) => error && error.code === "failed-precondition",
    );

    const future = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
    await roomRef.update({
      kind: "private", isRented: true, rentalId, expiresAt: future,
    });
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: callIds[1], scope: "room", targetId: roomId, mode: "audio",
      })),
      (error) => error && error.code === "failed-precondition",
    );

    await rentalRef.set({
      rentalId, roomId, ownerUid: callerUid, status: "grace_period",
      expiresAt: future,
    });
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: callIds[2], scope: "room", targetId: roomId, mode: "audio",
      })),
      (error) => error && error.code === "failed-precondition",
    );

    await rentalRef.update({
      status: "active", expiresAt: Timestamp.fromMillis(Date.now() - 1000),
    });
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: callIds[2], scope: "room", targetId: roomId, mode: "audio",
      })),
      (error) => error && error.code === "failed-precondition",
    );

    for (const callId of callIds) {
      assert.equal((await db.collection("callSessions").doc(callId).get()).exists, false);
    }
  } finally {
    await Promise.all([
      callerRef.delete().catch(() => undefined),
      db.recursiveDelete(roomRef).catch(() => undefined),
      rentalRef.delete().catch(() => undefined),
    ]);
  }
});


test("expired ringing calls never expose stored signaling or ICE configuration", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const memberUid = uid("expired_call_member");
  const signalsCallId = uid("expired_signals_call");
  const iceCallId = uid("expired_ice_call");
  const expiredAt = Timestamp.fromMillis(Date.now() - 1000);
  const signalsCallRef = db.collection("callSessions").doc(signalsCallId);
  const iceCallRef = db.collection("callSessions").doc(iceCallId);

  await Promise.all([
    signalsCallRef.set({
      callId: signalsCallId, status: "ringing", callerUid: uid("expired_caller"),
      participantUids: [memberUid], acceptedUids: [], rejectedUids: [], leftUids: [],
      expiresAt: expiredAt,
    }),
    iceCallRef.set({
      callId: iceCallId, status: "ringing", callerUid: uid("expired_ice_caller"),
      participantUids: [memberUid], acceptedUids: [], rejectedUids: [], leftUids: [],
      expiresAt: expiredAt,
    }),
    signalsCallRef.collection("signals").doc("expired_signal_fixture").set({
      senderUid: uid("expired_sender"), recipientUid: memberUid, kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "must-not-be-served" }),
      sequence: 0, createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    }),
  ]);

  try {
    const result = await getCallSignals.run(call(memberUid, { callId: signalsCallId }));
    assert.equal(result.status, "missed");
    assert.deepEqual(result.signals, []);
    assert.equal((await signalsCallRef.get()).data().status, "missed");

    await assert.rejects(
      () => getCallIceConfiguration.run(call(memberUid, { callId: iceCallId })),
      (error) => error && error.code === "deadline-exceeded",
      "expired ringing calls must not receive fresh ICE configuration",
    );
    assert.equal((await iceCallRef.get()).data().status, "missed");
  } finally {
    await Promise.all([
      db.recursiveDelete(signalsCallRef).catch(() => undefined),
      db.recursiveDelete(iceCallRef).catch(() => undefined),
    ]);
  }
});


test("server enforces rolling audio and video attempt quotas without charging retries", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const callerUid = uid("call_quota_caller");
  const calleeUid = uid("call_quota_callee");
  const chatId = uid("call_quota_chat");
  const firstCallId = uid("call_quota_first");
  const callerRef = db.collection("users").doc(callerUid);
  const calleeRef = db.collection("users").doc(calleeUid);
  const chatRef = db.collection("directChats").doc(chatId);
  const quotaRef = db.collection("callQuotaWindows").doc(callerUid);
  const callRef = db.collection("callSessions").doc(firstCallId);
  const now = Date.now();

  await Promise.all([
    callerRef.set({ profileCompleted: true, accountStatus: "active", age: 29 }),
    calleeRef.set({ profileCompleted: true, accountStatus: "active", age: 31 }),
    chatRef.set({ participantUids: [callerUid, calleeUid].sort() }),
    quotaRef.set({
      attempts: [
        ...Array.from({ length: 4 }, (_, index) => ({
          callId: uid("prior_audio"),
          mode: "audio",
          startedAtMs: now - (index + 1) * 60_000,
        })),
        ...Array.from({ length: 3 }, (_, index) => ({
          callId: uid("prior_video"),
          mode: "video",
          startedAtMs: now - (index + 1) * 60_000,
        })),
        {
          callId: uid("expired_audio"),
          mode: "audio",
          startedAtMs: now - 24 * 60 * 60 * 1000 - 1,
        },
      ],
    }),
  ]);
  await grantCallEntitlements([callerUid, calleeUid]);

  try {
    const started = await startCall.run(call(callerUid, {
      callId: firstCallId, scope: "direct", targetId: chatId, mode: "audio",
    }));
    assert.equal(started.status, "ringing");
    const replay = await startCall.run(call(callerUid, {
      callId: firstCallId, scope: "direct", targetId: chatId, mode: "audio",
    }));
    assert.equal(replay.idempotentReplay, true);

    const afterStart = (await quotaRef.get()).data().attempts;
    assert.equal(afterStart.length, 8, "expired attempts are pruned and the idempotent replay is not charged twice");
    assert.equal(afterStart.filter((attempt) => attempt.mode === "audio").length, 5);
    assert.equal(afterStart.filter((attempt) => attempt.mode === "video").length, 3);

    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: uid("audio_over_limit"), scope: "direct", targetId: chatId, mode: "audio",
      })),
      (error) => error && error.code === "resource-exhausted",
      "a sixth audio attempt inside the rolling 24-hour window must be rejected",
    );

    await endCall.run(call(callerUid, { callId: firstCallId }));
    await assert.rejects(
      () => startCall.run(call(callerUid, {
        callId: uid("video_over_limit"), scope: "direct", targetId: chatId, mode: "video",
      })),
      (error) => error && error.code === "resource-exhausted",
      "a fourth video attempt inside the rolling 24-hour window must be rejected",
    );
  } finally {
    await Promise.all([
      db.recursiveDelete(callRef).catch(() => undefined),
      db.recursiveDelete(callerRef).catch(() => undefined),
      db.recursiveDelete(calleeRef).catch(() => undefined),
      db.recursiveDelete(chatRef).catch(() => undefined),
      db.recursiveDelete(quotaRef).catch(() => undefined),
      db.recursiveDelete(db.collection("activeDirectCallMemberLocks").doc(callerUid)).catch(() => undefined),
      db.recursiveDelete(db.collection("activeDirectCallMemberLocks").doc(calleeUid)).catch(() => undefined),
    ]);
  }
});


test("server starts a non-resettable five-minute call ceiling only after both endpoints report connected", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const callerUid = uid("call_timer_caller");
  const calleeUid = uid("call_timer_callee");
  const callId = uid("call_timer_session");
  const callRef = db.collection("callSessions").doc(callId);
  const callerLock = db.collection("activeDirectCallMemberLocks").doc(callerUid);
  const calleeLock = db.collection("activeDirectCallMemberLocks").doc(calleeUid);
  await callRef.set({
    callId, scope: "direct", lockCollectionVersion: 2, status: "accepted", callerUid,
    participantUids: [callerUid, calleeUid], acceptedUids: [calleeUid],
    rejectedUids: [], leftUids: [], connectedUids: [],
    usagePolicySnapshot: CALL_USAGE_POLICY_FIXTURE.policy,
    usagePolicyVersion: CALL_USAGE_POLICY_FIXTURE.version,
  });
  await Promise.all([
    callerLock.set({ callId, status: "active" }),
    calleeLock.set({ callId, status: "active" }),
  ]);
  try {
    const callerReport = await markCallConnected.run(call(callerUid, { callId }));
    assert.equal(callerReport.connected, false);
    const calleeReport = await markCallConnected.run(call(calleeUid, { callId }));
    assert.equal(calleeReport.connected, true);
    assert.ok(calleeReport.maxDurationEndsAtMs - calleeReport.connectedAtMs === 5 * 60 * 1000);
    const replay = await markCallConnected.run(call(callerUid, { callId }));
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.maxDurationEndsAtMs, calleeReport.maxDurationEndsAtMs);

    await callRef.update({
      maxDurationEndsAt: Timestamp.fromMillis(Date.now() - 1),
    });
    await assert.rejects(
      () => markCallConnected.run(call(calleeUid, { callId })),
      (error) => error && error.code === "deadline-exceeded",
      "a reconnect confirmation must not revive a call after its server deadline",
    );
    assert.equal((await getActiveCall.run(call(callerUid))).active, false);
    const ended = (await callRef.get()).data();
    assert.equal(ended.status, "ended");
    assert.equal(ended.endReason, "maximum_duration_reached");
    assert.equal((await callerLock.get()).exists, false);
    assert.equal((await calleeLock.get()).exists, false);
    await assert.rejects(
      () => markCallConnected.run(call(calleeUid, { callId })),
      (error) => error && error.code === "failed-precondition",
    );
  } finally {
    await Promise.all([
      db.recursiveDelete(callRef).catch(() => undefined),
      db.recursiveDelete(callerLock).catch(() => undefined),
      db.recursiveDelete(calleeLock).catch(() => undefined),
    ]);
  }
});


test("group audio and video use fixed participant maxima independently of room capacity", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const fixtures = [];
  async function seedRoom(prefix, count, capacity) {
    const roomId = uid(prefix + "_room");
    const callId = uid(prefix + "_session");
    const ownerUid = uid(prefix + "_owner");
    const memberUids = [ownerUid, ...Array.from({ length: count - 1 }, () => uid(prefix + "_member"))];
    const rentalId = "rental_" + roomId;
    const roomRef = db.collection("rooms").doc(roomId);
    const rentalRef = db.collection("roomRentals").doc(rentalId);
    const callRef = db.collection("callSessions").doc(callId);
    const expiresAt = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
    await Promise.all([
      ...memberUids.map((memberUid) => db.collection("users").doc(memberUid).set({
        profileCompleted: true, accountStatus: "active", age: 30,
      })),
      roomRef.set({
        roomId, name: prefix, ownerUid, kind: "private", audience: "adult",
        status: "active", capacity, memberCount: count, isRented: true,
        rentalId, expiresAt,
      }),
      rentalRef.set({ rentalId, roomId, ownerUid, status: "active", expiresAt }),
      ...memberUids.map((memberUid) =>
        roomRef.collection("members").doc(memberUid).set({ uid: memberUid, role: "member" })),
    ]);
    await grantCallEntitlements(memberUids);
    const fixture = { roomId, callId, ownerUid, memberUids, roomRef, rentalRef, callRef };
    fixtures.push(fixture);
    return fixture;
  }

  try {
    for (const count of [2, 4, 5, 7, 9]) {
      const capacity = count === 5 ? 2 : Math.max(5, count);
      const audio = await seedRoom("group_audio_" + count, count, capacity);
      const started = await startCall.run(call(audio.ownerUid, {
        callId: audio.callId, scope: "room", targetId: audio.roomId, mode: "audio",
      }));
      assert.equal(started.participantUids.length, Math.min(count, 5),
        "audio group-call maximum is five total participants, independent of room.capacity");
      assert.ok(started.participantUids.includes(audio.ownerUid),
        "audio call always includes its creator");
    }

    const audioOverLimit = await seedRoom("group_audio_over_limit", 6, 8);
    const audioCapped = await startCall.run(call(audioOverLimit.ownerUid, {
      callId: audioOverLimit.callId, scope: "room", targetId: audioOverLimit.roomId, mode: "audio",
    }));
    assert.equal(audioCapped.participantUids.length, 5,
      "six eligible room members still produce a five-person audio call, never a sixth participant");

    const videoFour = await seedRoom("group_video_four", 4, 2);
    const videoStarted = await startCall.run(call(videoFour.ownerUid, {
      callId: videoFour.callId, scope: "room", targetId: videoFour.roomId, mode: "video",
    }));
    assert.equal(videoStarted.participantUids.length, 4,
      "video group-call maximum is four total participants, independent of room.capacity");
    assert.ok(videoStarted.participantUids.includes(videoFour.ownerUid),
      "video call always includes its creator");

    const videoFive = await seedRoom("group_video_five", 5, 2);
    const videoCapped = await startCall.run(call(videoFive.ownerUid, {
      callId: videoFive.callId, scope: "room", targetId: videoFive.roomId, mode: "video",
    }));
    assert.equal(videoCapped.participantUids.length, 4,
      "five eligible room members still produce a four-person video call, never a fifth participant");
  } finally {
    for (const fixture of fixtures) {
      await Promise.all([
        db.recursiveDelete(fixture.callRef).catch(() => undefined),
        db.recursiveDelete(fixture.roomRef).catch(() => undefined),
        fixture.rentalRef.delete().catch(() => undefined),
        ...fixture.memberUids.map((memberUid) => Promise.all([
          db.recursiveDelete(db.collection("users").doc(memberUid)).catch(() => undefined),
          db.collection("activeRoomGroupCallMemberLocks").doc(memberUid).delete().catch(() => undefined),
        ])),
      ]);
    }
  }
});

test("room-call join admission requires creator approval and version-bound consent from both parties", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const creatorUid = uid("room_join_creator");
  const requesterUid = uid("room_join_requester");
  const roomId = uid("room_join_room");
  const callId = uid("room_join_call");
  const rentalId = "rental_" + roomId;
  const expiresAt = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
  const roomRef = db.collection("rooms").doc(roomId);
  const rentalRef = db.collection("roomRentals").doc(rentalId);
  const callRef = db.collection("callSessions").doc(callId);
  const creatorRef = db.collection("users").doc(creatorUid);
  const requesterRef = db.collection("users").doc(requesterUid);
  const creatorLock = db.collection("activeRoomGroupCallMemberLocks").doc(creatorUid);
  const requesterLock = db.collection("activeRoomGroupCallMemberLocks").doc(requesterUid);
  const pricingSnapshot = {
    active: true, policyId: "owner-policy-test-v1", version: 1,
    audioCoinsPerMinute: 2, videoCoinsPerMinute: 3,
  };
  await Promise.all([
    creatorRef.set({ profileCompleted: true, accountStatus: "active", age: 30, blockedUids: [] }),
    requesterRef.set({ profileCompleted: true, accountStatus: "active", age: 29, blockedUids: [] }),
    roomRef.set({
      roomId, ownerUid: creatorUid, kind: "private", status: "active",
      isRented: true, rentalId, capacity: 4, expiresAt,
    }),
    rentalRef.set({ rentalId, roomId, ownerUid: creatorUid, status: "active", expiresAt }),
    roomRef.collection("members").doc(requesterUid).set({ uid: requesterUid, role: "member" }),
    roomRef.collection("members").doc(creatorUid).set({ uid: creatorUid, role: "owner" }),
    callRef.set({
      callId, scope: "room", lockCollectionVersion: 2, targetId: roomId, rentalId, mode: "audio",
      callerUid: creatorUid, status: "accepted",
      participantUids: [creatorUid], acceptedUids: [creatorUid],
      rejectedUids: [], leftUids: [], groupCallPricingSnapshot: pricingSnapshot,
      maxDurationEndsAt: expiresAt,
    }),
    creatorLock.set({ callId, status: "active" }),
  ]);
  try {
    const requested = await requestRoomCallJoin.run(call(requesterUid, { callId }));
    assert.equal(requested.requested, true);
    assert.equal(requested.idempotentReplay, false);

    await assert.rejects(
      () => respondToRoomCallJoinRequest.run(call(creatorUid, {
        callId, requesterUid, decision: "approve",
      })),
      (error) => error && error.code === "failed-precondition",
      "approval must fail until both creator and requester consent to the snapshotted price",
    );
    assert.deepEqual((await callRef.get()).data().participantUids, [creatorUid]);

    await consentToRoomCallBilling.run(call(creatorUid, { callId, consent: true }));
    const requesterConsent = await consentToRoomCallBilling.run(call(requesterUid, {
      callId, consent: true,
    }));
    assert.equal(requesterConsent.consented, true);
    assert.equal(requesterConsent.policyVersion, pricingSnapshot.version);

    await assert.rejects(
      () => respondToRoomCallJoinRequest.run(call(creatorUid, {
        callId, requesterUid, decision: "approve",
      })),
      (error) => error && error.code === "failed-precondition",
      "approval must fail when the creator or late joiner lacks an active call entitlement",
    );
    assert.deepEqual((await callRef.get()).data().participantUids, [creatorUid]);
    assert.equal((await requesterLock.get()).exists, false);

    await grantCallEntitlements([creatorUid, requesterUid]);
    const creatorMember = roomRef.collection("members").doc(creatorUid);
    await creatorMember.delete();
    await assert.rejects(() => respondToRoomCallJoinRequest.run(call(creatorUid, {callId, requesterUid, decision:"approve"})),
      error => error?.code === "permission-denied", "late join approval must revalidate existing creator membership");
    await creatorMember.set({uid:creatorUid,role:"owner"});
    const approved = await respondToRoomCallJoinRequest.run(call(creatorUid, {
      callId, requesterUid, decision: "approve",
    }));
    assert.equal(approved.approved, true);
    const finalCall = (await callRef.get()).data();
    assert.ok(finalCall.participantUids.includes(requesterUid));
    assert.ok(finalCall.acceptedUids.includes(requesterUid));
    assert.equal((await requesterLock.get()).data().callId, callId);
    assert.equal((await callRef.collection("joinRequests").doc(requesterUid).get()).data().status, "approved");
  } finally {
    await Promise.all([
      db.recursiveDelete(callRef).catch(() => undefined),
      db.recursiveDelete(roomRef).catch(() => undefined),
      rentalRef.delete().catch(() => undefined),
      db.recursiveDelete(creatorRef).catch(() => undefined),
      db.recursiveDelete(requesterRef).catch(() => undefined),
      creatorLock.delete().catch(() => undefined),
      requesterLock.delete().catch(() => undefined),
    ]);
  }
});


test("duration-expiry scheduler filters accepted calls so old terminal records cannot starve active expirations", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const now = Date.now();
  const olderDeadline = Timestamp.fromMillis(now - 120000);
  const acceptedDeadline = Timestamp.fromMillis(now - 60000);
  const oldEndedRefs = Array.from({ length: 205 }, (_, index) =>
    db.collection("callSessions").doc(uid(`ended_before_expiry_${index}`)));
  const acceptedRef = db.collection("callSessions").doc(uid("accepted_expiry_target"));
  const batch = db.batch();
  for (const ref of oldEndedRefs) {
    batch.set(ref, {
      callId: ref.id, scope: "room", mode: "audio", status: "ended",
      maxDurationEndsAt: olderDeadline, signalsCleanedAt: true,
      participantUids: [], acceptedUids: [], leftUids: [], rejectedUids: [],
      createdAt: Timestamp.fromMillis(now),
    });
  }
  batch.set(acceptedRef, {
    callId: acceptedRef.id, scope: "room", mode: "audio", status: "accepted",
    maxDurationEndsAt: acceptedDeadline, signalsCleanedAt: true,
    participantUids: [], acceptedUids: [], leftUids: [], rejectedUids: [],
    createdAt: Timestamp.fromMillis(now),
  });
  await batch.commit();
  try {
    await cleanupExpiredCallSignals.run();
    const expired = await acceptedRef.get();
    assert.equal(expired.data().status, "ended");
    assert.equal(expired.data().endReason, "maximum_duration_reached");
    const terminalSample = await oldEndedRefs[0].get();
    assert.equal(terminalSample.data().status, "ended");
  } finally {
    await Promise.all([
      acceptedRef.delete().catch(() => undefined),
      ...oldEndedRefs.map((ref) => ref.delete().catch(() => undefined)),
    ]);
  }
});
