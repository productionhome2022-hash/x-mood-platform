"use strict";
// Exact verified Firestore-only actual direct-call signaling callables, no provider operation.
const {requireVerifiedAdminSdkRoute}=require("../../scripts/verified-firebase-admin-sdk-preflight.cjs");
const route=requireVerifiedAdminSdkRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackage=(p)=>assert.equal(read(p+"/package.json").version,lock.packages[p].version);
for(const p of ["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library"])exactPackage(p);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
let credentialAttempts=0;
const attemptedMethods=[];
function denyAttempt(label) {
 return function() {
  credentialAttempts+=1;
  attemptedMethods.push(label);
  throw new Error("FORBIDDEN_CREDENTIAL_DISCOVERY_OR_TOKEN_ATTEMPT");
 };
}
// Throw-only sentinels detect an attempted credential discovery or fetch.
// They never manufacture credentials, change the provider endpoint, return a
// token or alter Admin SDK's official credential type. No fallback is allowed.
const seen=new Set();
for(const mod of ["firebase-admin/app","firebase-admin/firestore","@google-cloud/firestore","@google-cloud/firestore-api","google-gax"]){
 const req=createRequire(require.resolve(mod));
 const resolved=req.resolve("google-auth-library");
 if(seen.has(resolved))continue;
 seen.add(resolved);
 const {GoogleAuth}=req("google-auth-library");
 for(const method of ["getApplicationDefault","getApplicationDefaultAsync","getClient","getAccessToken","getCredentials","getProjectId","getIdTokenClient","_getApplicationDefaultAsync"]){
  if(typeof GoogleAuth.prototype[method]==="function")Object.defineProperty(GoogleAuth.prototype,method,{value:denyAttempt("GoogleAuth:"+mod+":"+method),writable:false,configurable:false});
 }
}
assert.equal(seen.size,3,"All locked Firebase Admin/Firestore/GAX auth-library families must be guarded");
const {initializeApp,applicationDefault,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getApps}=require("firebase-admin/app");
const {getMessaging}=require("firebase-admin/messaging");
assert.equal(getApps().length,0,"No existing Admin client may be inherited");
const credential=applicationDefault();
for(const method of ["getAccessToken","getProjectId","getIDToken","getServiceAccountEmail","isComputeEngineCredential"]){
 if(typeof credential[method]==="function")Object.defineProperty(credential,method,{value:denyAttempt("AdminADC:"+method),writable:false,configurable:false});
}
const app=initializeApp({projectId:route.projectId,credential});
const injectedDb=getFirestore(app);
injectedDb.settings({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
let networkAttempts=0;
const messaging=getMessaging(app);
for(const method of ["send","sendEach","sendEachForMulticast","subscribeToTopic","unsubscribeFromTopic"]){
 if(typeof messaging[method]==="function")Object.defineProperty(messaging,method,{value:()=>{networkAttempts++;throw Error("FORBIDDEN_REAL_FCM_OPERATION");},writable:false,configurable:false});
}
Object.defineProperty(globalThis,"fetch",{value:async()=>{networkAttempts++;throw Error("FORBIDDEN_PROVIDER_FETCH");},writable:false,configurable:false});
const {Timestamp}=require("firebase-admin/firestore");
const {startCall,respondToCall,markCallConnected,sendCallSignal,getCallSignals,endCall,getActiveCall,getCallIceConfiguration}=require("../../lib/index");
const db=getFirestore();
assert.strictEqual(db,injectedDb,"Actual index reuses independently configured official Admin Firestore");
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

test.after(async()=>{
 try {
  if (previousCallUsagePolicy?.exists) await CALL_USAGE_POLICY_REF.set(previousCallUsagePolicy.data());
  else await CALL_USAGE_POLICY_REF.delete();
 } finally {
  try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates direct-call-signaling integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("DIRECT_CALL_SIGNALING_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
  }
 }
});

// Four exact direct-call legacy cases only; six group/mixed provider-dependent cases remain BLOCKED.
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

test("group media plane remains unavailable and cannot create call metadata or participant locks",async()=>{
 const memberUid=uid("isolated_group_denied"),roomId=uid("isolated_group_room"),callId=uid("isolated_group_session"),rentalId=uid("isolated_group_rental");
 const member=db.collection("users").doc(memberUid),room=db.collection("rooms").doc(roomId),rental=db.collection("roomRentals").doc(rentalId),session=db.collection("callSessions").doc(callId),groupLock=db.collection("activeRoomGroupCallMemberLocks").doc(memberUid),quota=db.collection("callQuotaWindows").doc(memberUid),expiresAt=Timestamp.fromMillis(Date.now()+3600000);
 await Promise.all([member.set({profileCompleted:true,accountStatus:"active",age:30}),room.set({roomId,ownerUid:memberUid,kind:"private",audience:"adult",status:"active",capacity:8,memberCount:1,isRented:true,rentalId,expiresAt}),rental.set({rentalId,roomId,ownerUid:memberUid,status:"active",expiresAt}),room.collection("members").doc(memberUid).set({uid:memberUid,role:"owner"})]);
 try {
  await assert.rejects(startCall.run(call(memberUid,{callId,scope:"room",targetId:roomId,mode:"audio"})),error=>error?.code==="failed-precondition" && /SFU/.test(error.message));
  for(const ref of [session,groupLock,quota])assert.equal((await ref.get()).exists,false);
 } finally {await Promise.all([db.recursiveDelete(room),member.delete(),rental.delete(),session.delete(),groupLock.delete(),quota.delete()]);}
});
