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
 "image-original":{verified:true,transform:"",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "image-thumbnail":{verified:true,transform:"tr:w-320,q-75,f-webp/",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "image-display":{verified:true,transform:"tr:w-1280,q-80,f-webp/",type:"image",evidenceRef:"unit-variant",policyRef:"unit-policy"},
 "video-original":{verified:true,transform:"",type:"video",evidenceRef:"unit-variant",policyRef:"unit-policy"}
};
async function harness(options={}){
 const {createImageKitDeliverySigner,createImageKitHmacSigner}=await import("../storage/imagekit-delivery-signer.mjs");
 const state={now:clock,resourceCalls:0,assetCalls:0,admissionCalls:0,reserveCalls:0,keyCalls:0,confirmCalls:0};
 const r={provider:"imagekit",account,plan:"Forever Free",region:"Frankfurt",endpoint,
  endpointBinding:{account,endpoint,resourceId:endpointResourceId,verified:true,providerDefault:true,originVerified:true,damOnly:true,evidenceRef:"unit-endpoint"},
  ...Object.fromEntries(["registered","resourceVerified","restrictUnsignedImages","restrictUnsignedVideos","noPublicLinks",
   "serverOnlyDelivery","boundedFetchVerified","noDirectClientSignedLink","durableAdmissionVerified","quotaReadbackVerified","hardNoChargeVerified",
   "cachePolicyVerified","purgeVerified","derivativesDeletionVerified","retentionEnforcementVerified","basicTransformationsNoChargeVerified",
   "noOtherOriginOrUploadScope","videoOriginalDeletionVerified"].map(k=>[k,true])),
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
 return {r,a,state,issue,signExact,req:{assetId,variant:"image-thumbnail",operationId:"unit-op"},createImageKitDeliverySigner,createImageKitHmacSigner};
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
