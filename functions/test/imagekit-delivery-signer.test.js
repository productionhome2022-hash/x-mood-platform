"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createSecretKey,createHmac,createHash,randomUUID}=require("node:crypto");
// Exact observed provider endpoint/ID; synthetic local key and evidence
// ONLY. No actual provider call, secret or user data.
const account="xmoodplatform",endpoint="https://ik.imagekit.io/xmoodplatform",endpointResourceId="lksjdf7sd";
const localKey=Buffer.from("synthetic-local-imagekit-signing-key-only");
const clock=Date.now(),assetId=randomUUID(),fileId=randomUUID();
const path="xmood/public/v1/"+fileId+".jpg";
const variantMap={
 "image-original":{verified:true,originalBytesVerified:true,transform:"tr:orig-true/",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "image-thumbnail":{verified:true,transform:"tr:w-320,q-75,f-webp/",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "image-display":{verified:true,transform:"tr:w-1280,q-80,f-webp/",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "video-original":{verified:true,originalBytesVerified:true,transform:"tr:orig-true/",type:"video",evidenceRef:"unit-variant",policyRef:"unit-policy"}
};
async function harness(options={}){
 const {createImageKitDeliverySigner,createImageKitHmacSigner}=await import("../storage/imagekit-delivery-signer.mjs");
 const state={now:clock,resourceCalls:0,assetCalls:0,admissionCalls:0,reserveCalls:0,keyCalls:0,confirmCalls:0};
 const r={provider:"imagekit",account,plan:"Forever Free",region:"Frankfurt",endpoint,
  endpointBinding:{account,endpoint,resourceId:endpointResourceId,verified:true,providerDefault:true,originVerified:true,damOnly:true,evidenceRef:"unit-endpoint"},
  ...Object.fromEntries(["registered","resourceVerified","restrictUnsignedImages","restrictUnsignedVideos","noPublicLinks",
   "serverOnlyDelivery","boundedFetchVerified","noDirectClientSignedLink","durableAdmissionVerified","quotaReadbackVerified","hardNoChargeVerified",
   "cachePolicyVerified","purgeVerified","derivativesDeletionVerified","retentionEnforcementVerified","basicTransformationsNoChargeVerified",
   "noOtherOriginOrUploadScope","videoOriginalDeletionVerified","namedTransformationBypassDenied","videoOriginalNoProcessingVerified"].map(k=>[k,true])),
  cardRequired:false,paidAddons:false,debtAllowed:false,autoUpgrade:false,
  approvalRef:"unit-approved",verificationRef:"unit-resource",checkedAt:clock-1000,expiresAt:clock+600000,maxTtlSeconds:60,
  storageCap:3_000_000_000,bandwidthCap:20_000_000_000,
  financialProof:{provider:"imagekit",account,plan:"Forever Free",verifiedProviderAccountReadback:true,noBilledOverage:true,noDebt:true,
   providerFreeHardStopVerified:true,internalHardStopVerified:true,evidenceRef:"unit-financial",internalHardStopRef:"unit-hard-stop",checkedAt:clock},
  usage:{provider:"imagekit",account,accountWide:true,cycleRef:"unit-cycle",cycleStart:clock-10000,cycleEnd:clock+86400000,
   evidenceRef:"unit-usage",checkedAt:clock,conservativeUpperBoundsVerified:true,storageBytes:0,bandwidthBytes:0},
  variants:structuredClone(variantMap)
 };
 const a={assetId,provider:"imagekit",account,endpoint,endpointEvidenceRef:r.endpointBinding.evidenceRef,purpose:"public-brand-asset",
  providerAssetId:"unit-provider-asset",generation:"unit-generation",sha256:"a".repeat(64),path,mime:"image/jpeg",bytes:1000,
  ...Object.fromEntries(["currentRecordVerified","providerAssetVerified","immutableObject","contentRightsVerified","ownerAuthorized","consentVerified",
   "publicDistributionAllowed","scannerClean","nonPersonalContentVerified","noDerivedPrivateContent","retentionVerified",
   "providerBilledUpperBoundVerified"].map(k=>[k,true])),
  containsPersonalData:false,privateChat:false,messageMedia:false,shortRetention:false,profileMedia:false,roomMedia:false,storyMedia:false,
  retentionClass:"public-durable",recordRevision:"unit-revision",evidenceRef:"unit-asset-evidence",checkedAt:clock,
  rightsExpiresAt:clock+7*86400000,policyDeleteBy:clock+10*86400000,
  maxBilledBytesByVariant:{"image-original":2000,"image-thumbnail":2000,"image-display":3000,"video-original":5000},
  maxOutputBytesByVariant:{"image-original":1000,"image-thumbnail":1000,"image-display":1500,"video-original":3000}
 };
 a.cleanupAllocation={provider:"imagekit",account,providerAssetId:a.providerAssetId,generation:a.generation,deleteBy:a.policyDeleteBy,reservationRef:"unit-cleanup",atomic:true,durable:true,freeCapacityVerified:true,signedQueryCacheCoverageVerified:true,versionsDerivativesAndCacheCovered:true,purgeRequestsReserved:2,purgeRequestsAccountLimit:500};
 const keyProof=input=>({key:createSecretKey(localKey),proof:{provider:"imagekit",account,endpoint:input.endpoint,
  endpointEvidenceRef:input.endpointEvidenceRef,endpointResourceId:input.endpointResourceId,resourceVerificationRef:input.resourceVerificationRef,
  reservationRef:input.reservationRef,fingerprint:input.fingerprint,keyScope:"isolated-imagekit-delivery-hmac-only",
  serverOnly:true,noClientKey:true,keyVerified:true,noOtherProviderApiUse:true,keyRef:"unit-key",evidenceRef:"unit-key-evidence",
  checkedAt:state.now,expiresAt:state.now+60000}});
 const signExact=createImageKitHmacSigner({now:()=>state.now,resolveKey:async input=>{state.keyCalls++;state.signInput=input;const k=keyProof(input);options.keyMut?.(k);return k;}});
 const deps={
  now:()=>state.now,
  resourceReadback:async()=>{state.resourceCalls++;return r;},
  assetReadback:async()=>{state.assetCalls++;return a;},
  admit:async(ctx,req)=>{state.admissionCalls++;const p={...req,project:"mawda-app-2026",projectNumber:"697303475139",
   trustedWorkloadVerified:true,firebaseAuthorityVerified:true,firestoreRecordVerified:true,currentPermissionVerified:true,publicPurposeVerified:true,
   decisionRef:"unit-decision",revision:"unit-admission",checkedAt:state.now,expiresAt:state.now+30000};options.admitMut?.(p);return p;},
  reserveDelivery:async req=>{state.reserveCalls++;const p={...req,atomic:true,durable:true,replay:false,singleServerFetchReserved:true,
   reservationRef:"unit-reservation",ledgerRevision:"unit-ledger",checkedAt:state.now,priorReservedBandwidthBytes:10,
   totalReservedBandwidthBytes:10+req.reservedBandwidthBytes};options.receiptMut?.(p);return p;},
  confirmAdmission:async()=>{state.confirmCalls++;if(options.expireAfterSigning)state.now+=31000;return options.confirm!==false;},
  signExact,
 };
 const issue=createImageKitDeliverySigner(deps);
 return {r,a,state,deps,issue,signExact,req:{assetId,variant:"image-thumbnail",operationId:"unit-op"},createImageKitDeliverySigner,createImageKitHmacSigner};
}
test("exact ImageKit HMAC path plus UTC expiry, immutable allowlisted transformation, server-only capability",async()=>{
 const h=await harness(),out=await h.issue({},h.req);
 const relative="tr:w-320,q-75,f-webp/"+path,expiry=Math.floor((clock+30000)/1000);
 // Expected independently constructed according to ImageKit documented
 // pseudo-code: endpoint-relative path concatenated with expiry, HMAC SHA1.
 const signature=createHmac("sha1",localKey).update(relative+String(expiry)).digest("hex");
 assert.equal(out.serverUrl,endpoint+"/"+relative+"?ik-t="+expiry+"&ik-s="+signature);
 assert.equal(out.expiresAt,expiry*1000);assert.equal(out.deliveryMode,"private-server-only");
 assert.equal(out.maxOutputBytes,1000);assert.equal(out.reservationRef,"unit-reservation");
 assert.equal(h.state.keyCalls,1);assert.equal(h.state.confirmCalls,1);
 assert.equal(Object.keys(out).some(k=>/key|secret/i.test(k)),false);
});
test("no endpoint guessed from account, exact independently bound provider endpoint is mandatory",async()=>{
 for(const mut of [r=>delete r.endpoint,r=>delete r.endpointBinding,r=>r.endpointBinding.verified=false,
  r=>r.endpointBinding.account="foreign",r=>r.endpointBinding.resourceId="foreign",r=>r.endpointBinding.endpoint="https://ik.imagekit.io/foreign",
  r=>r.endpoint="https://foreign.example/path",r=>r.endpoint+="?x=1",r=>r.endpointBinding.damOnly=false,
  r=>r.endpointBinding.originVerified=false]){
  const h=await harness();mut(h.r);
  await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);
  assert.equal(h.state.keyCalls,0);assert.equal(h.state.reserveCalls,0);
 }
});
test("private chat, four-hour, personal, profile, room, story, unverified rights or wrong asset cannot be signed",async()=>{
 for(const mut of [a=>a.purpose="private-media",a=>a.purpose="room-media",a=>a.privateChat=true,a=>a.messageMedia=true,
  a=>a.shortRetention=true,a=>a.policyDeleteBy=clock+4*3600000,a=>a.containsPersonalData=true,a=>a.profileMedia=true,
  a=>a.roomMedia=true,a=>a.storyMedia=true,a=>a.consentVerified=false,a=>a.contentRightsVerified=false,
  a=>a.scannerClean=false,a=>a.assetId=randomUUID(),a=>a.endpoint="https://ik.imagekit.io/foreign",
  a=>a.path="xmood/public/v1/some-person-name.jpg",a=>a.path="../"+fileId+".jpg",a=>a.mime="text/html"]){
  const h=await harness();mut(h.a);
  await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);assert.equal(h.state.keyCalls,0);
 }
});
test("no arbitrary request URL, transforms, duration, key, path or AI variant",async()=>{
 for(const mut of [r=>r.url="https://foreign",r=>r.path=path,r=>r.ttl=3600,r=>r.variant="tr:ai-remove-bg",
  r=>r.transform="tr:w-9999",r=>r.privateKey="synthetic",r=>r.assetId="foreign"]){
  const h=await harness(),req={...h.req};mut(req);
  await assert.rejects(h.issue({},req),/UNAVAILABLE/);assert.equal(h.state.resourceCalls,0);
 }
 const h=await harness();h.r.variants["image-thumbnail"].transform="tr:ai-remove-bg/";
 await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);
});
test("registered account and unsigned restrictions alone cannot unlock financial, purge or runtime gates",async()=>{
 for(const mut of [r=>r.restrictUnsignedImages=false,r=>r.restrictUnsignedVideos=false,r=>r.purgeVerified=false,
  r=>r.cachePolicyVerified=false,r=>r.derivativesDeletionVerified=false,r=>r.durableAdmissionVerified=false,
  r=>r.boundedFetchVerified=false,r=>r.noDirectClientSignedLink=false,r=>r.financialProof.noBilledOverage=false,
  r=>r.financialProof.providerFreeHardStopVerified=false,r=>r.financialProof.internalHardStopVerified=false,
  r=>r.usage.accountWide=false,r=>r.usage.checkedAt=clock-900001,r=>r.usage.storageBytes=r.storageCap,
  r=>r.cardRequired=true,r=>r.maxTtlSeconds=61]){
  const h=await harness();mut(h.r);await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);
  assert.equal(h.state.reserveCalls,0);assert.equal(h.state.keyCalls,0);
 }
});
test("foreign, stale, replayed or dishonest admission and durable bandwidth receipts deny before key resolution",async()=>{
 for(const options of [
  {admitMut:p=>p.firebaseAuthorityVerified=false},{admitMut:p=>p.currentPermissionVerified=false},
  {admitMut:p=>p.assetId=randomUUID()},{admitMut:p=>p.generation="foreign"},
  {admitMut:p=>p.expiresAt=clock},{receiptMut:p=>p.replay=true},
  {receiptMut:p=>p.durable=false},{receiptMut:p=>p.singleServerFetchReserved=false},
  {receiptMut:p=>p.reservedBandwidthBytes--},{receiptMut:p=>p.totalReservedBandwidthBytes++},
  {receiptMut:p=>p.usageEvidenceRef="foreign"}
 ]){
  const h=await harness(options);await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);assert.equal(h.state.keyCalls,0);
 }
 const h=await harness();h.r.usage.bandwidthBytes=h.r.bandwidthCap-1000;
 await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);assert.equal(h.state.keyCalls,0);
});
test("key resolver proof is exact, private and independently verified; broad credentials and stale keys fail closed",async()=>{
 for(const mut of [k=>k.key=localKey,k=>k.proof.serverOnly=false,k=>k.proof.keyScope="admin",
  k=>k.proof.noOtherProviderApiUse=false,k=>k.proof.keyVerified=false,k=>k.proof.fingerprint="foreign",
  k=>k.proof.reservationRef="foreign",k=>k.proof.endpoint="https://ik.imagekit.io/foreign",
  k=>k.proof.expiresAt=clock+1]){
  const h=await harness({keyMut:mut});await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);
  assert.equal(h.state.keyCalls,1);assert.equal(h.state.confirmCalls,0);
 }
});
test("HMAC seam rejects arbitrary relative path and mismatched canonical fingerprint before resolving key",async()=>{
 const h=await harness();await h.issue({},h.req);
 const input=h.state.signInput;
 for(const p of ["tr:ai-bg/remove.jpg","../secret.jpg","xmood/public/v1/"+fileId+".jpg?x=1","xmood/private/v1/"+fileId+".jpg"]){
  const changed={...input,relativePath:p};
  changed.fingerprint=createHash("sha256").update(JSON.stringify([account,endpoint,endpointResourceId,input.endpointEvidenceRef,p,input.expirySeconds,input.reservationRef])).digest("hex");
  await assert.rejects(h.signExact(changed),/UNAVAILABLE/);
 }
 assert.equal(h.state.keyCalls,1);
});
test("revoked or expired admission after signing yields no URL",async()=>{
 for(const options of [{confirm:false},{expireAfterSigning:true}]){
  const h=await harness(options);await assert.rejects(h.issue({},h.req),/UNAVAILABLE/);
  assert.equal(h.state.keyCalls,1);assert.equal(h.state.confirmCalls,1);
 }
});
test("public original video requires independently verified deletion; video transforms remain unavailable",async()=>{
 const h=await harness();h.a.path=path.replace(/\.jpg$/,".mp4");h.a.mime="video/mp4";h.a.bytes=3000;
 const req={...h.req,variant:"video-original"};
 const result=await h.issue({},req);assert.ok(result.serverUrl.includes("/"+h.a.path+"?"));
 const x=await harness();x.a.path=h.a.path;x.a.mime="video/mp4";x.r.videoOriginalDeletionVerified=false;
 await assert.rejects(x.issue({},req),/UNAVAILABLE/);
 await assert.rejects(h.issue({}, {...req,variant:"video-transcode"}),/UNAVAILABLE/);
});

test("original requires explicit unchanged bytes, no named bypass, exact cleanup and cycle-bound expiry",async()=>{
 for(const mut of [h=>h.r.variants['image-original'].transform='',h=>h.r.variants['image-original'].originalBytesVerified=false,
 h=>h.r.namedTransformationBypassDenied=false,h=>h.a.cleanupAllocation.generation='foreign',h=>h.a.cleanupAllocation.signedQueryCacheCoverageVerified=false,
 h=>h.a.cleanupAllocation.purgeRequestsAccountLimit=501,h=>delete h.a.cleanupAllocation]){
  const h=await harness();mut(h);await assert.rejects(h.issue({}, {...h.req,variant:'image-original'}),/UNAVAILABLE/);
  assert.equal(h.state.keyCalls,0);
 }
 const h=await harness();h.r.usage.cycleEnd=clock+5000;
 const result=await h.issue({}, {...h.req,variant:'image-original'});
 assert.ok(result.serverUrl.includes('/tr:orig-true/'));assert.ok(result.expiresAt<=h.r.usage.cycleEnd);
});
async function deliveryHarness(options={}){
 const h=await harness();const {createImageKitServerOriginalDelivery}=await import('../storage/imagekit-delivery-signer.mjs');
 const {createImageKitDeliveryLedger}=await import('../storage/imagekit-delivery-ledger.mjs');
 const bytes=Buffer.from('synthetic scanned immutable bytes');
 h.a.purpose='public-ad-creative';h.a.path=path.replace(/\.jpg$/,'.webp');h.a.mime='image/webp';h.a.bytes=bytes.length;
 h.a.sha256=createHash('sha256').update(bytes).digest('hex');
 const expected={assetId,providerAssetId:h.a.providerAssetId,purpose:h.a.purpose,generation:h.a.generation,sha256:h.a.sha256,mime:h.a.mime,bytes:h.a.bytes,validUntil:clock+25000};
 const ledgerPath='imageKitDeliveryQuotaLedgers/'+account;
 const docs=new Map([[ledgerPath,{schema:1,initialized:true,provider:'imagekit',account,plan:'Forever Free',noBilledOverage:true,
  noCardNoDebtVerified:true,noUpgradeVerified:true,actualAccountReadbackVerified:true,conservativeUpperBoundsVerified:true,
  cycleRef:h.r.usage.cycleRef,usageEvidenceRef:h.r.usage.evidenceRef,resourceVerificationRef:h.r.verificationRef,revision:'unit-ledger',evidenceRef:'unit-ledger-proof',
  cycleStart:h.r.usage.cycleStart,cycleEnd:h.r.usage.cycleEnd,checkedAt:clock,bandwidthCap:h.r.bandwidthCap,bandwidthUpperBound:0,heldBandwidthBytes:0}]]);
 let tail=Promise.resolve();const store={runTransaction(work){const run=tail.then(async()=>{const staged=new Map(docs);const result=await work({get:async k=>staged.get(k),create:(k,v)=>{assert.ok(!staged.has(k));staged.set(k,v)},set:(k,v)=>staged.set(k,v)});docs.clear();for(const [k,v] of staged)docs.set(k,v);return result});tail=run.catch(()=>{});return run}};
 const ledger=createImageKitDeliveryLedger({store,now:()=>h.state.now,readCurrentAuthority:async(tx,req)=>({...req,currentPermissionVerified:true,canonicalAssetVerified:true,exactCleanupCapacityHeld:true,expiresAt:clock+30000})});
 const issue=h.createImageKitDeliverySigner({...h.deps,reserveDelivery:ledger.reserveDelivery});let calls=0;
 const deliver=createImageKitServerOriginalDelivery({issue,claimDelivery:ledger.claimDelivery,recordObservation:ledger.recordObservation,
  confirmDelivery:async()=>options.revoke!==true,now:()=>h.state.now,fetchImpl:async(url,init)=>{
   calls++;assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.ok(url.includes('/tr:orig-true/'));
   const content=options.corrupt?Buffer.alloc(bytes.length):bytes;
   const response=new Response(content,{status:200,headers:{'content-type':h.a.mime,'content-length':String(bytes.length),...(options.intermediate?{'is-intermediate-response':'true'}:{})}});
   Object.defineProperty(response,'url',{value:options.redirect?'https://other.invalid':url});return response;
  }});
 return {h,bytes,expected,docs,ledgerPath,deliver,calls:()=>calls,req:{assetId,variant:'image-original',operationId:'unit-gateway-op'}};
}
test('canonical original gateway reserves, atomically fences, verifies actual bytes, and never grants reward or URL',async()=>{
 const d=await deliveryHarness();const out=await d.deliver({},d.req,d.expected);
 assert.deepEqual(out.body,d.bytes);assert.equal(out.watchEvidence,false);assert.equal(out.rewardAuthorized,false);assert.equal(out.serverUrl,undefined);
 assert.equal(d.calls(),1);assert.equal(d.docs.get(d.ledgerPath).heldBandwidthBytes,2000);
 await assert.rejects(d.deliver({},d.req,d.expected),/UNAVAILABLE/);assert.equal(d.calls(),1);
});
test('corrupt, intermediate, foreign or revoked provider bytes fail closed and hold uncertain quota',async()=>{
 for(const options of [{corrupt:true},{intermediate:true},{redirect:true},{revoke:true}]){
  const d=await deliveryHarness(options);await assert.rejects(d.deliver({},d.req,d.expected),/UNAVAILABLE/);
  assert.equal(d.calls(),1);assert.equal(d.docs.get(d.ledgerPath).heldBandwidthBytes,2000);
  await assert.rejects(d.deliver({},d.req,d.expected),/UNAVAILABLE/);assert.equal(d.calls(),1);
 }
});

test('canonical internal active Ads session consumes only its exact scanned creative, never on withdrawal or foreign member',async()=>{
 const {createIsolatedFeaturedAdImageKitDelivery}=require('../lib/featured-ad-imagekit-delivery');
 const {createFeaturedAdRewardSnapshot,featuredAdRewardSnapshotHash,defaultFeaturedAdRewardPolicy}=require('../lib/featured-ad-rewards');
 for(const mode of ['ok','withdraw-during-delivery','foreign-member','wrong-generation','snapshot-tampered','mapping-not-public']){
  const d=await deliveryHarness(),uid='unit-member',owner='unit-owner',campaignId='campaign_123',sessionId=randomUUID(),mediaId=randomUUID();
  const startsAtMs=clock-1000,expiresAtMs=clock+60000,serverNonce='a'.repeat(43),creativeGeneration='1234';
  const snapshot=createFeaturedAdRewardSnapshot({schema:1,policyVersion:0,campaignId,campaignVersion:1,uid,sessionId,serverNonce,creativeType:'image',mediaId,
    creativeGeneration,creativeSha256:d.expected.sha256,budgetCoins:0,startsAtMs,expiresAtMs,policy:{...defaultFeaturedAdRewardPolicy(),enabled:false,rewardCoinsPerView:0}});
  const campaign={status:'published',ownerApproved:true,paymentConfirmed:true,creativeApproved:true,creativeType:'image',version:1,mediaId,createdBy:owner,startsAtMs,endsAtMs:expiresAtMs};
  const asset={ownerUid:owner,uploaderRole:'platform_owner',mediaPurpose:'advertisement',status:'security_approved',mediaCategory:'image',detectedContentType:'image/webp',
    safePreviewPath:'processed/'+owner+'/'+mediaId+'/preview.webp',safePreviewGeneration:creativeGeneration,safePreviewSha256:d.expected.sha256};
  const binding={...d.expected,mediaId,provider:'imagekit',account,sourcePath:asset.safePreviewPath,sourceGeneration:creativeGeneration,revision:'unit-revision',checkedAtMs:clock,expiresAtMs:clock+25000,
    ...Object.fromEntries(['exactScannedSourceVerified','immutableCopyVerified','providerReadbackVerified','nonPersonalPublicRightsVerified','ownerAuthorized','retentionAndCleanupReserved','freeOnlyVerified'].map(k=>[k,true]))};
  const session={uid,campaignId,campaignVersion:1,creativeType:'image',serverNonce,startedAtMs:startsAtMs,expiresAtMs,status:'active',rewardPolicySnapshot:snapshot,rewardPolicySnapshotHash:featuredAdRewardSnapshotHash(snapshot)};
  const principal={uid,appId:'1:697303475139:web:8869603bda6f1a3c3ed376',firebaseAuthVerified:true,appCheckVerified:true,emailVerified:true,currentAccountVerified:true,canonicalMemberVerified:true,expiresAtMs:expiresAtMs};
  const docs=new Map([['featuredAdViewingSessions/'+sessionId,session],['featuredAdCampaigns/'+campaignId,campaign],['activeFeaturedAdViewingSessions/'+uid,{sessionId,campaignId,expiresAtMs}],
   ['users/'+uid,{profileCompleted:true,accountStatus:'active'}],['mediaAssets/'+mediaId,asset],['imageKitAdCreativeBindings/'+mediaId,binding]]);
  if(mode==='foreign-member')principal.uid='other-member';if(mode==='wrong-generation')binding.sourceGeneration='1235';
  if(mode==='snapshot-tampered')session.rewardPolicySnapshotHash='b'.repeat(64);if(mode==='mapping-not-public')binding.nonPersonalPublicRightsVerified=false;
  const read=createIsolatedFeaturedAdImageKitDelivery({mode:'isolated_test',now:()=>clock,store:{runTransaction:async work=>work({get:async k=>docs.get(k)||null})},
   verifyPrincipal:async()=>principal,deliverOriginal:async(ctx,req,expected)=>{
    const result=await d.deliver(ctx,req,expected);if(mode==='withdraw-during-delivery')campaign.ownerWithdrawn=true;return result;
   }});
  const req={campaignId,sessionId,operationId:'unit-gateway-op'};
  if(mode==='ok'){const out=await read({},req);assert.deepEqual(out.body,d.bytes);assert.equal(out.rewardAuthorized,false);assert.equal(out.serverUrl,undefined);}
  else await assert.rejects(read({},req),/UNAVAILABLE/);
  assert.equal(d.calls(),['ok','withdraw-during-delivery'].includes(mode)?1:0);
 }
});
