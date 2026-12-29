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
for(const file of ["member-notification-handlers","email-verification-enforcement","shared/p02SecurityGuards"]){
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
function req(uid,data={}){return {auth:uid?{uid,token:{}}:null,data,rawRequest:{}};}
const errorCode=code=>error=>error?.code===code;
async function isolatedFixture(run){
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const uid="local-notification-"+randomUUID(), foreign="local-notification-"+randomUUID();
 const refs=[];const own=db.collection("users").doc(uid).collection("notifications"),other=db.collection("users").doc(foreign).collection("notifications");
 const handlers=makeMemberNotificationHandlers({db,serverTimestamp:()=>FieldValue.serverTimestamp()});
 const callable={list:onCall({enforceAppCheck:true},handlers.getMyNotifications),mark:onCall({enforceAppCheck:true},handlers.markNotificationRead)};
 async function seed(ref,data){refs.push(ref);await ref.create(data);return ref;}
 try {await run({db,uid,foreign,own,other,seed,callable});} finally {try {await Promise.all(refs.map(ref=>ref.delete()));} finally {await db.terminate();}}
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
