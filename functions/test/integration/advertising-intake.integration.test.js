"use strict";
// Exact-source advertising-intake lane only. Verify same-process isolation before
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
  assert.equal(credentialAttempts,0,"Any attempted credential discovery invalidates advertising-intake integration");
  assert.equal(networkAttempts,0,"Any attempted non-emulator provider fetch invalidates integration");
  console.log("ADVERTISING_INTAKE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO");
 }
});
const {submitAdvertisingIntake}=require("../../lib/index");
const {validateAdvertisingIntake,advertisingIntakeAuditEventId}=require("../../lib/advertising-intake");
const {calculateOwnerAuditHash}=require("../../lib/owner-audit-chain");
const {createHash}=require("node:crypto");
const db=getFirestore();assert.strictEqual(db,injectedDb,"Actual index must reuse independently configured default Firestore");
const requests=db.collection("advertisingIntakeRequests"),keys=db.collection("advertisingIntakeIdempotency"),audits=db.collection("adminAuditLogs"),head=db.doc("adminAuditChainHeads/ownerReview");
const caller=(uid,data,token={email_verified:true,firebase:{sign_in_provider:"password"}})=>({auth:{uid,token},data});
const payload=()=>({kind:"direct_advertiser",displayName:"Isolated synthetic business",organizationName:null,contactPhone:null,category:"Retail",description:"Local synthetic advertising intake, with no business activation.",experience:null,portfolioUrl:null,targetGeographies:["syria"],proposedDuration:"30 days",quoteRequested:true,proposedBudgetAmount:null,currency:null,rightsConfirmed:true,idempotencyKey:"isolated-intake-"+randomUUID()});
const keyRef=(uid,p)=>keys.doc(createHash("sha256").update(uid+"|"+p.idempotencyKey).digest("hex"));
const auditRef=id=>audits.doc(advertisingIntakeAuditEventId(id));
const code=name=>err=>err?.code===name;
function assertPending(data,uid){assert.equal(data.applicantUid,uid);assert.equal(data.status,"submitted_pending_review");assert.equal(data.contractRequired,true);assert.equal(data.requestVersion,1);for(const field of ["roleActivated","campaignCreated","paymentAccepted","published"])assert.equal(data[field],false);}
async function snapshotHead(){const s=await head.get();return s.exists?s.data():{sequence:0,eventHash:"GENESIS"};}
async function assertAudit(id,uid,before,p){const after=await snapshotHead(),a=(await auditRef(id).get()).data();assert.equal(after.sequence,before.sequence+1);assert.equal(a.auditSequence,after.sequence);assert.equal(a.previousAuditHash,before.eventHash);assert.equal(a.action,"advertising_intake_submitted");assert.equal(a.actorUid,uid);assert.equal(a.requestId,id);assert.deepEqual(a.auditEvent,{actorUid:uid,action:"advertising_intake_submitted",requestId:id,intakeKind:p.kind,targetGeographies:p.targetGeographies,outcome:"success"});assert.equal(a.auditHash,calculateOwnerAuditHash(a.auditEvent,a.auditSequence,a.previousAuditHash));assert.equal(after.eventHash,a.auditHash);return after;}

// .run is the actual callable implementation, not an actual App Check/SDK
// login or remote provider request. All users and commercial data synthetic.
// The disposable namespace preserves its audit chain until daemon shutdown.
test("actual advertising intake rejects unauthenticated, unverified, guest and malformed claims before any write",async()=>{
 const before=await snapshotHead(),requestCount=(await requests.get()).size,keyCount=(await keys.get()).size;
 await assert.rejects(submitAdvertisingIntake.run({auth:null,data:payload()}),code("unauthenticated"));
 for(const token of [{email_verified:false,firebase:{sign_in_provider:"password"}},{email_verified:true,firebase:{sign_in_provider:"anonymous"}},
  {email_verified:false,firebase:{sign_in_provider:"anonymous"}},{email_verified:true},{email_verified:true,firebase:{sign_in_provider:""}}]){
  const uid="local-intake-denied-"+randomUUID(),p=payload();await assert.rejects(submitAdvertisingIntake.run(caller(uid,p,token)),code("permission-denied"));
  assert.equal((await keyRef(uid,p).get()).exists,false);assert.equal((await requests.where("applicantUid","==",uid).get()).size,0);
 }
 const uid="local-intake-invalid-"+randomUUID(),p=payload();await assert.rejects(submitAdvertisingIntake.run(caller(uid,{...p,rightsConfirmed:false})),code("invalid-argument"));
 assert.equal((await keyRef(uid,p).get()).exists,false);assert.equal((await requests.get()).size,requestCount);assert.equal((await keys.get()).size,keyCount);assert.deepEqual(await snapshotHead(),before);
});
test("actual advertising intake concurrent replay creates one pending request and one audit; changed payload cannot reuse key",async()=>{
 const uid="local-intake-verified-"+randomUUID(),p=payload(),before=await snapshotHead();
 const [a,b]=await Promise.all([submitAdvertisingIntake.run(caller(uid,p)),submitAdvertisingIntake.run(caller(uid,p))]);
 assert.equal(a.requestId,b.requestId);assert.deepEqual([a.duplicate,b.duplicate].sort(),[false,true]);assert.equal(a.status,"submitted_pending_review");assert.equal(a.contractRequired,true);
 const id=a.requestId,stored=(await requests.doc(id).get()).data(),index=(await keyRef(uid,p).get()).data();assertPending(stored,uid);assert.equal(index.requestId,id);assert.equal(index.applicantUid,uid);assert.equal((await requests.where("applicantUid","==",uid).get()).size,1);assert.equal((await keys.where("applicantUid","==",uid).get()).size,1);
 const stable=await assertAudit(id,uid,before,p);await assert.rejects(submitAdvertisingIntake.run(caller(uid,{...p,description:p.description+" changed"})),code("already-exists"));
 const again=await submitAdvertisingIntake.run(caller(uid,p));assert.equal(again.requestId,id);assert.equal(again.duplicate,true);assert.deepEqual(await snapshotHead(),stable);assert.equal((await requests.where("applicantUid","==",uid).get()).size,1);
 // The same opaque idempotency key for another verified applicant is scoped
 // to that separate identity, not a way to disclose or reuse the first row.
 const other="local-intake-other-"+randomUUID(),c=await submitAdvertisingIntake.run(caller(other,p));assert.equal(c.duplicate,false);assert.notEqual(c.requestId,id);assertPending((await requests.doc(c.requestId).get()).data(),other);assert.equal((await keyRef(other,p).get()).data().requestId,c.requestId);await assertAudit(c.requestId,other,stable,p);
});
test("actual replay repairs interrupted exact request/index commit without duplicate audit or business activation",async()=>{
 const uid="local-intake-interrupted-"+randomUUID(),p=payload(),before=await snapshotHead();const {idempotencyKey,...storedPayload}=validateAdvertisingIntake(p);
 const req=requests.doc(),index=keyRef(uid,p);assert.equal((await auditRef(req.id).get()).exists,false);
 // Synthetic persisted boundary: equivalent request/index transaction, with
 // the later deterministic audit operation deliberately not yet run.
 await db.runTransaction(async tx=>{tx.create(req,{...storedPayload,applicantUid:uid,status:"submitted_pending_review",requestVersion:1,contractRequired:true,roleActivated:false,campaignCreated:false,paymentAccepted:false,published:false});tx.create(index,{applicantUid:uid,payloadHash:createHash("sha256").update(JSON.stringify(storedPayload)).digest("hex"),requestId:req.id});});
 const [a,b]=await Promise.all([submitAdvertisingIntake.run(caller(uid,p)),submitAdvertisingIntake.run(caller(uid,p))]);for(const r of [a,b]){assert.equal(r.requestId,req.id);assert.equal(r.duplicate,true);}
 const stable=await assertAudit(req.id,uid,before,p);assert.equal((await requests.where("applicantUid","==",uid).get()).size,1);assertPending((await req.get()).data(),uid);
 assert.equal((await submitAdvertisingIntake.run(caller(uid,p))).duplicate,true);assert.deepEqual(await snapshotHead(),stable);
});
