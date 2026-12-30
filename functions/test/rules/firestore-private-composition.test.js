"use strict";
// Reject before SDK import. Real Firestore SDK transactions only; provider
// HTTP, credential, service authority, scanner and absence are explicitly
// synthetic test fixtures. No actual provider requests or deletion proof.
const {requireVerifiedPrivateCompositionRoute}=require("../../scripts/verified-firestore-private-composition-preflight.cjs");
const route=requireVerifiedPrivateCompositionRoute();
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict"),{randomUUID,createHash,generateKeyPairSync,sign}=require("node:crypto"),{createRequire}=require("node:module");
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
 assert.equal(credentialAttempts,0,"Credential attempt invalidates entire isolated private composition test");
 console.log("FIRESTORE_PRIVATE_COMPOSITION_CREDENTIAL_ATTEMPTS_ZERO");
 assert.equal(realFetchAttempts,0,"Actual provider fetch is forbidden");
 console.log("FIRESTORE_PRIVATE_COMPOSITION_PROVIDER_FIXTURE_ONLY");
});
const {Firestore,Timestamp}=require("@google-cloud/firestore");
// Explicitly prohibit built-in fetch even in the isolated namespace. The
// private transport receives only the in-memory fixture below.
let realFetchAttempts=0;
Object.defineProperty(globalThis,"fetch",{value:async()=>{realFetchAttempts++;throw Error("FORBIDDEN_REAL_PROVIDER_FETCH");},writable:false,configurable:false});
const account="egrtunjiqjleliskeulp",project="wlhgbskmmrqlhcksomwm",bucket="x-mood-platform-media";
const origin="https://"+project+".supabase.co",principalId=randomUUID();
const {privateKey}=generateKeyPairSync("ec",{namedCurve:"P-256"});
const body=Buffer.from("89504e470d0a1a0a00010203","hex"),sha=createHash("sha256").update(body).digest("hex"),generation='"local-fixture-etag"';
function tokenValue(clock,q,tokenId){
 const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
 const h=enc({alg:"ES256",kid:"local-fixture-only",typ:"JWT"});
 const p=enc({iss:origin+"/auth/v1",aud:"authenticated",role:"authenticated",sub:principalId,is_anonymous:false,
  iat:Math.floor(clock/1000)-1,exp:Math.floor(clock/1000)+29,jti:tokenId,xmood_storage:{provider:q.provider,account:q.account,project:q.project,bucket:q.bucket,objectKey:q.objectKey,operation:q.operation,fingerprint:q.fingerprint,resourceVerificationRef:q.resourceVerificationRef,version:1,
   providerOperation:{put:"storage.object.upload",get:"storage.object.get_authenticated",head:"storage.object.get_authenticated_info",delete:"storage.object.delete_many"}[q.operation],policyRef:"local-fixture-policy",authorizationRef:"local-fixture-auth",reservationRef:"local-fixture-reserve"}});
 return h+"."+p+"."+sign("sha256",Buffer.from(h+"."+p),{key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
}
async function harness(options,run){
 const {createSupabasePrivateMediaService,SUPPLEMENTAL_MEDIA_COLLECTION}=await import("../../storage/supabase-private-service.mjs");
 const {RESOURCES}=await import("../../storage/private-storage.mjs");
 const {quotaLedgerPaths}=await import("../../storage/firestore-quota-ledger.mjs");
 const {makePrivateRetentionWorker}=await import("../../storage/private-retention-worker.mjs");
 const db=new Firestore({projectId:route.projectId,databaseId:"(default)",host:"127.0.0.1:8080",ssl:false,preferRest:false,universeDomain:"googleapis.com"});
 const fixtureId="local-comp-"+randomUUID(),clock=Date.now();
 const state={now:clock,objects:new Map(),calls:[],permission:true,cleanupAllowed:true,scannerAllowed:true,absenceAllowed:true,readback:true};
 const r={...RESOURCES.supabase,provider:"supabase",
  ...Object.fromEntries(["private","versioningOff","noSnapshots","noSoftDelete","noReplication","noDerivedCopies","noPublicAccess","noClientCredentials","noPublicLinks","exclusiveWriteAccess","noCache","encryptionVerified","hardNoCharge","retentionVerified","providerDeletionVerified","quotaReadbackVerified","scannerVerified","acceptedRoute"].map(k=>[k,true])),
  approvalRef:"local-fixture-approval",verificationRef:"local-fixture-resource",checkedAt:clock-1000,expiresAt:clock+600000,maxBytes:6000000,
  storageCap:100000,egressCap:100000,cardRequired:false,paidAddons:false,debtAllowed:false};
 r.noChargeProof={account,provider:"supabase",type:"supabase-free-no-billed-overage",noOverage:true,noDebt:true,evidenceRef:"local-fixture-financial",checkedAt:clock,
  plan:"Free",spendCapEnabled:true,providerPolicyProOnlySpendCapControlVerified:true,freePlanRestrictionPolicyVerified:true,noPaymentMethod:true,noPendingInvoices:true,noPaidAddons:true,automaticUpgradeDisabled:true,
  providerPolicyNoBilledOverage:true,billingReadbackVerified:true,billingReadbackRef:"local-fixture-billing",
  billingReadbackMethod:"authenticated-provider-account-readback",providerPolicyUrl:"https://supabase.com/docs/guides/platform/cost-control",
  internalHardStopVerified:true,internalHardStopRef:"local-fixture-hard-stop"};
 r.usage={account,provider:"supabase",cycleRef:fixtureId+"-cycle",cycleStart:clock-10000,cycleEnd:clock+86400000,checkedAt:clock,evidenceRef:"local-fixture-usage",
  accountWide:true,storageBytes:0,uncachedBytes:0,reportedAt:clock,reportedStorageAverageBytes:0,liveStorageUpperBoundBytes:0,
  reportedUncachedBytes:0,reportedCachedBytes:0,unobservedUncachedUpperBoundBytes:0,unobservedCachedUpperBoundBytes:0,cachedBytesUpperBound:0,
  maximumReportingLagMs:3600000,gapCoverageVerified:true,liveInventoryEvidenceRef:"local-fixture-inventory",gapEvidenceRef:"local-fixture-gap",providerUsageReadbackRef:"local-fixture-provider-usage"};
 assert.equal(r.account,account);assert.equal(r.project,project);assert.equal(r.bucket,bucket);
 const paths=quotaLedgerPaths("supabase",account),accountRef=db.doc(paths.account),evidenceRef=db.doc(paths.evidence);
 const ops=accountRef.collection("operations"),allocs=accountRef.collection("allocations"),tickets=db.collection(SUPPLEMENTAL_MEDIA_COLLECTION);
 const owned=new Map();let freshFixture=false;
 const track=ref=>{owned.set(ref.path,ref);return ref;};
 const seed=async(ref,data)=>{await ref.create(data);track(ref);return ref;};
 const canonicalAssetId=randomUUID(),messageId=createHash("sha256").update(fixtureId).digest("hex"),target=fixtureId+"-target";
 const kind=options.kind??"profile-image",linkedScope="direct",messageKind=kind==="private-media";
 const assetRef=db.doc("mediaAssets/"+canonicalAssetId),chatRef=db.doc("directChats/"+target),messageRef=chatRef.collection("messages").doc(messageId);
 const uid=fixtureId+"-member";
 const authority={
  admit:async(ctx,req)=>({...req,project:"mawda-app-2026",projectNumber:"697303475139",uid,deviceId:fixtureId+"-device",revision:fixtureId+"-admission",expiresAt:state.now+20000,
   firebaseVerified:true,appCheckVerified:true,deviceBound:true,nonceVerified:true,emailVerified:true,activeMember:true,consented:true,permitted:true,revoked:false,anonymous:false}),
  currentInTransaction:async(tx,a,b,t)=>({...a,objectId:b.objectId,currentRecordVerified:true,memberActive:true,deviceBound:true,consented:true,
   permitted:state.permission,nonceVerified:true,revoked:false,evidenceRef:"local-fixture-current",checkedAt:state.now,expiresAt:a.expiresAt}),
  intentInTransaction:async(tx,a,p)=>({...p,project:"mawda-app-2026",projectNumber:"697303475139",serverIntentVerified:true,currentPolicyVerified:true,
   supabaseRouteAllowed:true,policyRef:"local-fixture-retention",evidenceRef:"local-fixture-intent",checkedAt:state.now,policyDeleteBy:state.now+86400000,
   ...(messageKind?{canonicalAssetId,messageId,linkedScope,stagingDeleteBy:state.now+7200000}:{})}),
  scannerReleaseInTransaction:async(tx,p,t)=>({...t,currentPermissionVerified:state.scannerAllowed,policyCurrent:true,policyRef:p.policyRef,evidenceRef:"local-fixture-scanner-current",checkedAt:state.now,safeBytesVerified:state.scannerAllowed}),
  canonicalSendInTransaction:async(tx,caller,plan,t)=>({...t,currentPermissionVerified:state.permission,deviceBound:true,consented:true,revoked:false,evidenceRef:"local-fixture-send-authority",checkedAt:state.now}),
  canonicalTombstoneInTransaction:async(tx,asset,t)=>({...t,cleanupAuthorized:true,noActiveLegalHold:state.cleanupAllowed,evidenceRef:"local-fixture-delete-authority",checkedAt:state.now}),
  cleanupEligibilityInTransaction:async(tx,t,p)=>({...t,currentRecordVerified:true,noActiveLegalHold:state.cleanupAllowed,cleanupAuthorized:true,evidenceRef:"local-fixture-cleanup-authority",checkedAt:state.now})
 };
 const verifyScanner=async p=>p;
 const verifyCleanup=async p=>p;
 const verifyAbsent=async t=>{if(state.beforeAbsence)await state.beforeAbsence();return {...t,authorizedListing:true,objectAbsent:state.absenceAllowed&&!state.objects.has(t.objectId),derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,evidenceRef:"local-fixture-absence",checkedAt:state.now};};
 const resolveCredential=async q=>{const tokenId=randomUUID();return {apiKey:"sb_publishable_"+"synthetic_fixture_only_123456789",accessToken:tokenValue(state.now,q,tokenId),proof:{
  ...q,credentialKind:"restricted-server-workload-jwt",serverOnly:true,scopeVerified:true,signatureVerified:true,rlsEnforced:true,
  noBypassRls:true,noClientToken:true,noOtherGrants:true,providerPolicyVerified:true,policyRef:"local-fixture-policy",authorizationRef:"local-fixture-auth",reservationRef:"local-fixture-reserve",tokenId,credentialRef:"local-fixture-credential",evidenceRef:"local-fixture-credential-proof",
  checkedAt:state.now,expiresAt:state.now+15000,principalId}};};
 // This is the ONLY provider HTTP implementation used; no fetch()/network.
 // Require exact method, prefix, key, and synthetic auth headers before
 // changing the memory fixture. The real REST adapter must pass its guards.
 const fetchImpl=async(url,init)=>{
  assert.ok(url.startsWith(origin+"/storage/v1/object/"));assert.equal(init.redirect,"error");
  assert.ok(init.headers.get("apikey")?.startsWith("sb_publishable_synthetic_fixture_only"));
  assert.ok(init.headers.get("authorization")?.startsWith("Bearer "));
  let id,response;
  if(init.method==="DELETE"){
   assert.equal(url,origin+"/storage/v1/object/"+bucket);
   const key=JSON.parse(Buffer.from(init.body).toString()).prefixes;
   assert.equal(key.length,1);assert.match(key[0],/^xmood\/private\/v1\/[a-f0-9-]{36}$/);
   id=key[0].split("/").at(-1);assert.ok(state.objects.has(id));state.objects.delete(id);response=new Response(null,{status:204});
  }else if(init.method==="POST"){
   id=url.split("/").at(-1);assert.ok(!state.objects.has(id));state.objects.set(id,Buffer.from(init.body));response=new Response(null,{status:200});
  }else if(init.method==="GET"){
   id=url.split("/").at(-1);const b=state.objects.get(id);assert.ok(b);
   response=new Response(b,{status:200,headers:{"content-type":"image/png","content-length":String(b.length),etag:generation,"cache-control":"private, no-store"}});
  }else assert.fail("unexpected synthetic provider method");
  state.calls.push({method:init.method,objectId:id});
  Object.defineProperty(response,"url",{value:url});return response;
 };
 const deps={firestore:db,authority,resourceReadback:async()=>state.readback?r:null,resolveCredential,fetchImpl,verifyScanner,verifyCleanup,verifyAbsent,now:()=>state.now};
 const api=createSupabasePrivateMediaService(deps),req={provider:"supabase",kind,target,operationId:fixtureId+"-upload",bytes:body.length,mime:"image/png"};
 const reserve=async()=>{const q=await api.reserve({},req);req.objectId=q.objectId;track(tickets.doc(q.objectId));return q};
 const upload=async()=>{if(!req.objectId)await reserve();return api.upload({},req,body)};
 const release=async()=>api.release({provider:"supabase",objectId:req.objectId,sha256:sha,generation,clean:true,contentScanned:true,malwareScanned:true,policyPass:true,scannerAuthenticated:true,scannerEvidenceRef:"local-fixture-scan",policyRef:"local-fixture-retention",safeBytesVerified:true,safeBytesSha256:sha,safeContentType:"image/png"});
 const ticket=async()=> (await tickets.doc(req.objectId).get()).data();
 const accountData=async()=> (await accountRef.get()).data();
 const attention=[];
 const worker=(overrides={})=>makePrivateRetentionWorker({firestore:db,storage:api,issueCleanupProof:async p=>({...p,leaseExpiresAt:p.expiresAt,systemAuthenticated:true}),
  now:()=>state.now,workerId:"local-fixture-worker",onAttention:async x=>attention.push(x),...overrides});
 const sent=async()=>{
  const t=await ticket();
  if(!(await chatRef.get()).exists)await seed(chatRef,{retentionMode:"normal",lastMessageId:messageId});
  await assetRef.update({linkedMessageId:messageId,linkedConversationId:target,linkedScope,mediaSentAt:Timestamp.fromMillis(state.now),retentionExpiresAt:Timestamp.fromMillis(state.now+4*3600000),status:"security_approved",deliveryState:"ready"});
  await seed(messageRef,{mediaId:canonicalAssetId,senderUid:t.uid,attachmentStatus:"ready",createdAt:Timestamp.fromMillis(state.now)});
 };
 try{
  const [a,e,o,x,y]=await Promise.all([accountRef.get(),evidenceRef.get(),ops.limit(1).get(),allocs.limit(1).get(),tickets.limit(1).get()]);
  assert.equal(a.exists,false);assert.equal(e.exists,false);assert.ok(o.empty&&x.empty&&y.empty);freshFixture=true;
  await seed(accountRef,{schema:1,initialized:true,initializationRef:"local-fixture-init",revision:"local-fixture-revision",provider:"supabase",account,
   cycleRef:r.usage.cycleRef,cycleStart:r.usage.cycleStart,cycleEnd:r.usage.cycleEnd,reserved:{storageBytes:0,uncachedBytes:0},pendingCleanup:{storageBytes:0,uncachedBytes:0}});
  if(!options.missingEvidence)await seed(evidenceRef,{schema:1,verified:true,source:"verified-provider-control-plane",provider:"supabase",account,
   verificationRef:r.verificationRef,usage:r.usage,noChargeProof:r.noChargeProof,caps:{storageBytes:r.storageCap,uncachedBytes:r.egressCap}});
  if(messageKind){
   if(!options.adapter)await seed(assetRef,{ownerUid:uid,storageBackend:"supplemental-supabase",mediaPurpose:"chat",status:"upload_authorized"});
   if(options.temporary)await seed(chatRef,{retentionMode:"temporary",firstMessageId:"local-fixture-first",lastMessageId:"local-fixture-first",
      temporaryRetentionStartedAt:Timestamp.fromMillis(clock-4*3600000+45000),temporaryRetentionExpiresAt:Timestamp.fromMillis(clock+45000)});
  }
  const atomicSent=async(abort=false)=>{
   const t=await ticket();
   const p={mediaId:canonicalAssetId,objectId:t.objectId,ownerUid:t.uid,scope:linkedScope,target,messageId,
    sentAtMs:state.now,deleteByMs:state.now+4*3600000,retentionMode:options.temporary?"temporary":"normal",
    ...(options.temporary?{firstMessageAtMs:clock-4*3600000+45000}:{})};
   if(!(await chatRef.get()).exists)await seed(chatRef,{retentionMode:"normal",lastMessageId:messageId});
   track(messageRef);
   return db.runTransaction(async tx=>{
    const deadline=await api.bindCanonicalSendInTransaction(tx,{uid:t.uid},p);
    if(abort)throw Error("local canonical transaction deliberately aborted");
    tx.create(messageRef,{mediaId:canonicalAssetId,senderUid:t.uid,attachmentStatus:"ready",createdAt:Timestamp.fromMillis(state.now)});
    tx.update(assetRef,{linkedMessageId:messageId,linkedConversationId:target,linkedScope,mediaSentAt:Timestamp.fromMillis(state.now),retentionExpiresAt:Timestamp.fromMillis(deadline),status:"security_approved",deliveryState:"ready"});
    return deadline;
   });
  };
  await run({db,clock,state,api,deps,req,reserve,upload,release,ticket,accountData,ops,allocs,tickets,worker,attention,sent,atomicSent,assetRef,chatRef,messageRef,fixtureId,target,messageId,uid,track});
 }finally{
  try{
   if(freshFixture){
    // Exact fresh isolated account/collection precondition above: only
    // generated fixture operation, allocation and ticket rows can exist.
    for(const snap of [await ops.get(),await allocs.get(),await tickets.get()])for(const doc of snap.docs)track(doc.ref);
    for(const ref of [...owned.values()].reverse())await ref.delete();
   }
  }finally{await db.terminate();}
 }
}
test("real Firestore composed reserve/upload/scan/read/manual tombstone + worker consumes prepaid quota once and verifies synthetic absence",async()=>harness({},async h=>{
 assert.equal((await h.upload()).state,"quarantined");
 assert.deepEqual((await h.accountData()).reserved,{storageBytes:body.length,uncachedBytes:body.length*4});
 assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,uncachedBytes:body.length});
 await assert.rejects(h.api.read({}, {...h.req,operationId:"local-read-before-scan"}),/UNAVAILABLE/);
 await h.release();
 assert.deepEqual((await h.api.read({}, {...h.req,operationId:"local-read"})).body,body);
 await h.api.requestDelete({}, {...h.req,operationId:"local-delete"});
 await assert.rejects(h.api.read({}, {...h.req,operationId:"local-read-after-delete"}),/UNAVAILABLE/);
 h.state.now=h.clock+21000;
 const a=h.worker(),b=h.worker({workerId:"local-fixture-worker-two"});
 const results=await Promise.all([a.processObject(h.req.objectId),b.processObject(h.req.objectId)]);
 assert.ok(results.some(x=>x.status==="deleted-confirmed"));
 const tomb=await h.ticket();assert.equal(tomb.state,"deleted");assert.equal(tomb.deletionReceipt.objectAbsent,true);
 assert.equal(tomb.cleanupReceipt.cleanupReserveConsumed,true);assert.equal(tomb.cleanupLease.leaseId,tomb.deletionReceipt.leaseId);
 assert.equal(tomb.uid,undefined);assert.equal(tomb.target,undefined);assert.equal(h.state.objects.has(h.req.objectId),false);
 assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,uncachedBytes:0});
 assert.deepEqual((await h.accountData()).reserved,{storageBytes:body.length,uncachedBytes:body.length*5});
 assert.equal((await h.ops.get()).size,3);
 assert.deepEqual(await a.processObject(h.req.objectId),{status:"deleted-confirmed"});
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
}));
test("real Firestore absence-proof refusal preserves deleting/consumed receipt and denies automatic repeat",async()=>harness({},async h=>{
 await h.upload();await h.release();await h.api.requestDelete({}, {...h.req,operationId:"local-delete"});
 h.state.now=h.clock+21000;h.state.absenceAllowed=false;
 const w=h.worker();assert.equal((await w.processObject(h.req.objectId)).reason,"reconciliation-required");
 assert.equal((await h.ticket()).state,"deleting");assert.equal((await h.ticket()).deletionReceipt,undefined);
 assert.equal((await h.ticket()).cleanupReceipt.cleanupReserveConsumed,true);
 h.state.now+=46000;
 assert.equal((await w.processObject(h.req.objectId)).reason,"reconciliation-required");
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);assert.equal((await h.ops.get()).size,2);
 assert.ok(h.attention.length>=2);
}));
test("real Firestore canonical temporary first clock clamps staging and successful send, prevents read at deadline and permits due cleanup",async()=>harness({kind:"private-media",temporary:true},async h=>{
 await h.upload();await h.release();
 assert.equal((await h.ticket()).deleteBy,h.clock+45000);
 await assert.rejects(h.api.read({}, {...h.req,operationId:"local-before-send"}),/UNAVAILABLE/);
 await h.sent();await assert.rejects(h.api.read({}, {...h.req,operationId:"local-before-reconcile"}),/UNAVAILABLE/);
 assert.equal((await h.api.confirmCanonicalSent(h.req.objectId)).deleteBy,h.clock+45000);
 assert.deepEqual((await h.api.read({}, {...h.req,operationId:"local-after-send"})).body,body);
 h.state.now=h.clock+45000;
 await assert.rejects(h.api.read({}, {...h.req,operationId:"local-after-expiry"}),/UNAVAILABLE/);
 const outcome=await h.worker().processObject(h.req.objectId);assert.deepEqual(outcome,{status:"deleted-confirmed"});
 assert.equal((await h.ticket()).deletionReceipt.objectAbsent,true);assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
}));
test("real Firestore canonical media hold or missing independent evidence blocks provider effect and quota mutation",async()=>{
 await harness({missingEvidence:true},async h=>{
  await assert.rejects(h.reserve(),/UNAVAILABLE/);assert.equal(h.state.calls.length,0);
  assert.deepEqual((await h.accountData()).reserved,{storageBytes:0,uncachedBytes:0});
  assert.equal((await h.ops.get()).size,0);assert.equal((await h.tickets.get()).size,0);
 });
 await harness({kind:"private-media"},async h=>{
  await h.upload();await h.release();await h.sent();await h.api.confirmCanonicalSent(h.req.objectId);
  await h.api.requestDelete({}, {...h.req,operationId:"local-hold-delete"});
  h.state.now=h.clock+21000;
  await h.assetRef.update({legalHoldStatus:"active"});
  const w=h.worker();assert.equal((await w.processObject(h.req.objectId)).reason,"reconciliation-required");
  assert.equal((await h.ticket()).state,"cleanup-pending");assert.equal((await h.ticket()).cleanupReceipt,undefined);
  assert.deepEqual((await h.accountData()).pendingCleanup,{storageBytes:0,uncachedBytes:body.length});
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
 });
});

// The production-style send hook now writes the supplemental ticket and the
// canonical message/asset within the same REAL isolated Firestore transaction.
test("real Firestore atomic supplemental send rolls back without a linked ticket and commits the earliest canonical clock together",async()=>harness({kind:"private-media",temporary:true},async h=>{
 await h.upload();await h.release();
 await assert.rejects(h.atomicSent(true),/deliberately aborted/);
 assert.equal((await h.ticket()).sentAt,undefined);
 assert.equal((await h.messageRef.get()).exists,false);
 assert.equal((await h.assetRef.get()).data().linkedMessageId,undefined);
 const expiry=await h.atomicSent();assert.equal(expiry,h.clock+45000);
 assert.equal((await h.ticket()).sentAt,h.clock);assert.equal((await h.ticket()).deleteBy,expiry);
 assert.equal((await h.messageRef.get()).exists,true);
 assert.equal((await h.assetRef.get()).data().retentionExpiresAt.toMillis(),expiry);
 assert.deepEqual((await h.api.read({}, {...h.req,operationId:"local-atomic-read"})).body,body);
 h.state.now=expiry;await assert.rejects(h.api.read({}, {...h.req,operationId:"local-atomic-expired"}),/UNAVAILABLE/);
}));

test("real Firestore durable retention checkpoint paginates exact private ledger and synthetic provider deletion exactly once",async()=>harness({},async h=>{
 const {makePrivateRetentionSweep,PRIVATE_RETENTION_CHECKPOINT_PATH}=await import("../../storage/private-retention-worker.mjs");
 const control=h.db.doc(PRIVATE_RETENTION_CHECKPOINT_PATH);
 assert.equal((await control.get()).exists,false);
 const sweep=makePrivateRetentionSweep({firestore:h.db,worker:h.worker(),workerId:"local-sweep-a",
  now:()=>h.state.now,onAttention:async p=>h.attention.push(p)});
 // No implicit checkpoint initialization, provider operation or deployment.
 assert.equal((await sweep.runPage()).reason,"checkpoint-unavailable-or-invalid");
 assert.equal(h.state.calls.length,0);
 await h.upload();await h.release();await h.api.requestDelete({}, {...h.req,operationId:"local-sweep-delete"});
 h.state.now=h.clock+21000;
 await control.create({schema:1,scope:"supplementalPrivateMediaV1",enabled:true,
  initializationRef:"local-fixture-sweep-init",revision:"local-fixture-sweep-v1",cursor:null,
  cycleStartedAt:h.state.now,updatedAt:h.state.now,lastCompletedAt:null,lease:null});
 // Explicit malformed authoritative row can be scanned/audited but never
 // converted into a provider path. UUID sorts after the leading zero row.
 const malformed=h.tickets.doc("000-corrupt-fixture");await malformed.create({state:"cleanup-pending"});
 try {
  const first=await sweep.runPage({limit:1});
  assert.equal(first.status,"page-recorded");assert.equal(first.cycleCompleted,false);
  assert.equal((await control.get()).data().cursor,malformed.id);
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
  assert.ok(h.attention.some(x=>x.reason==="invalid-object-identity"));
  const restarted=makePrivateRetentionSweep({firestore:h.db,worker:h.worker({workerId:"local-worker-b"}),
   workerId:"local-sweep-b",now:()=>h.state.now,onAttention:async p=>h.attention.push(p)});
  const second=await restarted.runPage({limit:1});
  assert.equal(second.status,"page-recorded");assert.equal((await control.get()).data().cursor,h.req.objectId);
  assert.equal((await h.ticket()).state,"deleted");
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
  const end=await restarted.runPage({limit:1});
  assert.equal(end.cycleCompleted,true);assert.equal((await control.get()).data().cursor,null);
  assert.equal((await control.get()).data().lease,null);
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 }finally{await control.delete();await malformed.delete();}
}));

test("real isolated Firestore canonical adapter composes exact intent, member quota, send, expiry, tombstone and supplemental deletion once",async()=>harness({kind:"private-media",temporary:true,adapter:true},async h=>{
 // Actual source modules, not the native Storage backend. Authority, scanner,
 // provider transport and independent absence are explicitly synthetic only.
 // No real provider credentials, objects, quota or legal hold records are accessed.
 const {createCanonicalSupabaseServerAdapter,readCanonicalSupplementalIntentInTransaction}=await import("../../storage/supabase-canonical-adapter.mjs");
 const {reserveMediaQuota,releaseMediaQuota}=await import("../../src/media-quota.ts");
 const authority=h.deps.authority;
 authority.intentInTransaction=(tx,a,p)=>readCanonicalSupplementalIntentInTransaction(h.db,tx,a,p,()=>h.state.now);
 authority.prepareCanonicalIntentInTransaction=async(tx,caller,intent)=>({...intent,provider:"supabase",project:route.projectId,projectNumber:"697303475139",
  uid:caller.uid,deviceId:h.fixtureId+"-device",revision:h.fixtureId+"-admission",policyRef:"local-fixture-retention",evidenceRef:"local-fixture-intent-authority",checkedAt:h.state.now,
  currentMemberVerified:true,deviceBound:true,nonceVerified:true,consented:true,permitted:h.state.permission,serverIntentVerified:true,currentPolicyVerified:true,
  supabaseRouteAllowed:true,revoked:false,policyDeleteBy:h.state.now+86400000,stagingDeleteBy:h.state.now+7200000});
 authority.inspectCanonicalInTransaction=async(tx,caller,b,t)=>({...t,currentPermissionVerified:h.state.permission&&caller.uid===t.uid,deviceBound:true,consented:true,revoked:false,
  evidenceRef:"local-fixture-inspect-authority",checkedAt:h.state.now,mediaSaverEntitlementVerified:false});
 const adapter=createCanonicalSupabaseServerAdapter({firestore:h.db,service:h.api,authority,verifyRuntimeBinding:async()=>null,
  reserveMemberMediaQuota:(q,b)=>reserveMediaQuota(q,b,h.state.now),releaseMemberMediaQuota:releaseMediaQuota,
  timestampFromMillis:n=>Timestamp.fromMillis(n),now:()=>h.state.now});
 const caller={uid:h.uid},intent={scope:"direct",target:h.target,messageId:h.messageId,purpose:"chat",contentType:"image/png",bytes:body.length,operationId:h.req.operationId};
 const quota=h.track(h.db.doc("mediaUploadQuotas/"+caller.uid));
 const intentRef=h.track(h.db.doc("canonicalSupplementalIntentsV1/"+createHash("sha256").update(JSON.stringify([caller.uid,intent.operationId])).digest("hex")));
 assert.equal((await quota.get()).exists,false);assert.equal((await intentRef.get()).exists,false);
 const created=await adapter.createIntent(caller,intent);
 const asset=h.track(h.db.doc("mediaAssets/"+created.mediaId));h.req.objectId=created.objectId;h.track(h.tickets.doc(created.objectId));
 const binding={mediaId:created.mediaId,objectId:created.objectId,ownerUid:caller.uid,scope:"direct",target:intent.target,messageId:intent.messageId};
 const reserved=(await quota.get()).data(),prepared=(await intentRef.get()).data(),a=(await asset.get()).data();
 assert.equal(reserved.activeUploads,1);assert.equal(reserved.activeBytes,body.length);assert.equal(prepared.mediaId,created.mediaId);
 assert.equal(a.storageBackend,"supplemental-supabase");assert.equal(a.supplementalObjectId,created.objectId);assert.equal(a.objectPath,undefined);
 await assert.rejects(adapter.createIntent(caller,intent),/UNAVAILABLE/);
 assert.equal((await quota.get()).data().activeUploads,1);assert.equal(h.state.calls.length,0);
 const finalized=await adapter.finalizeBytes(caller,binding,intent.operationId,body);
 assert.equal(finalized.status,"pending_security_scan");assert.equal((await quota.get()).data().activeUploads,0);
 assert.equal((await quota.get()).data().dailyUploads,1);assert.equal((await quota.get()).data().activeBytes,0);
 await assert.rejects(adapter.inspectSendable(caller,binding),/UNAVAILABLE/);
 await h.release();const safe=await adapter.inspectSendable(caller,binding);assert.equal(safe.sha256,sha);
 const sendPlan={...binding,sentAtMs:h.clock,deleteByMs:h.clock+4*3600000,retentionMode:"temporary",firstMessageAtMs:h.clock-4*3600000+45000};
 const message=h.track(h.messageRef);
 const send=abort=>h.db.runTransaction(async tx=>{
  const expiry=await adapter.bindSuccessfulSendInTransaction(tx,caller,sendPlan);
  if(abort)throw Error("local canonical send deliberately aborted");
  tx.create(message,{mediaId:created.mediaId,senderUid:caller.uid,attachmentStatus:"ready",createdAt:Timestamp.fromMillis(h.clock)});
  tx.update(asset,{linkedMessageId:intent.messageId,linkedConversationId:intent.target,linkedScope:"direct",mediaSentAt:Timestamp.fromMillis(h.clock),retentionExpiresAt:Timestamp.fromMillis(expiry),deliveryState:"ready"});
  return expiry;
 });
 await assert.rejects(send(true),/deliberately aborted/);assert.equal((await message.get()).exists,false);assert.equal((await h.ticket()).sentAt,undefined);
 const expiry=await send(false);assert.equal(expiry,h.clock+45000);assert.equal((await h.ticket()).deleteBy,expiry);
 const received=await adapter.readAttachment(caller,binding,"local-canonical-adapter-read",expiry,false);assert.deepEqual(received.body,body);assert.equal(received.sha256,sha);
 let calls=h.state.calls.length;h.state.permission=false;
 await assert.rejects(adapter.readAttachment(caller,binding,"local-canonical-adapter-denied",expiry,false),/UNAVAILABLE/);assert.equal(h.state.calls.length,calls);
 h.state.permission=true;h.state.now=expiry;
 await assert.rejects(adapter.readAttachment(caller,binding,"local-canonical-adapter-expired",expiry,false),/UNAVAILABLE/);assert.equal(h.state.calls.length,calls);
 // The canonical tombstone and ticket revocation are committed together; no
 // provider operation occurs inside the Firestore transaction.
 await h.db.runTransaction(async tx=>{
  await adapter.tombstoneInTransaction(tx,{mediaId:created.mediaId,objectId:created.objectId,ownerUid:caller.uid,purpose:"chat"});
  tx.update(asset,{status:"manual_deletion_pending",deliveryState:"deletion_pending"});
  tx.update(message,{mediaDeletionPending:true,attachmentStatus:"deletion_pending"});
 });
 assert.equal((await h.ticket()).state,"cleanup-pending");assert.equal(h.state.calls.length,calls);
 const worker=h.worker(),result=await worker.processObject(created.objectId);assert.equal(result.status,"deleted-confirmed");
 assert.equal((await asset.get()).data().status,"manually_deleted");assert.equal((await asset.get()).data().supplementalDeletionReceipt.objectId,created.objectId);
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);assert.equal((await worker.processObject(created.objectId)).status,"deleted-confirmed");assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 assert.equal(h.state.objects.has(created.objectId),false);assert.equal((await h.accountData()).pendingCleanup.uncachedBytes,0);
}));

test("real isolated Firestore task index, reservation attachment and queue fences roll back or commit atomically",async()=>harness({kind:"private-media",temporary:true},async h=>{
 const {makeDurableRetentionQueueLedger,RETENTION_QUEUE_LEDGER_PATH}=await import("../../storage/retention-queue-ledger.mjs");
 const {supplementalQueueGeneration}=await import("../../storage/private-retention-worker.mjs");
 const {makeSupplementalQueueBridge}=await import("../../storage/supplemental-queue-bridge.mjs");
 await h.reserve();await h.upload();await h.release();const deadline=await h.atomicSent();
 const ticketRef=h.tickets.doc(h.req.objectId),ticket=await h.ticket(),generation=supplementalQueueGeneration(ticket);
 const cleanupId=createHash("sha256").update("xmood-private-retention-v1\0supabase\0"+ticket.objectId).digest("hex");
 const exact={ref:ticket.objectId,kind:"direct-media",generation,cleanupOperationId:cleanupId,mediaSentAtMs:h.clock,
  firstMessageAtMs:h.clock-4*3600000+45000,mode:"temporary",legalHold:false};
 const operationId=createHash("sha256").update(JSON.stringify(["xmood-retention-queue-v1",exact.kind,exact.ref,exact.generation])).digest("hex");
 const rootRef=h.track(h.db.doc(RETENTION_QUEUE_LEDGER_PATH)),quotaRef=h.track(rootRef.collection("localTestQuota").doc("synthetic-only"));
 assert.equal((await rootRef.get()).exists,false);assert.equal((await quotaRef.get()).exists,false);
 // No real Cloudflare resource, quota, provider or admission proof. Only
 // transaction compatibility is exercised with local synthetic quota state.
 let claims=0;const reservationRef=randomUUID();
 const config={firestore:h.db,resolveExactInTransaction:async(tx,key)=>{
  const [ts,cs]=await Promise.all([tx.get(ticketRef),tx.get(h.chatRef)]),t=ts.data(),chat=cs.data();
  if(!t||key!==t.objectId||t.linkedScope!=="direct"||t.state!=="released"||t.sentAt!==h.clock||t.deleteBy!==deadline||chat.retentionMode!=="temporary"||
   chat.temporaryRetentionStartedAt.toMillis()!==exact.firstMessageAtMs||supplementalQueueGeneration(t)!==generation)return null;
  return {...exact,legalHold:t.legalHoldStatus==="active"||Boolean(t.activeLegalHoldId)};
 },reserveQuotaInTransaction:async(tx,request)=>{
  const r=(await tx.get(quotaRef)).data();if(r.held!==0)return null;
  const reservation={ref:reservationRef,operationId:request.operationId,freeOnly:true,jurisdiction:"eu",reservedUntil:request.expires,
   queueWrite:1,queueRead:1,queueDelete:1,worker:1,canonical:1,providerCleanup:1,reconciliation:1,noOverage:true,heldUntilReconciled:true,independentSweepCapacityProtected:true};
  tx.update(quotaRef,{held:1,reservation});return reservation;
 },readQuotaInTransaction:async(tx,key)=>{
  const q=(await tx.get(quotaRef)).data();return q?.held===1&&q.reservation?.ref===key?q.reservation:null;
 }};
 const ledger=makeDurableRetentionQueueLedger(config);
 await assert.rejects(ledger.transaction(tx=>tx.task(randomUUID())),/DENIED/);
 await rootRef.create({schema:1,initialized:true,scope:"supplemental-retention-task-ledger-only",authorityRevision:"local-synthetic-only"});
 await quotaRef.create({held:0});
 const newTask=(r,id)=>({id,operationId,exact,due:deadline,expires:deadline+300000,reservation:r.ref,dispatch:"pending",execution:"pending"});
 const aborted=randomUUID(),abortTask=h.track(rootRef.collection("tasks").doc(aborted));
 const index=h.track(rootRef.collection("operations").doc(operationId)),reservationLink=h.track(rootRef.collection("reservations").doc(reservationRef));
 await assert.rejects(ledger.transaction(async tx=>{assert.deepEqual(await tx.exact(exact.ref),exact);assert.equal(await tx.byOperation(operationId),null);
  const r=await tx.reserve(operationId,deadline+300000);tx.create(newTask(r,aborted));throw Error("abort local queue transaction");}),/abort local queue transaction/);
 assert.equal((await quotaRef.get()).data().held,0);assert.equal((await abortTask.get()).exists,false);assert.equal((await index.get()).exists,false);assert.equal((await reservationLink.get()).exists,false);
 // Reservation without atomic task attachment is rejected, including any
 // allocation written by the injected quota authority.
 await assert.rejects(ledger.transaction(async tx=>{await tx.exact(exact.ref);await tx.byOperation(operationId);await tx.reserve(operationId,deadline+300000);return null;}),/DENIED/);
 assert.equal((await quotaRef.get()).data().held,0);
 const tasks=[randomUUID(),randomUUID()];for(const id of tasks)h.track(rootRef.collection("tasks").doc(id));
 const schedule=id=>ledger.transaction(async tx=>{await tx.exact(exact.ref);const old=await tx.byOperation(operationId);if(old)return old.id;
  const r=await tx.reserve(operationId,deadline+300000);tx.create(newTask(r,id));return id;});
 const ids=await Promise.all(tasks.map(schedule));assert.equal(ids[0],ids[1]);const id=ids[0];
 const taskRef=rootRef.collection("tasks").doc(id);
 assert.equal((await rootRef.collection("tasks").get()).size,1);assert.equal((await index.get()).data().taskId,id);
 assert.equal((await quotaRef.get()).data().held,1);assert.equal((await reservationLink.get()).data().taskId,id);
 async function fence(type){return ledger.transaction(async tx=>{const task=await tx.task(id);if(task[type]!=="pending")return false;
  const e=await tx.exact(task.exact.ref),r=await tx.reservation(task.reservation);if(!e||e.legalHold||!r)return false;
  tx.update({...task,[type]:"attempted"});return true;});}
 const dispatch=await Promise.all([fence("dispatch"),fence("dispatch")]);assert.equal(dispatch.filter(Boolean).length,1);
 // A late or duplicated queue effect cannot be authorized by a task-only
 // write; exact current record and quota are still mandatory.
 await assert.rejects(ledger.transaction(async tx=>{const t=await tx.task(id);tx.update({...t,execution:"attempted"});}),/DENIED/);
 h.state.now=deadline;
 const executions=await Promise.all([fence("execution"),fence("execution")]);assert.equal(executions.filter(Boolean).length,1);
 const worker=h.worker(),bridge=makeSupplementalQueueBridge({worker,now:()=>h.state.now});
 const task=(await taskRef.get()).data();assert.equal(task.execution,"attempted");
 await bridge.executeExact(task);claims++;
 assert.equal(await bridge.readIndependentEvidence(task),null); // no constitutional full absence proof
 assert.equal((await taskRef.get()).data().execution,"attempted");assert.equal((await quotaRef.get()).data().held,1);
 assert.equal(await fence("execution"),false);assert.equal(claims,1);assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 // This is a synthetic provider deletion in existing canonical worker. No
 // queue status or partial receipt is elevated to real physical deletion.
 assert.equal((await h.ticket()).state,"deleted");
}));

// Independently staged exact closure fixture. The separate real Firestore
// temporary sweep lane proves the actual producer transaction; here the
// actual Supabase service/worker consumes the persisted protocol. Only the
// provider HTTP and authority are synthetic, never production activation.
async function closeTemporaryFixture(h,{omitAudit=false,tamper=false,recreate=false}={}){
 await h.upload();await h.release();await h.sent();await h.api.confirmCanonicalSent(h.req.objectId);
 const t=await h.ticket(),ticketRef=h.tickets.doc(t.objectId),asset=(await h.assetRef.get()).data(),first=(await h.chatRef.get()).data().temporaryRetentionStartedAt.toMillis();
 h.state.now=t.deleteBy;
 const auditId=h.target+"_"+first,auditRef=h.track(h.db.doc("chatRetentionDeletionAudit/"+auditId));
 const fields=[auditId,h.target,h.messageId,t.canonicalAssetId,t.objectId,t.generation,t.sha256,t.sentAt,first,t.deleteBy,h.state.now];
 const closureId=createHash("sha256").update(JSON.stringify(["xmood-supplemental-temporary-closure-v1",...fields])).digest("hex");
 const closure={schema:1,scope:"temporary-chat-canonical-metadata-closure",closureId,auditId,chatId:h.target,messageId:h.messageId,mediaId:t.canonicalAssetId,objectId:t.objectId,
  generation:t.generation,sha256:t.sha256,sentAtMs:t.sentAt,firstMessageAtMs:first,deleteByMs:t.deleteBy,closedAtMs:h.state.now};
 await h.db.runTransaction(async tx=>{
  await Promise.all([tx.get(ticketRef),tx.get(h.assetRef),tx.get(h.chatRef),tx.get(h.messageRef),tx.get(auditRef)]);
  tx.update(ticketRef,{state:"cleanup-pending",canonicalRetentionClosure:closure,cleanupRequiredAt:h.state.now,accessRevokedAt:h.state.now});
  tx.update(h.assetRef,{status:"manual_deletion_pending",deletionReason:"temporary_chat_full_expiry",retentionExpiresAt:Timestamp.fromMillis(t.deleteBy),
   supplementalRetentionClosure:tamper?{...closure,closureId:"b".repeat(64)}:closure});
  if(!omitAudit)tx.create(auditRef,{chatId:h.target,auditId,retentionMode:"temporary",firstMessageAt:Timestamp.fromMillis(first),
   deletedAt:Timestamp.fromMillis(h.state.now),outcome:"conversation_data_deleted_media_queued",queuedMediaCount:1,supplementalClosureRefs:[closureId]});
  tx.delete(h.messageRef);tx.delete(h.chatRef);
 });
 if(recreate)await h.chatRef.set({retentionMode:"temporary",temporaryRetentionStartedAt:Timestamp.fromMillis(first)});
 return {ticketRef,auditRef,closure,t,asset};
}

test("real isolated Supabase composition accepts exact durable temporary closure once, not absent canonical docs alone",async()=>{
 await harness({kind:"private-media",temporary:true},async h=>{
  await h.upload();await h.release();await h.sent();await h.api.confirmCanonicalSent(h.req.objectId);
  h.state.now=(await h.ticket()).deleteBy;
  await h.chatRef.delete();await h.messageRef.delete(); // No closure authority.
  const result=await h.worker().processObject(h.req.objectId);
  assert.equal(result.reason,"reconciliation-required");assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
  assert.equal((await h.ticket()).cleanupReceipt,undefined);assert.ok(h.state.objects.has(h.req.objectId));
 });
 await harness({kind:"private-media",temporary:true},async h=>{
  await closeTemporaryFixture(h);
  const w=h.worker(),result=await w.processObject(h.req.objectId);
  assert.equal(result.status,"deleted-confirmed");assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
  assert.equal((await h.assetRef.get()).data().status,"self_destructed");
  assert.equal((await h.ticket()).deletionReceipt.objectAbsent,true);
  assert.equal((await w.processObject(h.req.objectId)).status,"deleted-confirmed");
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 });
});

test("real isolated Supabase closure mismatch, absent audit, recreated chat or active hold fails before provider deletion",async()=>{
 for(const options of [{omitAudit:true},{tamper:true},{recreate:true},{hold:true}])await harness({kind:"private-media",temporary:true},async h=>{
  await closeTemporaryFixture(h,options);
  if(options.hold)await h.assetRef.update({activeLegalHoldId:"local-hold"});
  const result=await h.worker().processObject(h.req.objectId);
  assert.equal(result.reason,"reconciliation-required");
  assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);assert.equal((await h.ticket()).cleanupReceipt,undefined);
  assert.ok(h.state.objects.has(h.req.objectId));
 });
});

test("real isolated Supabase final confirmation rechecks canonical closure after provider effect; newly recreated message is reconciliation only",async()=>harness({kind:"private-media",temporary:true},async h=>{
 await closeTemporaryFixture(h);
 h.state.beforeAbsence=async()=>h.messageRef.set({mediaId:(await h.ticket()).canonicalAssetId,legalHoldStatus:"active"});
 const w=h.worker(),result=await w.processObject(h.req.objectId);
 assert.equal(result.reason,"reconciliation-required");assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 assert.equal((await h.ticket()).state,"deleting");assert.equal((await h.ticket()).deletionReceipt,undefined);
 assert.ok((await h.ticket()).cleanupReceipt);
 h.state.now+=60_000;
 assert.equal((await w.processObject(h.req.objectId)).reason,"reconciliation-required");
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
}));
