import {createHash,randomUUID} from 'node:crypto';
import {SUPPLEMENTAL_MEDIA_COLLECTION} from './supabase-private-service.mjs';

const PROVIDER='supabase',PROTOCOL='supplemental-server-v1',BACKEND='supplemental-supabase';
const FAIL='CANONICAL_SUPPLEMENTAL_MEDIA_UNAVAILABLE';
const fail=()=>{throw new Error(FAIL);};
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const GEN=/^"[A-Za-z0-9_-]{1,128}"$/;
const id=x=>typeof x==='string'&&ID.test(x);
const uuid=x=>typeof x==='string'&&UUID.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const same=(a,b,fields)=>fields.every(k=>a?.[k]===b?.[k]);
const data=s=>s.exists===true?s.data():null;
const kinds=Object.freeze({'image/jpeg':'image','image/png':'image','image/webp':'image','audio/webm':'audio','audio/ogg':'audio','video/mp4':'video','video/webm':'video'});
const kindFor=(scope,mime)=>kinds[mime]==='audio'?'recorded-voice':kinds[mime]==='video'?'recorded-video':
  kinds[mime]==='image'?(scope==='direct'?'private-media':'room-media'):fail();
const intentPath=(uid,op)=>'canonicalSupplementalIntentsV1/'+createHash('sha256').update(JSON.stringify([uid,op])).digest('hex');
function checkPlan(plan,caller,intent,now) {
 if(!plan||plan.provider!==PROVIDER||plan.project!=='mawda-app-2026'||plan.projectNumber!=='697303475139'||
   plan.uid!==caller.uid||!same(plan,intent,['scope','target','messageId','purpose','operationId','bytes','contentType','mediaId','kind'])||
   !id(plan.deviceId)||!id(plan.revision)||!id(plan.policyRef)||!id(plan.evidenceRef)||
   !['currentMemberVerified','deviceBound','nonceVerified','consented','permitted','serverIntentVerified','currentPolicyVerified','supabaseRouteAllowed'].every(k=>plan[k]===true)||
   plan.revoked!==false||!int(plan.checkedAt)||plan.checkedAt>now||now-plan.checkedAt>30_000||
   !int(plan.policyDeleteBy)||!int(plan.stagingDeleteBy)||plan.stagingDeleteBy<=now||
   plan.stagingDeleteBy>Math.min(plan.policyDeleteBy,now+4*60*60_000))fail();
}
// Concrete server-only resolver for the private service's intent transaction.
// It reads an immutable canonical intent produced inside actual Firestore
// from the accepted authority, not a client-provided timestamp or token.
export async function readCanonicalSupplementalIntentInTransaction(db,tx,a,proposed,now=Date.now) {
 if(proposed.provider!==PROVIDER||!id(proposed.uid)||!id(proposed.operationId))fail();
 const p=data(await tx.get(db.doc(intentPath(proposed.uid,proposed.operationId)))),at=now();
 if(!p||p.state!=='prepared'||p.provider!==PROVIDER||
   !same(p,proposed,['uid','deviceId','revision','target','kind','operationId','bytes'])||
   p.contentType!==proposed.mime||a.revision!==p.revision||!uuid(p.mediaId)||
   !int(p.checkedAt)||p.checkedAt>at||at-p.checkedAt>30_000||p.stagingDeleteBy<=at||
   p.serverIntentVerified!==true||p.currentPolicyVerified!==true||p.supabaseRouteAllowed!==true)fail();
 return {...proposed,project:'mawda-app-2026',projectNumber:'697303475139',serverIntentVerified:true,
   currentPolicyVerified:true,supabaseRouteAllowed:true,policyRef:p.policyRef,evidenceRef:p.evidenceRef,checkedAt:at,
   canonicalAssetId:p.mediaId,messageId:p.messageId,linkedScope:p.scope,
   stagingDeleteBy:p.stagingDeleteBy,policyDeleteBy:p.policyDeleteBy};
}
export function createCanonicalSupabaseServerAdapter({
 firestore,service,authority,verifyRuntimeBinding,reserveMemberMediaQuota,releaseMemberMediaQuota,
 timestampFromMillis,now=Date.now
}) {
 if(!firestore||typeof firestore.doc!=='function'||typeof firestore.runTransaction!=='function'||
   !service||!['reserve','upload','read','bindCanonicalSendInTransaction','tombstoneCanonicalInTransaction'].every(k=>typeof service[k]==='function')||
   !authority||!['prepareCanonicalIntentInTransaction','inspectCanonicalInTransaction'].every(k=>typeof authority[k]==='function')||
   ![verifyRuntimeBinding,reserveMemberMediaQuota,releaseMemberMediaQuota,timestampFromMillis,now].every(x=>typeof x==='function'))fail();
 const transact=fn=>firestore.runTransaction(fn);
 function assetRef(mediaId){if(!uuid(mediaId))fail();return firestore.doc('mediaAssets/'+mediaId);}
 async function createIntent(caller,intent){
  const mediaId=randomUUID(),ref=assetRef(mediaId),kind=kindFor(intent.scope,intent.contentType);
  if(!id(caller?.uid)||!id(intent.operationId)||!id(intent.target)||!SHA.test(intent.messageId)||
    !['direct','room'].includes(intent.scope)||intent.purpose!==(intent.scope==='direct'?'chat':'room')||
    !int(intent.bytes)||intent.bytes>6_000_000)fail();
  const intentRef=firestore.doc(intentPath(caller.uid,intent.operationId));
  const quotaRef=firestore.doc('mediaUploadQuotas/'+caller.uid);
  await transact(async tx=>{
   const at=now(),[assetSnap,intentSnap,quotaSnap]=await Promise.all([tx.get(ref),tx.get(intentRef),tx.get(quotaRef)]);
   if(data(assetSnap)||data(intentSnap))fail();
   const p=await authority.prepareCanonicalIntentInTransaction(tx,caller,Object.freeze({...intent,mediaId,kind}));
   checkPlan(p,caller,{...intent,mediaId,kind},at);
   const quota=reserveMemberMediaQuota(data(quotaSnap)??undefined,intent.bytes);
   tx.set(quotaRef,{...quota,updatedAt:timestampFromMillis(at)});
   tx.create(intentRef,{...intent,provider:PROVIDER,mediaId,kind,uid:caller.uid,deviceId:p.deviceId,revision:p.revision,
     state:'prepared',policyRef:p.policyRef,evidenceRef:p.evidenceRef,checkedAt:p.checkedAt,
     serverIntentVerified:true,currentPolicyVerified:true,supabaseRouteAllowed:true,
     stagingDeleteBy:p.stagingDeleteBy,policyDeleteBy:p.policyDeleteBy});
   tx.create(ref,{mediaId,ownerUid:caller.uid,uploaderType:'member',uploaderRole:'member',
     mediaPurpose:intent.purpose,storageBackend:BACKEND,supplementalKind:kind,supplementalScope:intent.scope,
     supplementalTarget:intent.target,supplementalMessageId:intent.messageId,supplementalOperationId:intent.operationId,
     declaredContentType:intent.contentType,declaredSizeBytes:intent.bytes,mediaCategory:kinds[intent.contentType],
     status:'upload_authorized',retentionPolicyStatus:'four_hour_self_destruct',
     retentionExpiresAt:null,supplementalIntentExpiresAtMs:p.stagingDeleteBy,
     createdAt:timestampFromMillis(at),updatedAt:timestampFromMillis(at)});
  });
  let reserved;
  try {
   reserved=await service.reserve(caller,{provider:PROVIDER,kind,target:intent.target,
     operationId:intent.operationId,bytes:intent.bytes,mime:intent.contentType});
  }catch{
   // If reserve committed a linked object, never refund or delete its intent.
   // Only a proven unlinked/no-provider reservation can release the logical
   // per-member hold; replay tombstone stays. No provider operation here.
   await transact(async tx=>{
    const [as,is,qs]=await Promise.all([tx.get(ref),tx.get(intentRef),tx.get(quotaRef)]);
    const a=data(as),i=data(is);
    if(!a||!i||a.supplementalObjectId!=null||a.status!=='upload_authorized'||i.state!=='prepared')return;
    const quota=releaseMemberMediaQuota(data(qs)??undefined,intent.bytes);
    tx.set(quotaRef,{...quota,updatedAt:timestampFromMillis(now())});
    tx.update(ref,{status:'rejected',rejectionCode:'SUPPLEMENTAL_RESERVATION_UNAVAILABLE',updatedAt:timestampFromMillis(now())});
    tx.update(intentRef,{state:'failed_before_provider_reserve'});
   });
   fail();
  }
  if(!reserved||!uuid(reserved.objectId)||reserved.state!=='reserved')fail();
  const [assetSnap,ticketSnap]=await Promise.all([ref.get(),firestore.doc(SUPPLEMENTAL_MEDIA_COLLECTION+'/'+reserved.objectId).get()]);
  const a=data(assetSnap),t=data(ticketSnap);
  if(!a||a.supplementalObjectId!==reserved.objectId||a.storageBackend!==BACKEND||!t||
    t.canonicalAssetId!==mediaId||t.state!=='reserved'||!int(t.uploadUntil)||t.uploadUntil<=now())fail();
  return {mediaId,objectId:reserved.objectId,expiresAt:Math.min(t.uploadUntil,a.supplementalIntentExpiresAtMs)};
 }
 function checkAsset(a,b){
  if(!a||a.storageBackend!==BACKEND||a.mediaId!==b.mediaId||a.supplementalObjectId!==b.objectId||
    a.ownerUid!==b.ownerUid||a.supplementalScope!==b.scope||a.supplementalTarget!==b.target||
    a.supplementalMessageId!==b.messageId||a.objectPath!=null)fail();
 }
 async function finalizeBytes(caller,b,operationId,body){
  const ref=assetRef(b.mediaId),a=data(await ref.get());checkAsset(a,b);
  if(caller.uid!==a.ownerUid||a.status!=='upload_authorized'||operationId!==a.supplementalOperationId||
    !Buffer.isBuffer(body)||body.length!==a.declaredSizeBytes)fail();
  const result=await service.upload(caller,{provider:PROVIDER,objectId:b.objectId,kind:a.supplementalKind,
    target:b.target,operationId},body);
    if(result?.state!=='quarantined')fail();
  // Same per-member hold semantics as the native finalize path. Release
  // only after the actual composition proves immutable quarantine; do not
  // refund failed or ambiguous provider upload outcomes.
  const quotaRef=firestore.doc('mediaUploadQuotas/'+caller.uid);
  await transact(async tx=>{
    const [assetSnap,quotaSnap]=await Promise.all([tx.get(ref),tx.get(quotaRef)]);
    const updated=data(assetSnap);checkAsset(updated,b);
    if(updated.status!=='pending_security_scan'||updated.ownerUid!==caller.uid)fail();
    if(updated.supplementalMemberQuotaReleased===true)return;
    const quota=releaseMemberMediaQuota(data(quotaSnap)??undefined,updated.declaredSizeBytes);
    tx.set(quotaRef,{...quota,updatedAt:timestampFromMillis(now())});
    tx.update(ref,{supplementalMemberQuotaReleased:true,updatedAt:timestampFromMillis(now())});
  });
  return {mediaId:b.mediaId,objectId:b.objectId,status:'pending_security_scan'};
 }
 async function inspectSendable(caller,b,mediaSaver=false){
  if(typeof mediaSaver!=='boolean')fail();
  return transact(async tx=>{
   const [as,ts]=await Promise.all([tx.get(assetRef(b.mediaId)),tx.get(firestore.doc(SUPPLEMENTAL_MEDIA_COLLECTION+'/'+b.objectId))]);
   const a=data(as),t=data(ts);checkAsset(a,b);
   if(!t||t.provider!==PROVIDER||t.objectId!==b.objectId||t.canonicalAssetId!==b.mediaId||
     t.state!=='released'||t.deleteBy<=now()||a.status!=='security_approved'||
     a.processingStatus!=='supplemental_safe_bytes_verified'||a.scannerVerdict!=='clean'||
     a.supplementalSafeGeneration!==t.generation||a.supplementalSafeSha256!==t.sha256||
     a.supplementalSafeContentType!==t.mime||!GEN.test(t.generation)||!SHA.test(t.sha256))fail();
   const p=await authority.inspectCanonicalInTransaction(tx,caller,Object.freeze({...b,mediaSaver}),Object.freeze({...t}));
   if(!p||!same(p,t,['provider','objectId','kind','target','generation','sha256'])||p.currentPermissionVerified!==true||
     p.deviceBound!==true||p.consented!==true||p.revoked!==false||(mediaSaver&&p.mediaSaverEntitlementVerified!==true)||!id(p.evidenceRef)||!int(p.checkedAt)||
     p.checkedAt>now()||now()-p.checkedAt>30_000)fail();
   return {provider:PROVIDER,mediaId:b.mediaId,objectId:b.objectId,generation:t.generation,sha256:t.sha256,
     contentType:t.mime,category:kinds[t.mime],safeBytesVerified:true,currentAuthorizationVerified:true};
  });
 }
 async function readAttachment(caller,b,operationId,deadline,mediaSaver){
  const a=await inspectSendable(caller,b,mediaSaver);
  const result=await service.read(caller,{provider:PROVIDER,objectId:b.objectId,kind:kindFor(b.scope,a.contentType),target:b.target,operationId});
  if(!result||!Buffer.isBuffer(result.body)||result.mime!==a.contentType||now()>=deadline)fail();
  // Re-check the paid local-save entitlement after provider transfer, before exposing bytes.
  const current=await inspectSendable(caller,b,mediaSaver);
  if(!same(current,a,['mediaId','objectId','generation','sha256','contentType'])||now()>=deadline)fail();
  return {...a,body:result.body,expiresAt:Math.min(now()+30_000,deadline)};
 }
 return Object.freeze({verifyRuntimeBinding,createIntent,finalizeBytes,inspectSendable,
  bindSuccessfulSendInTransaction:(tx,caller,plan)=>service.bindCanonicalSendInTransaction(tx,caller,plan),
  readAttachment,tombstoneInTransaction:(tx,b)=>service.tombstoneCanonicalInTransaction(tx,b)});
}
