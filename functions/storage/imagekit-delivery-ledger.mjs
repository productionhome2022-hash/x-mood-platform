import {createHash,randomUUID} from 'node:crypto';
const account='xmoodplatform',ledgerPath='imageKitDeliveryQuotaLedgers/'+account;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const counter=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b,fields)=>fields.every(k=>a?.[k]===b?.[k]);
const fail=()=>{throw Error('IMAGEKIT_DELIVERY_LEDGER_UNAVAILABLE');};
const fields=['provider','account','assetId','variant','operationId','generation','assetRevision',
 'resourceVerificationRef','cycleRef','usageEvidenceRef','decisionRef','reservedBandwidthBytes'];
const keyFor=r=>createHash('sha256').update(JSON.stringify(['xmood-imagekit-delivery-v1',account,r.assetId,r.variant,r.operationId])).digest('hex');
const reservationPath=ref=>{if(!hash(ref))fail();return 'imageKitDeliveryReservations/'+ref;};
function validRequest(r){
 return r?.provider==='imagekit'&&r.account===account&&r.variant==='image-original'&&
 fields.filter(k=>k!=='reservedBandwidthBytes').every(k=>id(r[k]))&&int(r.reservedBandwidthBytes)&&r.reservedBandwidthBytes<=20_000_000_000;
}
function exactLedger(l,r,now){
 return l?.schema===1&&l.initialized===true&&l.provider==='imagekit'&&l.account===account&&
 l.plan==='Forever Free'&&l.noBilledOverage===true&&l.noCardNoDebtVerified===true&&l.noUpgradeVerified===true&&
 l.actualAccountReadbackVerified===true&&l.conservativeUpperBoundsVerified===true&&
 same(l,r,['cycleRef','usageEvidenceRef','resourceVerificationRef'])&&id(l.revision)&&id(l.evidenceRef)&&
 int(l.cycleStart)&&l.cycleStart<=now&&int(l.cycleEnd)&&l.cycleEnd>now&&
 int(l.checkedAt)&&l.checkedAt>=l.cycleStart&&l.checkedAt<=now&&now-l.checkedAt<=15*60_000&&
 int(l.bandwidthCap)&&l.bandwidthCap<=20_000_000_000&&counter(l.bandwidthUpperBound)&&
 counter(l.heldBandwidthBytes)&&counter(l.bandwidthUpperBound+l.heldBandwidthBytes)&&
 l.bandwidthUpperBound+l.heldBandwidthBytes<l.bandwidthCap;
}
/** Real atomic reservation/attempt state machine using injected server-only
 * transaction store. Store must be serializable and use exact document paths,
 * no default Firestore/credential discovery. Actual provisioning and current
 * provider control-plane readback remain required; no synthetic initializer.
 * readCurrentAuthority MUST recheck exact authenticated canonical admission
 * in supplied transaction; no provider/network IO in callback.
 */
export function createImageKitDeliveryLedger({store,readCurrentAuthority,now=Date.now}){
 if(!store||typeof store.runTransaction!=='function'||![readCurrentAuthority,now].every(x=>typeof x==='function'))fail();
 async function reserveDelivery(req){
  if(!validRequest(req))fail();
  const r=Object.freeze({...req}),reservationRef=keyFor(r),path=reservationPath(reservationRef);
  return store.runTransaction(async tx=>{
   const [l,prior]=await Promise.all([tx.get(ledgerPath),tx.get(path)]);
   const auth=await readCurrentAuthority(tx,r);
   const t=now();
   if(!int(t)||prior||!exactLedger(l,r,t)||!auth||!same(auth,r,fields)||
     auth.currentPermissionVerified!==true||auth.canonicalAssetVerified!==true||auth.exactCleanupCapacityHeld!==true||
     !int(auth.expiresAt)||auth.expiresAt<=t)fail();
   const total=l.heldBandwidthBytes+r.reservedBandwidthBytes;
   if(!counter(total)||!counter(l.bandwidthUpperBound+total)||l.bandwidthUpperBound+total>=l.bandwidthCap)fail();
   const receipt={...r,reservationRef,ledgerRevision:l.revision,checkedAt:t,priorReservedBandwidthBytes:l.heldBandwidthBytes,
     totalReservedBandwidthBytes:total,atomic:true,durable:true,replay:false,singleServerFetchReserved:true};
   tx.create(path,{...receipt,state:'reserved',expiresAt:Math.min(auth.expiresAt,l.cycleEnd)});
   tx.set(ledgerPath,{...l,heldBandwidthBytes:total});
   return receipt;
  });
 }
 async function claimDelivery(ctx,descriptor){
  const r={...descriptor,provider:'imagekit',account};
  if(!ctx||!validRequest(r)||r.reservationRef!==keyFor(r)||!int(r.deadline))fail();
  return store.runTransaction(async tx=>{
   const path=reservationPath(r.reservationRef),[l,record]=await Promise.all([tx.get(ledgerPath),tx.get(path)]);
   const auth=await readCurrentAuthority(tx,r,ctx);
   const t=now();
   if(!int(t)||!record||record.state!=='reserved'||!same(record,r,[...fields,'reservationRef'])||
     !exactLedger(l,r,t)||l.heldBandwidthBytes<r.reservedBandwidthBytes||!int(record.expiresAt)||record.expiresAt<=t||
     r.deadline>record.expiresAt||r.deadline<=t||!auth||!same(auth,r,fields)||
     auth.currentPermissionVerified!==true||auth.canonicalAssetVerified!==true||auth.exactCleanupCapacityHeld!==true||
     !int(auth.expiresAt)||r.deadline>auth.expiresAt)fail();
   const attemptRef=randomUUID();
   tx.set(path,{...record,state:'attempted',attemptRef,attemptedAt:t});
   return {...descriptor,atomic:true,durable:true,attemptFenceCommitted:true,replay:false,attemptRef,checkedAt:t};
  });
 }
 async function recordObservation(input){
  if(!input||!hash(input.reservationRef)||!id(input.attemptRef)||!['verified-bytes','unconfirmed'].includes(input.status))fail();
  return store.runTransaction(async tx=>{
   const path=reservationPath(input.reservationRef),r=await tx.get(path),t=now();
   if(!int(t)||!r||r.state!=='attempted'||r.attemptRef!==input.attemptRef||!int(r.attemptedAt)||r.attemptedAt>t)fail();
   if(input.status==='verified-bytes'&&(!same(r,input,['assetId','variant','operationId','generation','assetRevision',
     'decisionRef','resourceVerificationRef','cycleRef','usageEvidenceRef','reservedBandwidthBytes'])||
     !hash(input.sha256)||!int(input.deadline)||t>=input.deadline||input.deadline>r.expiresAt))fail();
   tx.set(path,{...r,state:input.status,observedAt:t});
   // No refund even for confirmed bytes; account-wide actual usage/cycle
   // reconciliation owns capacity release. No deletion/purge or rewards here.
   return true;
  });
 }
 return Object.freeze({reserveDelivery,claimDelivery,recordObservation});
}
