"use strict";
// Reject before importing any SDK/business implementation. This lane does not
// test Firebase Auth/AppCheck token transport, only the real business handler
// with a synthetic already-authenticated local request envelope.
const { requireVerifiedNotificationBusinessRoute } = require("../../scripts/verified-firestore-notification-business-preflight.cjs");
const route = requireVerifiedNotificationBusinessRoute();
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
for(const file of ["member-notification-handlers","email-verification-enforcement","member-access","verification-reward-policy","shared/p02SecurityGuards"]){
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
test.after(()=>{if(credentialAttempts!==0)console.log("FORBIDDEN_CREDENTIAL_METHODS "+JSON.stringify(attemptedMethods));assert.equal(credentialAttempts,0,"Credential attempt invalidates whole isolated notification probe");console.log("FIRESTORE_NOTIFICATION_BUSINESS_CREDENTIAL_ATTEMPTS_ZERO");});
const {Firestore,FieldValue,Timestamp}=require("@google-cloud/firestore");
const {onCall}=require("firebase-functions/v2/https");
const {makeMemberNotificationHandlers}=require("../../lib/member-notification-handlers");
const {EMAIL_VERIFICATION_WARNING_BODY}=require("../../lib/email-verification-enforcement");
const {EMAIL_VERIFICATION_CYCLE_MS}=require("../../lib/verification-reward-policy");
function req(uid,data={},token={}){return {auth:uid?{uid,token:{email:uid+"@example.invalid",email_verified:true,firebase:{sign_in_provider:"password"},...token}}:null,data,rawRequest:{}};}
function memberRecord(uid,expiresAt=Date.now()+1000){return {uid,memberId:uid,profileCompleted:true,accountStatus:"active",email:uid+"@example.invalid",emailVerified:true,emailVerifiedAt:Timestamp.fromMillis(expiresAt-EMAIL_VERIFICATION_CYCLE_MS),emailVerificationCycleExpiresAt:Timestamp.fromMillis(expiresAt),emailVerificationEnforcementStatus:"active"};}
const errorCode=code=>error=>error?.code===code;
async function isolatedFixture(run){
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const uid="local-notification-"+randomUUID(), foreign="local-notification-"+randomUUID();
 const refs=[];const own=db.collection("users").doc(uid).collection("notifications"),other=db.collection("users").doc(foreign).collection("notifications");
 const handlers=makeMemberNotificationHandlers({db,serverTimestamp:()=>FieldValue.serverTimestamp()});
 const callable={list:onCall({enforceAppCheck:true},handlers.getMyNotifications),mark:onCall({enforceAppCheck:true},handlers.markNotificationRead)};
 async function seed(ref,data){refs.push(ref);await ref.create(data);return ref;}
 const member=db.collection("users").doc(uid);
 try {await seed(member,memberRecord(uid,Date.now()+3600000));await run({db,uid,foreign,own,other,member,seed,callable});} finally {try {await Promise.all(refs.map(ref=>ref.delete()));} finally {await db.terminate();}}
}
test("real notification list returns only authenticated UID's records, translations and established projection",async()=>isolatedFixture(async ({uid,foreign,own,other,seed,callable})=>{
 await seed(own.doc("local-own-1"),{notificationId:"local-own-1",type:"system",title:"default",titleTranslations:{en:"translated"},body:"body",internalSecretField:"must-not-project",isRead:false,createdAt:Timestamp.fromMillis(1000)});
 await seed(own.doc("local-own-2"),{type:"email_verification_renewal_required",title:"notice",body:"old",isRead:true,createdAt:Timestamp.fromMillis(2000)});
 await seed(other.doc("local-other"),{type:"system",title:"foreign-only",createdAt:Timestamp.fromMillis(3000)});
 const result=await callable.list.run(req(uid,{locale:"en",uid:foreign,targetUid:foreign}));
 assert.deepEqual(result.notifications.map(n=>n.notificationId),["local-own-2","local-own-1"]);
 assert.equal(result.notifications[0].body,EMAIL_VERIFICATION_WARNING_BODY.en);assert.equal(result.notifications[1].title,"translated");assert.equal(result.notifications[1].createdAt,1000);assert.equal(result.notifications[1].isRead,false);assert.equal("internalSecretField" in result.notifications[1],false);assert.doesNotMatch(JSON.stringify(result),/foreign-only/);
}));
test("real mark-read transaction changes only caller's existing notification and sets server timestamp",async()=>isolatedFixture(async ({uid,foreign,own,other,seed,callable})=>{
 const a=await seed(own.doc("same-note-id"),{isRead:false,createdAt:Timestamp.fromMillis(1000)});
 const b=await seed(other.doc("same-note-id"),{isRead:false,createdAt:Timestamp.fromMillis(1000)});
 assert.deepEqual(await callable.mark.run(req(uid,{notificationId:"same-note-id",uid:foreign,targetUid:foreign})),{notificationId:"same-note-id",isRead:true});
 const result=(await a.get()).data();assert.equal(result.isRead,true);assert.ok(result.readAt instanceof Timestamp);assert.equal((await b.get()).data().isRead,false);assert.equal((await b.get()).data().readAt,undefined);
}));
test("real unauthenticated, malformed and nonexistent notification requests cannot mutate data",async()=>isolatedFixture(async ({uid,own,other,seed,callable})=>{
 const ref=await seed(other.doc("foreign-note"),{isRead:false,createdAt:Timestamp.fromMillis(1000)});
 await assert.rejects(callable.list.run(req(null)),errorCode("unauthenticated"));
 await assert.rejects(callable.mark.run(req(null,{notificationId:"foreign-note"})),errorCode("unauthenticated"));
 await assert.rejects(callable.mark.run(req(uid,{notificationId:"short"})),errorCode("invalid-argument"));
 await assert.rejects(callable.mark.run(req(uid,{notificationId:"foreign-note"})),errorCode("not-found"));
 assert.equal((await own.doc("foreign-note").get()).exists,false);assert.deepEqual((await ref.get()).data(),{isRead:false,createdAt:Timestamp.fromMillis(1000)});
}));
test("real list honors most recent 50-record limit and fallback locale",async()=>isolatedFixture(async ({uid,own,seed,callable})=>{
 await Promise.all(Array.from({length:52},(_,i)=>seed(own.doc("local-note-"+i),{type:"system",title:"fallback",titleTranslations:{ar:"arabic"},createdAt:Timestamp.fromMillis(1000+i)})));
 const result=await callable.list.run(req(uid,{locale:"invalid"}));assert.equal(result.notifications.length,50);assert.equal(result.notifications[0].notificationId,"local-note-51");assert.equal(result.notifications.at(-1).notificationId,"local-note-2");assert.equal(result.notifications[0].title,"arabic");
}));

test("real protected notifications reject anonymous, missing or unverified provider, mismatched email and suspended/missing members",async()=>isolatedFixture(async ({uid,member,own,seed,callable})=>{
 const n=await seed(own.doc("protected-note"),{isRead:false,createdAt:Timestamp.fromMillis(1000)});
 const mark={notificationId:n.id};
 for(const token of [{firebase:{sign_in_provider:"anonymous"}},{firebase:{}},{firebase:{sign_in_provider:"custom"}},{email_verified:false},{email:"wrong@example.invalid"}]){
  await assert.rejects(callable.list.run(req(uid,{},token)),errorCode("permission-denied"));
  await assert.rejects(callable.mark.run(req(uid,mark,token)),errorCode("permission-denied"));
 }
 for(const patch of [{accountStatus:"suspended"},{isBanned:true},{profileCompleted:false},{emailVerified:false},{emailVerifiedAt:null},{emailVerificationCycleExpiresAt:null},{emailVerificationCycleExpiresAt:Timestamp.fromMillis(Date.now()+99999999)},{memberId:"different"}]){
  await member.set({...memberRecord(uid,Date.now()+3600000),...patch});
  await assert.rejects(callable.list.run(req(uid)),errorCode("permission-denied"));await assert.rejects(callable.mark.run(req(uid,mark)),errorCode("permission-denied"));
 }
 await member.delete();await assert.rejects(callable.list.run(req(uid)),errorCode("permission-denied"));await assert.rejects(callable.mark.run(req(uid,mark)),errorCode("permission-denied"));
 assert.equal((await n.get()).data().isRead,false);assert.equal((await n.get()).data().readAt,undefined);
}));
test("real exact UTC grace permits warning and read marking but after 72h denies all protected operations even with stale active status",async()=>isolatedFixture(async ({uid,member,own,seed,callable})=>{
 const n=await seed(own.doc("grace-warning"),{type:"email_verification_renewal_required",body:"old",isRead:false,createdAt:Timestamp.fromMillis(1000)});
 await member.set({...memberRecord(uid,Date.now()-1*3600000),emailVerificationEnforcementStatus:"grace"});
 const google={firebase:{sign_in_provider:"google.com"}};
 const list=await callable.list.run(req(uid,{locale:"en"},google));assert.equal(list.notifications[0].body,EMAIL_VERIFICATION_WARNING_BODY.en);
 await callable.mark.run(req(uid,{notificationId:n.id},google));assert.equal((await n.get()).data().isRead,true);await n.update({isRead:false});
 await member.set(memberRecord(uid,Date.now()-72*3600000-1));
 await assert.rejects(callable.list.run(req(uid)),errorCode("permission-denied"));await assert.rejects(callable.mark.run(req(uid,{notificationId:n.id})),errorCode("permission-denied"));assert.equal((await n.get()).data().isRead,false);
}));
test("real exact document IDs prevent nested paths/control characters and project only safe string fields",async()=>isolatedFixture(async ({uid,own,seed,callable})=>{
 const n=await seed(own.doc("canonical-note"),{notificationId:"forged-note",type:{secret:"object"},senderUid:{secret:"nested"},chatId:"other/chat",messageId:"bad\x01id",title:{secret:"hidden"},body:{secret:"private"},isRead:false,createdAt:Timestamp.fromMillis(1000)});
 const nested=await seed(own.doc("outer-note").collection("nested").doc("target-note"),{isRead:false});
 for(const notificationId of ["outer-note/nested/target-note","bad\ncontrol-id"," whitespace-note","bad\x7fid","bad\\path-id"]){await assert.rejects(callable.mark.run(req(uid,{notificationId})),errorCode("invalid-argument"));}
 const {notifications}=await callable.list.run(req(uid));assert.equal(notifications.length,1);assert.deepEqual(notifications[0],{notificationId:n.id,type:"system",senderUid:"",chatId:"",messageId:"",title:"رسالة جديدة",body:"لديك إشعار محادثة جديد. افتح المحادثة المصرح بها لعرضه.",isRead:false,createdAt:1000});assert.equal((await nested.get()).data().isRead,false);
}));

test("real chat-linked notification previews suppress private text and use integer server timestamps",async()=>isolatedFixture(async ({uid,own,seed,callable})=>{
 await seed(own.doc("private-notification"),{type:"direct_message",chatId:"private-chat",messageId:"private-message",title:"private text",body:"secret message",titleTranslations:{en:"private title"},bodyTranslations:{en:"private body"},createdAt:new Timestamp(123,456789000)});
 await seed(own.doc("owner-notification"),{type:"owner_live_stream",chatId:"private-chat",title:"raw owner content",body:"secret streaming link",createdAt:new Timestamp(124,0)});
 const result=await callable.list.run(req(uid,{locale:"en"}));assert.deepEqual(result.notifications.map(x=>[x.title,x.createdAt]),[["Owner live stream",124000],["New message",123456]]);assert.doesNotMatch(JSON.stringify(result),/private text|secret message|private title|private body|raw owner content|secret streaming link/);
}));

test("real owner-role notification preserves only matching canonical label and never private message text",async()=>isolatedFixture(async ({uid,own,seed,callable})=>{
 for(const [i,title,senderLabel] of [[0,"Super Owner (مالك المنصة)","Super Owner (مالك المنصة)"],[1,"إدارة منصة X-Mood-Platform","إدارة منصة X-Mood-Platform"],[2,"مجهول","مجهول"],[3,"private message","مجهول"],[4,"fake role","fake role"]])await seed(own.doc("role-note-"+i),{type:"direct_message",title,senderLabel,senderUid:"synthetic-actor",body:"secret message",titleTranslations:{en:"secret translation"},chatId:"private-chat",createdAt:Timestamp.fromMillis(1000+i)});
 const result=await callable.list.run(req(uid,{locale:"en"}));assert.deepEqual(result.notifications.map(x=>x.title),["New message","New message","مجهول","إدارة منصة X-Mood-Platform","Super Owner (مالك المنصة)"]);assert.equal(result.notifications[2].senderUid,"");assert.doesNotMatch(JSON.stringify(result),/secret message|private message|fake role|secret translation/);
}));
