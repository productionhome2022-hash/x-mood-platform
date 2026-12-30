const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { getFirestore } = require("firebase-admin/firestore");
const { createRentedRoom, renewRoomRental, transferRoomOwnership, closeOwnedRoom, inviteMemberToRoom, getRoomRentalPlans, setRoomRentalPlans } = require("../../lib/index");

const db = getFirestore();
const suffix = () => `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
const memberRequest = (uid, data) => ({
  data, auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});
const ownerRequest = (uid, data) => ({
  data, auth: { uid, token: { platformOwner: true, platformOwnerUid: uid, auth_time: Math.floor(Date.now()/1000),
    firebase: { sign_in_second_factor: "phone" } } },
});

test("room rental plans are editable only by MFA owner and expose versioned published prices", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const uid = `room_pricing_owner_${suffix()}`;
  const plans = [
    { planId: "room_30d", name: "30 days", durationDays: 30, priceCoins: 1000, active: true },
    { planId: "room_90d", name: "90 days", durationDays: 90, priceCoins: 2500, active: true },
  ];
  const result = await setRoomRentalPlans.run(ownerRequest(uid, { plans }));
  assert.equal(result.saved, true);
  const published = await getRoomRentalPlans.run(memberRequest(uid, {}));
  assert.equal(published.version, result.version);
  assert.equal(published.plans.length, 2);
  assert.equal(published.plans[1].priceCoins, 2500);
  await assert.rejects(
    () => setRoomRentalPlans.run(memberRequest(uid, { plans })),
    (error) => error && error.code === "permission-denied",
  );
  await assert.rejects(
    () => setRoomRentalPlans.run(ownerRequest(uid, { plans: [{ ...plans[0], priceCoins: -1 }] })),
    (error) => error && error.code === "invalid-argument",
  );
});

test("member room rental debits atomically, renews idempotently, transfers and closes with audit trail", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = suffix();
  const ownerUid = `room_owner_${tag}`;
  const newOwnerUid = `room_new_owner_${tag}`;
  const userRef = db.collection("users").doc(ownerUid);
  const newUserRef = db.collection("users").doc(newOwnerUid);
  const settingsRef = db.doc("platformSettings/roomRentals");
  const oldSettings = await settingsRef.get();
  const oldSettingsData = oldSettings.exists ? oldSettings.data() : null;
  const plans = [
    { planId: "room_30d", name: "30 days", durationDays: 30, priceCoins: 1000, active: true },
  ];
  const requestId = `rent_${tag}`;
  let roomId;
  const seededAuditIds = [];
  await Promise.all([
    userRef.set({ coins: 5000, profileCompleted: true, accountStatus: "active", age: 25 }),
    newUserRef.set({ coins: 100, profileCompleted: true, accountStatus: "active", age: 25 }),
    settingsRef.set({ plans, version: 1 }),
  ]);
  try {
    const request = memberRequest(ownerUid, {
      name: "Test rented room", capacity: 50, planId: "room_30d",
      expectedPriceCoins: 1000, expectedDurationDays: 30, expectedCatalogVersion: 1,
      expectedCurrency: "BetaCoins", requestId,
    });
    const originalQuote = {planId:"room_30d",planName:"30 days",priceCoins:1000,durationDays:30,catalogVersion:1,currency:"BetaCoins",capacity:50};
    // Same price alone cannot approve a different version or duration.
    for (const change of [{expectedCatalogVersion:2},{expectedDurationDays:90}]) {
      await assert.rejects(() => createRentedRoom.run(memberRequest(ownerUid,{...request.data,...change})),
        error=>error&&error.code==="failed-precondition");
      assert.equal((await userRef.get()).data().coins,5000);
    }
    await assert.rejects(()=>createRentedRoom.run(memberRequest(ownerUid,{...request.data,expectedCurrency:undefined})),
      error=>error&&error.code==="invalid-argument");
    const created = await createRentedRoom.run(request);
    roomId = created.roomId;
    for (const key of ["planId","priceCoins","durationDays","catalogVersion","currency","capacity"]) assert.equal(created[key],originalQuote[key]);
    assert.equal(created.requestId,requestId);
    assert.equal(created.priceCoins, 1000);
    assert.equal(created.newBalance, 4000);
    assert.equal((await userRef.get()).data().coins, 4000);
    assert.equal((await db.collection("rooms").doc(roomId).get()).data().status, "active");
    const createLedgerRef = userRef.collection("walletLedger").doc(`room_${ownerUid}_${requestId}`);
    const createLedger = (await createLedgerRef.get()).data();
    const createReceipt = (await db.collection("roomRentals").doc(`${ownerUid}_${requestId}`).get()).data();
    assert.equal(createLedger.balanceBefore, 5000);
    assert.equal(createLedger.balanceAfter, 4000);
    assert.equal(createReceipt.balanceBefore, 5000);
    assert.equal(createReceipt.newBalance, 4000);
    assert.deepEqual(createReceipt.rentalQuote,originalQuote);
    assert.deepEqual(createLedger.rentalQuote,originalQuote);
    const createReplay = await createRentedRoom.run(request);
    assert.equal(createReplay.idempotentReplay, true);
    assert.deepEqual({...createReplay,idempotentReplay:false},created);
    assert.equal((await userRef.get()).data().coins, 4000);
    await assert.rejects(
      () => createRentedRoom.run(memberRequest(ownerUid, {
        ...request.data, capacity: 100,
      })),
      (error) => error && error.code === "already-exists",
      "reusing a creation request ID with different room details must be rejected",
    );
    assert.equal((await userRef.get()).data().coins, 4000,
      "a conflicting idempotency replay must not debit coins again");

    const ledgerRef = userRef.collection("walletLedger").doc(`room_${ownerUid}_${requestId}`);
    assert.equal((await ledgerRef.get()).data().amount, -1000);

    const renewRequest = memberRequest(ownerUid, {
      roomId, planId: "room_30d", expectedPriceCoins: 1000, expectedDurationDays:30,
      expectedCatalogVersion:1,expectedCurrency:"BetaCoins",expectedCapacity:50,
      expectedPriorExpiry:created.expiresAt,requestId: `renew_${tag}`,
    });
    // Exact current receipt authority and the server grace deadline must be
    // enforced before any debit, even while the scheduler's room status is stale.
    const {Timestamp,FieldValue}=require("firebase-admin/firestore");
    const priorReceiptRef=db.collection("roomRentals").doc(created.rentalId),currentRoomRef=db.collection("rooms").doc(roomId);
    const futureRenewalRef=db.collection("roomRentals").doc(`${ownerUid}_renew_${tag}`),futureRenewalLedger=userRef.collection("walletLedger").doc(`room_${ownerUid}_renew_${tag}`);
    await priorReceiptRef.update({currentRoomOwnerUid:newOwnerUid,currentRoomOwnerTransferredAt:Timestamp.fromMillis(Date.now())});
    await assert.rejects(()=>renewRoomRental.run(renewRequest),error=>error?.code==="failed-precondition");
    await priorReceiptRef.update({currentRoomOwnerUid:FieldValue.delete(),currentRoomOwnerTransferredAt:FieldValue.delete()});
    // Move only synthetic isolated fixture clocks to the exact expiry+24h boundary;
    // status remains active to prove the scheduler delay cannot admit renewal.
    const expiredAt=Date.now()-24*60*60*1000;
    await Promise.all([priorReceiptRef.update({expiresAt:Timestamp.fromMillis(expiredAt)}),currentRoomRef.update({expiresAt:Timestamp.fromMillis(expiredAt)})]);
    await assert.rejects(()=>renewRoomRental.run(memberRequest(ownerUid,{...renewRequest.data,expectedPriorExpiry:expiredAt})),error=>error?.code==="failed-precondition");
    assert.equal((await userRef.get()).data().coins,4000);assert.equal((await futureRenewalRef.get()).exists,false);assert.equal((await futureRenewalLedger.get()).exists,false);
    await Promise.all([priorReceiptRef.update({expiresAt:Timestamp.fromMillis(created.expiresAt)}),currentRoomRef.update({expiresAt:Timestamp.fromMillis(created.expiresAt)})]);
    for(const change of [{expectedCatalogVersion:2},{expectedDurationDays:31},{expectedCapacity:100},{expectedPriorExpiry:created.expiresAt-1}]) {
      await assert.rejects(()=>renewRoomRental.run(memberRequest(ownerUid,{...renewRequest.data,...change})),
        error=>error&&error.code==="failed-precondition");
      assert.equal((await userRef.get()).data().coins,4000);
    }
    const renewed = await renewRoomRental.run(renewRequest);
    assert.equal(renewed.previousExpiry,created.expiresAt);
    for (const key of ["planId","priceCoins","durationDays","catalogVersion","currency","capacity"]) assert.equal(renewed[key],originalQuote[key]);
    assert.equal(renewed.renewed, true);
    const renewLedgerRef = userRef.collection("walletLedger").doc(`room_${ownerUid}_renew_${tag}`);
    const renewLedger = (await renewLedgerRef.get()).data();
    const renewReceipt = (await db.collection("roomRentals").doc(`${ownerUid}_renew_${tag}`).get()).data();
    assert.equal(renewLedger.balanceBefore, 4000);
    assert.equal(renewLedger.balanceAfter, 3000);
    assert.equal(renewReceipt.balanceBefore, 4000);
    assert.equal(renewReceipt.newBalance, 3000);
    assert.deepEqual(renewReceipt.rentalQuote,originalQuote);
    assert.deepEqual(renewLedger.rentalQuote,originalQuote);
    assert.equal(renewReceipt.previousRentalId,createReceipt.rentalId);
    assert.equal(renewLedger.previousRentalId,createReceipt.rentalId);
    // A different request ID based on the old room expiry is not a second renewal.
    await assert.rejects(()=>renewRoomRental.run(memberRequest(ownerUid,{...renewRequest.data,requestId:`stale_${tag}`})),
      error=>error&&error.code==="failed-precondition");
    assert.equal((await userRef.get()).data().coins,3000);
    // Historical replay keeps the originally approved snapshot across catalog changes.
    await settingsRef.set({plans:[{...plans[0],durationDays:90}],version:2});
    const replay = await renewRoomRental.run(renewRequest);
    assert.deepEqual({...replay,idempotentReplay:false},renewed);
    await settingsRef.set({plans,version:1});
    assert.equal(replay.idempotentReplay, true);
    await assert.rejects(
      () => renewRoomRental.run(memberRequest(ownerUid, {
        ...renewRequest.data, planId: "room_90d",
      })),
      (error) => error && error.code === "already-exists",
      "reusing a renewal request ID with a different plan must be rejected",
    );
    assert.equal((await userRef.get()).data().coins, 3000,
      "a conflicting renewal replay must not debit coins again");
    const supersededRental = await db.collection("roomRentals").doc(`${ownerUid}_${requestId}`).get();
    assert.equal(supersededRental.data().status, "renewed");
    assert.equal(supersededRental.data().supersededByRentalId, `${ownerUid}_renew_${tag}`);

    await db.collection("rooms").doc(roomId).collection("members").doc(newOwnerUid).set({
      uid: newOwnerUid, role: "member",
    });
    const transfer = await transferRoomOwnership.run(memberRequest(ownerUid, { roomId, newOwnerUid }));
    assert.equal(transfer.transferred, true);
    assert.equal((await db.collection("rooms").doc(roomId).get()).data().ownerUid, newOwnerUid);
    const transferredReceipt=(await futureRenewalRef.get()).data();assert.equal(transferredReceipt.ownerUid,ownerUid);assert.equal(transferredReceipt.currentRoomOwnerUid,newOwnerUid);
    // Exact historical payer retry remains read-only and idempotent after a
    // legitimate room-local ownership transfer; it cannot re-charge anyone.
    const transferredReplay=await renewRoomRental.run(renewRequest);assert.deepEqual({...transferredReplay,idempotentReplay:false},renewed);
    assert.equal((await userRef.get()).data().coins,3000);assert.equal((await newUserRef.get()).data().coins,100);
    await closeOwnedRoom.run(memberRequest(newOwnerUid, { roomId }));
    assert.equal((await db.collection("rooms").doc(roomId).get()).data().status, "closed");
    await assert.rejects(
      () => inviteMemberToRoom.run(memberRequest(newOwnerUid, {
        roomId, memberUid: ownerUid,
      })),
      (error) => error && error.code === "failed-precondition",
      "closed rooms must reject new invitations",
    );
    const closedReceipt = await db.collection("roomRentals").doc(`${ownerUid}_renew_${tag}`).get();
    assert.equal(closedReceipt.data().status, "closed_by_owner");
    const ledger = await db.collection("users").doc(ownerUid).collection("walletLedger").get();
    assert.equal(ledger.size, 2);
    await createLedgerRef.delete();
    await assert.rejects(
      () => createRentedRoom.run(request),
      (error) => error && error.code === "failed-precondition",
    );
    assert.equal((await userRef.get()).data().coins, 3000);
    const audit = await db.collection("roomAuditLogs").where("roomId", "==", roomId).get();
    assert.ok(audit.docs.some((doc) => doc.data().action === "room_ownership_transferred"));
    assert.ok(audit.docs.some((doc) => doc.data().action === "room_closed"));
  } finally {
    if (roomId) {
      const roomRef = db.collection("rooms").doc(roomId);
      const [members, moderators] = await Promise.all([
        roomRef.collection("members").get(), roomRef.collection("moderators").get(),
      ]);
      await Promise.all([...members.docs, ...moderators.docs].map((doc) => doc.ref.delete()));
      await roomRef.delete().catch(() => undefined);
    await db.collection("roomRentals").doc(`expiry_rental_${tag}`).delete().catch(() => undefined);
      const rentals = await db.collection("roomRentals").where("roomId", "==", roomId).get();
      await Promise.all(rentals.docs.map((doc) => doc.ref.delete()));
      const audit = await db.collection("roomAuditLogs").where("roomId", "==", roomId).get();
      await Promise.all(audit.docs.map((doc) => doc.ref.delete()));
    }
    const ledger = await userRef.collection("walletLedger").get();
    await Promise.all(ledger.docs.map((doc) => doc.ref.delete()));
    await Promise.all([userRef.delete(), newUserRef.delete()]);
    if (oldSettingsData) await settingsRef.set(oldSettingsData);
    else await settingsRef.delete().catch(() => undefined);
  }
});


test("scheduled rental expiry freezes for grace period then closes without deleting records", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag=suffix(),roomId=`expiry_room_${tag}`,ownerUid=`expiry_owner_${tag}`,rentalId=`expiry_rental_${tag}`;
  const roomRef=db.collection("rooms").doc(roomId),rentalRef=db.collection("roomRentals").doc(rentalId),notifications=db.collection("users").doc(ownerUid).collection("notifications");
  const {processExpiredRoomRentals}=require("../../lib/index"),{Timestamp}=require("firebase-admin/firestore");
  const {ROOM_RENTAL_GRACE_MS}=require("../../lib/room-rental-lifecycle");
  let expiresAt=Timestamp.fromMillis(Date.now()-1000);
  try {
    await rentalRef.set({rentalId,roomId,ownerUid,status:"active",expiresAt,retainedReceipt:true});
    await roomRef.set({roomId,ownerUid,kind:"private",isRented:true,rentalId,status:"active",expiresAt,retainedHistory:true});
    await processExpiredRoomRentals.run();let room=(await roomRef.get()).data();
    assert.equal(room.status,"frozen");assert.equal(room.freezeExpiresAt.toMillis(),expiresAt.toMillis()+ROOM_RENTAL_GRACE_MS);assert.ok(room.freezeExpiresAt.toMillis()>Date.now());
    assert.equal((await rentalRef.get()).data().status,"grace_period");assert.equal((await notifications.get()).size,1);
    // Synthetic isolated fixture advances the exact immutable clock to a due
    // boundary, not just a user-writable freeze timestamp.
    expiresAt=Timestamp.fromMillis(Date.now()-ROOM_RENTAL_GRACE_MS-1000);const freezeExpiresAt=Timestamp.fromMillis(expiresAt.toMillis()+ROOM_RENTAL_GRACE_MS);
    await Promise.all([roomRef.update({expiresAt,freezeExpiresAt}),rentalRef.update({expiresAt,graceExpiresAt:freezeExpiresAt})]);
    await processExpiredRoomRentals.run();room=(await roomRef.get()).data();
    assert.equal(room.status,"closed");assert.equal(room.closeReason,"rental_expired");assert.equal((await rentalRef.get()).data().status,"expired");
    assert.deepEqual((await notifications.get()).docs.map(x=>x.data().type).sort(),["room_rental_closed","room_rental_frozen"]);
    assert.ok((await roomRef.get()).exists);assert.equal(room.retainedHistory,true);assert.equal((await rentalRef.get()).data().retainedReceipt,true);
    await processExpiredRoomRentals.run();assert.equal((await notifications.get()).size,2);
  }finally{
    const notes=await notifications.get();await Promise.all(notes.docs.map(x=>x.ref.delete()));await Promise.all([roomRef.delete(),rentalRef.delete()]);
  }
});
