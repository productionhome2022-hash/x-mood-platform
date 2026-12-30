import {createHash} from 'node:crypto';

// Trusted server-side persistence only. Never expose this adapter, Firestore,
// transaction callbacks or a general DB capability to a queue Worker. There
// is no route/registration and no creation of the governing settings record.
export const RETENTION_QUEUE_LEDGER_PATH='platformSettings/supplementalRetentionQueueV1';
const fail=()=>{throw Error('RETENTION_QUEUE_DURABLE_LEDGER_DENIED');};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const data=s=>s.exists===true?s.data():null;
const own=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const required=(x,keys)=>keys.every(k=>Object.hasOwn(x,k));
const same=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
// Only the already established supplemental direct-media path is admitted.
// Room and whole temporary-chat resolution require their own proven authority.
const exactKeys=['ref','kind','generation','cleanupOperationId','mediaSentAtMs','firstMessageAtMs','mode','legalHold'];
function exactRecord(e){
 if(!own(e,exactKeys)||!uuid(e.ref)||e.kind!=='direct-media'||!hash(e.generation)||!hash(e.cleanupOperationId)||
   !int(e.mediaSentAtMs)||!['normal','important','temporary'].includes(e.mode)||typeof e.legalHold!=='boolean'||
   (e.mode==='temporary'&&(!int(e.firstMessageAtMs)||e.firstMessageAtMs>e.mediaSentAtMs))||
   (e.mode!=='temporary'&&e.firstMessageAtMs!==undefined))fail();
 return Object.freeze(Object.fromEntries(exactKeys.filter(k=>e[k]!==undefined).map(k=>[k,e[k]])));
}
const operation=e=>createHash('sha256').update(JSON.stringify(['xmood-retention-queue-v1',e.kind,e.ref,e.generation])).digest('hex');
const sharedCleanup=e=>createHash('sha256').update('xmood-private-retention-v1\0supabase\0'+e.ref).digest('hex');
const due=e=>Math.min(e.mediaSentAtMs+14_400_000,e.mode==='temporary'?e.firstMessageAtMs+14_400_000:Number.MAX_SAFE_INTEGER);
const qty=['queueWrite','queueRead','queueDelete','worker','canonical','providerCleanup','reconciliation'];
const reservationKeys=['ref','operationId','freeOnly','jurisdiction','reservedUntil',...qty,'noOverage','heldUntilReconciled','independentSweepCapacityProtected'];
function reserveRecord(r,op,expires){
 if(!own(r,reservationKeys)||!required(r,reservationKeys)||!id(r.ref)||r.operationId!==op||
   r.freeOnly!==true||r.jurisdiction!=='eu'||!int(r.reservedUntil)||r.reservedUntil<expires||
   r.noOverage!==true||r.heldUntilReconciled!==true||r.independentSweepCapacityProtected!==true||!qty.every(k=>int(r[k])))fail();
 return Object.freeze(Object.fromEntries(reservationKeys.map(k=>[k,r[k]])));
}
const evidenceKeys=['operationId','cleanupOperationId','generation','reservation','evidenceRef','checkedAt','authorized','originalAbsent','versionsAbsent','derivativesAbsent','previewsAbsent','copiesAbsent','referencesAbsent','cachesAbsent'];
function validEvidence(e,t){return own(e,evidenceKeys)&&required(e,evidenceKeys)&&e.operationId===t.operationId&&e.cleanupOperationId===t.exact.cleanupOperationId&&e.generation===t.exact.generation&&e.reservation===t.reservation&&id(e.evidenceRef)&&int(e.checkedAt)&&evidenceKeys.slice(6).every(k=>e[k]===true);}
const taskKeys=['id','operationId','exact','due','expires','reservation','dispatch','execution','verifiedEvidence'];
function taskRecord(t){
 if(!own(t,taskKeys)||!uuid(t.id)||!hash(t.operationId)||!id(t.reservation)||!int(t.due)||!int(t.expires)||
   !['pending','attempted'].includes(t.dispatch)||!['pending','attempted','verified'].includes(t.execution)||
   (t.dispatch==='pending'&&t.execution!=='pending'))fail();
 const e=exactRecord(t.exact);
 if(e.legalHold||e.cleanupOperationId!==sharedCleanup(e)||t.operationId!==operation(e)||t.due!==due(e)||t.expires!==t.due+300_000||
   (t.execution==='verified'?!validEvidence(t.verifiedEvidence,t):t.verifiedEvidence!==undefined))fail();
 return Object.freeze({...t,exact:e});
}
/** All three callbacks belong to separately approved trusted server composition.
 * resolveExact performs exact current canonical/hold read; quota authority must
 * reserve real account-wide eligible capacity inside this SAME Firestore tx
 * (or return null), and read its durable reservation for each later action.
 * This module implements neither live provider admission nor quota proof. No
 * TTL/refund/reset/delete function is supplied. Queue Worker cannot call this. */
export function makeDurableRetentionQueueLedger({firestore,resolveExactInTransaction,reserveQuotaInTransaction,readQuotaInTransaction}){
 if(!firestore||typeof firestore.doc!=='function'||typeof firestore.runTransaction!=='function'||
   ![resolveExactInTransaction,reserveQuotaInTransaction,readQuotaInTransaction].every(x=>typeof x==='function'))fail();
 const base=firestore.doc(RETENTION_QUEUE_LEDGER_PATH);
 const ref=(kind,key)=>firestore.doc(RETENTION_QUEUE_LEDGER_PATH+'/'+kind+'/'+key);
 async function transaction(f){
  if(typeof f!=='function')fail();
  return firestore.runTransaction(async tx=>{
   const settings=data(await tx.get(base));
   if(!settings||settings.schema!==1||settings.initialized!==true||settings.scope!=='supplemental-retention-task-ledger-only'||!id(settings.authorityRevision))fail();
   const readTasks=new Map(),readOperations=new Set();let currentExact=null,pendingReservation=null,quotaDenied=false,validatedReservation=null,created=false,updated=false;
   const verifyLinked=async t=>{
    const i=data(await tx.get(ref('operations',t.operationId)));
    if(!own(i,['schema','operationId','taskId','reservation'])||i.schema!==1||i.operationId!==t.operationId||i.taskId!==t.id||i.reservation!==t.reservation)fail();
    readTasks.set(t.id,t);return t;
   };
   const api={
    async exact(key){if(!uuid(key))fail();const e=await resolveExactInTransaction(tx,key);if(e===null)return null;const normalized=exactRecord(e);
     if(normalized.ref!==key||normalized.cleanupOperationId!==sharedCleanup(normalized))fail();currentExact=normalized;return normalized;},
    async task(key){if(!uuid(key))fail();const d=data(await tx.get(ref('tasks',key)));if(!d)return null;const t=taskRecord(d);if(t.id!==key)fail();return verifyLinked(t);},
    async byOperation(op){if(!hash(op))fail();const i=data(await tx.get(ref('operations',op)));if(!i){readOperations.add(op);return null;}
     if(!own(i,['schema','operationId','taskId','reservation'])||i.schema!==1||i.operationId!==op||!uuid(i.taskId)||!id(i.reservation))fail();
     const d=data(await tx.get(ref('tasks',i.taskId)));if(!d)fail();const t=taskRecord(d);
     if(t.operationId!==op||t.id!==i.taskId||t.reservation!==i.reservation)fail();readTasks.set(t.id,t);return t;},
    async reserve(op,expires){
     if(pendingReservation||!hash(op)||!readOperations.has(op)||!currentExact||currentExact.legalHold||operation(currentExact)!==op||expires!==due(currentExact)+300_000)fail();
     // quota callback must make its own real allocation atomically. No local
     // placeholder quota, no fallback on missing provider/financial proof.
     const r=await reserveQuotaInTransaction(tx,Object.freeze({operationId:op,expires}));
     if(r===null){quotaDenied=true;return null;}pendingReservation=reserveRecord(r,op,expires);return pendingReservation;},
    async reservation(key){if(!id(key))fail();const t=[...readTasks.values()].find(x=>x.reservation===key);if(!t)fail();
     const link=data(await tx.get(ref('reservations',key)));
     if(!own(link,['schema','taskId','reservation'])||link.schema!==1||link.taskId!==t.id)fail();
     const stored=reserveRecord(link.reservation,t.operationId,t.expires);
     const current=await readQuotaInTransaction(tx,key);if(current===null)return null;
     const actual=reserveRecord(current,t.operationId,t.expires);if(!same(actual,stored,reservationKeys))fail();validatedReservation=actual;return actual;},
    create(raw){
     if(created||updated||!pendingReservation||!currentExact)fail();const t=taskRecord(raw);
     if(t.reservation!==pendingReservation.ref||t.operationId!==pendingReservation.operationId||!same(t.exact,currentExact,exactKeys)||t.dispatch!=='pending'||t.execution!=='pending')fail();
     tx.create(ref('tasks',t.id),t);tx.create(ref('operations',t.operationId),{schema:1,operationId:t.operationId,taskId:t.id,reservation:t.reservation});
     tx.create(ref('reservations',t.reservation),{schema:1,taskId:t.id,reservation:pendingReservation});created=true;},
    update(raw){
     if(created||updated||pendingReservation)fail();const t=taskRecord(raw),prior=readTasks.get(t.id);
     if(!prior||!same(t,prior,['id','operationId','due','expires','reservation'])||!same(t.exact,prior.exact,exactKeys))fail();
     const allowed=prior.dispatch==='pending'&&prior.execution==='pending'&&t.dispatch==='attempted'&&t.execution==='pending'||
       prior.dispatch==='attempted'&&prior.execution==='pending'&&t.dispatch==='attempted'&&t.execution==='attempted'||
       prior.dispatch==='attempted'&&prior.execution==='attempted'&&t.dispatch==='attempted'&&t.execution==='verified';
     if(!allowed)fail();
     if(t.execution!=='verified'&&(!validatedReservation||validatedReservation.ref!==t.reservation||!currentExact||currentExact.legalHold||!same(currentExact,t.exact,exactKeys)))fail();
     tx.set(ref('tasks',t.id),t);updated=true;}
   };
   const result=await f(Object.freeze(api));
   // A callback must never commit a stranded quota reservation. Throw rolls
   // back its actual allocation and every task/index/attachment write.
   if(quotaDenied||pendingReservation&&!created)fail();return result;
  });
 }
 return Object.freeze({transaction});
}
