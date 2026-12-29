import { createHash, randomUUID } from 'node:crypto';
import { RESOURCES, planQuotaReservation } from './private-storage.mjs';

// Private server-side adapter for quota RECEIPTS only. Firestore is injected;
// no SDK initialization, credentials, provider calls, or public endpoint.
const fail=()=>{throw new Error('PRIVATE_STORAGE_QUOTA_UNAVAILABLE');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const objectId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const n=x=>Number.isSafeInteger(x)&&x>=0;
const positive=x=>n(x)&&x>0;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fields=p=>p==='tigris'?['storageBytes','classA','classB']:['storageBytes','uncachedBytes'];
const vector=(p,o)=>Object.fromEntries(fields(p).map(k=>[k,o[k]]));
const validVector=(p,o)=>o&&fields(p).every(k=>n(o[k]));
const same=(a,b,keys)=>keys.every(k=>a?.[k]===b?.[k]);
const math=(p,a,b,sign=1)=>{
  if(!validVector(p,a)||!validVector(p,b))fail();
  const o=Object.fromEntries(fields(p).map(k=>[k,a[k]+sign*b[k]]));
  if(!validVector(p,o))fail();return o;
};
const exactVector=(p,a,b)=>validVector(p,a)&&validVector(p,b)&&same(a,b,fields(p));
const zero=p=>Object.fromEntries(fields(p).map(k=>[k,0]));
const uploadBudget=bytes=>({storageBytes:bytes,uncachedBytes:bytes*4,classA:4,classB:6});
const cleanupBudget=bytes=>({storageBytes:0,uncachedBytes:bytes,classA:1,classB:2});
const readBudget=bytes=>({storageBytes:0,uncachedBytes:bytes,classA:0,classB:1});
const MAX=6_000_000, AGE=15*60_000, MAX_CYCLE=32*24*60*60_000;
const prefix='privateStorageQuotaAccountsV1';
const evidencePrefix='privateStorageQuotaEvidenceV1';
const acctKey=(p,a)=>hash([p,a]);
const caps=r=>({storageBytes:r.storageCap,uncachedBytes:r.egressCap,classA:r.classACap,classB:r.classBCap});
const maximums=r=>({storageBytes:RESOURCES[r.provider].storageLimit,uncachedBytes:RESOURCES[r.provider].uncachedLimit,classA:RESOURCES[r.provider].classALimit,classB:RESOURCES[r.provider].classBLimit});
function verifyResource(r,now) {
  const b=RESOURCES[r?.provider],u=r?.usage,q=r?.noChargeProof;
  if(!b||!same(r,b,['account','project','bucket','endpoint','region'])||
    !positive(r.checkedAt)||r.checkedAt>now||!positive(r.expiresAt)||r.expiresAt<=now||
    r.expiresAt-r.checkedAt>AGE||r.hardNoCharge!==true||r.cardRequired!==false||
    r.paidAddons!==false||r.debtAllowed!==false||!id(r.verificationRef)||
    !u||!same(u,r,['account','provider'])||!id(u.cycleRef)||!id(u.evidenceRef)||
    !positive(u.cycleStart)||!positive(u.cycleEnd)||u.cycleStart>now||u.cycleEnd<=now||
    u.cycleEnd-u.cycleStart>MAX_CYCLE||!positive(u.checkedAt)||u.checkedAt<u.cycleStart||
    u.checkedAt>now||now-u.checkedAt>AGE||u.accountWide!==true||!validVector(r.provider,u)||
    !q||!same(q,r,['account','provider'])||q.type!=='provider-enforced-hard-stop'||
    q.noOverage!==true||q.noDebt!==true||!id(q.evidenceRef)||!positive(q.checkedAt)||
    q.checkedAt>now||now-q.checkedAt>AGE)fail();
  const c=caps(r),m=maximums(r);
  if(fields(r.provider).some(k=>!positive(c[k])||c[k]>m[k]))fail();
}
function verifyEvidence(e,r) {
  // Evidence must already exist, written only by a separately authorized,
  // verified provider-readback control plane. Never initialized by this adapter.
  if(!e||e.schema!==1||e.verified!==true||e.source!=='verified-provider-control-plane'||
    !same(e,r,['account','provider','verificationRef'])||
    !same(e.usage,r.usage,['account','provider','cycleRef','cycleStart','cycleEnd','evidenceRef','checkedAt','accountWide',...fields(r.provider)])||
    !same(e.noChargeProof,r.noChargeProof,['account','provider','type','noOverage','noDebt','evidenceRef','checkedAt'])||
    !exactVector(r.provider,e.caps,caps(r)))fail();
}
function verifyAccount(a,r) {
  if(!a||a.schema!==1||a.initialized!==true||!id(a.initializationRef)||!id(a.revision)||
     !same(a,r,['provider','account'])||!id(a.cycleRef)||!positive(a.cycleStart)||!positive(a.cycleEnd)||
     a.cycleEnd<=a.cycleStart||!validVector(r.provider,a.reserved)||!validVector(r.provider,a.pendingCleanup)||
     a.pendingCleanup.storageBytes!==0||fields(r.provider).some(k=>a.pendingCleanup[k]>a.reserved[k]))fail();
}
function roll(a,r) {
  const p=r.provider,u=r.usage;
  if(a.cycleRef===u.cycleRef) {
    if(!same(a,u,['cycleStart','cycleEnd']))fail();return {...a};
  }
  // No skipped/overlapping cycle. Prior unresolved cleanup earmarks are all
  // held in the next cycle before accepting any new reservations. Storage
  // charges are conservatively retained, never silently credited by rollover.
  if(u.cycleStart!==a.cycleEnd||u.cycleRef===a.cycleRef)fail();
  const reserved={...a.pendingCleanup,storageBytes:a.reserved.storageBytes};
  if(!validVector(p,reserved))fail();
  return {...a,cycleRef:u.cycleRef,cycleStart:u.cycleStart,cycleEnd:u.cycleEnd,reserved};
}
function input(r,req,kind) {
  if(!req||req.provider!==r.provider||!objectId(req.objectId)||!id(req.operationId)||
     !positive(req.bytes)||req.bytes>MAX||!id(req.target)||!id(req.kind))fail();
  if(kind!=='cleanup'&&(!id(req.uid)||!id(req.deviceId)||!id(req.revision)))fail();
}
function stored(s) {return s.exists===true?s.data():null;}
function commonReceipt(r,req,operation,revision,now,budget,prior,total) {
  return {provider:r.provider,account:r.account,cycleRef:r.usage.cycleRef,
    usageEvidenceRef:r.usage.evidenceRef,objectId:req.objectId,operation,
    operationId:req.operationId,atomic:true,durable:true,replay:false,
    reservationRef:randomUUID(),ledgerRevision:revision,checkedAt:now,
    budget:vector(r.provider,budget),prior:vector(r.provider,prior),total:vector(r.provider,total)};
}
function original(a,r,req) {
  if(!a||a.schema!==1||!same(a,r,['provider','account'])||
    !same(a,req,['objectId','target','kind','bytes'])||!a.uploadReceipt||
    !same(a.uploadReceipt,a,['provider','account','objectId'])||
    a.uploadReceipt.operation!=='upload'||a.uploadReceipt.atomic!==true||a.uploadReceipt.durable!==true||a.uploadReceipt.replay!==false||
    !id(a.uploadReceipt.reservationRef)||!id(a.uploadReceipt.ledgerRevision)||
    !validVector(r.provider,a.uploadReceipt.total)||
    !id(a.uploadReceipt.cleanupAllocationRef)||a.uploadReceipt.cleanupReserved!==true||
    !id(a.uploadReceipt.cycleRef)||!id(a.uploadReceipt.operationId)||
    !exactVector(r.provider,a.uploadReceipt.budget,uploadBudget(req.bytes))||
    !exactVector(r.provider,a.uploadReceipt.cleanupAllocation,cleanupBudget(req.bytes)))fail();
  if(req.originReservationRef!==a.uploadReceipt.reservationRef)fail();
  return a.uploadReceipt;
}
export function createFirestoreQuotaLedger({firestore,now=Date.now}) {
  if(!firestore||typeof firestore.doc!=='function'||typeof firestore.runTransaction!=='function'||typeof now!=='function')fail();
  async function transact(resource,req,operation) {
    const checkedAt=now();
    if(!positive(checkedAt))fail();
    verifyResource(resource,checkedAt);input(resource,req,operation);
    const p=resource.provider,key=acctKey(p,resource.account),base=prefix+'/'+key;
    const refs={account:firestore.doc(base),evidence:firestore.doc(evidencePrefix+'/'+key),
      operation:firestore.doc(base+'/operations/'+hash([operation,req.operationId])),
      allocation:firestore.doc(base+'/allocations/'+hash([req.objectId]))};
    return firestore.runTransaction(async tx=>{
      // All reads occur before writes, including duplicate operation/object
      // and the independent evidence record. Firestore retries conflicts.
      const es=stored(await tx.get(refs.evidence));
      const as=stored(await tx.get(refs.account));
      const priorOp=stored(await tx.get(refs.operation));
      const allocation=stored(await tx.get(refs.allocation));
      const timestamp=now();
      verifyResource(resource,timestamp);verifyEvidence(es,resource);verifyAccount(as,resource);
      if(priorOp)fail();
      const a=roll(as,resource),prior={...a.reserved},revision=randomUUID();
      let receipt,outAllocation;
      if(operation==='upload') {
        if(allocation)fail();
        const budget=uploadBudget(req.bytes),cleanup=cleanupBudget(req.bytes);
        const total=planQuotaReservation(resource,prior,budget);
        receipt={...commonReceipt(resource,req,operation,revision,timestamp,budget,prior,total),
          cleanupReserved:true,cleanupAllocationRef:randomUUID(),cleanupAllocation:vector(p,cleanup)};
        outAllocation={schema:1,provider:p,account:resource.account,objectId:req.objectId,
          target:req.target,kind:req.kind,bytes:req.bytes,uploaderUid:req.uid,
          uploadReceipt:receipt,cleanupState:'held'};
        a.reserved=total;a.pendingCleanup=math(p,a.pendingCleanup,cleanup);
      } else {
        const u=original(allocation,resource,req);
        if(allocation.cleanupState!=='held')fail();
        if(operation==='read') {
          // Current audience/permission verification belongs to the calling
          // authoritative media state transaction; this issues quota only.
          const budget=readBudget(req.bytes),total=planQuotaReservation(resource,prior,budget);
          receipt=commonReceipt(resource,req,operation,revision,timestamp,budget,prior,total);
          a.reserved=total;
        } else if(operation==='cleanup') {
          const budget=cleanupBudget(req.bytes),held=vector(p,budget);
          const c=caps(resource);
          for(const k of fields(p))if(prior[k]<held[k]||a.pendingCleanup[k]<held[k]||
            (held[k]>0&&(!n(resource.usage[k]+held[k])||resource.usage[k]+held[k]>=c[k])))fail();
          if(u.cycleRef===a.cycleRef&&fields(p).some(k=>prior[k]<u.total[k]))fail();
          receipt={...commonReceipt(resource,req,operation,revision,timestamp,budget,prior,prior),
            originReservationRef:u.reservationRef,originCycleRef:u.cycleRef,
            originAllocationRef:u.cleanupAllocationRef,consumedAllocationRef:u.cleanupAllocationRef,
            cleanupReserveConsumed:true,heldBefore:held,heldAfter:zero(p)};
          if(u.cycleRef!==a.cycleRef) {
            // The aggregate was carried when each accepted cycle advanced.
            // Link this old allocation to its exact held slice in this cycle.
            const rollover={provider:p,account:resource.account,objectId:req.objectId,
              originReservationRef:u.reservationRef,originAllocationRef:u.cleanupAllocationRef,
              fromCycleRef:u.cycleRef,toCycleRef:a.cycleRef,atomic:true,durable:true,
              preallocated:true,replay:false,allocationRef:randomUUID(),ledgerRevision:revision,
              checkedAt:timestamp,budget:held};
            receipt.rollover=rollover;receipt.consumedAllocationRef=rollover.allocationRef;
          }
          a.pendingCleanup=math(p,a.pendingCleanup,held,-1);
          outAllocation={...allocation,cleanupState:'consumed',cleanupReceipt:receipt};
        } else fail();
      }
      a.revision=revision;
      // A receipt exists only after Firestore commit. No provider request in a
      // retried transaction. tx.create prevents overwrite/replay.
      tx.set(refs.account,a);
      tx.create(refs.operation,{schema:1,receipt,request:{provider:p,account:resource.account,
        objectId:req.objectId,operationId:req.operationId,target:req.target,kind:req.kind,
        ...(operation==='cleanup'?{}:{uid:req.uid,deviceId:req.deviceId,revision:req.revision})}});
      if(operation==='upload')tx.create(refs.allocation,outAllocation);
      else if(operation==='cleanup')tx.set(refs.allocation,outAllocation);
      return receipt;
    });
  }
  return Object.freeze({
    reserveUpload:(resource,request)=>transact(resource,request,'upload'),
    reserveRead:(resource,request)=>transact(resource,request,'read'),
    consumeCleanup:(resource,request)=>transact(resource,request,'cleanup'),
  });
}
// Deterministic administrative path helpers, no read or write.
export function quotaLedgerPaths(provider,account) {
  if(!RESOURCES[provider]||RESOURCES[provider].account!==account)fail();
  const key=acctKey(provider,account);
  return Object.freeze({account:prefix+'/'+key,evidence:evidencePrefix+'/'+key});
}
