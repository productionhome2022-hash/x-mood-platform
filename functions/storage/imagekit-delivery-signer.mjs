import { createHmac, createHash, KeyObject } from 'node:crypto';

// APPROVED-008 private server signer, no default endpoint, key or network.
// Exact observed default endpoint and resource ID are pinned from the
// authenticated dashboard; each use also requires independent readback.
const ACCOUNT='xmoodplatform';
const ENDPOINT='https://ik.imagekit.io/xmoodplatform',ENDPOINT_RESOURCE_ID='lksjdf7sd';
const MAX_STORAGE=3_000_000_000,MAX_BANDWIDTH=20_000_000_000,MAX_TTL_SECONDS=60;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const HASH=/^[a-f0-9]{64}$/;
const SIG=/^[a-f0-9]{40}$/;
const fail=()=>{throw new Error('IMAGEKIT_DELIVERY_UNAVAILABLE');};
const id=x=>typeof x==='string'&&ID.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const n=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b,fields)=>fields.every(k=>a?.[k]===b?.[k]);
const hash=x=>createHash('sha256').update(x).digest('hex');
const exactKeys=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const PURPOSES=new Set(['public-brand-asset','public-catalog-asset','public-ad-creative','public-marketing-asset']);
const VARIANTS=Object.freeze({
  'image-original':Object.freeze({type:'image',transform:'tr:orig-true/',maxBytes:6_000_000}),
  'image-thumbnail':Object.freeze({type:'image',transform:'tr:w-320,q-75,f-webp/',maxBytes:1_000_000}),
  'image-display':Object.freeze({type:'image',transform:'tr:w-1280,q-80,f-webp/',maxBytes:3_000_000}),
  'video-original':Object.freeze({type:'video',transform:'tr:orig-true/',maxBytes:15_000_000}),
});
const assetKinds=Object.freeze({'jpg':'image/jpeg','jpeg':'image/jpeg','png':'image/png','webp':'image/webp','mp4':'video/mp4'});
function verifiedEndpoint(r) {
  // Default provider endpoint only; reject arbitrary external origin,
  // query, URL decoding, redirect or custom domain. The endpoint segment
  // is NOT guessed from ACCOUNT; it must match exact registered readback.
  if(r.endpoint!==ENDPOINT||
    !r.endpointBinding||r.endpointBinding.account!==ACCOUNT||
    r.endpointBinding.endpoint!==r.endpoint||r.endpointBinding.resourceId!==ENDPOINT_RESOURCE_ID||r.endpointBinding.verified!==true||
    r.endpointBinding.providerDefault!==true||r.endpointBinding.originVerified!==true||
    r.endpointBinding.damOnly!==true||!id(r.endpointBinding.evidenceRef))fail();
  return r.endpoint;
}
function verifyResource(r,now) {
  if(!r||r.provider!=='imagekit'||r.account!==ACCOUNT||r.plan!=='Forever Free'||r.region!=='Frankfurt'||
    !['registered','resourceVerified','restrictUnsignedImages','restrictUnsignedVideos',
      'noPublicLinks','serverOnlyDelivery','boundedFetchVerified','noDirectClientSignedLink',
      'durableAdmissionVerified','quotaReadbackVerified','hardNoChargeVerified',
      'cachePolicyVerified','purgeVerified','derivativesDeletionVerified','retentionEnforcementVerified',
      'basicTransformationsNoChargeVerified','noOtherOriginOrUploadScope','namedTransformationBypassDenied'].every(k=>r[k]===true)||
    r.cardRequired!==false||r.paidAddons!==false||r.debtAllowed!==false||r.autoUpgrade!==false||
    !id(r.approvalRef)||!id(r.verificationRef)||!int(r.checkedAt)||r.checkedAt>now||!int(r.expiresAt)||
    r.expiresAt<=now||r.expiresAt-r.checkedAt>15*60_000||!int(r.maxTtlSeconds)||r.maxTtlSeconds>MAX_TTL_SECONDS||
    !int(r.storageCap)||r.storageCap>MAX_STORAGE||!int(r.bandwidthCap)||r.bandwidthCap>MAX_BANDWIDTH)fail();
  const endpoint=verifiedEndpoint(r),u=r.usage,f=r.financialProof;
  if(!f||f.provider!=='imagekit'||f.account!==ACCOUNT||f.plan!=='Forever Free'||
    f.verifiedProviderAccountReadback!==true||f.noBilledOverage!==true||f.noDebt!==true||
    f.providerFreeHardStopVerified!==true||f.internalHardStopVerified!==true||
    !id(f.evidenceRef)||!id(f.internalHardStopRef)||!int(f.checkedAt)||
    f.checkedAt>now||now-f.checkedAt>15*60_000)fail();
  if(!u||u.account!==ACCOUNT||u.provider!=='imagekit'||u.accountWide!==true||
    !id(u.cycleRef)||!int(u.cycleStart)||!int(u.cycleEnd)||u.cycleStart>now||u.cycleEnd<=now||
    u.cycleEnd-u.cycleStart>32*24*60*60_000||!id(u.evidenceRef)||!int(u.checkedAt)||
    u.checkedAt<u.cycleStart||u.checkedAt>now||now-u.checkedAt>15*60_000||
    u.conservativeUpperBoundsVerified!==true||!n(u.storageBytes)||!n(u.bandwidthBytes)||
    u.storageBytes>=r.storageCap||u.bandwidthBytes>=r.bandwidthCap)fail();
  if(!r.variants||typeof r.variants!=='object')fail();
  return Object.freeze({...r,endpoint,usage:Object.freeze({...u}),financialProof:Object.freeze({...f}),
    endpointBinding:Object.freeze({...r.endpointBinding}),variants:Object.freeze({...r.variants})});
}
function verifyAsset(a,r,req,now) {
  const v=VARIANTS[req.variant],binding=r.variants[req.variant];
  if(!v||!binding||binding.verified!==true||binding.transform!==v.transform||
    binding.type!==v.type||!id(binding.evidenceRef)||!id(binding.policyRef))fail();
  if(!a||a.assetId!==req.assetId||a.provider!=='imagekit'||a.account!==ACCOUNT||
    a.endpoint!==r.endpoint||a.endpointEvidenceRef!==r.endpointBinding.evidenceRef||
    !PURPOSES.has(a.purpose)||!id(a.providerAssetId)||!id(a.generation)||!HASH.test(a.sha256)||
    !['currentRecordVerified','providerAssetVerified','immutableObject','contentRightsVerified',
      'ownerAuthorized','consentVerified','publicDistributionAllowed','scannerClean','nonPersonalContentVerified',
      'noDerivedPrivateContent','retentionVerified','providerBilledUpperBoundVerified'].every(k=>a[k]===true)||
    a.containsPersonalData!==false||a.privateChat!==false||a.messageMedia!==false||
    a.shortRetention!==false||a.profileMedia!==false||a.roomMedia!==false||a.storyMedia!==false||
    a.retentionClass!=='public-durable'||!id(a.recordRevision)||!id(a.evidenceRef)||
    !int(a.checkedAt)||a.checkedAt>now||now-a.checkedAt>30_000||
    !int(a.rightsExpiresAt)||a.rightsExpiresAt<=now||!int(a.policyDeleteBy)||a.policyDeleteBy-now<=24*60*60_000||
    !int(a.bytes)||a.bytes>(v.type==='image'?6_000_000:15_000_000)||!a.maxBilledBytesByVariant||
    !int(a.maxBilledBytesByVariant[req.variant])||!int(a.maxOutputBytesByVariant?.[req.variant])||
    a.maxOutputBytesByVariant[req.variant]>v.maxBytes||
    a.maxBilledBytesByVariant[req.variant]<a.maxOutputBytesByVariant[req.variant])fail();
  // Only immutable opaque DAM-generated UUID names. No names/user IDs,
  // arbitrary URLs, source imports, percent/query/fragment or custom path.
  const path=a.path;
  if(typeof path!=='string'||!/^xmood\/public\/v1\/[a-f0-9-]+\.(?:jpg|jpeg|png|webp|mp4)$/.test(path))fail();
  const filename=path.slice('xmood/public/v1/'.length),dot=filename.lastIndexOf('.');
  if(!UUID.test(filename.slice(0,dot))||a.mime!==assetKinds[filename.slice(dot+1)]||
    !a.mime.startsWith(v.type+'/'))fail();
  // Videos are original delivery only. Provider video transforms may retain
  // intermediate copies; no transcoding/AI/extension or arbitrary transforms.
  if(v.type==='video'&&(v.transform!=='tr:orig-true/'||r.videoOriginalDeletionVerified!==true||
    r.videoOriginalNoProcessingVerified!==true))fail();
  if(req.variant.endsWith('-original')&&(binding.originalBytesVerified!==true||
    a.bytes>a.maxOutputBytesByVariant[req.variant]))fail();
  // Cleanup must already be reserved for this exact asset/generation and the
  // signed-query cache variants; not an assumption that URL expiry purges CDN.
  const cleanup=a.cleanupAllocation;
  if(!cleanup||cleanup.provider!=='imagekit'||cleanup.account!==ACCOUNT||cleanup.providerAssetId!==a.providerAssetId||
    cleanup.generation!==a.generation||cleanup.deleteBy!==a.policyDeleteBy||!id(cleanup.reservationRef)||
    cleanup.atomic!==true||cleanup.durable!==true||cleanup.freeCapacityVerified!==true||
    cleanup.signedQueryCacheCoverageVerified!==true||cleanup.versionsDerivativesAndCacheCovered!==true||
    !int(cleanup.purgeRequestsReserved)||!int(cleanup.purgeRequestsAccountLimit)||
    cleanup.purgeRequestsAccountLimit>500||cleanup.purgeRequestsReserved>cleanup.purgeRequestsAccountLimit)fail();
  return Object.freeze({...a,path,maxBilledBytes:a.maxBilledBytesByVariant[req.variant],
    maxOutputBytes:a.maxOutputBytesByVariant[req.variant],variant:binding});
}
function verifiedAdmission(admission,req,a,r,now){
  if(!admission||!same(admission,req,['assetId','variant','operationId'])||
    admission.provider!=='imagekit'||admission.account!==ACCOUNT||
    admission.project!=='mawda-app-2026'||admission.projectNumber!=='697303475139'||
    admission.assetRevision!==a.recordRevision||admission.generation!==a.generation||
    admission.resourceVerificationRef!==r.verificationRef||
    !['trustedWorkloadVerified','firebaseAuthorityVerified','firestoreRecordVerified','currentPermissionVerified','publicPurposeVerified'].every(k=>admission[k]===true)||
    !id(admission.decisionRef)||!id(admission.revision)||!int(admission.checkedAt)||
    admission.checkedAt>now||now-admission.checkedAt>30_000||!int(admission.expiresAt)||
    admission.expiresAt<=now||admission.expiresAt-admission.checkedAt>30_000)fail();
  return Object.freeze({...admission});
}
function verifyReceipt(receipt,req,a,r,admission,now) {
  if(!receipt||!same(receipt,req,['assetId','variant','operationId'])||
    receipt.provider!=='imagekit'||receipt.account!==ACCOUNT||receipt.cycleRef!==r.usage.cycleRef||
    receipt.usageEvidenceRef!==r.usage.evidenceRef||receipt.generation!==a.generation||
    receipt.assetRevision!==a.recordRevision||receipt.decisionRef!==admission.decisionRef||
    receipt.resourceVerificationRef!==r.verificationRef||receipt.atomic!==true||receipt.durable!==true||
    receipt.replay!==false||receipt.singleServerFetchReserved!==true||!id(receipt.reservationRef)||
    !id(receipt.ledgerRevision)||!int(receipt.checkedAt)||receipt.checkedAt>now||now-receipt.checkedAt>30_000||
    receipt.reservedBandwidthBytes!==a.maxBilledBytes||!n(receipt.priorReservedBandwidthBytes)||
    !n(receipt.totalReservedBandwidthBytes)||receipt.totalReservedBandwidthBytes!==receipt.priorReservedBandwidthBytes+a.maxBilledBytes||
    !n(r.usage.bandwidthBytes+receipt.totalReservedBandwidthBytes)||
    r.usage.bandwidthBytes+receipt.totalReservedBandwidthBytes>=r.bandwidthCap)fail();
  return Object.freeze({...receipt});
}
// ImageKit documents HMAC-SHA1 of endpoint-relative ASCII path followed
// immediately by decimal UTC expiry; lowercase hexadecimal ik-s. This is
// the provider's legacy protocol, not a general-purpose application hash.
export function createImageKitHmacSigner({resolveKey,now=Date.now}) {
  if(typeof resolveKey!=='function'||typeof now!=='function')fail();
  return async function signExact(input) {
    if(!input||input.account!==ACCOUNT||input.endpoint!==ENDPOINT||input.endpointResourceId!==ENDPOINT_RESOURCE_ID||
      !id(input.endpointEvidenceRef)||!id(input.reservationRef)||!id(input.resourceVerificationRef)||
      typeof input.relativePath!=='string'||!HASH.test(input.fingerprint)||!int(input.expirySeconds))fail();
    const variant=Object.values(VARIANTS).find(v=>{
      if(!input.relativePath.startsWith(v.transform))return false;
      const path=input.relativePath.slice(v.transform.length);
      const m=/^xmood\/public\/v1\/([a-f0-9-]+)\.(jpg|jpeg|png|webp|mp4)$/.exec(path);
      return !!m&&UUID.test(m[1])&&assetKinds[m[2]].startsWith(v.type+'/');
    });
    if(!variant||hash(JSON.stringify([ACCOUNT,input.endpoint,ENDPOINT_RESOURCE_ID,input.endpointEvidenceRef,input.relativePath,
      input.expirySeconds,input.reservationRef]))!==input.fingerprint)fail();
    const start=now(),seconds=Math.floor(start/1000);
    if(!int(start)||input.expirySeconds<=seconds||input.expirySeconds-seconds>MAX_TTL_SECONDS)fail();
    // Independently bound key resolver is a trusted signing workload, not
    // a general provider admin SDK. Raw bytes/private key never returned.
    const result=await resolveKey(Object.freeze({...input}));
    const checked=now(),p=result?.proof;
    if(!(result?.key instanceof KeyObject)||result.key.type!=='secret'||result.key.symmetricKeySize<16||
      !p||p.provider!=='imagekit'||p.account!==ACCOUNT||p.endpoint!==input.endpoint||
      p.endpointEvidenceRef!==input.endpointEvidenceRef||p.endpointResourceId!==ENDPOINT_RESOURCE_ID||p.resourceVerificationRef!==input.resourceVerificationRef||
      p.reservationRef!==input.reservationRef||p.fingerprint!==input.fingerprint||
      p.keyScope!=='isolated-imagekit-delivery-hmac-only'||
      p.serverOnly!==true||p.noClientKey!==true||p.keyVerified!==true||p.noOtherProviderApiUse!==true||
      !id(p.keyRef)||!id(p.evidenceRef)||!int(p.checkedAt)||p.checkedAt>checked||
      checked-p.checkedAt>30_000||!int(p.expiresAt)||p.expiresAt<=checked||
      checked>=input.expirySeconds*1000||p.expiresAt<input.expirySeconds*1000)fail();
    return createHmac('sha1',result.key).update(input.relativePath+String(input.expirySeconds),'utf8').digest('hex');
  };
}
export function createImageKitDeliverySigner({resourceReadback,assetReadback,admit,reserveDelivery,confirmAdmission,signExact,now=Date.now}) {
  if(![resourceReadback,assetReadback,admit,reserveDelivery,confirmAdmission,signExact,now].every(x=>typeof x==='function'))fail();
  return async function issue(ctx,input) {
    try{
      if(!ctx||!exactKeys(input,['assetId','variant','operationId'])||
        !UUID.test(input.assetId)||!id(input.operationId)||!Object.hasOwn(VARIANTS,input.variant))fail();
      const req=Object.freeze({...input}),start=now();
      if(!int(start))fail();
      const r=verifyResource(await resourceReadback(),now());
      const a=verifyAsset(await assetReadback(req.assetId),r,req,now());
      const admission=verifiedAdmission(await admit(ctx,Object.freeze({
        ...req,provider:'imagekit',account:ACCOUNT,generation:a.generation,assetRevision:a.recordRevision,
        resourceVerificationRef:r.verificationRef,purpose:a.purpose
      })),req,a,r,now());
      const receipt=verifyReceipt(await reserveDelivery(Object.freeze({
        ...req,provider:'imagekit',account:ACCOUNT,generation:a.generation,assetRevision:a.recordRevision,
        resourceVerificationRef:r.verificationRef,cycleRef:r.usage.cycleRef,usageEvidenceRef:r.usage.evidenceRef,
        decisionRef:admission.decisionRef,reservedBandwidthBytes:a.maxBilledBytes
      })),req,a,r,admission,now());
      const checked=now();
      // Async reads/reservations may cross provider cycle or evidence expiry.
      const expirySeconds=Math.floor(Math.min(checked+r.maxTtlSeconds*1000,r.expiresAt,r.usage.cycleEnd,
        r.usage.checkedAt+15*60_000,r.financialProof.checkedAt+15*60_000,
        a.checkedAt+30_000,receipt.checkedAt+30_000,a.rightsExpiresAt,a.policyDeleteBy,admission.expiresAt)/1000);
      if(expirySeconds<=Math.floor(checked/1000))fail();
      const relativePath=VARIANTS[req.variant].transform+a.path;
      const fingerprint=hash(JSON.stringify([ACCOUNT,r.endpoint,ENDPOINT_RESOURCE_ID,r.endpointBinding.evidenceRef,relativePath,expirySeconds,receipt.reservationRef]));
      const signature=await signExact(Object.freeze({account:ACCOUNT,endpoint:r.endpoint,
        endpointEvidenceRef:r.endpointBinding.evidenceRef,endpointResourceId:ENDPOINT_RESOURCE_ID,resourceVerificationRef:r.verificationRef,
        relativePath,expirySeconds,reservationRef:receipt.reservationRef,fingerprint}));
      if(typeof signature!=='string'||!SIG.test(signature)||now()>=expirySeconds*1000)fail();
      // A revoked admission must not release even a previously prepared URL.
      if(await confirmAdmission(ctx,Object.freeze({...req,decisionRef:admission.decisionRef,
        reservationRef:receipt.reservationRef,generation:a.generation,assetRevision:a.recordRevision}))!==true||
        now()>=expirySeconds*1000)fail();
      return Object.freeze({
        // PRIVATE SERVER CAPABILITY. Never send this URL to a client, log or
        // persist it. The bounded gateway consumes the held single-fetch grant.
        serverUrl:r.endpoint+'/'+relativePath+'?ik-t='+expirySeconds+'&ik-s='+signature,
        expiresAt:expirySeconds*1000,maxOutputBytes:a.maxOutputBytes,
        reservationRef:receipt.reservationRef,deliveryMode:'private-server-only',
        assetId:req.assetId,variant:req.variant,operationId:req.operationId,providerAssetId:a.providerAssetId,
        purpose:a.purpose,generation:a.generation,assetRevision:a.recordRevision,sha256:a.sha256,mime:a.mime,bytes:a.bytes,
        decisionRef:admission.decisionRef,resourceVerificationRef:r.verificationRef,cycleRef:r.usage.cycleRef,
        usageEvidenceRef:r.usage.evidenceRef,reservedBandwidthBytes:receipt.reservedBandwidthBytes
      });
    }catch{fail();}
  };
}

// Actual server byte gateway for approved durable, nonpersonal original
// images only. No video, transform, private/short-lived asset, range request,
// client URL, automatic retry or fallback. Fetch dependency is explicit.
const exactDeliveryFields=['assetId','variant','operationId','providerAssetId','purpose','generation','assetRevision',
  'sha256','mime','bytes','decisionRef','resourceVerificationRef','cycleRef','usageEvidenceRef','reservedBandwidthBytes','reservationRef'];
export function createImageKitServerOriginalDelivery({issue,claimDelivery,confirmDelivery,recordObservation,fetchImpl,now=Date.now}){
 if(![issue,claimDelivery,confirmDelivery,recordObservation,fetchImpl,now].every(x=>typeof x==='function'))fail();
 return async function deliver(ctx,input,expected){
  let body,response,claim,attempted=false;
  try{
   if(!ctx||!exactKeys(input,['assetId','variant','operationId'])||input.variant!=='image-original'||
     !expected||expected.assetId!==input.assetId||expected.purpose!=='public-ad-creative'||
     !id(expected.providerAssetId)||!id(expected.generation)||!HASH.test(expected.sha256)||
     !['image/jpeg','image/png','image/webp'].includes(expected.mime)||!int(expected.bytes)||expected.bytes>6_000_000||
     !int(expected.validUntil)||expected.validUntil<=now())fail();
   const cap=Object.freeze({...await issue(ctx,Object.freeze({...input}))});
   const start=now(),deadline=Math.min(expected.validUntil,cap.expiresAt);
   if(!int(start)||!int(deadline)||deadline<=start||cap.deliveryMode!=='private-server-only'||
     !same(cap,input,['assetId','variant','operationId'])||
     !same(cap,expected,['assetId','providerAssetId','purpose','generation','sha256','mime','bytes'])||
     !int(cap.maxOutputBytes)||cap.bytes>cap.maxOutputBytes||cap.maxOutputBytes>6_000_000||
     !int(cap.reservedBandwidthBytes)||cap.reservedBandwidthBytes<cap.maxOutputBytes||
     !exactDeliveryFields.filter(k=>!['sha256','bytes','reservedBandwidthBytes','mime','purpose'].includes(k)).every(k=>id(cap[k]))||
     !UUID.test(cap.assetId)||!int(cap.expiresAt)||cap.expiresAt%1000!==0||cap.expiresAt-start>MAX_TTL_SECONDS*1000||
     typeof cap.serverUrl!=='string')fail();
   const m=/^https:\/\/ik\.imagekit\.io\/xmoodplatform\/tr:orig-true\/xmood\/public\/v1\/([a-f0-9-]+)\.(jpg|jpeg|png|webp)\?ik-t=([0-9]+)&ik-s=([a-f0-9]{40})$/.exec(cap.serverUrl);
   if(!m||!UUID.test(m[1])||assetKinds[m[2]]!==cap.mime||String(cap.expiresAt/1000)!==m[3])fail();
   // No URL or provider secret is sent to ledger. Atomic claim must consume
   // exact reserved single-fetch grant before network, never refund on doubt.
   const descriptor=Object.freeze({...Object.fromEntries(exactDeliveryFields.map(k=>[k,cap[k]])),deadline});
   claim=Object.freeze({...await claimDelivery(ctx,descriptor)});
   const checked=now();
   if(!same(claim,descriptor,[...exactDeliveryFields,'deadline'])||claim.atomic!==true||claim.durable!==true||
     claim.attemptFenceCommitted!==true||claim.replay!==false||!id(claim.attemptRef)||!int(claim.checkedAt)||
     claim.checkedAt>checked||checked-claim.checkedAt>5000||checked>=deadline)fail();
   attempted=true;
   // One bounded GET, pinned exact provider origin, no redirects, no
   // forwarding client headers/cookies or credentials. Signed URL never
   // becomes a user response, a ledger value or a diagnostic.
   const signal=AbortSignal.timeout(Math.min(5000,deadline-checked));
   response=await fetchImpl(cap.serverUrl,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',
     referrerPolicy:'no-referrer',signal,headers:{'accept':cap.mime,'accept-encoding':'identity','cache-control':'no-store'}});
   if(signal.aborted||now()>=deadline||!(response instanceof Response)||response.url!==cap.serverUrl||
     response.redirected||response.status!==200||response.headers.get('is-intermediate-response')!==null||
     response.headers.get('content-type')!==cap.mime||response.headers.get('content-length')!==String(cap.bytes)||
     (response.headers.get('content-encoding')!==null&&response.headers.get('content-encoding')!=='identity')||
     response.headers.has('content-range')||!response.body)fail();
   // Verify byte-for-byte clean canonical derivative before any delivery.
   const reader=response.body.getReader(),chunks=[];let total=0;
   try{while(true){const x=await reader.read();if(signal.aborted||now()>=deadline)fail();if(x.done)break;
    if(!(x.value instanceof Uint8Array))fail();
    total+=x.value.length;if(total>cap.bytes||total>cap.maxOutputBytes)fail();chunks.push(Buffer.from(x.value));}}
   finally{try{await reader.cancel();}catch{}}
   body=Buffer.concat(chunks,total);
   if(body.length!==cap.bytes||hash(body)!==cap.sha256||now()>=deadline)fail();
   // The current canonical campaign/session/resource/asset and permission
   // are rechecked AFTER fetch, before release. Sender may have withdrawn
   // rights during a slow provider call. No reward/watch attestation implied.
   if(await confirmDelivery(ctx,Object.freeze({...descriptor,attemptRef:claim.attemptRef,bodySha256:cap.sha256}))!==true||now()>=deadline)fail();
   if(await recordObservation(Object.freeze({...descriptor,attemptRef:claim.attemptRef,status:'verified-bytes'}))!==true||now()>=deadline)fail();
   // Record callback is async; recheck current admission once more just before
   // bytes leave private server memory. No caching by application/client.
   if(await confirmDelivery(ctx,Object.freeze({...descriptor,attemptRef:claim.attemptRef,bodySha256:cap.sha256}))!==true||now()>=deadline)fail();
   return Object.freeze({body,contentType:cap.mime,cacheControl:'private, no-store, max-age=0',expiresAt:deadline,
     mediaDeliveryVerified:true,watchEvidence:false,rewardAuthorized:false});
  }catch{
   if(body)body.fill(0);
   try{await response?.body?.cancel();}catch{}
   if(attempted&&claim){
    // No implicit refund or replay. Record only opaque reservation/attempt
    // and generic uncertainty; the independently budgeted reconciler owns
    // exact provider quota accounting.
    try{await recordObservation(Object.freeze({reservationRef:claim.reservationRef,attemptRef:claim.attemptRef,status:'unconfirmed'}));}catch{}
   }
   fail();
  }
 };
}
