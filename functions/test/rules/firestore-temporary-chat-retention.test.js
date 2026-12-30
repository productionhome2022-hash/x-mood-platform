"use strict";
// Fail closed before SDK import. Isolated Firestore metadata only, no Storage,
// production credentials, Auth, AppCheck or live provider action.
const {requireVerifiedTemporaryChatRetentionRoute}=require("../../scripts/verified-firestore-temporary-chat-retention-preflight.cjs");
const route=requireVerifiedTemporaryChatRetentionRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackages=["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library","node_modules/typescript","node_modules/firebase-functions"];
for(const pkg of exactPackages) assert.equal(read(pkg+"/package.json").version,lock.packages[pkg].version);
assert.equal(route.projectId,"mawda-app-2026");assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
// Compile the exact mounted TypeScript source in memory and compare every
// emitted byte against the independently staged, immutable build products.
const ts=require("typescript");
const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,strict:true};
for(const file of ["temporary-chat-retention-sweep","chat-text-retention-sweep","chat-retention-policy"]){
  const source=fs.readFileSync(path.join(root,"src",file+".ts"),"utf8");
  const result=ts.transpileModule(source,{compilerOptions,fileName:file+".ts",reportDiagnostics:true});
  assert.equal(result.diagnostics.length,0);assert.equal(result.outputText,fs.readFileSync(path.join(root,"lib",file+".js"),"utf8"));
}
// Same throw-only detection family as the actual successful bdf58 Admin SDK
// probe. No fake credentials, token, endpoint change or fallback is supplied.
let credentialAttempts=0;const attemptedMethods=[];
function denyAttempt(label){return function(){credentialAttempts++;attemptedMethods.push(label);throw Error("FORBIDDEN_CREDENTIAL_DISCOVERY_OR_TOKEN_ATTEMPT");};}
const seen=new Set();
for(const mod of ["firebase-admin/app","firebase-admin/firestore","@google-cloud/firestore","@google-cloud/firestore-api","google-gax"]){
 const req=createRequire(require.resolve(mod));const resolved=req.resolve("google-auth-library");
 if(seen.has(resolved))continue;seen.add(resolved);
 const {GoogleAuth}=req("google-auth-library");
 for(const method of ["getApplicationDefault","getApplicationDefaultAsync","getClient","getAccessToken","getCredentials","getProjectId","getIdTokenClient","_getApplicationDefaultAsync"]){
  if(typeof GoogleAuth.prototype[method]==="function")Object.defineProperty(GoogleAuth.prototype,method,{value:denyAttempt("GoogleAuth:"+mod+":"+method),writable:false,configurable:false});
 }
}
assert.equal(seen.size,3,"All locked Firebase Admin/Firestore/GAX auth-library families must be guarded");
test.after(()=>{if(credentialAttempts!==0)console.log("FORBIDDEN_CREDENTIAL_METHODS "+JSON.stringify(attemptedMethods));assert.equal(credentialAttempts,0,"Credential attempt invalidates whole isolated temporary chat retention probe");console.log("FIRESTORE_TEMPORARY_CHAT_RETENTION_CREDENTIAL_ATTEMPTS_ZERO");});
const {Firestore,Timestamp}=require("@google-cloud/firestore");
const {finalizeTemporaryChatWithFirestore,runTemporaryChatRetentionSweepWithFirestore}=require("../../lib/temporary-chat-retention-sweep");
const {TEMPORARY_CHAT_RETENTION_MS}=require("../../lib/chat-retention-policy");
async function fixture(fn){
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const prefix="local-temp-retention-"+randomUUID(),refs=[];
 const first=Timestamp.fromMillis(Date.now()-TEMPORARY_CHAT_RETENTION_MS-60000);
 const participants=[prefix+"-alice",prefix+"-bob"];
 const chatRef=db.collection("directChats").doc(prefix);
 const auditRef=db.collection("chatRetentionDeletionAudit").doc(prefix+"_"+first.toMillis());
 async function seed(ref,data){await ref.create(data);refs.push(ref);return ref;}
 const createChat=(extra={})=>seed(chatRef,{retentionMode:"temporary",participantUids:participants,temporaryRetentionStartedAt:first,
   temporaryRetentionExpiresAt:Timestamp.fromMillis(first.toMillis()+8*3600000),...extra});
 try{await fn({db,prefix,first,participants,chatRef,auditRef,createChat,seed,refs});}
 finally{try{for(const ref of refs.reverse())await ref.delete();await auditRef.delete();}finally{await db.terminate();}}
}
test("actual SDK sweep uses canonical first clock, atomically removes enumerated metadata and queues only dedicated media",async()=>fixture(async({db,prefix,first,participants,chatRef,auditRef,createChat,seed,refs})=>{
 await createChat({lastMessageAt:Timestamp.now(),lastMessageId:"later"});
 const msg1=await seed(chatRef.collection("messages").doc("first"),{type:"text",createdAt:first,text:"first"});
 const assetId=randomUUID(),stickerId=randomUUID(),otherAssetId=randomUUID();
 const mediaSentAt=Timestamp.fromMillis(first.toMillis()+3600000);
 const msg2=await seed(chatRef.collection("messages").doc("later"),{type:"attachment",createdAt:mediaSentAt,mediaId:assetId,mediaIds:[stickerId,otherAssetId]});
 const receipt=await seed(chatRef.collection("readReceipts").doc(participants[0]),{uid:participants[0],lastReadMessageId:"later"});
 const linked=await seed(db.collection("mediaAssets").doc(assetId),{mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:chatRef.id,
   linkedMessageId:msg2.id,mediaSentAt,status:"security_approved",retentionExpiresAt:Timestamp.fromMillis(mediaSentAt.toMillis()+TEMPORARY_CHAT_RETENTION_MS)});
 const sticker=await seed(db.collection("mediaAssets").doc(stickerId),{mediaPurpose:"sticker",status:"security_approved"});
 const other=await seed(db.collection("mediaAssets").doc(otherAssetId),{mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:prefix+"-other",status:"security_approved"});
 const notif=uid=>db.collection("users").doc(uid).collection("notifications");
 const n1=await seed(notif(participants[0]).doc("first"),{chatId:chatRef.id,messageId:"first"});
 const n2=await seed(notif(participants[1]).doc("later"),{messageId:"later"}); // Legacy exact message-id notification.
 const unrelated=await seed(notif(participants[1]).doc("first"),{chatId:prefix+"-other",messageId:"first"});
 const thirdParty=await seed(notif(prefix+"-outsider").doc("first"),{chatId:chatRef.id,messageId:"first"});
 const progress=db.collection("chatRetentionControl").doc("temporary-first-message-clock-v2-immutable");
 assert.equal((await progress.get()).exists,false,"Fresh isolated migration namespace required");
 refs.push(progress);
 const result=await runTemporaryChatRetentionSweepWithFirestore(db,{error(){throw Error("UNEXPECTED_TEMPORARY_RETENTION_FAILURE");}});
 assert.deepEqual(result,{chats:1,messages:2,notifications:2,mediaAssets:1,failures:0});
 for(const ref of [chatRef,msg1,msg2,receipt,n1,n2])assert.equal((await ref.get()).exists,false,ref.path);
 for(const ref of [unrelated,thirdParty,sticker,other])assert.equal((await ref.get()).exists,true,ref.path);
 assert.equal((await sticker.get()).data().status,"security_approved");assert.equal((await other.get()).data().status,"security_approved");
 const queued=(await linked.get()).data();
 assert.equal(queued.status,"manual_deletion_pending");
 assert.equal(queued.retentionExpiresAt.toMillis(),first.toMillis()+TEMPORARY_CHAT_RETENTION_MS);
 assert.ok(queued.manualDeletionRequestedAt instanceof Timestamp);
 const audit=(await auditRef.get()).data();assert.equal(audit.outcome,"conversation_data_deleted_media_queued");
 assert.equal(audit.deletedMessageCount,2);assert.equal(audit.queuedMediaCount,1);assert.ok(audit.firstMessageAt.isEqual(first));
 assert.equal(audit.text,undefined);assert.equal(audit.mediaId,undefined);
 // This lane proves queued metadata, never actual object deletion.
}));
test("real transaction observes a legal hold committed after descendant discovery and refuses every destructive write",async()=>fixture(async({db,first,participants,chatRef,auditRef,createChat,seed})=>{
 await createChat();
 const msg=await seed(chatRef.collection("messages").doc("first"),{type:"text",createdAt:first});
 const note=await seed(db.collection("users").doc(participants[0]).collection("notifications").doc("first"),{chatId:chatRef.id});
 // Controlled boundary observation: the actual Firestore finalizer runs
 // listCollections/listDocuments before calling runTransaction. Interpose a
 // single real SDK write at that boundary, then call the original SDK method.
 // No fake DB, transaction, response, timestamp, credential or endpoint.
 const original=db.runTransaction.bind(db);let inserted=false;
 Object.defineProperty(db,"runTransaction",{configurable:true,value:async function(update,options){
   if(!inserted){inserted=true;await msg.update({legalHoldStatus:"active"});}
   return original(update,options);
 }});
 try{
   assert.deepEqual(await finalizeTemporaryChatWithFirestore(db,chatRef),{chats:0,messages:0,notifications:0,mediaAssets:0,failures:0});
   assert.equal(inserted,true);
 }finally{delete db.runTransaction;}
 assert.equal((await msg.get()).data().legalHoldStatus,"active");assert.equal((await chatRef.get()).data().retentionDeletionStatus,"legal_hold_blocked");
 assert.equal((await note.get()).exists,true);assert.equal((await auditRef.get()).exists,false);
 await msg.update({legalHoldStatus:"released"});
 assert.equal((await finalizeTemporaryChatWithFirestore(db,chatRef)).chats,1);
}));
test("real Firestore unknown/nested descendants and overflow block all deletion and queueing",async()=>fixture(async({db,first,chatRef,auditRef,createChat,seed,refs})=>{
 await createChat();
 const msg=await seed(chatRef.collection("messages").doc("first"),{type:"text",createdAt:first});
 const unknown=await seed(chatRef.collection("unrecognized").doc("child"),{legalHoldStatus:"active"});
 const assertIntact=async()=>{
   assert.equal((await chatRef.get()).exists,true);assert.equal((await msg.get()).exists,true);assert.equal((await auditRef.get()).exists,false);
 };
 await assert.rejects(finalizeTemporaryChatWithFirestore(db,chatRef),/TEMPORARY_CHAT_UNKNOWN_DESCENDANTS/);await assertIntact();assert.equal((await unknown.get()).exists,true);
 await unknown.delete();
 const nested=await seed(msg.collection("nested").doc("held"),{legalHoldStatus:"active"});
 await assert.rejects(finalizeTemporaryChatWithFirestore(db,chatRef),/TEMPORARY_CHAT_UNKNOWN_DESCENDANTS/);await assertIntact();assert.equal((await nested.get()).exists,true);
 await nested.delete();
 // Missing intermediate document with live descendant: listDocuments must
 // expose its reference; it will be rejected rather than recursively deleted.
 const missing=chatRef.collection("messages").doc("missing-parent");
 const orphan=await seed(missing.collection("nested").doc("orphan"),{legalHoldStatus:"active"});
 await assert.rejects(finalizeTemporaryChatWithFirestore(db,chatRef),/TEMPORARY_CHAT_UNKNOWN_DESCENDANTS/);await assertIntact();assert.equal((await orphan.get()).exists,true);
 await orphan.delete();
 const overflow=[];
 for(let i=0;i<100;i++)overflow.push(await seed(chatRef.collection("messages").doc("extra-"+i),{type:"text",createdAt:first}));
 await assert.rejects(finalizeTemporaryChatWithFirestore(db,chatRef),/TEMPORARY_CHAT_ATOMIC_LIMIT_EXCEEDED/);await assertIntact();
 for(const ref of overflow)assert.equal((await ref.get()).exists,true,ref.path);
}));
test("real dedicated asset hold preserves whole conversation metadata and all other assets",async()=>fixture(async({db,first,chatRef,auditRef,createChat,seed})=>{
 await createChat();
 const idA=randomUUID(),idB=randomUUID();
 await seed(chatRef.collection("messages").doc("first"),{type:"attachment",createdAt:first,mediaId:idA});
 const common={mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:chatRef.id,status:"security_approved"};
 const a=await seed(db.collection("mediaAssets").doc(idA),common);
 const b=await seed(db.collection("mediaAssets").doc(idB),{...common,legalHoldStatus:"active"});
 assert.deepEqual(await finalizeTemporaryChatWithFirestore(db,chatRef),{chats:0,messages:0,notifications:0,mediaAssets:0,failures:0});
 assert.equal((await a.get()).data().status,"security_approved");assert.equal((await b.get()).data().legalHoldStatus,"active");
 assert.equal((await chatRef.get()).data().retentionDeletionStatus,"legal_hold_blocked");assert.equal((await auditRef.get()).exists,false);
}));

async function supplementalClosureFixture(h,options={}){
 const {db,first,participants,chatRef,createChat,seed}=h;
 const mediaId=randomUUID(),objectId=randomUUID(),messageId=require("node:crypto").createHash("sha256").update(objectId).digest("hex");
 const sentAtMs=first.toMillis()+60_000,canonical=first.toMillis()+TEMPORARY_CHAT_RETENTION_MS;
 const sha256="a".repeat(64),generation='"local-generation"';
 await createChat({temporaryRetentionExpiresAt:Timestamp.fromMillis(canonical+60000),lastMessageId:messageId});
 const message=await seed(chatRef.collection("messages").doc(messageId),{mediaId,senderUid:participants[0],createdAt:Timestamp.fromMillis(sentAtMs)});
 const asset=await seed(db.collection("mediaAssets").doc(mediaId),{mediaId,ownerUid:participants[0],mediaPurpose:"chat",storageBackend:"supplemental-supabase",supplementalObjectId:objectId,
  linkedScope:"direct",linkedConversationId:chatRef.id,linkedMessageId:messageId,mediaSentAt:Timestamp.fromMillis(sentAtMs),retentionExpiresAt:Timestamp.fromMillis(canonical+50000),status:"security_approved"});
 const ticketRef=db.collection("supplementalPrivateMediaV1").doc(objectId);
 if(!options.missing)await seed(ticketRef,{provider:"supabase",objectId,canonicalAssetId:mediaId,uid:participants[0],target:chatRef.id,linkedScope:"direct",kind:"private-media",messageId,
  sentAt:sentAtMs,createdAt:sentAtMs-1000,deleteBy:canonical+40000,sha256,generation,state:"released",...options.ticket});
 return {message,asset,ticketRef,canonical,mediaId,objectId,messageId,sha256,generation};
}

test("actual isolated temporary sweep atomically binds exact supplemental ticket, earlier deadline and content-free audit before metadata deletion",async()=>fixture(async h=>{
 const f=await supplementalClosureFixture(h);
 const result=await finalizeTemporaryChatWithFirestore(h.db,h.chatRef);
 assert.equal(result.chats,1);assert.equal(result.mediaAssets,1);
 assert.equal((await h.chatRef.get()).exists,false);assert.equal((await f.message.get()).exists,false);
 const t=(await f.ticketRef.get()).data(),asset=(await f.asset.get()).data(),audit=(await h.auditRef.get()).data();
 assert.equal(t.state,"cleanup-pending");assert.equal(t.deleteBy,f.canonical);assert.equal(asset.retentionExpiresAt.toMillis(),f.canonical);
 assert.deepEqual(t.canonicalRetentionClosure,asset.supplementalRetentionClosure);
 assert.equal(t.canonicalRetentionClosure.messageId,f.messageId);assert.equal(t.canonicalRetentionClosure.objectId,f.objectId);
 assert.equal(t.canonicalRetentionClosure.auditId,h.auditRef.id);
 assert.deepEqual(audit.supplementalClosureRefs,[t.canonicalRetentionClosure.closureId]);
 assert.equal(t.canonicalRetentionClosure.uid,undefined);assert.equal(t.canonicalRetentionClosure.text,undefined);
 assert.equal(t.cleanupReceipt,undefined);assert.equal(t.deletionReceipt,undefined);
}));

test("actual isolated temporary sweep refuses missing or mismatched supplemental ticket before any metadata deletion",async()=>{
 for(const options of [{missing:true},{ticket:{canonicalAssetId:randomUUID()}},{ticket:{sha256:"bad"}}])await fixture(async h=>{
  const f=await supplementalClosureFixture(h,options);
  await assert.rejects(finalizeTemporaryChatWithFirestore(h.db,h.chatRef),/SUPPLEMENTAL_TEMPORARY_CLOSURE_TICKET_BINDING_INVALID/);
  assert.equal((await h.chatRef.get()).exists,true);assert.equal((await f.message.get()).exists,true);
  assert.equal((await f.asset.get()).data().status,"security_approved");assert.equal((await h.auditRef.get()).exists,false);
 });
});

test("actual isolated temporary sweep retains held or effect-fenced supplemental metadata, never declares absence",async()=>{
 for(const [ticket,status] of [[{activeLegalHoldId:"local-active-hold"},"legal_hold_blocked"],[{state:"deleting",cleanupLease:{attemptStartedAt:Date.now()-1}},"deletion_pending"]])await fixture(async h=>{
  const f=await supplementalClosureFixture(h,{ticket});
  const result=await finalizeTemporaryChatWithFirestore(h.db,h.chatRef);
  assert.equal(result.chats,0);assert.equal((await h.chatRef.get()).data().retentionDeletionStatus,status);
  assert.equal((await f.message.get()).exists,true);assert.equal((await f.asset.get()).data().status,"security_approved");
  assert.equal((await h.auditRef.get()).exists,false);assert.equal((await f.ticketRef.get()).data().canonicalRetentionClosure,undefined);
 });
});
