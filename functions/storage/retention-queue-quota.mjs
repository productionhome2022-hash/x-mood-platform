import {createHash} from 'node:crypto';
import {RETENTION_QUEUE_LEDGER_PATH} from './retention-queue-ledger.mjs';

// Exact verified account identity, not proof of a created Queue, permission,
// current allowance, region, hard delivery bound or account readback.
export const CLOUDFLARE_RETENTION_ACCOUNT='69cb2c74e4f02e4b3addb134a5ad3a63';
export const RETENTION_QUEUE_QUOTA_POLICY_PATH=RETENTION_QUEUE_LEDGER_PATH+'/quotaPolicy/current';
const DAY=86400000,HORIZON=14400000+300000,QUEUE_OPS=10000,WORKER_OPS=100000;
const opaqueId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const pos=x=>count(x)&&x>0;
const stamp=x=>pos(x)&&x<Number.MAX_SAFE_INTEGER-3*DAY;
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const data=s=>s?.exists===true?s.data():null;
const same=(a,b,fields)=>!!a&&!!b&&fields.every(k=>a[k]===b[k]);
const fail=()=>{throw Error('RETENTION_QUEUE_QUOTA_DENIED');};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fixedFlags=['actualAccountReadbackVerified','resourceBindingVerified','euExecutionAndStorageVerified',
 'noPaymentMethod','noDebt','noOverage','noPaidAddons','noUpgrade','freeHardStopVerified','allCompetingAllocationsBound',
 'futureDayCapacityPreallocated','finiteDeliveryUpperBoundVerified','independentSweepCapacityProtected','noDeadLetterOrOtherConsumers'];
const planFields=['account','queueId','queueName','workerName','jurisdiction','plan','authorityRevision','deliveryUpperBound',
 'retentionSeconds','maxPayloadBytes','maxDelaySeconds','supportPolicyRef'];
function policyValid(p,at){
 return obj(p)&&p.schema===1&&p.initialized===true&&p.enabled===true&&p.account===CLOUDFLARE_RETENTION_ACCOUNT&&
 p.plan==='Workers Free'&&p.jurisdiction==='eu'&&typeof p.queueId==='string'&&/^[a-f0-9]{32}$/.test(p.queueId)&&
 [p.queueName,p.workerName,p.authorityRevision,p.supportPolicyRef,p.evidenceRef].every(opaqueId)&&fixedFlags.every(k=>p[k]===true)&&
 p.retentionSeconds===86400&&p.maxDelaySeconds>=14400&&p.maxDelaySeconds<=86400&&Number.isSafeInteger(p.maxDelaySeconds)&&
 pos(p.maxPayloadBytes)&&p.maxPayloadBytes<=256&&p.maxPayloadBytes>=64&&
 pos(p.deliveryUpperBound)&&p.deliveryUpperBound<=64&&
 stamp(p.checkedAt)&&p.checkedAt<=at&&at-p.checkedAt<=60000&&stamp(p.validUntil)&&p.validUntil>at;
}
const policyDigest=p=>digest(planFields.map(k=>p[k]));
function daysBetween(start,end){
 if(!stamp(start)||!stamp(end)||end<start||end-start>HORIZON+DAY)fail();
 const result=[];for(let t=Math.floor(start/DAY)*DAY;t<=end;t+=DAY)result.push({key:new Date(t).toISOString().slice(0,10),start:t});
 if(result.length<1||result.length>3)fail();return result;
}
const dayPath=k=>RETENTION_QUEUE_LEDGER_PATH+'/quotaDays/'+k;
const allocationPath=id=>RETENTION_QUEUE_LEDGER_PATH+'/quotaAllocations/'+id;
function dayValid(d,day,p,at){
 return obj(d)&&d.schema===1&&d.initialized===true&&d.account===p.account&&d.day===day.key&&
 d.windowStart===day.start&&d.windowEnd===day.start+DAY&&d.authorityRevision===p.authorityRevision&&
 opaqueId(d.evidenceRef)&&d.accountWideConservativeUpperBoundVerified===true&&d.otherWorkloadsIncluded===true&&
 d.futureCapacityPreallocated===true&&stamp(d.checkedAt)&&d.checkedAt<=at&&at-d.checkedAt<=60000&&
 [d.queueCap,d.workerCap,d.queueSweepFloor,d.workerSweepFloor].every(pos)&&d.queueCap<=QUEUE_OPS&&d.workerCap<=WORKER_OPS&&
 [d.queueUsageUpperBound,d.workerUsageUpperBound,d.heldQueueOps,d.heldWorkerOps].every(count)&&
 count(d.queueUsageUpperBound+d.heldQueueOps+d.queueSweepFloor)&&d.queueUsageUpperBound+d.heldQueueOps+d.queueSweepFloor<=d.queueCap&&
 count(d.workerUsageUpperBound+d.heldWorkerOps+d.workerSweepFloor)&&d.workerUsageUpperBound+d.heldWorkerOps+d.workerSweepFloor<=d.workerCap;
}
// Firestore, storage provider cleanup, and independent reconciliation use
// different account counters/window boundaries. These allocations come from
// their own genuine constrained authority, inside the SAME transaction.
const supportFields=['ref','operationId','policyRef','reservedThrough','canonical','providerCleanup','reconciliation','evidenceRef'];
function supportValid(s,op,p,end){return obj(s)&&s.operationId===op&&s.policyRef===p.supportPolicyRef&&opaqueId(s.ref)&&opaqueId(s.evidenceRef)&&
 stamp(s.reservedThrough)&&s.reservedThrough>=end&&[s.canonical,s.providerCleanup,s.reconciliation].every(pos)&&
 s.freeOnly===true&&s.atomic===true&&s.durable===true&&s.heldUntilReconciled===true&&s.independentSweepCapacityProtected===true&&s.exactProviderWindowsVerified===true;}
const reservationFields=['ref','operationId','freeOnly','jurisdiction','reservedUntil','queueWrite','queueRead','queueDelete','worker','canonical','providerCleanup','reconciliation','noOverage','heldUntilReconciled','independentSweepCapacityProtected'];
const supportSnapshot=s=>Object.freeze(Object.fromEntries(supportFields.map(k=>[k,s[k]])));
const reservationId=operationId=>digest(['xmood-retention-cloudflare-quota-v1',CLOUDFLARE_RETENTION_ACCOUNT,operationId]);
/** Cloudflare quota holding adapter for makeDurableRetentionQueueLedger.
 * Actual account/Queue/Worker proof and independently initialized policy/day
 * records must preexist. No provider API, no implicit default budget, no
 * resource creation, no paid fallback and no generic DB authority.
 * All reads precede writes; support callbacks must use the supplied exact
 * transaction, stage their own allocation before returning and never use
 * network or a nested transaction. No refund/reconciliation implementation.
 */
export function makeCloudflareRetentionQuotaAllocator({firestore,now=Date.now,reserveSupportInTransaction,readSupportInTransaction}={}){
 if(!firestore||typeof firestore.doc!=='function'||![now,reserveSupportInTransaction,readSupportInTransaction].every(x=>typeof x==='function'))fail();
 const policyRef=firestore.doc(RETENTION_QUEUE_QUOTA_POLICY_PATH);
 async function reserveQuotaInTransaction(tx,input){
  if(!obj(input)||!hash(input.operationId)||!stamp(input.expires)||typeof tx?.get!=='function'||typeof tx.create!=='function'||typeof tx.set!=='function')fail();
  const started=now(),op=input.operationId,end=input.expires+DAY;
  if(!stamp(started)||input.expires<=started||input.expires-started>HORIZON||!stamp(end))return null;
  const id=reservationId(op),allocationRef=firestore.doc(allocationPath(id)),days=daysBetween(started,end);
  const [policyRaw,prior,...rawDays]=await Promise.all([tx.get(policyRef),tx.get(allocationRef),...days.map(d=>tx.get(firestore.doc(dayPath(d.key))))]);
  const p=data(policyRaw),at=now();
  if(!stamp(at)||at<started||Math.floor(at/DAY)!==Math.floor(started/DAY)||at>=input.expires-300000||!policyValid(p,at)||data(prior))return null;
  // Every potential UTC day is conservatively charged the full bound. Queue
  // body is <64 KB. One producer write, each possible delivery read+ack/delete,
  // plus one possible expiry delete, one producer Worker and each delivery.
  const limits={queueWrite:1,queueRead:p.deliveryUpperBound,queueDelete:p.deliveryUpperBound+1,worker:p.deliveryUpperBound+1};
  const queueOps=limits.queueWrite+limits.queueRead+limits.queueDelete,workerOps=limits.worker;
  const rows=rawDays.map(data);
  if(rows.some((d,i)=>!dayValid(d,days[i],p,at)||d.queueUsageUpperBound+d.heldQueueOps+d.queueSweepFloor+queueOps>d.queueCap||
    d.workerUsageUpperBound+d.heldWorkerOps+d.workerSweepFloor+workerOps>d.workerCap))return null;
  // This callback stages its own exact atomic support capacity. Any invalid
  // result after that MUST throw, so neither support nor Cloudflare state can
  // commit stranded allocations. It is not a provider deletion lease.
  const support=await reserveSupportInTransaction(tx,Object.freeze({operationId:op,reservedThrough:end,policyRef:p.supportPolicyRef}));
  const checked=now();
  if(!supportValid(support,op,p,end)||!stamp(checked)||checked<at||Math.floor(checked/DAY)!==Math.floor(at/DAY)||checked>=input.expires-300000||!policyValid(p,checked)||rows.some((d,i)=>!dayValid(d,days[i],p,checked)))fail();
  const reservation={ref:id,operationId:op,freeOnly:true,jurisdiction:'eu',reservedUntil:end,...limits,
   canonical:support.canonical,providerCleanup:support.providerCleanup,reconciliation:support.reconciliation,noOverage:true,
   heldUntilReconciled:true,independentSweepCapacityProtected:true};
  for(let i=0;i<days.length;i++)tx.set(firestore.doc(dayPath(days[i].key)),{...rows[i],heldQueueOps:rows[i].heldQueueOps+queueOps,heldWorkerOps:rows[i].heldWorkerOps+workerOps});
  tx.create(allocationRef,{schema:1,account:p.account,queueId:p.queueId,policyDigest:policyDigest(p),authorityRevision:p.authorityRevision,
   allocatedAt:checked,expires:input.expires,days:days.map(d=>d.key),queueOps,workerOps,reservation,support:supportSnapshot(support)});
  return Object.freeze(reservation);
 }
 async function readQuotaInTransaction(tx,id){
  if(!hash(id)||typeof tx?.get!=='function')fail();
  const [policyRaw,allocRaw]=await Promise.all([tx.get(policyRef),tx.get(firestore.doc(allocationPath(id)))]);
  const p=data(policyRaw),a=data(allocRaw),at=now(),r=a?.reservation;
  if(!stamp(at)||!policyValid(p,at)||!obj(a)||a.schema!==1||a.account!==p.account||a.queueId!==p.queueId||a.authorityRevision!==p.authorityRevision||a.policyDigest!==policyDigest(p)||
   !obj(a.support)||!opaqueId(a.support.ref)||!obj(r)||Object.keys(r).length!==reservationFields.length||reservationFields.some(k=>!Object.hasOwn(r,k))||r.ref!==id||!hash(r.operationId)||reservationId(r.operationId)!==id||
   r.freeOnly!==true||r.jurisdiction!=='eu'||r.noOverage!==true||r.heldUntilReconciled!==true||r.independentSweepCapacityProtected!==true||
   !stamp(a.allocatedAt)||a.allocatedAt>at||!stamp(a.expires)||a.expires<=at||a.expires<=a.allocatedAt||a.expires-a.allocatedAt>HORIZON||r.reservedUntil!==a.expires+DAY||
   r.queueWrite!==1||r.queueRead!==p.deliveryUpperBound||r.queueDelete!==p.deliveryUpperBound+1||r.worker!==p.deliveryUpperBound+1||
   a.queueOps!==r.queueWrite+r.queueRead+r.queueDelete||a.workerOps!==r.worker||
   ![r.canonical,r.providerCleanup,r.reconciliation].every(pos))return null;
  const days=daysBetween(a.allocatedAt,r.reservedUntil);
  if(!Array.isArray(a.days)||a.days.length!==days.length||days.some((d,i)=>d.key!==a.days[i]))return null;
  const rawDays=await Promise.all(days.map(d=>tx.get(firestore.doc(dayPath(d.key)))));
  const support=await readSupportInTransaction(tx,a.support?.ref);
  const checked=now();
  if(!stamp(checked)||checked<at||checked>=a.expires||!policyValid(p,checked)||
    !supportValid(support,r.operationId,p,r.reservedUntil)||!same(support,a.support,supportFields)||
    !same(support,r,['canonical','providerCleanup','reconciliation'])||rawDays.map(data).some((d,i)=>!dayValid(d,days[i],p,checked)||d.heldQueueOps<a.queueOps||d.heldWorkerOps<a.workerOps))return null;
  return Object.freeze(Object.fromEntries(reservationFields.map(k=>[k,r[k]])));
 }
 return Object.freeze({reserveQuotaInTransaction,readQuotaInTransaction});
}
