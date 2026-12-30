"use strict";
// Exact verified Firestore-only actual member room-rental callables, no provider operation.
const {requireVerifiedAdminSdkRoute}=require("../../scripts/verified-firebase-admin-sdk-preflight.cjs");
const route=requireVerifiedAdminSdkRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID,createHash}=require("node:crypto"),{createRequire}=require("node:module");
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
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates room-rental-member integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("ROOM_RENTAL_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {createRentedRoom,renewRoomRental,transferRoomOwnership,closeOwnedRoom,inviteMemberToRoom,processExpiredRoomRentals,getMyNotifications}=require("../../lib/index");
const db=getFirestore();
assert.strictEqual(db,injectedDb,"Actual index reuses independently configured official Admin Firestore");
const memberRequest=(uid,data)=>({data,auth:{uid,token:{firebase:{sign_in_provider:"password"}}}});
const suffix=()=>`${Date.now()}_${Math.random().toString(36).slice(2,9)}`;

// Member lifecycle only: the owner-plan publication case remains BLOCKED.
// The conflicting replay uses a second supported capacity, not invalid input.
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

// BEGIN_EXACT_RENTAL_LIFECYCLE_TESTS
const {Timestamp}=require("firebase-admin/firestore");
const {ROOM_RENTAL_GRACE_MS}=require("../../lib/room-rental-lifecycle");
const {EMAIL_VERIFICATION_CYCLE_MS}=require("../../lib/verification-reward-policy");
function noticeId(roomId,rentalId,type){return type+"_"+createHash("sha256").update(JSON.stringify([roomId,rentalId,type])).digest("hex");}
async function rentalFixture(expiryMs,run,options={}){
 const tag=suffix(),roomId=`lease_room_${tag}`,rentalId=`lease_receipt_${tag}`,ownerUid=`lease_owner_${tag}`,nextUid=`lease_next_${tag}`;
 const roomRef=db.doc("rooms/"+roomId),rentalRef=db.doc("roomRentals/"+rentalId),ownerRef=db.doc("users/"+ownerUid),nextRef=db.doc("users/"+nextUid),ownerMember=roomRef.collection("members").doc(ownerUid),nextMember=roomRef.collection("members").doc(nextUid);
 const ownerNotifications=ownerRef.collection("notifications"),nextNotifications=nextRef.collection("notifications");
 const now=Date.now(),expiresAt=Timestamp.fromMillis(expiryMs),profile=uid=>({uid,memberId:uid,profileCompleted:true,accountStatus:"active",age:30,email:uid+"@example.invalid",emailVerified:true,emailVerifiedAt:Timestamp.fromMillis(now-1000),emailVerificationCycleExpiresAt:Timestamp.fromMillis(now-1000+EMAIL_VERIFICATION_CYCLE_MS),emailVerificationEnforcementStatus:"active"});
 const initialRoom={roomId,rentalId,ownerUid,kind:"private",isRented:true,status:"active",expiresAt,retainedHistory:"keep"};
 const initialRental={rentalId,roomId,ownerUid,status:"active",expiresAt,priceCoins:1000,retainedReceipt:"keep"};
 try{
  await Promise.all([roomRef.set({...initialRoom,...options.room}),rentalRef.set({...initialRental,...options.rental}),ownerRef.set(profile(ownerUid)),nextRef.set(profile(nextUid)),ownerMember.set({uid:ownerUid,role:"owner"}),nextMember.set({uid:nextUid,role:"member"})]);
  const readNotifications=uid=>getMyNotifications.run({data:{locale:"ar"},auth:{uid,token:{email:uid+"@example.invalid",email_verified:true,firebase:{sign_in_provider:"password"}}}});
  await run({roomId,rentalId,ownerUid,nextUid,roomRef,rentalRef,ownerRef,nextRef,ownerMember,nextMember,ownerNotifications,nextNotifications,readNotifications});
 }finally{
  const audit=await db.collection("roomAuditLogs").where("roomId","==",roomId).get();await Promise.all(audit.docs.map(x=>x.ref.delete()));
  await Promise.all([db.recursiveDelete(roomRef),rentalRef.delete(),db.recursiveDelete(ownerRef),db.recursiveDelete(nextRef)]);
 }
}
test("rental expiry freezes for exactly 24h from canonical expiry and creates one visible canonical owner notification",async()=>{
 const expiry=Date.now()-1000;
 await rentalFixture(expiry,async f=>{
  await processExpiredRoomRentals.run();const room=(await f.roomRef.get()).data(),receipt=(await f.rentalRef.get()).data();
  assert.equal(room.status,"frozen");assert.equal(receipt.status,"grace_period");assert.equal(room.freezeExpiresAt.toMillis(),expiry+ROOM_RENTAL_GRACE_MS);assert.equal(receipt.graceExpiresAt.toMillis(),expiry+ROOM_RENTAL_GRACE_MS);
  const id=noticeId(f.roomId,f.rentalId,"room_rental_frozen"),notice=(await f.ownerNotifications.doc(id).get()).data();
  assert.equal(notice.notificationId,id);assert.equal(notice.type,"room_rental_frozen");assert.equal(notice.isRead,false);assert.ok(notice.createdAt instanceof Timestamp);
  assert.equal((await f.readNotifications(f.ownerUid)).notifications.find(n=>n.notificationId===id).type,"room_rental_frozen");
  assert.equal((await db.collection("notifications").where("userId","==",f.ownerUid).get()).empty,true);
  await processExpiredRoomRentals.run();assert.equal((await f.ownerNotifications.get()).size,1);assert.equal((await f.roomRef.get()).data().freezeExpiresAt.toMillis(),expiry+ROOM_RENTAL_GRACE_MS);
 });
});
test("late rental scan never extends the original grace; closes idempotently and retains room and receipt history",async()=>{
 const expiry=Date.now()-ROOM_RENTAL_GRACE_MS-1000;
 await rentalFixture(expiry,async f=>{
  // Fill the first page of BOTH queries with equal-expiry, lexically prior
  // malformed bindings. A limit-only or expiry-only cursor would starve the
  // valid fixture. No additional member, provider, or payment is involved.
  const blockedRefs=[],blockedPhase=new Map();const seed=db.batch();const tag=suffix();
  for(const phase of ["active","frozen"])for(let i=0;i<100;i++){
   const ref=db.doc(`rooms/aaa_blocked_${tag}_${phase}_${String(i).padStart(3,"0")}`);blockedRefs.push(ref);blockedPhase.set(ref.id,phase);
   seed.set(ref,{roomId:ref.id,isRented:true,kind:"private",status:phase,expiresAt:Timestamp.fromMillis(expiry),retainedHistory:"blocked"});
  }
  await seed.commit();
  try{
  await processExpiredRoomRentals.run();const room=(await f.roomRef.get()).data(),receipt=(await f.rentalRef.get()).data();
  assert.equal(room.status,"closed");assert.equal(room.closeReason,"rental_expired");assert.equal(room.freezeExpiresAt.toMillis(),expiry+ROOM_RENTAL_GRACE_MS);assert.equal(receipt.status,"expired");
  assert.equal(room.retainedHistory,"keep");assert.equal(receipt.retainedReceipt,"keep");assert.equal(receipt.priceCoins,1000);assert.equal(receipt.ownerUid,f.ownerUid);
  assert.deepEqual((await f.ownerNotifications.get()).docs.map(x=>x.data().type).sort(),["room_rental_closed","room_rental_frozen"]);
  await processExpiredRoomRentals.run();assert.equal((await f.ownerNotifications.get()).size,2);assert.equal((await f.roomRef.get()).data().status,"closed");
  const blocked=await db.getAll(...blockedRefs);assert.equal(blocked.length,200);
  assert.ok(blocked.every(snapshot=>snapshot.exists&&snapshot.data().retainedHistory==="blocked"&&snapshot.data().status===blockedPhase.get(snapshot.id)&&snapshot.data().rentalId===undefined));
  }finally{const cleanup=db.batch();for(const ref of blockedRefs)cleanup.delete(ref);await cleanup.commit();}
 });
});
test("rental expiry, transfer and manual close reject unproven owner, foreign receipt, stale receipt status or contradictory expiry without side effects",async()=>{
 const expiry=Date.now()-ROOM_RENTAL_GRACE_MS-1000;
 for(const options of [{rental:{ownerUid:"foreign-owner"}},{rental:{currentRoomOwnerUid:"foreign-marker"}},{rental:{roomId:"different-room"}},{rental:{rentalId:"wrong-receipt"}},{rental:{status:"renewed"}},{rental:{expiresAt:Timestamp.fromMillis(expiry+10)}},{room:{status:"frozen",freezeExpiresAt:Timestamp.fromMillis(expiry+ROOM_RENTAL_GRACE_MS)},rental:{status:"grace_period",currentRoomOwnerUid:"foreign-marker"}}]){
  await rentalFixture(expiry,async f=>{
   const beforeRoom=(await f.roomRef.get()).data(),beforeReceipt=(await f.rentalRef.get()).data();await processExpiredRoomRentals.run();
   assert.deepEqual((await f.roomRef.get()).data(),beforeRoom);assert.deepEqual((await f.rentalRef.get()).data(),beforeReceipt);assert.equal((await f.ownerNotifications.get()).empty,true);
   await assert.rejects(closeOwnedRoom.run(memberRequest(f.ownerUid,{roomId:f.roomId})),error=>error?.code==="failed-precondition");
  },options);
 }
 await rentalFixture(Date.now()+3600000,async f=>{
  await assert.rejects(transferRoomOwnership.run(memberRequest(f.ownerUid,{roomId:f.roomId,newOwnerUid:f.nextUid})),error=>error?.code==="failed-precondition");
  assert.equal((await f.roomRef.get()).data().ownerUid,f.ownerUid);assert.equal((await f.ownerMember.get()).data().role,"owner");assert.equal((await f.nextMember.get()).data().role,"member");
 },{rental:{currentRoomOwnerUid:"foreign-marker"}});
});
test("atomic room-local transfer binds operative owner without rewriting historical payer; expiry notifies only that current owner",async()=>{
 await rentalFixture(Date.now()+3600000,async f=>{
  await transferRoomOwnership.run(memberRequest(f.ownerUid,{roomId:f.roomId,newOwnerUid:f.nextUid}));
  const receipt=(await f.rentalRef.get()).data();assert.equal(receipt.ownerUid,f.ownerUid);assert.equal(receipt.currentRoomOwnerUid,f.nextUid);assert.equal((await f.roomRef.get()).data().ownerUid,f.nextUid);
  assert.equal((await f.ownerMember.get()).data().role,"member");assert.equal((await f.nextMember.get()).data().role,"owner");
  const expired=Timestamp.fromMillis(Date.now()-1000);await Promise.all([f.roomRef.update({expiresAt:expired}),f.rentalRef.update({expiresAt:expired})]);
  await assert.rejects(transferRoomOwnership.run(memberRequest(f.nextUid,{roomId:f.roomId,newOwnerUid:f.ownerUid})),error=>error?.code==="failed-precondition");
  await processExpiredRoomRentals.run();assert.equal((await f.roomRef.get()).data().status,"frozen");assert.equal((await f.rentalRef.get()).data().ownerUid,f.ownerUid);
  assert.equal((await f.ownerNotifications.get()).empty,true);assert.equal((await f.nextNotifications.get()).size,1);
  assert.equal((await f.readNotifications(f.nextUid)).notifications[0].type,"room_rental_frozen");
 });
});
