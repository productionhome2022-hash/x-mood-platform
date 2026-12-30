"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createHash,generateKeyPairSync,sign,randomUUID}=require("node:crypto");
// Entirely offline fixture: actual published gateway/quota/REST modules and
// composition execute against a synthetic transactional store + fetch mock.
const {privateKey}=generateKeyPairSync("ec",{namedCurve:"P-256"});
const account="egrtunjiqjleliskeulp",project="wlhgbskmmrqlhcksomwm",bucket="x-mood-platform-media";
const origin="https://"+project+".supabase.co",principalId=randomUUID(),clock=Date.now();
const body=Buffer.from("89504e470d0a1a0a00010203","hex"),sha=createHash("sha256").update(body).digest("hex"),generation='"unit-etag"';
const ts=n=>({toMillis:()=>n});
function copy(x){
 if(x==null||typeof x!=="object")return x;
 if(typeof x.toMillis==="function")return ts(x.toMillis());
 if(Array.isArray(x))return x.map(copy);
 return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copy(v)]));
}
function fixture(){
 const values=new Map();let transactions=0,active=false;
 const ref=path=>({path,async get(){const v=values.get(path);return {exists:v!==undefined,data:()=>copy(v)}},collection:name=>({doc:id=>ref(path+"/"+name+"/"+id)})});
 const db={doc:ref,collection(){throw Error("read-only batch enumeration not used by this fixture")},async runTransaction(fn){
  assert.equal(active,false,"nested transaction is forbidden");active=true;transactions++;
  const writes=[];let started=false;
  const tx={async get(r){assert.equal(started,false,"read after write");const v=values.get(r.path);return {exists:v!==undefined,data:()=>copy(v)}},
   create(r,v){started=true;assert.equal(values.has(r.path),false,"create conflict");writes.push(["set",r.path,copy(v)]);},
   set(r,v){started=true;writes.push(["set",r.path,copy(v)]);},
   update(r,v){started=true;assert.equal(values.has(r.path),true,"update missing");writes.push(["set",r.path,{...copy(values.get(r.path)),...copy(v)}]);}};
  try{const result=await fn(tx);for(const [,p,v] of writes)values.set(p,v);return copy(result)}finally{active=false;}
 }};
 return {db,seed:(p,v)=>values.set(p,copy(v)),get:p=>copy(values.get(p)),keys:()=>[...values.keys()],get transactions(){return transactions}};
}
function tokenValue(clock,q,tokenId){
 const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
 const h=enc({alg:"ES256",kid:"unit-synthetic",typ:"JWT"});
 const p=enc({iss:origin+"/auth/v1",aud:"authenticated",role:"authenticated",sub:principalId,is_anonymous:false,
  iat:Math.floor(clock/1000)-1,exp:Math.floor(clock/1000)+29,jti:tokenId,xmood_storage:{provider:q.provider,account:q.account,project:q.project,bucket:q.bucket,objectKey:q.objectKey,operation:q.operation,fingerprint:q.fingerprint,resourceVerificationRef:q.resourceVerificationRef,version:1,
   providerOperation:{put:"storage.object.upload",get:"storage.object.get_authenticated",head:"storage.object.get_authenticated_info",delete:"storage.object.delete_many"}[q.operation],policyRef:"unit-policy",authorizationRef:"unit-auth",reservationRef:"unit-reserve"}});
 return h+"."+p+"."+sign("sha256",Buffer.from(h+"."+p),{key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
}
async function harness(options={}){
 const {createSupabasePrivateMediaService,SUPPLEMENTAL_MEDIA_COLLECTION}=await import("../storage/supabase-private-service.mjs");
 const {RESOURCES}=await import("../storage/private-storage.mjs");
 const {quotaLedgerPaths}=await import("../storage/firestore-quota-ledger.mjs");
 const f=fixture(),state={now:clock,object:null,calls:[],permission:true,cleanupAllowed:true,scannerAllowed:true,readback:true};
 const r={...RESOURCES.supabase,provider:"supabase",
  ...Object.fromEntries(["private","versioningOff","noSnapshots","noSoftDelete","noReplication","noDerivedCopies","noPublicAccess","noClientCredentials","noPublicLinks","exclusiveWriteAccess","noCache","encryptionVerified","hardNoCharge","retentionVerified","providerDeletionVerified","quotaReadbackVerified","scannerVerified","acceptedRoute"].map(k=>[k,true])),
  approvalRef:"unit-approval",verificationRef:"unit-resource",checkedAt:clock-1000,expiresAt:clock+600000,maxBytes:6000000,
  storageCap:100000,egressCap:100000,cardRequired:false,paidAddons:false,debtAllowed:false};
 r.noChargeProof={account,provider:"supabase",type:"supabase-free-no-billed-overage",noOverage:true,noDebt:true,evidenceRef:"unit-financial",checkedAt:clock,
  plan:"Free",spendCapEnabled:true,providerPolicyProOnlySpendCapControlVerified:true,freePlanRestrictionPolicyVerified:true,noPaymentMethod:true,noPendingInvoices:true,noPaidAddons:true,automaticUpgradeDisabled:true,
  providerPolicyNoBilledOverage:true,billingReadbackVerified:true,billingReadbackRef:"unit-billing",
  billingReadbackMethod:"authenticated-provider-account-readback",providerPolicyUrl:"https://supabase.com/docs/guides/platform/cost-control",
  internalHardStopVerified:true,internalHardStopRef:"unit-hard-stop"};
 r.usage={account,provider:"supabase",cycleRef:"unit-cycle",cycleStart:clock-10000,cycleEnd:clock+86400000,checkedAt:clock,evidenceRef:"unit-usage",
  accountWide:true,storageBytes:0,uncachedBytes:0,reportedAt:clock,reportedStorageAverageBytes:0,liveStorageUpperBoundBytes:0,
  reportedUncachedBytes:0,reportedCachedBytes:0,unobservedUncachedUpperBoundBytes:0,unobservedCachedUpperBoundBytes:0,cachedBytesUpperBound:0,
  maximumReportingLagMs:3600000,gapCoverageVerified:true,liveInventoryEvidenceRef:"unit-inventory",gapEvidenceRef:"unit-gap",providerUsageReadbackRef:"unit-provider-usage"};
 const paths=quotaLedgerPaths("supabase",account);
 f.seed(paths.account,{schema:1,initialized:true,initializationRef:"unit-init",revision:"unit-revision",provider:"supabase",account,
  cycleRef:r.usage.cycleRef,cycleStart:r.usage.cycleStart,cycleEnd:r.usage.cycleEnd,reserved:{storageBytes:0,uncachedBytes:0},pendingCleanup:{storageBytes:0,uncachedBytes:0}});
 if(!options.missingEvidence)f.seed(paths.evidence,{schema:1,verified:true,source:"verified-provider-control-plane",provider:"supabase",account,
  verificationRef:r.verificationRef,usage:r.usage,noChargeProof:r.noChargeProof,caps:{storageBytes:r.storageCap,uncachedBytes:r.egressCap}});
 const canonicalAssetId=randomUUID(),messageId="b".repeat(64),target="unit-target";
 const kind=options.kind??"profile-image",linkedScope=kind==="room-media"?"room":"direct",messageKind=kind==="private-media"||kind==="room-media";
 if(messageKind&&!options.noCanonicalAsset){
  f.seed("mediaAssets/"+canonicalAssetId,{ownerUid:"unit-member",storageBackend:"supplemental-supabase",mediaPurpose:linkedScope==="direct"?"chat":"room",status:"upload_authorized"});
  if(linkedScope==="room")f.seed("rooms/"+target,{status:"active"});
  else if(options.temporary)f.seed("directChats/"+target,{retentionMode:"temporary",firstMessageId:"unit-first",lastMessageId:"unit-first",
    temporaryRetentionStartedAt:ts(clock-3*3600000),temporaryRetentionExpiresAt:ts(clock+3600000)});
 }
 const authority={
  admit:async(ctx,req)=>({...req,project:"mawda-app-2026",projectNumber:"697303475139",uid:"unit-member",deviceId:"unit-device",revision:"unit-admission",expiresAt:state.now+20000,
   firebaseVerified:true,appCheckVerified:true,deviceBound:true,nonceVerified:true,emailVerified:true,activeMember:true,consented:true,permitted:true,revoked:false,anonymous:false}),
  currentInTransaction:async(tx,a,b,t)=>({...a,objectId:b.objectId,currentRecordVerified:true,memberActive:true,deviceBound:true,consented:true,
   permitted:state.permission,nonceVerified:true,revoked:false,evidenceRef:"unit-current",checkedAt:state.now,expiresAt:a.expiresAt}),
  intentInTransaction:async(tx,a,p)=>({...p,project:"mawda-app-2026",projectNumber:"697303475139",serverIntentVerified:true,currentPolicyVerified:true,
   supabaseRouteAllowed:true,policyRef:"unit-retention",evidenceRef:"unit-intent",checkedAt:state.now,policyDeleteBy:state.now+86400000,
   ...(messageKind?{canonicalAssetId,messageId,linkedScope,stagingDeleteBy:state.now+7200000}:{})}),
  scannerReleaseInTransaction:async(tx,p,t)=>({...t,currentPermissionVerified:state.scannerAllowed,policyCurrent:true,safeBytesVerified:true,policyRef:p.policyRef,evidenceRef:"unit-scanner-current",checkedAt:state.now}),
  canonicalSendInTransaction:async(tx,caller,plan,t)=>({...t,currentPermissionVerified:state.permission,deviceBound:true,consented:true,revoked:false,evidenceRef:"unit-send-authority",checkedAt:state.now}),
  canonicalTombstoneInTransaction:async(tx,asset,t)=>({...t,cleanupAuthorized:true,noActiveLegalHold:state.cleanupAllowed,evidenceRef:"unit-delete-authority",checkedAt:state.now}),
  cleanupEligibilityInTransaction:async(tx,t,p)=>({...t,currentRecordVerified:true,noActiveLegalHold:state.cleanupAllowed,cleanupAuthorized:true,evidenceRef:"unit-cleanup-authority",checkedAt:state.now})
 };
 const verifyScanner=async p=>p;
 const verifyCleanup=async p=>p;
 const verifyAbsent=async t=>({...t,authorizedListing:true,objectAbsent:state.object===null,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,evidenceRef:"unit-absence",checkedAt:state.now});
 const resolveCredential=async q=>{const tokenId=randomUUID();return {apiKey:"sb_publishable_"+"synthetic_fixture_only_123456789",accessToken:tokenValue(state.now,q,tokenId),proof:{
  ...q,credentialKind:"restricted-server-workload-jwt",serverOnly:true,scopeVerified:true,signatureVerified:true,rlsEnforced:true,
  noBypassRls:true,noClientToken:true,noOtherGrants:true,providerPolicyVerified:true,policyRef:"unit-policy",authorizationRef:"unit-auth",reservationRef:"unit-reserve",tokenId,credentialRef:"unit-credential",evidenceRef:"unit-credential-proof",
  checkedAt:state.now,expiresAt:state.now+15000,principalId}};};
 const fetchImpl=async(url,init)=>{
  state.calls.push({url,method:init.method});
  let response;
  if(init.method==="POST"){state.object=Buffer.from(init.body);response=new Response(null,{status:200})}
  else if(init.method==="GET"){response=new Response(state.object,{status:200,headers:{"content-type":"image/png","content-length":String(state.object.length),etag:generation,"cache-control":"private, no-store"}})}
  else if(init.method==="DELETE"){state.object=null;response=new Response(null,{status:204})}
  else assert.fail("unexpected provider method");
  Object.defineProperty(response,"url",{value:url});return response;
 };
 const deps={firestore:f.db,authority,resourceReadback:async()=>state.readback?r:null,resolveCredential,fetchImpl,verifyScanner,verifyCleanup,verifyAbsent,now:()=>state.now};
 const api=createSupabasePrivateMediaService(deps),req={provider:"supabase",kind,target,operationId:"unit-upload",bytes:body.length,mime:"image/png"};
 const ticketPath=()=>SUPPLEMENTAL_MEDIA_COLLECTION+"/"+req.objectId;
 const reserve=async()=>{const q=await api.reserve({},req);req.objectId=q.objectId;return q};
 const upload=async()=>{if(!req.objectId)await reserve();return api.upload({},req,body)};
 const release=async()=>api.release({provider:"supabase",objectId:req.objectId,sha256:sha,generation,clean:true,contentScanned:true,malwareScanned:true,policyPass:true,scannerAuthenticated:true,scannerEvidenceRef:"unit-scan",policyRef:"unit-retention",safeBytesVerified:true,safeBytesSha256:sha,safeContentType:"image/png"});
 const lease=()=>{const t=f.get(ticketPath());f.seed(ticketPath(),{...t,cleanupLease:{leaseId:"unit-lease",operationId:"unit-cleanup",workerId:"unit-worker",expiresAt:state.now+10000,attemptStartedAt:state.now}});return {provider:"supabase",objectId:req.objectId,operationId:"unit-cleanup",leaseId:"unit-lease",workerId:"unit-worker",leaseExpiresAt:state.now+10000,systemAuthenticated:true};};
 const sent=()=>{const t=f.get(ticketPath()),asset=f.get("mediaAssets/"+canonicalAssetId),chatPath=(linkedScope==="direct"?"directChats/":"rooms/")+target;
  if(linkedScope==="direct"&&!f.get(chatPath))f.seed(chatPath,{retentionMode:"normal",lastMessageId:messageId});
  f.seed("mediaAssets/"+canonicalAssetId,{...asset,linkedMessageId:messageId,linkedConversationId:target,linkedScope,mediaSentAt:ts(state.now),retentionExpiresAt:ts(state.now+4*3600000),status:"security_approved",deliveryState:"ready"});
  f.seed(chatPath+"/messages/"+messageId,{mediaId:canonicalAssetId,senderUid:t.uid,attachmentStatus:"ready",createdAt:ts(state.now)});
 };
 return {f,state,r,paths,api,deps,req,reserve,upload,release,lease,sent,ticketPath,createSupabasePrivateMediaService,canonicalAssetId};
}
test("actual composed storage gateway, quota and restricted REST transport: atomic reserve, scan, read, tombstone, cleanup",async()=>{
 const h=await harness();
 assert.equal((await h.upload()).state,"quarantined");
 assert.deepEqual(h.f.get(h.paths.account).reserved,{storageBytes:body.length,uncachedBytes:body.length*4});
 assert.equal(h.f.get(h.ticketPath()).state,"quarantined");
 await assert.rejects(h.api.read({}, {...h.req,operationId:"unit-read-before-scan"}),/UNAVAILABLE/);
 await h.release();
 const read=await h.api.read({}, {...h.req,operationId:"unit-read"});assert.deepEqual(read.body,body);
 await h.api.requestDelete({}, {...h.req,operationId:"unit-delete"});
 await assert.rejects(h.api.read({}, {...h.req,operationId:"unit-read-after-delete"}),/UNAVAILABLE/);
 const lease=h.lease();await h.api.destroy(lease);
 const tomb=h.f.get(h.ticketPath());assert.equal(tomb.state,"deleted");assert.equal(tomb.deletionReceipt.objectAbsent,true);
 assert.equal(tomb.deletionReceipt.cleanupOperationId,lease.operationId);assert.equal(tomb.cleanupLease.leaseId,lease.leaseId);
 assert.equal(tomb.uid,undefined);assert.equal(tomb.target,undefined);assert.equal(h.state.object,null);
 assert.deepEqual(h.f.get(h.paths.account).pendingCleanup,{storageBytes:0,uncachedBytes:0});
 await assert.rejects(h.api.destroy(lease),/UNAVAILABLE/);
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
});
test("missing genuine evidence or transactional permission denies atomic reserve and no provider call",async()=>{
 for(const option of [{missingEvidence:true},{}]){
  const h=await harness(option);if(!option.missingEvidence)h.state.permission=false;
  await assert.rejects(h.reserve(),/UNAVAILABLE/);
  assert.equal(h.state.calls.length,0);assert.equal(h.f.keys().filter(x=>x.startsWith("supplementalPrivateMediaV1/")).length,0);
  assert.deepEqual(h.f.get(h.paths.account).reserved,{storageBytes:0,uncachedBytes:0});
 }
});
test("actual native GCS asset is not silently repurposed as supplemental storage intent",async()=>{
 const h=await harness({kind:"private-media"});
 h.f.seed("mediaAssets/"+h.canonicalAssetId,{ownerUid:"unit-member",mediaPurpose:"chat",objectPath:"quarantine/unit-member/native"});
 await assert.rejects(h.reserve(),/UNAVAILABLE/);
 assert.equal(h.state.calls.length,0);
 assert.deepEqual(h.f.get(h.paths.account).reserved,{storageBytes:0,uncachedBytes:0});
});
test("temporary direct chat clamps staging and actual successful-send to earlier first server message clock",async()=>{
 const h=await harness({kind:"private-media",temporary:true});
 await h.upload();await h.release();
 const staged=h.f.get(h.ticketPath());assert.equal(staged.deleteBy,clock+3600000);
 await assert.rejects(h.api.read({}, {...h.req,operationId:"unit-before-send"}),/UNAVAILABLE/);
 h.sent();
 await assert.rejects(h.api.read({}, {...h.req,operationId:"unit-before-reconcile"}),/UNAVAILABLE/);
 const linked=await h.api.confirmCanonicalSent(h.req.objectId);
 assert.equal(linked.deleteBy,clock+3600000);
 assert.deepEqual((await h.api.read({}, {...h.req,operationId:"unit-after-send"})).body,body);
});
test("normal direct message uses canonical server send and never extends past exact policy",async()=>{
 const h=await harness({kind:"private-media"});await h.upload();await h.release();h.sent();
 const linked=await h.api.confirmCanonicalSent(h.req.objectId);assert.equal(linked.sentAt,clock);assert.equal(linked.deleteBy,clock+4*3600000);
 const asset=h.f.get("mediaAssets/"+h.canonicalAssetId);
 h.f.seed("mediaAssets/"+h.canonicalAssetId,{...asset,mediaSentAt:ts(clock+1000)});
 await assert.rejects(h.api.read({}, {...h.req,operationId:"unit-bad-clock"}),/UNAVAILABLE/);
});
test("cleanup lease, current no-hold authority and durable one-shot quota are mandatory",async()=>{
 const h=await harness();await h.upload();await h.release();await h.api.requestDelete({}, {...h.req,operationId:"unit-delete"});
 const lease=h.lease();await assert.rejects(h.api.destroy({...lease,leaseId:"foreign"}),/UNAVAILABLE/);
 h.state.cleanupAllowed=false;await assert.rejects(h.api.destroy(lease),/UNAVAILABLE/);
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
 assert.equal(h.f.get(h.ticketPath()).state,"cleanup-pending");
});
test("absence proof failure never marks deleted and automatic replay cannot consume again",async()=>{
 const h=await harness();await h.upload();await h.release();await h.api.requestDelete({}, {...h.req,operationId:"unit-delete"});
 const lease=h.lease();
 const api=h.createSupabasePrivateMediaService({...h.deps,verifyAbsent:async t=>({...t,authorizedListing:true,objectAbsent:true,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true})});
 await assert.rejects(api.destroy(lease),/UNAVAILABLE/);
 assert.equal(h.f.get(h.ticketPath()).state,"deleting");assert.equal(h.f.get(h.ticketPath()).deletionReceipt,undefined);
 await assert.rejects(api.destroy(lease),/UNAVAILABLE/);
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
});

// End-to-end source composition of actual worker + service + ledger + REST adapter.
// Synthetic store/authority/credential/transport remain explicitly non-production.
test("retention worker executes the composed private storage, consumes quota once, confirms absence and never repeats",async()=>{
 const {makePrivateRetentionWorker}=await import("../storage/private-retention-worker.mjs");
 const h=await harness();await h.upload();await h.release();
 await h.api.requestDelete({}, {...h.req,operationId:"unit-worker-delete"});
 h.state.now=clock+21000;
 const attention=[];const worker=makePrivateRetentionWorker({firestore:h.f.db,storage:h.api,
  issueCleanupProof:async p=>({...p,leaseExpiresAt:p.expiresAt,systemAuthenticated:true}),now:()=>h.state.now,workerId:"unit-worker",onAttention:async x=>attention.push(x)});
 assert.deepEqual(await worker.processObject(h.req.objectId),{status:"deleted-confirmed"});
 const tomb=h.f.get(h.ticketPath());assert.equal(tomb.state,"deleted");
 assert.equal(tomb.deletionReceipt.objectAbsent,true);assert.equal(tomb.cleanupReceipt.cleanupReserveConsumed,true);
 assert.equal(h.state.object,null);assert.deepEqual(h.f.get(h.paths.account).pendingCleanup,{storageBytes:0,uncachedBytes:0});
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 assert.deepEqual(await worker.processObject(h.req.objectId),{status:"deleted-confirmed"});
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);assert.deepEqual(attention,[]);
});

test("canonical supplemental successful send atomically writes earliest ticket and canonical message in one transaction",async()=>{
 const h=await harness({kind:"private-media",temporary:true});await h.upload();await h.release();
 const before=h.f.get(h.ticketPath());
 const plan={mediaId:h.canonicalAssetId,objectId:before.objectId,ownerUid:before.uid,scope:before.linkedScope,target:before.target,messageId:before.messageId,
  sentAtMs:clock,deleteByMs:clock+4*3600000,retentionMode:"temporary",firstMessageAtMs:clock-3*3600000};
 await h.f.db.runTransaction(async tx=>{
  const assetRef=h.f.db.doc("mediaAssets/"+h.canonicalAssetId),chatRef=h.f.db.doc("directChats/"+before.target),messageRef=chatRef.collection("messages").doc(before.messageId);
  const old=(await tx.get(assetRef)).data();
  const deadline=await h.api.bindCanonicalSendInTransaction(tx,{uid:before.uid},plan);
  assert.equal(deadline,clock+3600000);
  tx.update(assetRef,{linkedMessageId:before.messageId,linkedConversationId:before.target,linkedScope:"direct",mediaSentAt:ts(clock),retentionExpiresAt:ts(deadline),status:"security_approved",deliveryState:"ready"});
  tx.create(messageRef,{mediaId:h.canonicalAssetId,senderUid:before.uid,attachmentStatus:"ready",createdAt:ts(clock)});
 });
 const after=h.f.get(h.ticketPath());assert.equal(after.sentAt,clock);assert.equal(after.deleteBy,clock+3600000);
 assert.deepEqual((await h.api.read({}, {...h.req,operationId:"unit-atomic-read"})).body,body);
});
test("failed Canonical send or rollback cannot leave a linked supplemental ticket or start its clock",async()=>{
 const h=await harness({kind:"private-media"});await h.upload();await h.release();
 const t=h.f.get(h.ticketPath()),plan={mediaId:h.canonicalAssetId,objectId:t.objectId,ownerUid:t.uid,scope:t.linkedScope,target:t.target,messageId:t.messageId,
  sentAtMs:clock,deleteByMs:clock+4*3600000,retentionMode:"normal"};
 await assert.rejects(h.f.db.runTransaction(async tx=>{await h.api.bindCanonicalSendInTransaction(tx,{uid:t.uid},plan);throw Error("canonical-write-aborted")}),/canonical-write-aborted/);
 assert.equal(h.f.get(h.ticketPath()).sentAt,undefined);
 await assert.rejects(h.f.db.runTransaction(tx=>h.api.bindCanonicalSendInTransaction(tx,{uid:t.uid},{...plan,messageId:"f".repeat(64)})),/UNAVAILABLE/);
 assert.equal(h.f.get(h.ticketPath()).sentAt,undefined);
});

test("actual canonical adapter prepares server intent and member quota, composes real storage modules, and releases only after quarantine",async()=>{
 const {createCanonicalSupabaseServerAdapter,readCanonicalSupplementalIntentInTransaction}=await import("../storage/supabase-canonical-adapter.mjs");
 const {reserveMediaQuota,releaseMediaQuota}=require("../lib/media-quota");
 const h=await harness({kind:"private-media",noCanonicalAsset:true});
 const authority=h.deps.authority;
 authority.intentInTransaction=(tx,a,p)=>readCanonicalSupplementalIntentInTransaction(h.f.db,tx,a,p,()=>h.state.now);
 authority.prepareCanonicalIntentInTransaction=async(tx,caller,intent)=>({...intent,provider:"supabase",project:"mawda-app-2026",projectNumber:"697303475139",
  uid:caller.uid,deviceId:"unit-device",revision:"unit-admission",policyRef:"unit-retention",evidenceRef:"unit-intent-authority",checkedAt:h.state.now,
  currentMemberVerified:true,deviceBound:true,nonceVerified:true,consented:true,permitted:true,serverIntentVerified:true,currentPolicyVerified:true,
  supabaseRouteAllowed:true,revoked:false,policyDeleteBy:clock+86400000,stagingDeleteBy:clock+7200000});
 let saveAllowance=0;
 authority.inspectCanonicalInTransaction=async(tx,caller,b,t)=>({...t,currentPermissionVerified:true,deviceBound:true,consented:true,revoked:false,evidenceRef:"unit-inspect-authority",checkedAt:h.state.now,
  mediaSaverEntitlementVerified:b.mediaSaver===true&&saveAllowance-->0});
 const adapter=createCanonicalSupabaseServerAdapter({firestore:h.f.db,service:h.api,authority,verifyRuntimeBinding:async()=>null,
  reserveMemberMediaQuota:(q,b)=>reserveMediaQuota(q,b,clock),releaseMemberMediaQuota:releaseMediaQuota,timestampFromMillis:ts,now:()=>h.state.now});
 const caller={uid:"unit-member"},intent={scope:"direct",target:"unit-target",messageId:"c".repeat(64),purpose:"chat",contentType:"image/png",bytes:body.length,operationId:"unit-canonical-op"};
 const created=await adapter.createIntent(caller,intent);
 assert.equal(h.f.get("mediaUploadQuotas/unit-member").activeUploads,1);
 const a=h.f.get("mediaAssets/"+created.mediaId);assert.equal(a.storageBackend,"supplemental-supabase");
 assert.equal(a.supplementalObjectId,created.objectId);assert.equal(a.objectPath,undefined);
 const binding={mediaId:created.mediaId,objectId:created.objectId,ownerUid:"unit-member",scope:"direct",target:intent.target,messageId:intent.messageId};
 await assert.rejects(adapter.finalizeBytes(caller,binding,"foreign",body),/UNAVAILABLE/);
 const finalized=await adapter.finalizeBytes(caller,binding,intent.operationId,body);
 assert.equal(finalized.status,"pending_security_scan");assert.equal(h.f.get("mediaUploadQuotas/unit-member").activeUploads,0);
 assert.equal(h.f.get("mediaUploadQuotas/unit-member").dailyUploads,1);
 await assert.rejects(adapter.inspectSendable(caller,binding),/UNAVAILABLE/);
 await h.api.release({provider:"supabase",objectId:created.objectId,sha256:sha,generation,clean:true,contentScanned:true,malwareScanned:true,policyPass:true,scannerAuthenticated:true,scannerEvidenceRef:"unit-scan",policyRef:"unit-retention",safeBytesVerified:true,safeBytesSha256:sha,safeContentType:"image/png"});
 const safe=await adapter.inspectSendable(caller,binding);assert.equal(safe.sha256,sha);
 await h.f.db.runTransaction(async tx=>{
  const ref=h.f.db.doc("mediaAssets/"+created.mediaId),chat=h.f.db.doc("directChats/"+intent.target),message=chat.collection("messages").doc(intent.messageId);
  await tx.get(ref);
  const deadline=await adapter.bindSuccessfulSendInTransaction(tx,caller,{...binding,sentAtMs:clock,deleteByMs:clock+4*3600000,retentionMode:"normal"});
  tx.set(chat,{retentionMode:"normal",lastMessageId:intent.messageId});
  tx.create(message,{mediaId:created.mediaId,senderUid:caller.uid,attachmentStatus:"ready",createdAt:ts(clock)});
  tx.update(ref,{linkedMessageId:intent.messageId,linkedConversationId:intent.target,linkedScope:"direct",mediaSentAt:ts(clock),retentionExpiresAt:ts(deadline),deliveryState:"ready"});
 });
 const received=await adapter.readAttachment(caller,binding,"unit-canonical-read",clock+4*3600000,false);
 assert.deepEqual(received.body,body);assert.equal(received.sha256,sha);
 const callsBefore=h.state.calls.length;
 await assert.rejects(adapter.readAttachment(caller,binding,"unit-save-denied",clock+4*3600000,true),/UNAVAILABLE/);
 assert.equal(h.state.calls.length,callsBefore);
 saveAllowance=1; // Permission revoked after the provider read: never expose bytes.
 await assert.rejects(adapter.readAttachment(caller,binding,"unit-save-revoked",clock+4*3600000,true),/UNAVAILABLE/);
 saveAllowance=2;
 const saved=await adapter.readAttachment(caller,binding,"unit-save-valid",clock+4*3600000,true);
 assert.deepEqual(saved.body,body);
});

async function queueBridgeHarness(mutateBeforeClaim=false){
 const h=await harness({kind:"private-media",temporary:true});
 const {makePrivateRetentionWorker,supplementalQueueGeneration}=await import("../storage/private-retention-worker.mjs");
 const {makeSupplementalQueueBridge}=await import("../storage/supplemental-queue-bridge.mjs");
 await h.upload();await h.release();h.sent();
 const chatPath="directChats/"+h.req.target;
 h.f.seed(chatPath,{...h.f.get(chatPath),temporaryRetentionStartedAt:ts(clock-4*3600000+30000),temporaryRetentionExpiresAt:ts(clock+30000)});
 await h.api.confirmCanonicalSent(h.req.objectId);
 const t=h.f.get(h.ticketPath());
 assert.equal(t.deleteBy,clock+30000);
 h.state.now=clock+31000;
 const task={exact:{ref:t.objectId,kind:"direct-media",generation:supplementalQueueGeneration(t),
    cleanupOperationId:createHash("sha256").update("xmood-private-retention-v1\0supabase\0"+t.objectId).digest("hex"),
    mediaSentAtMs:t.sentAt},due:t.deleteBy,expires:t.deleteBy+300000};
 const storage=mutateBeforeClaim?{destroy:async p=>{
  h.f.seed(h.ticketPath(),{...h.f.get(h.ticketPath()),generation:'"replacement"'});
  return h.api.destroy(p);}}:h.api;
 const worker=makePrivateRetentionWorker({firestore:h.f.db,storage,issueCleanupProof:async p=>({...p,leaseExpiresAt:p.expiresAt,systemAuthenticated:true}),
  now:()=>h.state.now,workerId:"queue-worker",onAttention:async()=>{}});
 return {h,worker,task,q:makeSupplementalQueueBridge({worker,now:()=>h.state.now})};
}
test("actual composed queue bridge consumes original cleanup reservation and persists bounded absence once",async()=>{
 const {h,q,worker,task}=await queueBridgeHarness();
 await q.executeExact(task);
 assert.equal((await q.readPersistedPartialEvidence(task)).objectAbsent,true);
 assert.equal(await q.readIndependentEvidence(task),null);
 assert.equal((await worker.processObject(h.req.objectId)).status,"deleted-confirmed");
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);
 assert.equal(h.f.get(h.ticketPath()).cleanupReceipt.cleanupReserveConsumed,true);
});
test("actual shared cleanup claim rejects generation changed AFTER worker attempt fence; no provider effect",async()=>{
 const {h,q,worker,task}=await queueBridgeHarness(true);
 await assert.rejects(q.executeExact(task),/UNCONFIRMED/);
 assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
 assert.equal(h.f.get(h.ticketPath()).cleanupReceipt,undefined);
 assert.ok(h.f.get(h.ticketPath()).cleanupLease.attemptStartedAt);
 assert.equal((await worker.processObject(h.req.objectId)).reason,"reconciliation-required");
});

test("expired supplemental media with closed canonical records requires matching atomic closure and audit, never absence alone",async()=>{
 for(const mode of ["absent","tampered","recreated","valid"]){
  const h=await harness({kind:"private-media",temporary:true});await h.upload();await h.release();h.sent();
  const chatPath="directChats/"+h.req.target,first=clock-4*3600000+30000;
  h.f.seed(chatPath,{...h.f.get(chatPath),temporaryRetentionStartedAt:ts(first),temporaryRetentionExpiresAt:ts(first+4*3600000)});
  await h.api.confirmCanonicalSent(h.req.objectId);
  const t=h.f.get(h.ticketPath()),assetPath="mediaAssets/"+h.canonicalAssetId,messagePath=chatPath+"/messages/"+t.messageId;
  h.state.now=t.deleteBy+1000;
  // Seed the exact atomic-closure schema produced by the separately tested sweep.
  const auditId=t.target+"_"+first,fields=[auditId,t.target,t.messageId,t.canonicalAssetId,t.objectId,t.generation,t.sha256,t.sentAt,first,t.deleteBy,h.state.now];
  const closureId=createHash("sha256").update(JSON.stringify(["xmood-supplemental-temporary-closure-v1",...fields])).digest("hex");
  const c={schema:1,scope:"temporary-chat-canonical-metadata-closure",closureId,auditId,chatId:t.target,messageId:t.messageId,mediaId:t.canonicalAssetId,objectId:t.objectId,generation:t.generation,sha256:t.sha256,sentAtMs:t.sentAt,firstMessageAtMs:first,deleteByMs:t.deleteBy,closedAtMs:h.state.now};
  h.f.seed(messagePath,undefined);h.f.seed(chatPath,undefined);
  h.f.seed(assetPath,{...h.f.get(assetPath),status:"manual_deletion_pending",deletionReason:"temporary_chat_full_expiry",retentionExpiresAt:ts(t.deleteBy),...(mode!=="absent"?{supplementalRetentionClosure:c}:{})});
  h.f.seed(h.ticketPath(),{...t,state:"cleanup-pending",...(mode!=="absent"?{canonicalRetentionClosure:c}:{})});
  if(mode!=="absent")h.f.seed("chatRetentionDeletionAudit/"+auditId,{auditId,chatId:t.target,retentionMode:"temporary",firstMessageAt:ts(first),deletedAt:ts(h.state.now),queuedMediaCount:1,supplementalClosureRefs:[mode==="tampered"?"bad":closureId],outcome:"conversation_data_deleted_media_queued"});
  if(mode==="recreated")h.f.seed(chatPath,{retentionMode:"temporary",temporaryRetentionStartedAt:ts(first)});
  const lease=h.lease();
  if(mode!=="valid"){
   await assert.rejects(h.api.destroy(lease),/UNAVAILABLE/);assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,0);
  }else{
   await h.api.destroy(lease);assert.equal(h.state.calls.filter(x=>x.method==="DELETE").length,1);assert.equal(h.f.get(assetPath).status,"self_destructed");
  }
 }
});
