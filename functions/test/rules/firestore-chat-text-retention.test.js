"use strict";
// Fail closed before any SDK import. Only the exact isolated Firestore route
// is admissible; no Auth, Storage, global default app or live credentials.
const {requireVerifiedChatTextRetentionRoute}=require("../../scripts/verified-firestore-chat-text-retention-preflight.cjs");
const route=requireVerifiedChatTextRetentionRoute();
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
for(const file of ["chat-text-retention-sweep","chat-retention-policy"]){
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
test.after(()=>{if(credentialAttempts!==0)console.log("FORBIDDEN_CREDENTIAL_METHODS "+JSON.stringify(attemptedMethods));assert.equal(credentialAttempts,0,"Credential attempt invalidates whole isolated chat text retention probe");console.log("FIRESTORE_CHAT_TEXT_RETENTION_CREDENTIAL_ATTEMPTS_ZERO");});
const {Firestore,Timestamp}=require("@google-cloud/firestore");
const {runChatTextRetentionSweepWithFirestore,backfillLegacyTemporaryChatClocks}=require("../../lib/chat-text-retention-sweep");
const {TEMPORARY_CHAT_RETENTION_MS}=require("../../lib/chat-retention-policy");
const day=86400000;
async function fixture(fn){
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const prefix="local-retention-"+randomUUID(),refs=[];
 async function seed(ref,data){await ref.create(data);refs.push(ref);return ref;}
 const direct=id=>db.collection("directChats").doc(prefix+"-"+id);
 const rooms=id=>db.collection("rooms").doc(prefix+"-"+id);
 try{await fn({db,prefix,seed,direct,rooms,refs});}
 finally{try{for(const ref of refs.reverse())await ref.delete();}finally{await db.terminate();}}
}
const quiet={error(){throw Error("UNEXPECTED_CHAT_TEXT_RETENTION_FAILURE");}};
test("real Firestore retention uses exact normal/important/temporary/room modes, legal hold and atomic notification/preview updates",async()=>fixture(async({db,prefix,seed,direct,rooms})=>{
 const now=Date.now(),stamp=days=>Timestamp.fromMillis(now-days*day);
 const normal=await seed(direct("normal"),{retentionMode:"normal",lastMessageId:"expired",lastMessageAt:stamp(8),lastMessagePreview:"expire this",lastMessageSenderUid:"synthetic-sender",messageDeletionRevision:0});
 const important=await seed(direct("important"),{retentionMode:"important",lastMessageId:"kept",lastMessageAt:stamp(8),lastMessagePreview:"keep this",messageDeletionRevision:0});
 const temp=await seed(direct("temp"),{retentionMode:"temporary",temporaryRetentionStartedAt:stamp(8)});
 const heldChat=await seed(direct("held-chat"),{retentionMode:"normal",legalHoldStatus:"active"});
 const room=await seed(rooms("normal"),{retentionMode:"important"}); // Rooms still have fixed seven-day text policy.
 const heldRoom=await seed(rooms("held"),{legalHoldStatus:"active"});
 const recipient=prefix+"-recipient",note=db.collection("users").doc(recipient).collection("notifications").doc("expired");
 const unrelatedNote=db.collection("users").doc(prefix+"-other").collection("notifications").doc("expired");
 await seed(note,{type:"direct_message",chatId:normal.id,messageId:"expired",createdAt:stamp(8)});
 await seed(unrelatedNote,{type:"direct_message",createdAt:stamp(8)});
 const deleting=await seed(normal.collection("messages").doc("expired"),{createdAt:stamp(8),recipientUid:recipient,text:"due"});
 const fresh=await seed(normal.collection("messages").doc("fresh"),{createdAt:stamp(6),text:"not due"});
 const held=await seed(normal.collection("messages").doc("held"),{createdAt:stamp(12),legalHoldStatus:"active",text:"hold"});
 const importantOld=await seed(important.collection("messages").doc("old"),{createdAt:stamp(31),text:"31-day due"});
 const importantKept=await seed(important.collection("messages").doc("kept"),{createdAt:stamp(8),text:"important not due"});
 const temporary=await seed(temp.collection("messages").doc("old"),{createdAt:stamp(8),text:"separate temporary sweep"});
 const conversationHeld=await seed(heldChat.collection("messages").doc("old"),{createdAt:stamp(8),text:"held parent"});
 const roomOld=await seed(room.collection("messages").doc("old"),{createdAt:stamp(8),text:"room due"});
 const roomHeld=await seed(heldRoom.collection("messages").doc("old"),{createdAt:stamp(8),text:"room parent held"});
 const result=await runChatTextRetentionSweepWithFirestore(db,quiet);
 assert.deepEqual(result,{messages:3,failures:0});
 for(const ref of [deleting,importantOld,roomOld,note])assert.equal((await ref.get()).exists,false,ref.path);
 for(const ref of [fresh,held,importantKept,temporary,conversationHeld,roomHeld,unrelatedNote])assert.equal((await ref.get()).exists,true,ref.path);
 const normalAfter=(await normal.get()).data(),importantAfter=(await important.get()).data();
 assert.equal(normalAfter.messageDeletionRevision,1);assert.equal(normalAfter.lastMessagePreview,undefined);
 assert.equal(normalAfter.lastMessageAt,undefined);assert.equal(normalAfter.lastMessageId,"expired");assert.ok(normalAfter.textRetentionPurgedAt instanceof Timestamp);
 assert.equal(importantAfter.messageDeletionRevision,1);assert.equal(importantAfter.lastMessagePreview,"keep this");
 // A subsequent explicit release is visible through a fresh transaction; the
 // prior held snapshot cannot remain an irreversible retention exemption.
 await held.update({legalHoldStatus:"released"});
 assert.deepEqual(await runChatTextRetentionSweepWithFirestore(db,quiet),{messages:1,failures:0});
 assert.equal((await held.get()).exists,false);
}));
test("real Firestore migration repairs expiry from immutable first clock, preserves earlier cap and refuses ambiguous first evidence",async()=>fixture(async({db,seed,direct,refs})=>{
 const now=Date.now(),first=Timestamp.fromMillis(now-3*3600000),later=Timestamp.fromMillis(now-2*3600000),cap=Timestamp.fromMillis(now+60000);
 const control=db.collection("chatRetentionControl").doc("temporary-first-message-clock-v2-immutable");
 assert.equal((await control.get()).exists,false,"Fresh isolated migration namespace required");
 refs.push(control);
 const immutable=await seed(direct("immutable"),{retentionMode:"temporary",temporaryRetentionStartedAt:first,firstMessageId:"original"});
 await seed(immutable.collection("messages").doc("later"),{createdAt:later,text:"original may already be gone"});
 const capped=await seed(direct("capped"),{retentionMode:"temporary",temporaryRetentionExpiresAt:cap,firstMessageId:"first"});
 await seed(capped.collection("messages").doc("first"),{createdAt:first});
 await seed(capped.collection("messages").doc("later"),{createdAt:later});
 const unknown=await seed(direct("unknown"),{retentionMode:"temporary",firstMessageId:"missing"});
 await seed(unknown.collection("messages").doc("later"),{createdAt:later});
 const corrupt=await seed(direct("corrupt"),{retentionMode:"temporary",temporaryRetentionStartedAt:"not-a-timestamp"});
 assert.equal(await backfillLegacyTemporaryChatClocks(db),2);
 const immutableAfter=(await immutable.get()).data();
 assert.ok(immutableAfter.temporaryRetentionStartedAt.isEqual(first));
 assert.equal(immutableAfter.temporaryRetentionExpiresAt.toMillis(),first.toMillis()+TEMPORARY_CHAT_RETENTION_MS);
 const cappedAfter=(await capped.get()).data();
 assert.ok(cappedAfter.temporaryRetentionStartedAt.isEqual(first));assert.ok(cappedAfter.temporaryRetentionExpiresAt.isEqual(cap));
 assert.equal((await unknown.get()).data().temporaryRetentionStartedAt,undefined);
 assert.equal((await corrupt.get()).data().temporaryRetentionStartedAt,"not-a-timestamp");
 const progress=(await control.get()).data();assert.equal(progress.completed,true);assert.equal(progress.failures,2);
 assert.equal(await backfillLegacyTemporaryChatClocks(db),0,"Completed immutable migration is idempotent");
 assert.ok((await immutable.get()).data().temporaryRetentionStartedAt.isEqual(first));
}));
