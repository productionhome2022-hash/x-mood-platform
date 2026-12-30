"use strict";
// Deny before any SDK import or fixture creation. The route proves the isolated
// emulator, exact project and same-process execution. This is NOT a provider,
// billing, user-data, production Firestore, or authorization acceptance test.
const {requireVerifiedStorageQuotaRoute}=require("../../scripts/verified-firestore-storage-quota-preflight.cjs");
const route=requireVerifiedStorageQuotaRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID,createHash}=require("node:crypto"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const lock=read("package-lock.json");
const exactPackages=["node_modules/firebase-admin","node_modules/@google-cloud/firestore","node_modules/@google-cloud/firestore-api","node_modules/google-gax","node_modules/google-auth-library","node_modules/firebase-admin/node_modules/google-auth-library","node_modules/google-gax/node_modules/google-auth-library"];
for(const pkg of exactPackages) assert.equal(read(pkg+"/package.json").version,lock.packages[pkg].version);
assert.equal(route.projectId,"mawda-app-2026");
assert.deepEqual(route.endpoints,{firestore:{host:"127.0.0.1",port:8080}});
// Same locked throw-only credential-attempt family as the already verified
// Firestore notification business lane. No fake credentials or auth tokens.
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
test.after(()=>{
 if(credentialAttempts!==0)console.log("FORBIDDEN_CREDENTIAL_METHODS "+JSON.stringify(attemptedMethods));
 assert.equal(credentialAttempts,0,"Credential attempt invalidates entire isolated storage quota test");
 console.log("FIRESTORE_STORAGE_QUOTA_CREDENTIAL_ATTEMPTS_ZERO");
});
const {Firestore}=require("@google-cloud/firestore");
const quotaUnavailable=error=>error?.message==="PRIVATE_STORAGE_QUOTA_UNAVAILABLE"||error?.message==="PRIVATE_STORAGE_UNAVAILABLE";
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function isolatedFixture(provider,run,options={}){
 const {createFirestoreQuotaLedger,quotaLedgerPaths}=await import("../../storage/firestore-quota-ledger.mjs");
 const {RESOURCES}=await import("../../storage/private-storage.mjs");
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const fixtureId="local-quota-"+randomUUID(),clock={now:Date.now()};
 // All observed usage and proof labels below are explicitly synthetic local
 // fixture records. Actual provider identity constants are pinned, not used
 // to contact the provider. No live entitlement is created or asserted.
 const r={...RESOURCES[provider],provider,hardNoCharge:true,cardRequired:false,paidAddons:false,debtAllowed:false,checkedAt:clock.now,expiresAt:clock.now+300000,verificationRef:fixtureId+"-verify",storageCap:100000,classACap:100,classBCap:100,egressCap:100000,...options.caps};
 r.usage={provider,account:r.account,cycleRef:fixtureId+"-cycle",cycleStart:clock.now-10000,cycleEnd:clock.now+10000,checkedAt:clock.now,reportedAt:clock.now,evidenceRef:fixtureId+"-usage",accountWide:true,storageBytes:0,uncachedBytes:0,classA:0,classB:0};
 r.noChargeProof={provider,account:r.account,type:"provider-enforced-hard-stop",noOverage:true,noDebt:true,evidenceRef:fixtureId+"-nocharge",checkedAt:clock.now};
  if(provider==='supabase'){
    Object.assign(r.noChargeProof,{type:'supabase-free-no-billed-overage',plan:'Free',spendCapEnabled:true,providerPolicyProOnlySpendCapControlVerified:true,freePlanRestrictionPolicyVerified:true,noPaymentMethod:true,noPendingInvoices:true,noPaidAddons:true,automaticUpgradeDisabled:true,providerPolicyNoBilledOverage:true,billingReadbackVerified:true,billingReadbackRef:'unit-billing',billingReadbackMethod:'authenticated-provider-account-readback',providerPolicyUrl:'https://supabase.com/docs/guides/platform/cost-control',internalHardStopVerified:true,internalHardStopRef:'unit-hard-stop'});
    Object.assign(r.usage,{reportedAt:clock.now,reportedStorageAverageBytes:0,liveStorageUpperBoundBytes:0,reportedUncachedBytes:0,reportedCachedBytes:0,unobservedUncachedUpperBoundBytes:0,unobservedCachedUpperBoundBytes:0,cachedBytesUpperBound:0,maximumReportingLagMs:3600000,gapCoverageVerified:true,liveInventoryEvidenceRef:'unit-inventory',gapEvidenceRef:'unit-gap',providerUsageReadbackRef:'unit-provider-usage'});
  }

 assert.equal(r.account,provider==="tigris"?"to_058e37935f25c36c58ab8b048b746d2e":"egrtunjiqjleliskeulp");
 assert.equal(r.bucket,"x-mood-platform-media");
 assert.equal(r.project,provider==="tigris"?"to_058e37935f25c36c58ab8b048b746d2e":"wlhgbskmmrqlhcksomwm");
 const paths=quotaLedgerPaths(provider,r.account),account=db.doc(paths.account),evidence=db.doc(paths.evidence);
 const ops=account.collection("operations"),allocs=account.collection("allocations");
 const owned=new Map();let fixtureStarted=false;
 const track=ref=>owned.set(ref.path,ref);
 const vec=provider==="tigris"?{storageBytes:0,classA:0,classB:0}:{storageBytes:0,uncachedBytes:0};
 const evidenceRecord=()=>({schema:1,verified:true,source:"verified-provider-control-plane",provider,account:r.account,verificationRef:r.verificationRef,usage:r.usage,noChargeProof:r.noChargeProof,caps:{storageBytes:r.storageCap,classA:r.classACap,classB:r.classBCap,uncachedBytes:r.egressCap}});
 const seedEvidence=async()=>{track(evidence);await evidence.set(evidenceRecord());};
 const ledger=createFirestoreQuotaLedger({firestore:db,now:()=>clock.now});
 const request=(suffix="upload",oid=randomUUID())=>({provider,objectId:oid,operationId:fixtureId+"-"+suffix,bytes:1000,kind:"profile-image",target:fixtureId+"-target",uid:fixtureId+"-member",deviceId:fixtureId+"-device",revision:fixtureId+"-admission"});
 async function transact(operation,req){
  assert.ok(req.operationId.startsWith(fixtureId+"-"));
  track(ops.doc(digest([operation,req.operationId])));
  if(operation==="upload")track(allocs.doc(digest([req.objectId])));
  if(operation==="upload")return ledger.reserveUpload(r,req);
  if(operation==="read")return ledger.reserveRead(r,req);
  return ledger.consumeCleanup(r,req);
 }
 const upload=async(req=request())=>({req,receipt:await transact("upload",req)});
 const cleanup=(u,suffix="cleanup",override={})=>transact("cleanup",{...u.req,operationId:fixtureId+"-"+suffix,originReservationRef:u.receipt.reservationRef,...override});
 const reserveRead=(u,suffix="read")=>transact("read",{...u.req,operationId:fixtureId+"-"+suffix,originReservationRef:u.receipt.reservationRef});
 const accountData=async()=> (await account.get()).data();
 const operationCount=async()=> (await ops.get()).size;
 try {
  // A fresh isolated emulator must have no account or subcollection records
  // for these exact fixed provider paths. Never erase unowned records.
  const [a,e,o,x]=await Promise.all([account.get(),evidence.get(),ops.limit(1).get(),allocs.limit(1).get()]);
  assert.equal(a.exists,false);assert.equal(e.exists,false);assert.equal(o.empty,true);assert.equal(x.empty,true);
  fixtureStarted=true;
  if(options.seedAccount!==false){
   track(account);
   await account.create({schema:1,initialized:true,initializationRef:fixtureId+"-init",revision:fixtureId+"-revision",provider,account:r.account,cycleRef:r.usage.cycleRef,cycleStart:r.usage.cycleStart,cycleEnd:r.usage.cycleEnd,reserved:{...vec},pendingCleanup:{...vec}});
  }
  if(options.seedEvidence!==false){track(evidence);await evidence.create(evidenceRecord());}
  const advance=async()=>{
   clock.now=r.usage.cycleEnd+1;r.checkedAt=clock.now;r.expiresAt=clock.now+300000;r.noChargeProof.checkedAt=clock.now;
   r.usage={...r.usage,cycleRef:fixtureId+"-next-cycle",cycleStart:r.usage.cycleEnd,cycleEnd:clock.now+10000,checkedAt:clock.now,reportedAt:clock.now,evidenceRef:fixtureId+"-next-usage"};
   await seedEvidence();
  };
  await run({r,clock,request,upload,cleanup,reserveRead,accountData,operationCount,seedEvidence,advance});
 } finally {
  try {
   // Only the known local fixture documents/attempted operation and allocation
   // IDs are touched. No recursive delete, user collections, or provider IO.
   if(fixtureStarted)await Promise.all([...owned.values()].map(ref=>ref.delete()));
  } finally {await db.terminate();}
 }
}
test("real Firestore concurrent Tigris quota contention cannot overcommit the verified account cap",async()=>isolatedFixture("tigris",async h=>{
 const results=await Promise.allSettled([h.upload(h.request("a")),h.upload(h.request("b")),h.upload(h.request("c"))]);
 assert.equal(results.filter(x=>x.status==="fulfilled").length,2);
 const denied=results.filter(x=>x.status==="rejected");assert.equal(denied.length,1);assert.ok(quotaUnavailable(denied[0].reason));
 assert.deepEqual((await h.accountData()).reserved,{storageBytes:2000,classA:8,classB:12});
 assert.equal(await h.operationCount(),2);
},{caps:{classACap:9,classBCap:13}}));
test("real Firestore duplicate operation and allocation creation transactions cannot replay",async()=>isolatedFixture("tigris",async h=>{
 const req=h.request(),results=await Promise.allSettled([h.upload(req),h.upload(req)]);
 assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
 const denied=results.find(x=>x.status==="rejected");assert.ok(quotaUnavailable(denied.reason));
 await assert.rejects(h.upload(h.request("upload")),quotaUnavailable);
 await assert.rejects(h.upload(h.request("new-operation",req.objectId)),quotaUnavailable);
 assert.equal(await h.operationCount(),1);
 assert.deepEqual((await h.accountData()).reserved,{storageBytes:1000,classA:4,classB:6});
}));
test("real Firestore prepaid Tigris cleanup at near cap consumes one original allocation without double reservation",async()=>isolatedFixture("tigris",async h=>{
 const u=await h.upload(),before=await h.accountData();
 const results=await Promise.allSettled([h.cleanup(u,"clean-a"),h.cleanup(u,"clean-b")]);
 assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
 const c=results.find(x=>x.status==="fulfilled").value,denied=results.find(x=>x.status==="rejected");
 assert.ok(quotaUnavailable(denied.reason));assert.equal(c.originReservationRef,u.receipt.reservationRef);
 assert.equal(c.consumedAllocationRef,u.receipt.cleanupAllocationRef);
 assert.deepEqual(c.prior,c.total);assert.deepEqual(c.total,before.reserved);
 assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,classA:0,classB:0});
 await assert.rejects(h.reserveRead(u,"after-cleanup"),quotaUnavailable);
 assert.equal(await h.operationCount(),2);
},{caps:{classACap:5,classBCap:7}}));
test("real Firestore contiguous Supabase rollover carries every held cleanup and conservative storage quota",async()=>isolatedFixture("supabase",async h=>{
 const a=await h.upload(h.request("a")),b=await h.upload(h.request("b"));
 await h.advance();
 const c=await h.cleanup(a,"clean-a");
 assert.equal(c.rollover.preallocated,true);assert.equal(c.rollover.originAllocationRef,a.receipt.cleanupAllocationRef);
 assert.equal(c.rollover.toCycleRef,h.r.usage.cycleRef);
 assert.deepEqual(c.total,{storageBytes:2000,uncachedBytes:2000});
 assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,uncachedBytes:1000});
 const d=await h.cleanup(b,"clean-b");assert.deepEqual(d.total,c.total);
 assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,uncachedBytes:0});
 assert.equal(await h.operationCount(),4);
}));
test("real Firestore missing independent provider evidence cannot create a quota receipt",async()=>isolatedFixture("tigris",async h=>{
 await assert.rejects(h.upload(),quotaUnavailable);
 assert.deepEqual((await h.accountData()).reserved,{storageBytes:0,classA:0,classB:0});
 assert.equal(await h.operationCount(),0);
},{seedEvidence:false}));
test("real Firestore missing audited account initialization cannot be synthesized from caller input",async()=>isolatedFixture("supabase",async h=>{
 await assert.rejects(h.upload(),quotaUnavailable);
 assert.equal(await h.accountData(),undefined);assert.equal(await h.operationCount(),0);
},{seedAccount:false}));
test("real Firestore stale, mismatched and free-label-only provider evidence denies quota without state mutation",async()=>isolatedFixture("tigris",async h=>{
 const before=await h.accountData();
 const old=h.r.usage.checkedAt;h.r.usage.checkedAt=old-900001;
 await h.seedEvidence();await assert.rejects(h.upload(h.request("stale")),quotaUnavailable);
 h.r.usage.checkedAt=old;await h.seedEvidence();
 h.r.usage.evidenceRef+="x";await assert.rejects(h.upload(h.request("mismatch")),quotaUnavailable);
 h.r.noChargeProof.type="dashboard-free";await h.seedEvidence();
 await assert.rejects(h.upload(h.request("free-label")),quotaUnavailable);
 assert.deepEqual(await h.accountData(),before);assert.equal(await h.operationCount(),0);
}));
test("real Firestore wrong original reservation, missing rollover continuity and actual cap deny before consuming hold",async()=>isolatedFixture("tigris",async h=>{
 const u=await h.upload(),before=await h.accountData();
 await assert.rejects(h.cleanup(u,"foreign",{originReservationRef:"local-foreign"}),quotaUnavailable);
 h.r.usage.classA=99;await h.seedEvidence();
 await assert.rejects(h.cleanup(u,"cap"),quotaUnavailable);
 h.r.usage.classA=0;await h.advance();h.r.usage.cycleStart-=1;await h.seedEvidence();
 await assert.rejects(h.cleanup(u,"bad-rollover"),quotaUnavailable);
 assert.deepEqual(await h.accountData(),before);assert.equal(await h.operationCount(),1);
}));
