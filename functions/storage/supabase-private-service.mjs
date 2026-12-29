import { privateStorage, RESOURCES, messageDeadline } from './private-storage.mjs';
import { createFirestoreQuotaLedger } from './firestore-quota-ledger.mjs';
import { createSupabaseStorageTransport } from './supabase-rest-transport.mjs';

// Private server composition only. No Firebase SDK init, publicly exported
// callable, deployment, provider default credentials or user-facing URL.
const PROVIDER='supabase',PROJECT='mawda-app-2026',PROJECT_NUMBER='697303475139';
export const SUPPLEMENTAL_MEDIA_COLLECTION='supplementalPrivateMediaV1';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const SHA=/^[a-f0-9]{64}$/;
const GEN=/^"[A-Za-z0-9_-]{1,128}"$/;
const messages=new Set(['private-media','room-media','recorded-voice','recorded-video']);
const FOUR_HOURS=4*60*60_000;
const fail=()=>{throw new Error('SUPPLEMENTAL_PRIVATE_MEDIA_UNAVAILABLE');};
const id=x=>typeof x==='string'&&ID.test(x);
const uuid=x=>typeof x==='string'&&UUID.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const same=(a,b,fields)=>fields.every(k=>a?.[k]===b?.[k]);
const data=s=>s.exists===true?s.data():null;
const timestamp=x=>{if(!x||typeof x.toMillis!=='function')fail();const n=x.toMillis();if(!int(n))fail();return n;};
const scopeFields=['provider','objectId','kind','target'];
const ownerFields=[...scopeFields,'uid','deviceId','revision','operationId'];
const generationFields=[...scopeFields,'sha256','generation'];
const cleanupStates=new Set(['cleanup-required','cleanup-pending']);
const DUE_STATES=new Set(['uploading','quarantined','released']);
function ticketRef(db,objectId){if(!uuid(objectId))fail();return db.doc(SUPPLEMENTAL_MEDIA_COLLECTION+'/'+objectId);}
function checkTicket(t,objectId){
 if(!t||t.provider!==PROVIDER||t.objectId!==objectId||!uuid(t.objectId)||
   !id(t.kind)||!id(t.target)||!id(t.uid)||!id(t.deviceId)||!id(t.revision)||!id(t.operationId)||
   !int(t.bytes)||!id(t.state)||!int(t.createdAt)||!int(t.deleteBy)||t.deleteBy<=t.createdAt||
   !t.uploadReceipt||!id(t.uploadReceipt.reservationRef))fail();
 return t;
}
function exactAdmission(p,a,b,now) {
 if(!p||!same(p,a,['provider','uid','deviceId','revision','kind','target','operation'])||
   p.provider!==PROVIDER||p.objectId!==b.objectId||p.project!==PROJECT||p.projectNumber!==PROJECT_NUMBER||
   !['currentRecordVerified','memberActive','deviceBound','consented','permitted','nonceVerified'].every(k=>p[k]===true)||
   p.revoked!==false||!id(p.evidenceRef)||!int(p.checkedAt)||p.checkedAt>now||now-p.checkedAt>30_000||
   !int(p.expiresAt)||p.expiresAt<=now||p.expiresAt>a.expiresAt)fail();
}
function verifyIntent(p,proposed,a,now) {
 if(!p||!same(p,proposed,ownerFields)||p.serverIntentVerified!==true||
   p.currentPolicyVerified!==true||p.supabaseRouteAllowed!==true||
   p.project!==PROJECT||p.projectNumber!==PROJECT_NUMBER||!id(p.policyRef)||!id(p.evidenceRef)||
   !int(p.policyDeleteBy)||p.policyDeleteBy<=now||!int(p.checkedAt)||p.checkedAt>now||
   now-p.checkedAt>30_000||p.revision!==a.revision)fail();
 if(messages.has(proposed.kind)){
  if(!uuid(p.canonicalAssetId)||typeof p.messageId!=='string'||!SHA.test(p.messageId)||!['direct','room'].includes(p.linkedScope)||
    (proposed.kind==='private-media'&&p.linkedScope!=='direct')||
    (proposed.kind==='room-media'&&p.linkedScope!=='room')||
    !int(p.stagingDeleteBy)||p.stagingDeleteBy<=now||p.stagingDeleteBy>now+FOUR_HOURS||
    p.stagingDeleteBy>p.policyDeleteBy)fail();
 }
 return p;
}
function quotaWithin(db,tx,now) {
 // Existing quota module reads then writes in THIS outer transaction.
 // No independent commit or nested Firestore transaction. The caller must
 // finish all object/authority reads before the quota module writes.
 return createFirestoreQuotaLedger({firestore:{doc:p=>db.doc(p),runTransaction:fn=>fn(tx)},now});
}
function canonicalAssetRef(db,t){if(!uuid(t.canonicalAssetId))fail();return db.doc('mediaAssets/'+t.canonicalAssetId);}
function canonicalChatRef(db,t){
 if(!id(t.target)||!['direct','room'].includes(t.linkedScope))fail();
 return db.doc((t.linkedScope==='direct'?'directChats/':'rooms/')+t.target);
}
function verifyCanonicalAsset(asset,t,{pending=false}={}) {
 if(!asset||asset.ownerUid!==t.uid||asset.storageBackend!=='supplemental-supabase'||
   asset.supplementalObjectId!==t.objectId||asset.mediaPurpose!==(t.linkedScope==='direct'?'chat':'room')||
   asset.objectPath!=null)fail();
 if(pending&&asset.linkedMessageId!=null)fail();
}
async function canonicalInfo(db,tx,t,now) {
 const ref=canonicalChatRef(db,t);
 const [assetSnap,chatSnap,messageSnap]=await Promise.all([
  tx.get(canonicalAssetRef(db,t)),tx.get(ref),tx.get(ref.collection('messages').doc(t.messageId))
 ]);
 const asset=data(assetSnap),chat=data(chatSnap),message=data(messageSnap);
 verifyCanonicalAsset(asset,t);
 const base={provider:t.provider,objectId:t.objectId,kind:t.kind,target:t.target,uid:t.uid,
  serverRecordVerified:true,evidenceRef:t.intentEvidenceRef,recordRevision:t.retentionRevision,
  messageId:t.messageId,scope:t.linkedScope,checkedAt:now,createdAt:t.createdAt,
  policyDeleteBy:t.policyDeleteBy};
 if(t.linkedScope==='direct'){
  if(!chat&&message)fail();
  if(chat){
   if(['deletion_pending','legal_hold_blocked'].includes(String(chat.retentionDeletionStatus)))fail();
   if(chat.retentionMode==='temporary'){
    if(!id(chat.firstMessageId))fail();
    Object.assign(base,{mode:'temporary',firstMessageId:chat.firstMessageId,
      firstSuccessfulMessageAt:timestamp(chat.temporaryRetentionStartedAt),
      temporaryExpiresAt:timestamp(chat.temporaryRetentionExpiresAt)});
   }else if(['normal','important'].includes(chat.retentionMode))base.mode=chat.retentionMode;
   else if(!message&&!chat.lastMessageId)base.mode='unestablished';
   else fail();
  }else base.mode='unestablished';
 }else {
  if(!chat||chat.status!=='active')fail();
  base.mode='room';
 }
 if(!message){
  verifyCanonicalAsset(asset,t,{pending:true});
  if(t.sentAt!=null)fail();
  return {...base,state:'pending',mediaSentAt:null,linkedMessageId:null,stagingDeleteBy:t.stagingDeleteBy};
 }
 if(asset.linkedMessageId!==t.messageId||asset.linkedConversationId!==t.target||
   asset.linkedScope!==t.linkedScope||message.mediaId!==t.canonicalAssetId||
   message.senderUid!==t.uid||message.attachmentStatus!=='ready'||message.isDeleted===true||
   message.deletionPending===true||message.mediaDeletionPending===true||
   asset.status!=='security_approved'||asset.deliveryState!=='ready')fail();
 const sent=timestamp(asset.mediaSentAt),messageTime=timestamp(message.createdAt);
 if(sent!==messageTime||sent<t.createdAt||sent>t.stagingDeleteBy||sent>now)fail();
 if(t.sentAt!=null&&t.sentAt!==sent)fail();
 const stored=timestamp(asset.retentionExpiresAt);
 return {...base,state:'sent',successfullySent:true,linkedMessageId:t.messageId,
  mediaSentAt:sent,messageCreatedAt:messageTime,policyDeleteBy:Math.min(t.policyDeleteBy,stored)};
}
function cleanupLease(t,p,now){
 const l=t.cleanupLease;
 if(!l||!same(l,p,['leaseId','operationId','workerId'])||
   l.expiresAt!==p.leaseExpiresAt||!int(l.expiresAt)||l.expiresAt<=now||
   !int(l.attemptStartedAt)||l.attemptStartedAt>now||
   !id(l.leaseId)||!id(l.operationId)||!id(l.workerId))fail();
 return l;
}
function absenceEvidence(p,t,now) {
 if(!p||!same(p,t,['provider','objectId','generation','sha256'])||
   !['authorizedListing','objectAbsent','derivedAbsent','versionsAbsent','cacheAbsent'].every(k=>p[k]===true)||
   !id(p.evidenceRef)||!int(p.checkedAt)||p.checkedAt>now||now-p.checkedAt>30_000)fail();
}
// Required authority implementation is a private, independently accepted
// server resolver. Every transaction callback must be read-only (no provider
// IO, external effects or credential discovery) and use the passed tx.
// Firestore rules deny these server-only records to clients.
export function createSupabasePrivateMediaService({
 firestore,authority,resourceReadback,resolveCredential,fetchImpl,verifyScanner,verifyCleanup,verifyAbsent,now=Date.now
}) {
 if(!firestore||typeof firestore.doc!=='function'||typeof firestore.runTransaction!=='function'||
   !authority||!['admit','currentInTransaction','intentInTransaction','scannerReleaseInTransaction','cleanupEligibilityInTransaction'].every(k=>typeof authority[k]==='function')||
   ![resourceReadback,resolveCredential,fetchImpl,verifyScanner,verifyCleanup,verifyAbsent,now].every(x=>typeof x==='function'))fail();
 const providerRequest=createSupabaseStorageTransport({resolveCredential,fetchImpl,now});
 const transaction=fn=>firestore.runTransaction(fn);
 async function current(tx,a,b,t){
  const at=now();
  exactAdmission(await authority.currentInTransaction(tx,a,Object.freeze({...b}),t?Object.freeze({...t}):null),a,b,at);
 }
 async function reserveUpload(proposed,r,a){
  return transaction(async tx=>{
   const at=now(),ref=ticketRef(firestore,proposed.objectId);
   if(data(await tx.get(ref)))fail();
   await current(tx,a,proposed,null);
   const p=verifyIntent(await authority.intentInTransaction(tx,a,Object.freeze({...proposed})),proposed,a,at);
   const isMessage=messages.has(proposed.kind);
   let assetRef;let stagingDeleteBy=p.stagingDeleteBy;
   if(isMessage){
    assetRef=canonicalAssetRef(firestore,p);
    const asset=data(await tx.get(assetRef));
    // Canonical source must explicitly create an authorized supplemental
    // asset intent; never reinterpret an incumbent GCS asset as Supabase.
    if(!asset||asset.ownerUid!==proposed.uid||asset.storageBackend!=='supplemental-supabase'||
      asset.mediaPurpose!==(p.linkedScope==='direct'?'chat':'room')||
      asset.supplementalObjectId!=null||asset.objectPath!=null||asset.linkedMessageId!=null)fail();
    const chatRef=canonicalChatRef(firestore,p);
    const [chatSnap,messageSnap]=await Promise.all([tx.get(chatRef),tx.get(chatRef.collection('messages').doc(p.messageId))]);
    const chat=data(chatSnap);
    if(data(messageSnap))fail();
    if(p.linkedScope==='direct'&&chat){
      if(['deletion_pending','legal_hold_blocked'].includes(String(chat.retentionDeletionStatus)))fail();
      if(chat.retentionMode==='temporary'){
        if(!id(chat.firstMessageId))fail();
        const first=timestamp(chat.temporaryRetentionStartedAt),whole=timestamp(chat.temporaryRetentionExpiresAt);
        if(first>at||whole<first)fail();
        stagingDeleteBy=Math.min(stagingDeleteBy,first+FOUR_HOURS,whole);
      }else if(!['normal','important'].includes(chat.retentionMode)&&chat.lastMessageId)fail();
    }else if(p.linkedScope==='room'&&(!chat||chat.status!=='active'))fail();
    if(!int(stagingDeleteBy)||stagingDeleteBy<=at)fail();
   }
   const uploadReceipt=await quotaWithin(firestore,tx,now).reserveUpload(r,proposed);
   const deleteBy=isMessage?stagingDeleteBy:p.policyDeleteBy;
   const t={...proposed,state:'reserved',createdAt:at,deleteBy,policyDeleteBy:p.policyDeleteBy,
    uploadUntil:Math.min(at+300000,deleteBy,a.expiresAt),uploadReceipt,
    policyRef:p.policyRef,intentEvidenceRef:p.evidenceRef,retentionRevision:p.revision,
    ...(isMessage?{messageId:p.messageId,linkedScope:p.linkedScope,canonicalAssetId:p.canonicalAssetId,stagingDeleteBy}:{})};
   tx.create(ref,t);
   if(assetRef)tx.update(assetRef,{supplementalObjectId:proposed.objectId});
   return t;
  });
 }
 async function claimUpload(expected,r,a,sha256){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,expected.objectId),t=checkTicket(data(await tx.get(ref)),expected.objectId);
   if(!same(t,expected,ownerFields)||t.state!=='reserved'||t.uploadUntil<=now()||t.deleteBy<=now()||!SHA.test(sha256))fail();
   await current(tx,a,expected,t);
   const next={...t,state:'uploading',sha256,uploadClaimedAt:now()};
   tx.set(ref,next);return next;
  });
 }
 async function quarantined(claimed,proof){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,claimed.objectId),t=checkTicket(data(await tx.get(ref)),claimed.objectId);
   if(!same(t,claimed,ownerFields)||t.state!=='uploading'||t.sha256!==claimed.sha256||
      !proof||proof.sha256!==t.sha256||proof.bytes!==t.bytes||proof.mime!==t.mime||
      !GEN.test(proof.generation)||t.deleteBy<=now())fail();
   tx.set(ref,{...t,state:'quarantined',generation:proof.generation,quarantinedAt:now()});
  });
 }
 async function cleanupRequired(claimed,proof){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,claimed.objectId),t=checkTicket(data(await tx.get(ref)),claimed.objectId);
   if(!same(t,claimed,ownerFields)||t.sha256!==claimed.sha256||t.state!=='uploading')fail();
   const generation=proof&&proof.sha256===t.sha256&&GEN.test(proof.generation)?proof.generation:null;
   tx.set(ref,{...t,state:'cleanup-required',cleanupRequiredAt:now(),...(generation?{generation}:{} )});
  });
 }
 async function releaseScanned(p,r,at){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,p.objectId),t=checkTicket(data(await tx.get(ref)),p.objectId);
   if(!same(t,p,['provider','objectId','generation','sha256'])||t.state!=='quarantined'||t.deleteBy<=now()||
     !id(p.scannerEvidenceRef)||!id(p.policyRef))fail();
   const decision=await authority.scannerReleaseInTransaction(tx,p,Object.freeze({...t}));
   if(!decision||!same(decision,t,['provider','objectId','generation','sha256','kind','target','uid'])||
      decision.currentPermissionVerified!==true||decision.policyCurrent!==true||
      decision.policyRef!==p.policyRef||!id(decision.evidenceRef)||!int(decision.checkedAt)||
      decision.checkedAt>now()||now()-decision.checkedAt>30_000)fail();
   tx.set(ref,{...t,state:'released',scannerEvidenceRef:p.scannerEvidenceRef,scannerPolicyRef:p.policyRef,releasedAt:now()});
  });
 }
 // Existing successful-send source must invoke this exact private reconciliation
 // before staging expires. Until then, no extension from upload creation.
 async function confirmCanonicalSent(objectId){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,objectId),t=checkTicket(data(await tx.get(ref)),objectId),at=now();
   if(!messages.has(t.kind)||t.state!=='released'||t.stagingDeleteBy<=at)fail();
   const p=await canonicalInfo(firestore,tx,t,at);
   if(p.state!=='sent')fail();
   const candidate={...t,deleteBy:t.policyDeleteBy};
   const deleteBy=messageDeadline(candidate,p,at,true);
   const next={...t,sentAt:p.mediaSentAt,deleteBy};
   if(t.sentAt!=null&&(t.sentAt!==next.sentAt||deleteBy>t.deleteBy))fail();
   tx.set(ref,next);
   return {objectId,deleteBy,sentAt:p.mediaSentAt};
  });
 }
 async function retentionReadback(b){
  return transaction(async tx=>{
   const t=checkTicket(data(await tx.get(ticketRef(firestore,b.objectId))),b.objectId);
   if(!same(t,b,scopeFields)||!messages.has(t.kind))fail();
   const p=await canonicalInfo(firestore,tx,t,now());
   if(p.state==='sent'&&t.sentAt!==p.mediaSentAt)fail();
   return p;
  });
 }
 async function reserveRead(expected,r,a){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,expected.objectId),t=checkTicket(data(await tx.get(ref)),expected.objectId);
   if(!same(t,expected,scopeFields)||t.state!=='released'||t.deleteBy<=now()||
     !SHA.test(t.sha256)||!GEN.test(t.generation))fail();
   await current(tx,a,expected,t);
   if(messages.has(t.kind)){
    const p=await canonicalInfo(firestore,tx,t,now());
    if(p.state!=='sent'||t.sentAt!==p.mediaSentAt)fail();
    messageDeadline(t,p,now(),true);
   }
   const readReceipt=await quotaWithin(firestore,tx,now).reserveRead(r,{...expected,
    bytes:t.bytes,originReservationRef:t.uploadReceipt.reservationRef});
   return {...t,readReceipt};
  });
 }
 async function confirmRead(expected,prior,r,a){
  return transaction(async tx=>{
   const t=checkTicket(data(await tx.get(ticketRef(firestore,expected.objectId))),expected.objectId);
   if(!same(t,prior,generationFields)||t.state!=='released'||t.deleteBy<=now())fail();
   await current(tx,a,expected,t);
   if(messages.has(t.kind)){
    const p=await canonicalInfo(firestore,tx,t,now());
    if(p.state!=='sent'||t.sentAt!==p.mediaSentAt)fail();
    messageDeadline(t,p,now(),true);
   }
   return true;
  });
 }
 async function authorizeUserDelete(expected,r,a){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,expected.objectId),t=checkTicket(data(await tx.get(ref)),expected.objectId);
   if(!same(t,expected,scopeFields)||!['released','quarantined'].includes(t.state)||!SHA.test(t.sha256))fail();
   await current(tx,a,expected,t);
   tx.set(ref,{...t,state:'cleanup-pending',cleanupRequiredAt:now(),accessRevokedAt:now()});
  });
 }
 async function claimCleanup(p,r,at){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,p.objectId),t=checkTicket(data(await tx.get(ref)),p.objectId),time=now();
   if(p.provider!==PROVIDER||p.systemAuthenticated!==true||!SHA.test(t.sha256)||
      (!cleanupStates.has(t.state)&&!(DUE_STATES.has(t.state)&&t.deleteBy<=time)))fail();
   cleanupLease(t,p,time);
   const eligibility=await authority.cleanupEligibilityInTransaction(tx,Object.freeze({...t}),Object.freeze({...p}));
   if(!eligibility||!same(eligibility,t,['provider','objectId','sha256','kind','target'])||
     eligibility.currentRecordVerified!==true||eligibility.noActiveLegalHold!==true||
     eligibility.cleanupAuthorized!==true||!id(eligibility.evidenceRef)||!int(eligibility.checkedAt)||
     eligibility.checkedAt>time||time-eligibility.checkedAt>30_000)fail();
   if(messages.has(t.kind)){
    const c=canonicalChatRef(firestore,t);
    const [assetSnap,chatSnap,messageSnap]=await Promise.all([tx.get(canonicalAssetRef(firestore,t)),tx.get(c),tx.get(c.collection('messages').doc(t.messageId))]);
    const asset=data(assetSnap),chat=data(chatSnap),message=data(messageSnap);
    // Missing canonical records are not proof of no legal hold. If ordinary
    // retention intentionally removed them, the separate trusted authority
    // must supply a verified reconciliation path; do not guess here.
    verifyCanonicalAsset(asset,t);
    if(asset.legalHoldStatus==='active'||chat?.legalHoldStatus==='active'||message?.legalHoldStatus==='active')fail();
   }
   const cleanupReceipt=await quotaWithin(firestore,tx,now).consumeCleanup(r,{...t,operationId:p.operationId,
    originReservationRef:t.uploadReceipt.reservationRef});
   const next={...t,state:'deleting',cleanupReceipt,accessRevokedAt:t.accessRevokedAt??time,cleanupClaimedAt:time};
   tx.set(ref,next);return next;
  });
 }
 async function confirmDeleted(t,proof){
  return transaction(async tx=>{
   const ref=ticketRef(firestore,t.objectId),fresh=checkTicket(data(await tx.get(ref)),t.objectId),at=now();
   if(fresh.state!=='deleting'||fresh.cleanupReceipt?.reservationRef!==t.cleanupReceipt?.reservationRef||
     fresh.sha256!==t.sha256||!GEN.test(t.generation)||
     (fresh.generation!=null&&fresh.generation!==t.generation)||!id(fresh.cleanupLease?.leaseId))fail();
   absenceEvidence(proof,t,at);
   const deletionReceipt={provider:PROVIDER,objectId:t.objectId,generation:t.generation,sha256:t.sha256,
     authorizedListing:true,objectAbsent:true,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,
     evidenceRef:proof.evidenceRef,checkedAt:proof.checkedAt,cleanupOperationId:fresh.cleanupReceipt.operationId,
     cleanupReservationRef:fresh.cleanupReceipt.reservationRef,leaseId:fresh.cleanupLease.leaseId};
   // Content-free terminal receipt; no uploader/device/target or message content.
   // Replay protection remains in the separate authorized quota ledger.
   tx.set(ref,{provider:PROVIDER,objectId:t.objectId,state:'deleted',deleteBy:fresh.deleteBy,
     sha256:t.sha256,generation:t.generation,deletionReceipt,cleanupLease:fresh.cleanupLease,cleanupReceipt:fresh.cleanupReceipt,deletedAt:at});
  });
 }
 const gateway=privateStorage({now,
  resourceReadback:async provider=>{if(provider!==PROVIDER)fail();return resourceReadback(PROVIDER);},
  admit:(ctx,req)=>authority.admit(ctx,req),providerRequest,reserveUpload,claimUpload,quarantined,cleanupRequired,
  verifyScanner,releaseScanned,reserveRead,confirmRead,verifyCleanup,claimCleanup,verifyAbsent,confirmDeleted,
  authorizeUserDelete,retentionReadback});
 return Object.freeze({...gateway,confirmCanonicalSent});
}
