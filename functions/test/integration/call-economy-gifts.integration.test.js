const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const {
  GROUP_CALL_BILLING_COLLECTION_ENABLED,
  commitGroupCallSettlementInTransaction,
  settleEndedGroupCallInEmulator,
} = require("../../lib/group-call-settlement");
const {
  getOwnerGroupCallPricingPolicy,
  setOwnerGroupCallPricingPolicy,
  getMyStoreGiftHistory,
  endCall,
} = require("../../lib/index");

const db = getFirestore();
const suffix = () => `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
const ownerRequest = (uid, data = {}) => ({
  data,
  auth: { uid, token: {
    platformOwner: true, platformOwnerUid: uid,
    auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_second_factor: "phone" },
  } },
});
const memberRequest = (uid, data = {}) => ({
  data,
  auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});

test("super-owner manages versioned test-only call rates while collection stays disabled", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const ownerUid = `TEST_ONLY_call_pricing_owner_${tag}`;
  const settingsRef = db.doc("platformSettings/groupCallPricing");
  const prior = await settingsRef.get();
  const priorData = prior.exists ? prior.data() : null;
  try {
    const first = await setOwnerGroupCallPricingPolicy.run(ownerRequest(ownerUid, {
      audioCoinsPerMinute: 137, videoCoinsPerMinute: 293, active: true,
    }));
    assert.equal(first.saved, true);
    assert.equal(first.policy.environment, "test_only");
    assert.equal(first.billingEnabled, false);
    assert.equal(first.policy.version, 1);

    const read = await getOwnerGroupCallPricingPolicy.run(ownerRequest(ownerUid));
    assert.equal(read.configured, true);
    assert.equal(read.policy.audioCoinsPerMinute, 137);
    assert.equal(read.policy.videoCoinsPerMinute, 293);
    assert.equal(read.billingEnabled, false);

    const second = await setOwnerGroupCallPricingPolicy.run(ownerRequest(ownerUid, {
      audioCoinsPerMinute: 151, videoCoinsPerMinute: 311, active: true,
    }));
    assert.equal(second.policy.version, 2);
    assert.equal(second.billingEnabled, false);
    assert.equal((await settingsRef.get()).data().billingEnabled, false);

    await assert.rejects(
      () => setOwnerGroupCallPricingPolicy.run(ownerRequest(ownerUid, {
        audioCoinsPerMinute: -1, videoCoinsPerMinute: 1, active: true,
      })),
      (error) => error && error.code === "invalid-argument",
    );
  } finally {
    if (priorData) await settingsRef.set(priorData);
    else await settingsRef.delete();
  }
});

test("member gift history returns only sent or received completed gifts and rejects other members", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const viewerUid = `TEST_ONLY_gift_history_viewer_${tag}`;
  const otherUid = `TEST_ONLY_gift_history_other_${tag}`;
  const memberRef = db.collection("users").doc(viewerUid);
  const sentRef = db.collection("storeGifts").doc(`gift_sent_${tag}`);
  const receivedRef = db.collection("storeGifts").doc(`gift_received_${tag}`);
  const unrelatedRef = db.collection("storeGifts").doc(`gift_unrelated_${tag}`);
  const pendingRef = db.collection("storeGifts").doc(`gift_pending_${tag}`);
  await memberRef.set({ profileCompleted: true, accountStatus: "active", coins: 100 });
  const base = {
    itemId: "vip_monthly", itemName: "VIP Monthly", category: "vip",
    priceCoins: 2500, durationDays: 30, status: "completed",
    createdAt: Timestamp.fromMillis(Date.now()), expiresAt: null,
  };
  await Promise.all([
    sentRef.set({ ...base, giftId: sentRef.id, senderUid: viewerUid, recipientUid: otherUid }),
    receivedRef.set({ ...base, giftId: receivedRef.id, senderUid: otherUid, recipientUid: viewerUid }),
    unrelatedRef.set({ ...base, giftId: unrelatedRef.id, senderUid: otherUid, recipientUid: `stranger_${tag}` }),
    pendingRef.set({ ...base, giftId: pendingRef.id, senderUid: viewerUid, recipientUid: otherUid, status: "pending" }),
  ]);
  try {
    const result = await getMyStoreGiftHistory.run(memberRequest(viewerUid));
    assert.equal(result.entries.length, 2);
    assert.deepEqual(new Set(result.entries.map((entry) => entry.direction)), new Set(["sent", "received"]));
    assert.ok(result.entries.every((entry) => !Object.hasOwn(entry, "storagePath")));
    await assert.rejects(
      () => getMyStoreGiftHistory.run(memberRequest(`unknown_member_${tag}`)),
      (error) => error && error.code === "permission-denied",
    );
  } finally {
    await Promise.all([
      memberRef.delete(), sentRef.delete(), receivedRef.delete(),
      unrelatedRef.delete(), pendingRef.delete(),
    ]);
  }
});


test("TEST_ONLY synthetic group-call settlement remains fail-closed and cannot mutate emulator wallets", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.equal(GROUP_CALL_BILLING_COLLECTION_ENABLED, false);

  const tag = suffix();
  const callId = `TEST_ONLY_group_call_${tag}`;
  const ownerUid = `TEST_ONLY_group_call_owner_${tag}`;
  const memberUid = `TEST_ONLY_group_call_member_${tag}`;
  const callRef = db.collection("groupCallSessions").doc(callId);
  const receiptRef = db.collection("groupCallSettlementReceipts").doc(callId);
  const ownerRef = db.collection("users").doc(ownerUid);
  const memberRef = db.collection("users").doc(memberUid);
  const ownerLedgerRef = ownerRef.collection("walletLedger").doc(`TEST_ONLY_call_${callId}_${ownerUid}`);
  const memberLedgerRef = memberRef.collection("walletLedger").doc(`TEST_ONLY_call_${callId}_${memberUid}`);
  const settledAt = Timestamp.fromMillis(Date.now());

  await Promise.all([
    callRef.set({ callId, status: "ended", environment: "test_only" }),
    ownerRef.set({ coins: 1000, isTestAccount: true }),
    memberRef.set({ coins: 1000, isTestAccount: true }),
  ]);

  try {
    const result = await db.runTransaction(async (transaction) => {
      const [callSnapshot, receiptSnapshot, ownerSnapshot, memberSnapshot,
        ownerLedgerSnapshot, memberLedgerSnapshot] = await Promise.all([
        transaction.get(callRef),
        transaction.get(receiptRef),
        transaction.get(ownerRef),
        transaction.get(memberRef),
        transaction.get(ownerLedgerRef),
        transaction.get(memberLedgerRef),
      ]);
      return commitGroupCallSettlementInTransaction({
        transaction,
        callRef,
        callSnapshot,
        receiptRef,
        receiptSnapshot,
        walletEntries: [
          { uid: ownerUid, userRef: ownerRef, userSnapshot: ownerSnapshot,
            ledgerRef: ownerLedgerRef, ledgerSnapshot: ownerLedgerSnapshot },
          { uid: memberUid, userRef: memberRef, userSnapshot: memberSnapshot,
            ledgerRef: memberLedgerRef, ledgerSnapshot: memberLedgerSnapshot },
        ],
        plan: {
          callId, policyId: "TEST_ONLY_group_policy", policyVersion: 1,
          mode: "audio", billableMinutes: 2, totalAmount: 120,
          participants: [{ uid: ownerUid, amount: 60, connectedDurationMs: 120000 },
            { uid: memberUid, amount: 60, connectedDurationMs: 120000 }],
          mediaPlaneDeploymentId: "TEST_ONLY_sfu_emulator_01",
          endedAtMs: settledAt.toMillis(),
        },
        settledAt,
      });
    });

    assert.deepEqual(result, { settled: false, reason: "collection_disabled" });
    const [owner, member, receipt, ownerLedger, memberLedger, call] = await Promise.all([
      ownerRef.get(), memberRef.get(), receiptRef.get(),
      ownerLedgerRef.get(), memberLedgerRef.get(), callRef.get(),
    ]);
    assert.equal(owner.data().coins, 1000);
    assert.equal(member.data().coins, 1000);
    assert.equal(receipt.exists, false);
    assert.equal(ownerLedger.exists, false);
    assert.equal(memberLedger.exists, false);
    assert.equal(call.data().billingSettlementStatus, undefined);
  } finally {
    await Promise.all([
      callRef.delete(), receiptRef.delete(), ownerRef.delete(), memberRef.delete(),
      ownerLedgerRef.delete(), memberLedgerRef.delete(),
    ]);
  }
});


test("TEST_ONLY terminal group call atomically settles emulator BetaCoins and is idempotent", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  assert.equal(GROUP_CALL_BILLING_COLLECTION_ENABLED, false);
  const tag=suffix();
  const callId="TEST_ONLY_group_settle_"+tag;
  const ownerUid="TEST_ONLY_group_owner_"+tag;
  const memberUid="TEST_ONLY_group_member_"+tag;
  const departedUid="TEST_ONLY_group_departed_"+tag;
  const neverConnectedUid="TEST_ONLY_group_never_connected_"+tag;
  const callRef=db.collection("callSessions").doc(callId);
  const ownerRef=db.collection("users").doc(ownerUid);
  const memberRef=db.collection("users").doc(memberUid);
  const departedRef=db.collection("users").doc(departedUid);
  const neverConnectedRef=db.collection("users").doc(neverConnectedUid);
  const start=Date.now()-120000, end=Date.now();
  const policy={policyId:"TEST_ONLY_group_policy",version:1,active:true,
    audioCoinsPerMinute:60,videoCoinsPerMinute:120,updatedAtMs:start,
    environment:"test_only",billingEnabled:false};
  const provider="x_mood_platform_sfu_v1", deployment="x_mood_sfu_emulator_2026";
  await Promise.all([
    ownerRef.set({coins:1000,isTestAccount:true}),
    memberRef.set({coins:1000,isTestAccount:true}),
    departedRef.set({coins:1000,isTestAccount:true}),
    neverConnectedRef.set({coins:1000,isTestAccount:true}),
    callRef.set({
      callId,scope:"room",mode:"audio",status:"accepted",callerUid:ownerUid,
      participantUids:[ownerUid,memberUid,departedUid,neverConnectedUid],
      acceptedUids:[memberUid,departedUid,neverConnectedUid],leftUids:[],rejectedUids:[],
      connectedAt:Timestamp.fromMillis(start),endedAt:Timestamp.fromMillis(end),
      groupCallPricingSnapshot:policy,
      billingConsents:{
        [ownerUid]:{consented:true,policyId:policy.policyId,policyVersion:1,consentedAt:Timestamp.fromMillis(start-1000)},
        [memberUid]:{consented:true,policyId:policy.policyId,policyVersion:1,consentedAt:Timestamp.fromMillis(start-1000)},
        [departedUid]:{consented:true,policyId:policy.policyId,policyVersion:1,consentedAt:Timestamp.fromMillis(start-1000)},
      },
      mediaPlaneProvider:provider,mediaPlaneEnvironment:"emulator",mediaPlaneDeploymentId:deployment,
    }),
  ]);
  const intervals=callRef.collection("providerMediaIntervals");
  const ownerInterval=intervals.doc("TEST_ONLY_owner_interval_"+tag);
  const memberInterval=intervals.doc("TEST_ONLY_member_interval_"+tag);
  const departedInterval=intervals.doc("TEST_ONLY_departed_interval_"+tag);
  await Promise.all([
    ownerInterval.set({participantUid:ownerUid,connectionId:"owner_conn_"+tag,
      provider,deploymentId:deployment,status:"disconnected",startedAtMs:start,endedAtMs:end}),
    memberInterval.set({participantUid:memberUid,connectionId:"member_conn_"+tag,
      provider,deploymentId:deployment,status:"disconnected",startedAtMs:start,endedAtMs:end}),
    departedInterval.set({participantUid:departedUid,connectionId:"departed_conn_"+tag,
      provider,deploymentId:deployment,status:"disconnected",startedAtMs:start,endedAtMs:end}),
  ]);
  const receiptRef=db.collection("groupCallSettlementReceipts").doc("emulator_call_"+callId);
  const ownerLedger=ownerRef.collection("walletLedger").doc("emulator_call_"+callId+"_"+ownerUid);
  const memberLedger=memberRef.collection("walletLedger").doc("emulator_call_"+callId+"_"+memberUid);
  const departedLedger=departedRef.collection("walletLedger").doc("emulator_call_"+callId+"_"+departedUid);
  try {
    const departure = await endCall.run(memberRequest(departedUid,{callId}));
    assert.equal(departure.status,"accepted");
    assert.equal(departure.idempotentReplay,false);
    const ended = await endCall.run(memberRequest(ownerUid,{callId}));
    assert.equal(ended.status,"ended");
    assert.equal(ended.idempotentReplay,false);
    assert.deepEqual(await settleEndedGroupCallInEmulator(callId),{settled:true,idempotentReplay:true});
    const [owner,member,departed,neverConnected,receipt,ownerEntry,memberEntry,departedEntry,call]=await Promise.all([
      ownerRef.get(),memberRef.get(),departedRef.get(),neverConnectedRef.get(),receiptRef.get(),
      ownerLedger.get(),memberLedger.get(),departedLedger.get(),callRef.get(),
    ]);
    assert.deepEqual(new Set(receipt.data().participants.map((participant) => participant.uid)),
      new Set([ownerUid,memberUid,departedUid]), "settlement must include the provider-connected member who left");
    assert.deepEqual(new Set(call.data().leftUids), new Set([departedUid]));
    assert.deepEqual(new Set(call.data().acceptedUids), new Set([memberUid,neverConnectedUid]));
    const expectedBillableMinutes = Math.max(1, Math.min(5,
      Math.ceil((call.data().endedAt.toMillis() - start) / 60000)));
    const expectedShare = (60 * expectedBillableMinutes) / 3;
    assert.equal(Number.isSafeInteger(expectedShare), true);
    assert.equal(receipt.data().billableMinutes, expectedBillableMinutes);
    assert.equal(receipt.data().totalAmount, 60 * expectedBillableMinutes);
    assert.equal(owner.data().coins,1000-expectedShare);
    assert.equal(member.data().coins,1000-expectedShare);
    assert.equal(departed.data().coins,1000-expectedShare);
    assert.equal(neverConnected.data().coins,1000);
    assert.equal(ownerEntry.data().amount,-expectedShare);
    assert.equal(memberEntry.data().amount,-expectedShare);
    assert.equal(departedEntry.data().amount,-expectedShare);
    assert.equal(receipt.data().status,"simulated_settled");
    assert.equal(receipt.data().environment,"emulator");
    assert.deepEqual(new Set(receipt.data().participants.map((participant) => participant.uid)),
      new Set([ownerUid,memberUid,departedUid]));
    assert.equal(call.data().billingSettlementStatus,"emulator_simulated");
    assert.ok(call.data().leftUids.includes(departedUid));
    assert.ok(!call.data().acceptedUids.includes(departedUid));
    assert.deepEqual(await settleEndedGroupCallInEmulator(callId),{settled:true,idempotentReplay:true});
    assert.equal((await ownerRef.get()).data().coins,1000-expectedShare);
    assert.equal((await memberRef.get()).data().coins,1000-expectedShare);
    assert.equal((await departedRef.get()).data().coins,1000-expectedShare);
    assert.equal((await neverConnectedRef.get()).data().coins,1000);
  } finally {
    await Promise.all([
      ownerRef.delete(),memberRef.delete(),departedRef.delete(),neverConnectedRef.delete(),callRef.delete(),
      ownerInterval.delete(),memberInterval.delete(),departedInterval.delete(),receiptRef.delete(),
      ownerLedger.delete(),memberLedger.delete(),departedLedger.delete(),
    ]);
  }
});
