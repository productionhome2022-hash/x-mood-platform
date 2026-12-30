"use strict";
// Exact-source direct-text-read lane only. Verify same-process isolation before
// any SDK import, then inject the official default app/Firestore instance
// before loading the actual production index module. No generic bypass.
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
assert.equal(getApps().length,0,"No existing Admin client may be inherited");
const credential=applicationDefault();
for(const method of ["getAccessToken","getProjectId","getIDToken","getServiceAccountEmail","isComputeEngineCredential"]){
 if(typeof credential[method]==="function")Object.defineProperty(credential,method,{value:denyAttempt("AdminADC:"+method),writable:false,configurable:false});
}
const app=initializeApp({projectId:route.projectId,credential});
const injectedDb=getFirestore(app);
injectedDb.settings({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
let networkAttempts=0;
Object.defineProperty(globalThis,"fetch",{value:async()=>{networkAttempts++;throw Error("FORBIDDEN_PROVIDER_FETCH");},writable:false,configurable:false});
test.after(async()=>{
 try {await injectedDb.terminate();await deleteApp(app);} finally {
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates direct-text-read integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("DIRECT_TEXT_READ_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {getDirectMessages,getMyDirectChats,markDirectChatRead}=require("../../lib/index");
const {createDirectChatId}=require("../../lib/direct-chat-id");
const {Timestamp}=require("firebase-admin/firestore");
const {createHash}=require("node:crypto");
const db=getFirestore();assert.strictEqual(db,injectedDb,"Actual index must reuse independently configured default Firestore");
const DAY=86400000,HOUR=3600000,hash=x=>createHash("sha256").update(x).digest("hex"),uid=()=>"local-direct-member-"+randomUUID();
const call=(actor,data={},provider="password")=>({auth:{uid:actor,token:{firebase:{sign_in_provider:provider}}},data});
const code=name=>err=>err?.code===name;
const profile=()=>({profileCompleted:true,accountStatus:"active",age:24,displayName:"Isolated synthetic member",blockedUids:[]});
async function fixture({mode="normal",times=[Date.now()-4000,Date.now()-2000],first,storedExpiry,fakeId}={}){
 const a=uid(),b=uid(),outsider=uid(),users=[a,b,outsider].map(u=>db.collection("users").doc(u));
 await Promise.all(users.map(ref=>ref.create(profile())));
 const chatId=fakeId??createDirectChatId(a,b),chat=db.collection("directChats").doc(chatId),messages=times.map((ms,n)=>({id:hash(chatId+":"+n),ms,text:"synthetic local text "+n}));
 const last=messages.at(-1),firstMessage=messages[0];
 const data={participantUids:[a,b].sort(),retentionMode:mode,lastMessageId:last.id,lastMessageAt:Timestamp.fromMillis(last.ms),lastMessageSenderUid:a,lastMessagePreview:last.text,firstMessageId:firstMessage.id};
 if(mode==="temporary")Object.assign(data,{temporaryRetentionStartedAt:Timestamp.fromMillis(first),temporaryRetentionExpiresAt:Timestamp.fromMillis(storedExpiry),temporaryRetentionClockVersion:1});
 await chat.create(data);
 await Promise.all(messages.map(m=>chat.collection("messages").doc(m.id).create({messageId:m.id,senderUid:a,recipientUid:b,text:m.text,type:"text",createdAt:Timestamp.fromMillis(m.ms)})));
 return {a,b,outsider,users,chat,chatId,messages,receipt:u=>chat.collection("readReceipts").doc(u),close:async()=>{await db.recursiveDelete(chat);await Promise.all(users.map(ref=>db.recursiveDelete(ref)));}};
}
// All participant records, message contents and clocks are local synthetic
// fixtures; .run exercises actual backend logic, not live token/App Check,
// notification, send, storage, or physical deletion provider behavior.
test("actual member private text pagination, bounded inbox and receipt link to the exact pair",async()=>{
 const clock=Date.now(),f=await fixture({times:[clock-8*DAY,clock-4000,clock-2000]});
 try{
  const [old,first,last]=f.messages;
  const latest=await getDirectMessages.run(call(f.a,{peerUid:f.b,limit:1}));assert.equal(latest.chatId,f.chatId);assert.equal(latest.peerUid,f.b);assert.deepEqual(latest.messages.map(m=>m.messageId),[last.id]);assert.equal(latest.hasMore,true);assert.ok(latest.nextPageToken);
  const prior=await getDirectMessages.run(call(f.a,{chatId:f.chatId,limit:1,beforePageToken:latest.nextPageToken}));assert.deepEqual(prior.messages.map(m=>m.messageId),[first.id]);assert.equal(prior.hasMore,false);assert.ok(!prior.messages.some(m=>m.messageId===old.id));
  await assert.rejects(getDirectMessages.run(call(f.a,{chatId:f.chatId,beforePageToken:latest.nextPageToken,afterPageToken:latest.nextPageToken})),code("invalid-argument"));
  const before=await getMyDirectChats.run(call(f.b));assert.equal(before.chats.find(x=>x.chatId===f.chatId).hasUnread,true);
  const result=await markDirectChatRead.run(call(f.b,{chatId:f.chatId}));assert.equal(result.marked,true);assert.equal(result.lastReadMessageId,last.id);const r=(await f.receipt(f.b).get()).data();assert.equal(r.uid,f.b);assert.equal(r.lastReadMessageId,last.id);assert.equal(r.lastReadMessageCreatedAt.toMillis(),last.ms);
  assert.equal((await getMyDirectChats.run(call(f.b))).chats.find(x=>x.chatId===f.chatId).hasUnread,false);
  assert.equal((await getDirectMessages.run(call(f.a,{chatId:f.chatId,limit:1}))).messages[0].isReadByPeer,true);
  const emptyId=createDirectChatId(f.a,f.outsider);const empty=await getDirectMessages.run(call(f.a,{peerUid:f.outsider}));assert.equal(empty.chatId,emptyId);assert.deepEqual(empty.messages,[]);assert.equal((await db.collection("directChats").doc(emptyId).get()).exists,false);
 }finally{await f.close();}
});
test("actual private text read and receipt refuse guest, outsider, malformed pair, both-direction blocks, incomplete peer and age boundary",async()=>{
 const f=await fixture(),bad=await fixture({fakeId:hash("wrong-local-pair:"+randomUUID())});
 async function denied(actor,provider="password",other=f){await assert.rejects(getDirectMessages.run(call(actor,{chatId:other.chatId},provider)),code("permission-denied"));await assert.rejects(markDirectChatRead.run(call(actor,{chatId:other.chatId},provider)),code("permission-denied"));assert.equal((await other.receipt(actor).get()).exists,false);}
 try{
  await assert.rejects(getDirectMessages.run({auth:null,data:{chatId:f.chatId}}),code("unauthenticated"));
  await denied(f.a,"anonymous");await denied(f.outsider);await assert.rejects(getMyDirectChats.run(call(f.a,{},"anonymous")),code("permission-denied"));
  await assert.rejects(getDirectMessages.run(call(f.a,{chatId:f.chatId,peerUid:f.outsider})),code("permission-denied"));
  await denied(bad.a,"password",bad);assert.ok(!(await getMyDirectChats.run(call(bad.a))).chats.some(x=>x.chatId===bad.chatId));
  for(const [index,patch] of [[0,{blockedUids:[f.b]}],[1,{blockedUids:[f.a]}],[1,{profileCompleted:false}],[1,{age:17}],[1,{accountStatus:"suspended"}]]){
   await f.users[index].update(patch);await denied(f.a);assert.ok(!(await getMyDirectChats.run(call(f.a))).chats.some(x=>x.chatId===f.chatId));await f.users[index].set(profile());
  }
  assert.equal((await getDirectMessages.run(call(f.a,{chatId:f.chatId}))).messages.length,2);
 }finally{await f.close();await bad.close();}
});
test("actual private text retention denies overdue temporary chat regardless of later stored expiry, hides expired normal preview and preserves important history",async()=>{
 const clock=Date.now(),temporary=await fixture({mode:"temporary",times:[clock-4*HOUR-10000],first:clock-4*HOUR-10000,storedExpiry:clock+HOUR}),normal=await fixture({times:[clock-8*DAY]}),important=await fixture({mode:"important",times:[clock-8*DAY]});
 try{
  await assert.rejects(getDirectMessages.run(call(temporary.a,{chatId:temporary.chatId})),code("not-found"));await assert.rejects(markDirectChatRead.run(call(temporary.a,{chatId:temporary.chatId})),code("not-found"));assert.ok(!(await getMyDirectChats.run(call(temporary.a))).chats.some(x=>x.chatId===temporary.chatId));assert.equal((await temporary.receipt(temporary.a).get()).exists,false);
  assert.equal((await getDirectMessages.run(call(normal.a,{chatId:normal.chatId}))).messages.length,0);assert.equal((await markDirectChatRead.run(call(normal.b,{chatId:normal.chatId}))).marked,false);const inbox=(await getMyDirectChats.run(call(normal.b))).chats.find(x=>x.chatId===normal.chatId);assert.equal(inbox.lastMessagePreview,"");assert.equal(inbox.lastMessageAt,null);
  assert.equal((await getDirectMessages.run(call(important.a,{chatId:important.chatId}))).messages.length,1);
  assert.equal((await temporary.chat.collection("messages").get()).size,1); // access denied; not physical deletion evidence
 }finally{for(const f of [temporary,normal,important])await f.close();}
});


// Deterministic interleaving of REAL local SDK operations, not substituted
// query results: mutate a synthetic account/chat after receipt read, before
// the final exact batch. Restore SDK method after each isolated case.
async function interleaveGetAll(predicate,action,run){
 const inherited=Object.getOwnPropertyDescriptor(db,"getAll"),actual=db.getAll.bind(db);let done=false;
 Object.defineProperty(db,"getAll",{value:async(...refs)=>{const enabled=!done&&predicate(refs);if(enabled)done=true;const result=await actual(...refs);if(enabled)await action();return result;},writable:true,configurable:true});
 try{await run();assert.equal(done,true,"expected real local read interleaving");}finally{if(inherited)Object.defineProperty(db,"getAll",inherited);else delete db.getAll;}
}
test("actual inbox final exact read refuses concurrently blocked or changed pair and uses current retention preview",async()=>{
 const clock=Date.now(),f=await fixture();
 try{
  const receiptRead=refs=>refs.some(r=>r.path===f.receipt(f.a).path);
  await interleaveGetAll(receiptRead,()=>f.users[1].update({blockedUids:[f.a]}),async()=>{assert.ok(!(await getMyDirectChats.run(call(f.a))).chats.some(x=>x.chatId===f.chatId));});
  await f.users[1].set(profile());
  await interleaveGetAll(receiptRead,()=>f.chat.update({participantUids:[f.a,f.outsider].sort()}),async()=>{assert.ok(!(await getMyDirectChats.run(call(f.a))).chats.some(x=>x.chatId===f.chatId));});
  await f.chat.update({participantUids:[f.a,f.b].sort()});
  await interleaveGetAll(receiptRead,()=>f.chat.update({retentionMode:"temporary",temporaryRetentionStartedAt:Timestamp.fromMillis(clock-4*HOUR-10000),temporaryRetentionExpiresAt:Timestamp.fromMillis(clock+HOUR)}),async()=>{assert.ok(!(await getMyDirectChats.run(call(f.a))).chats.some(x=>x.chatId===f.chatId));});
 }finally{await f.close();}
});
// DocumentReference.get() in the locked Admin Firestore client delegates to
// Firestore.getAll(this). Distinguish that initial one-document read from the
// exact final ordered user/peer/chat batch. Interleave only after observing
// real initial absence, and inspect the real final batch without substitution.
async function interleaveEmptyFinalBatch(f,emptyRef,action,inspectFinal,expectedCode){
 const actual=db.getAll.bind(db),descriptor=Object.getOwnPropertyDescriptor(db,"getAll");
 const expectedPaths=[f.users[0].path,f.users[2].path,emptyRef.path];
 let initialMissingReads=0,finalBatches=0;
 Object.defineProperty(db,"getAll",{value:async(...refs)=>{
  if(refs.length===1&&refs[0]?.path===emptyRef.path){
   const snapshots=await actual(...refs);
   assert.equal(finalBatches,0,"initial read must precede final batch");
   assert.equal(snapshots.length,1);assert.equal(snapshots[0].ref.path,emptyRef.path);
   assert.equal(snapshots[0].exists,false,"initial real chat snapshot must be absent");
   initialMissingReads++;return snapshots;
  }
  if(refs.length===3&&expectedPaths.every((path,i)=>refs[i]?.path===path)){
   assert.equal(initialMissingReads,1,"the actual initial read must already have observed absence");
   assert.equal(finalBatches,0);finalBatches++;
   await action();const snapshots=await actual(...refs);
   assert.deepEqual(snapshots.map(snapshot=>snapshot.ref.path),expectedPaths);
   inspectFinal(snapshots);return snapshots;
  }
  return actual(...refs);
 },writable:true,configurable:true});
 try{
  await assert.rejects(getDirectMessages.run(call(f.a,{peerUid:f.outsider})),code(expectedCode));
  assert.equal(initialMissingReads,1);assert.equal(finalBatches,1);
 }finally{if(descriptor)Object.defineProperty(db,"getAll",descriptor);else delete db.getAll;}
}
test("actual empty conversation branch checks both profiles and absence immediately before return",async()=>{
 const f=await fixture(),emptyId=createDirectChatId(f.a,f.outsider),emptyRef=db.collection("directChats").doc(emptyId);
 try{
  // Create the actual synthetic chat strictly between the two proven reads.
  // The final batch must see the row, and the handler must reject stale empty.
  await interleaveEmptyFinalBatch(f,emptyRef,()=>emptyRef.create({participantUids:[f.a,f.outsider].sort(),retentionMode:"normal"}),
   snapshots=>{assert.equal(snapshots[2].exists,true);assert.deepEqual(snapshots[2].data().participantUids,[f.a,f.outsider].sort());},"aborted");
  assert.equal((await emptyRef.get()).exists,true);await emptyRef.delete();
  // Also exercise a genuine peer block between reads, without creating a row.
  await interleaveEmptyFinalBatch(f,emptyRef,()=>f.users[2].update({blockedUids:[f.a]}),
   snapshots=>{assert.equal(snapshots[2].exists,false);assert.deepEqual(snapshots[1].data().blockedUids,[f.a]);},"permission-denied");
  assert.equal((await emptyRef.get()).exists,false);
 }finally{await db.recursiveDelete(emptyRef);await f.close();}
});
