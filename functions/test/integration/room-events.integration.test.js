"use strict";
// Exact verified Firestore-only actual room-event callables, no provider operation.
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
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates room-events integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("ROOM_EVENTS_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {Timestamp}=require("firebase-admin/firestore");
const {
  createRoomEvent,
  listRoomEvents,
  rsvpRoomEvent,
  cancelRoomEventRsvp,
  setRoomEventStatus,
} = require("../../lib/index");

const db = getFirestore();
assert.strictEqual(db,injectedDb,"Actual index reuses independently configured official Admin Firestore");
const call = (uid, data = {}, provider = "password") => ({ data, auth: { uid, token: { firebase: { sign_in_provider: provider } } } });
const uid = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

test("room event lifecycle is owner-controlled, age-scoped and RSVP-idempotent", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const ownerUid = uid("event_owner");
  const memberUid = uid("event_member");
  const minorUid = uid("event_minor");
  const roomId = uid("event_room");
  const roomRef = db.collection("rooms").doc(roomId);
  const ownerRef = db.collection("users").doc(ownerUid);
  const memberRef = db.collection("users").doc(memberUid);
  const minorRef = db.collection("users").doc(minorUid);
  const startsAtMs = Date.now() + 12 * 60 * 1000;

  await Promise.all([
    ownerRef.set({ profileCompleted: true, accountStatus: "active", age: 30 }),
    memberRef.set({ profileCompleted: true, accountStatus: "active", age: 34 }),
    minorRef.set({ profileCompleted: true, accountStatus: "active", age: 17 }),
    roomRef.set({
      roomId,
      name: "اختبار أحداث X-Mood-Platform",
      ownerUid,
      kind: "public",
      audience: "adult",
      status: "active",
      capacity: 20,
      memberCount: 3,
      invitedUids: [],
    }),
    roomRef.collection("members").doc(ownerUid).set({ uid: ownerUid, role: "owner" }),
    roomRef.collection("members").doc(memberUid).set({ uid: memberUid, role: "member" }),
    roomRef.collection("members").doc(minorUid).set({ uid: minorUid, role: "member" }),
  ]);

  let createdEventId;
  let finalAttendeeUid = "";
  try {
    const created = await createRoomEvent.run(call(ownerUid, {
      roomId,
      title: "جلسة المجتمع",
      description: "موعد تجريبي",
      eventType: "announcement",
      startsAtMs,
      durationMinutes: 30,
      capacity: 1,
    }));
    createdEventId = created.eventId;
    const eventRef = db.collection("roomEvents").doc(createdEventId);
    assert.equal(created.status, "scheduled");
    assert.equal((await eventRef.get()).data().capacity, 1);

    const listed = await listRoomEvents.run(call(memberUid, { roomId }));
    assert.equal(listed.events.length, 1);
    assert.equal(listed.events[0].eventId, createdEventId);
    assert.equal(listed.events[0].isAttending, false);

    await rsvpRoomEvent.run(call(memberUid, { eventId: createdEventId }));
    await rsvpRoomEvent.run(call(memberUid, { eventId: createdEventId }));
    const afterRsvp = await listRoomEvents.run(call(memberUid, { roomId }));
    assert.equal(afterRsvp.events[0].isAttending, true);
    assert.equal(afterRsvp.events[0].attendeeCount, 1);
    assert.equal(afterRsvp.events[0].capacity, 1);
    assert.equal(afterRsvp.events[0].isFull, true);
    await assert.rejects(
      () => rsvpRoomEvent.run(call(ownerUid, { eventId: createdEventId })),
      (error) => error && error.code === "resource-exhausted",
      "a second member cannot reserve the final occupied seat",
    );
    const cancelled = await cancelRoomEventRsvp.run(call(memberUid, { eventId: createdEventId }));
    assert.equal(cancelled.attending, false);
    assert.equal(cancelled.idempotentReplay, false);
    const cancelReplay = await cancelRoomEventRsvp.run(call(memberUid, { eventId: createdEventId }));
    assert.equal(cancelReplay.idempotentReplay, true);
    assert.equal((await eventRef.get()).data().attendeeCount, 0);
    const concurrentReservations = await Promise.allSettled([
      rsvpRoomEvent.run(call(memberUid, { eventId: createdEventId })),
      rsvpRoomEvent.run(call(ownerUid, { eventId: createdEventId })),
    ]);
    const accepted = concurrentReservations
      .map((result, index) => ({ result, uid: index === 0 ? memberUid : ownerUid }))
      .filter((entry) => entry.result.status === "fulfilled");
    const rejected = concurrentReservations.filter((result) => result.status === "rejected");
    assert.equal(accepted.length, 1, "only one concurrent request can claim the final seat");
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.code, "resource-exhausted");
    finalAttendeeUid = accepted[0].uid;
    assert.equal((await eventRef.get()).data().attendeeCount, 1);

    await assert.rejects(
      () => listRoomEvents.run(call(minorUid, { roomId })),
      (error) => error && error.code === "permission-denied",
    );
    await assert.rejects(
      () => createRoomEvent.run(call(memberUid, {
        roomId,
        title: "حدث غير مصرح",
        eventType: "announcement",
        startsAtMs: Date.now() + 60 * 60 * 1000,
      })),
      (error) => error && error.code === "permission-denied",
    );

    await setRoomEventStatus.run(call(ownerUid, {
      eventId: createdEventId,
      status: "live",
    }));
    await setRoomEventStatus.run(call(ownerUid, {
      eventId: createdEventId,
      status: "completed",
    }));
    const completed = await eventRef.collection("attendees").doc(finalAttendeeUid).get();
    assert.equal(completed.exists, true);
    assert.equal((await eventRef.get()).data().status, "completed");
  } finally {
    if (createdEventId) await db.recursiveDelete(db.collection("roomEvents").doc(createdEventId)).catch(() => undefined);
    await db.recursiveDelete(roomRef).catch(() => undefined);
    await Promise.all([ownerRef, memberRef, minorRef].map((ref) => db.recursiveDelete(ref).catch(() => undefined)));
  }
});

test("owner status and member event reads fail closed on guest, suspension, missing membership or inactive room",async()=>{
 const owner=uid("event_owner_guard"),member=uid("event_member_guard"),roomId=uid("event_guard_room");
 const ownerRef=db.collection("users").doc(owner),memberRef=db.collection("users").doc(member),roomRef=db.collection("rooms").doc(roomId);
 const ownerMembership=roomRef.collection("members").doc(owner),memberMembership=roomRef.collection("members").doc(member);
 const input={roomId,title:"جلسة",description:"اختبار خاص",eventType:"announcement",startsAtMs:Date.now()+10*60*1000,durationMinutes:30,capacity:2};
 let eventRef;
 try{
  await Promise.all([ownerRef.set({profileCompleted:true,accountStatus:"active",age:30}),memberRef.set({profileCompleted:true,accountStatus:"active",age:31}),
   roomRef.set({roomId,ownerUid:owner,kind:"public",audience:"adult",status:"active",capacity:20,invitedUids:[]}),
   ownerMembership.set({uid:owner,role:"owner",accountType:"member"}),memberMembership.set({uid:member,role:"member",accountType:"member"})]);
  const created=await createRoomEvent.run(call(owner,input));eventRef=db.collection("roomEvents").doc(created.eventId);
  const eventId=created.eventId,denied=e=>e.code==="permission-denied";
  await assert.rejects(()=>createRoomEvent.run(call(owner,input,"anonymous")),denied);
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId},"anonymous")),denied);
  await assert.rejects(()=>rsvpRoomEvent.run(call(member,{eventId},"anonymous")),denied);
  await assert.rejects(()=>setRoomEventStatus.run(call(owner,{eventId,status:"live"},"anonymous")),denied);
  await ownerRef.update({accountStatus:"suspended"});
  await assert.rejects(()=>setRoomEventStatus.run(call(owner,{eventId,status:"live"})),denied);
  assert.equal((await eventRef.get()).data().status,"scheduled");
  await ownerRef.update({accountStatus:"active"});
  await ownerMembership.delete();
  await assert.rejects(()=>setRoomEventStatus.run(call(owner,{eventId,status:"live"})),denied);
  await ownerMembership.set({uid:owner,role:"owner",accountType:"member"});
  await memberMembership.delete();
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId})),denied);
  await assert.rejects(()=>rsvpRoomEvent.run(call(member,{eventId})),denied);
  assert.equal((await eventRef.get()).data().attendeeCount,0);
  await memberMembership.set({uid:member,role:"member",accountType:"member"});
  await roomRef.update({status:"closed"});
  await assert.rejects(()=>setRoomEventStatus.run(call(owner,{eventId,status:"live"})),denied);
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId})),denied);
  assert.equal((await eventRef.get()).data().status,"scheduled");
 }finally{if(eventRef)await db.recursiveDelete(eventRef);await db.recursiveDelete(roomRef);await Promise.all([ownerRef.delete(),memberRef.delete()]);}
});

test("private event access binds exact rental, expiry, invitation and schedule within duration",async()=>{
 const owner=uid("rented_event_owner"),member=uid("rented_event_member"),roomId=uid("rented_event_room"),rentalId=uid("rented_event_rental");
 const ownerRef=db.collection("users").doc(owner),memberRef=db.collection("users").doc(member),roomRef=db.collection("rooms").doc(roomId),rentalRef=db.collection("roomRentals").doc(rentalId);
 const now=Date.now(),expiry=Timestamp.fromMillis(now+2*60*60*1000);
 const input={roomId,title:"جلسة",description:"اختبار خاص",eventType:"announcement",startsAtMs:now+10*60*1000,durationMinutes:30,capacity:2};
 let eventRef;
 try{
  await Promise.all([ownerRef.set({profileCompleted:true,accountStatus:"active",age:30}),memberRef.set({profileCompleted:true,accountStatus:"active",age:31}),
   roomRef.set({roomId,ownerUid:owner,kind:"private",isRented:true,rentalId,expiresAt:expiry,audience:"adult",status:"active",capacity:20,invitedUids:[member]}),
   rentalRef.set({rentalId,roomId,ownerUid:owner,status:"active",expiresAt:expiry}),
   roomRef.collection("members").doc(owner).set({uid:owner,role:"owner",accountType:"member"}),roomRef.collection("members").doc(member).set({uid:member,role:"member",accountType:"member"})]);
  await assert.rejects(()=>createRoomEvent.run(call(owner,{...input,startsAtMs:now+110*60*1000})),e=>e.code==="failed-precondition");
  const created=await createRoomEvent.run(call(owner,input));eventRef=db.collection("roomEvents").doc(created.eventId);
  const eventId=created.eventId,denied=e=>e.code==="permission-denied";
  assert.equal((await listRoomEvents.run(call(member,{roomId}))).events.length,1);
  await roomRef.update({invitedUids:[]});
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId})),denied);
  await assert.rejects(()=>rsvpRoomEvent.run(call(member,{eventId})),denied);
  await roomRef.update({invitedUids:[member]});
  await rsvpRoomEvent.run(call(member,{eventId}));
  await rentalRef.update({roomId:"wrong-room"});
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId})),denied);
  await assert.rejects(()=>setRoomEventStatus.run(call(owner,{eventId,status:"live"})),denied);
  await rentalRef.update({roomId,expiresAt:Timestamp.fromMillis(now-1000)});
  await assert.rejects(()=>listRoomEvents.run(call(member,{roomId})),denied);
  await assert.rejects(()=>cancelRoomEventRsvp.run(call(member,{eventId})),denied);
  assert.equal((await eventRef.get()).data().attendeeCount,1);
  assert.equal((await eventRef.get()).data().status,"scheduled");
 }finally{if(eventRef)await db.recursiveDelete(eventRef);await db.recursiveDelete(roomRef);await Promise.all([rentalRef.delete(),ownerRef.delete(),memberRef.delete()]);}
});
