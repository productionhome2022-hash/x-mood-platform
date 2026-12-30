import {createHash,randomUUID} from 'node:crypto';

// Server-only orchestration for the supplemental media ledger. Neither this
// module nor the injected Firestore handle discovers credentials or calls a
// provider directly. The only possible effect is the existing guarded destroy.
const COLLECTION='supplementalPrivateMediaV1';
const CANDIDATE_STATES=['cleanup-required','cleanup-pending','released','quarantined','uploading','deleting'];
const EXPLICIT=new Set(['cleanup-required','cleanup-pending']);
const EXPIRABLE=new Set(['released','quarantined','uploading']);
const MAX_BATCH=25, LEASE_MS=45_000;
const PAGE_LEASE_MS=120_000, MAX_CYCLE_AGE_MS=15*60_000;
// Fixed server-only checkpoint; no caller-supplied path, no auto creation.
export const PRIVATE_RETENTION_CHECKPOINT_PATH='platformSettings/supplementalPrivateRetentionSweepV1';
// Cursor is a Firestore document ID, not a provider object ID. Malformed ledger
// IDs must not wedge the scan. They never reach processObject/refFor.
const cursorId=x=>typeof x==='string'&&x.length>0&&Buffer.byteLength(x,'utf8')<=1500&&
  !x.includes('/')&&x!=='.'&&x!=='..'&&!/^__.*__$/.test(x);
const cursorValid=x=>x===null||cursorId(x);
const objectId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const opId=(p,o)=>createHash('sha256').update('xmood-private-retention-v1\0'+p+'\0'+o).digest('hex');
// The queue token is a commitment to exact raw generation/digest/deadline.
export function supplementalQueueGeneration(t){
 if(!t||t.provider!=='supabase'||!objectId(t.objectId)||typeof t.generation!=='string'||
   !t.generation.length||t.generation.length>256||!hash(t.sha256)||!int(t.deleteBy))
   throw Error('INVALID_SUPPLEMENTAL_QUEUE_GENERATION');
 return createHash('sha256').update(JSON.stringify(['xmood-supplemental-queue-generation-v1',
   t.provider,t.objectId,t.generation,t.sha256,t.deleteBy])).digest('hex');
}
const queueFields=['provider','objectId','operationId','generationFingerprint','deleteBy','sentAt','linkedScope','signalExpiresAt'];
const sameQueue=(a,b)=>a===undefined&&b===undefined||!!a&&!!b&&queueFields.every(k=>a[k]===b[k]);
const sameLease=(a,b)=>a&&b&&['leaseId','operationId','workerId','expiresAt'].every(k=>a[k]===b[k])&&sameQueue(a.queueExpected,b.queueExpected);
export function matchesSupplementalQueueExpectation(t,q,clock){
 if(!q||!t||q.provider!=='supabase'||q.provider!==t.provider||q.objectId!==t.objectId||
   !objectId(q.objectId)||!hash(q.operationId)||q.operationId!==opId(t.provider,t.objectId)||
   !int(q.deleteBy)||q.deleteBy!==t.deleteBy||q.deleteBy>clock||!int(q.sentAt)||
   q.sentAt>q.deleteBy||!int(q.signalExpiresAt)||q.signalExpiresAt!==q.deleteBy+300_000||
   !['direct','room'].includes(q.linkedScope)||
   !hash(q.generationFingerprint))return false;
 try{if(supplementalQueueGeneration(t)!==q.generationFingerprint)return false;}catch{return false;}
 // Terminal tombstones intentionally retain no target/linked content fields.
 if(t.state==='deleted')return t.cleanupLease?.operationId===q.operationId;
 return clock<q.signalExpiresAt&&['private-media','room-media','recorded-voice','recorded-video'].includes(t.kind)&&
   t.linkedScope===q.linkedScope&&t.sentAt===q.sentAt;
}
const blocked=reason=>Object.freeze({status:'blocked',reason});
function validTicket(t,id,now){
 return t&&t.objectId===id&&['supabase','tigris'].includes(t.provider)&&
  safeId(t.kind)&&safeId(t.target)&&int(t.bytes)&&t.bytes<=6_000_000&&hash(t.sha256)&&
  typeof t.generation==='string'&&t.generation.length>0&&t.generation.length<=256&&
  int(t.createdAt)&&t.createdAt<=now&&int(t.deleteBy)&&t.deleteBy>t.createdAt&&
  t.uploadReceipt?.provider===t.provider&&t.uploadReceipt?.objectId===id&&
  t.uploadReceipt?.operation==='upload'&&t.uploadReceipt?.atomic===true&&t.uploadReceipt?.durable===true&&
  t.uploadReceipt?.cleanupReserved===true&&safeId(t.uploadReceipt?.cleanupAllocationRef);
}
function isDue(t,now){
 // A still-valid upload lease may finish after a premature delete. Do not
 // start cleanup until the bounded upload lease has expired.
 if(int(t.uploadUntil)&&t.uploadUntil>now)return false;
 return EXPLICIT.has(t.state)||(EXPIRABLE.has(t.state)&&t.deleteBy<=now);
}
function activeHold(t){return t.legalHoldStatus==='active'||Boolean(t.activeLegalHoldId);}
function hasCrossedEffect(t){return t.state==='deleting'||t.cleanupLease?.attemptStartedAt!==undefined||t.cleanupReceipt!==undefined;}
function verifiedCompletion(t,lease,expected,clock){
 const p=t?.deletionReceipt;
 // Adapter must persist independent absence evidence, not infer completion
 // from a transport result, HEAD/404, generic status or caller assertion.
 return t?.state==='deleted'&&p&&p.provider===t.provider&&p.objectId===t.objectId&&
  p.cleanupOperationId===lease.operationId&&p.leaseId===lease.leaseId&&safeId(p.cleanupReservationRef)&&
  t.cleanupReceipt?.reservationRef===p.cleanupReservationRef&&t.cleanupReceipt?.operationId===lease.operationId&&
  p.generation===expected.generation&&p.sha256===expected.sha256&&
  t.generation===expected.generation&&t.sha256===expected.sha256&&
  p.authorizedListing===true&&p.objectAbsent===true&&p.derivedAbsent===true&&
  p.versionsAbsent===true&&p.cacheAbsent===true&&safeId(p.evidenceRef)&&
  int(p.checkedAt)&&p.checkedAt>=lease.attemptStartedAt&&p.checkedAt<=clock;
}

export function makePrivateRetentionWorker({firestore,storage,issueCleanupProof,now=Date.now,workerId,onAttention}){
 if(!firestore||typeof firestore.runTransaction!=='function'||typeof firestore.doc!=='function'||
    typeof firestore.collection!=='function'||!storage||typeof storage.destroy!=='function'||
    typeof issueCleanupProof!=='function'||typeof now!=='function'||!safeId(workerId)||
    typeof onAttention!=='function')throw Error('PRIVATE_RETENTION_WORKER_UNAVAILABLE');
 const refFor=id=>{if(!objectId(id))throw Error('INVALID_SUPPLEMENTAL_OBJECT_ID');return firestore.doc(COLLECTION+'/'+id);};
 async function lease(id,queueExpected){
  const ref=refFor(id);
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),t=snap.exists?snap.data():null,clock=now();
   if(!int(clock)||!t)return blocked('missing-record');
   if(queueExpected&&!matchesSupplementalQueueExpectation(t,queueExpected,clock))return blocked('queue-exact-expectation-denied');
   if(t.state==='deleted')return t.cleanupLease&&int(t.cleanupLease.attemptStartedAt)&&
      verifiedCompletion(t,t.cleanupLease,{generation:t.generation,sha256:t.sha256},clock)
      ?{status:'deleted-confirmed'}:blocked('reconciliation-required');
   if(activeHold(t))return blocked('legal-hold');
   if(hasCrossedEffect(t))return blocked('reconciliation-required');
   if(!validTicket(t,id,clock))return blocked('exact-generation-or-quota-evidence-unavailable');
   if(!isDue(t,clock))return blocked('not-due');
   const previous=t.cleanupLease;
   if(previous&&(!safeId(previous.leaseId)||!safeId(previous.workerId)||
      previous.operationId!==opId(t.provider,id)||!int(previous.expiresAt)))return blocked('lease-evidence-invalid');
   if(previous&&previous.expiresAt>clock)return blocked('lease-busy');
   const acquired={leaseId:randomUUID(),operationId:opId(t.provider,id),workerId,expiresAt:clock+LEASE_MS,
    ...(queueExpected?{queueExpected}: {})};
   tx.update(ref,{cleanupLease:acquired});
   return {status:'leased',ticket:{provider:t.provider,objectId:id,kind:t.kind,target:t.target},lease:acquired};
  });
 }
 async function start(id,expected){
  const ref=refFor(id);
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),t=snap.exists?snap.data():null,clock=now();
   if(!t||!int(clock)||activeHold(t)||hasCrossedEffect(t)||!validTicket(t,id,clock)||!isDue(t,clock)||
      !sameLease(t.cleanupLease,expected)||expected.expiresAt<=clock||
      (expected.queueExpected&&!matchesSupplementalQueueExpectation(t,expected.queueExpected,clock)))return blocked('lease-recheck-denied');
   const started={...expected,attemptStartedAt:clock};
   // Irreversible attempt fence before leaving the database. Composition
   // claimCleanup consumes the quota allocation and marks deleting itself.
   tx.update(ref,{cleanupLease:started});
   return {status:'started',lease:started,expected:{generation:t.generation,sha256:t.sha256}};
  });
 }
 async function reconcile(id,lease,expected){
  const ref=refFor(id);
  // Never perform an extra listing/read/delete here: one-shot cleanup budget
  // may already be consumed. A separate verified authority supplies durable
  // receipt or independently approved/budgeted reconciliation.
  const snapshot=await ref.get(),t=snapshot.exists?snapshot.data():null;
  if(verifiedCompletion(t,lease,expected,now())&&(!lease.queueExpected||matchesSupplementalQueueExpectation(t,lease.queueExpected,now())))return {status:'deleted-confirmed'};
  await onAttention({objectId:id,operationId:lease.operationId,reason:'physical-absence-unconfirmed'});
  return blocked('reconciliation-required');
 }
 async function processObject(id,queueExpected){
  // Copy immutable expectation before any await. The worker remains the sole
  // canonical claim path for both periodic sweep and queue.
  const expectation=queueExpected===undefined?undefined:Object.freeze(Object.fromEntries(queueFields.map(k=>[k,queueExpected?.[k]])));
  const acquired=await lease(id,expectation);
  if(acquired.status!=='leased'){
   if(acquired.reason==='reconciliation-required')await onAttention({objectId:id,reason:'prior-attempt-requires-reconciliation'});
   return acquired;
  }
  let proof;
  try{
   // Actual authenticated proof issuance is injected. It occurs before the
   // attempt fence; a failed issuance cannot consume cleanup quota.
   proof=await issueCleanupProof({...acquired.ticket,...acquired.lease});
   if(!proof||typeof proof!=='object')return blocked('system-proof-unavailable');
  }catch{return blocked('system-proof-unavailable');}
  const began=await start(id,acquired.lease);
  if(began.status!=='started')return began;
  try{await storage.destroy(proof);}catch{/* uncertain effect, never retry */}
  return reconcile(id,began.lease,began.expected);
 }
 async function runBatch({cursor=null,limit=MAX_BATCH}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_BATCH||
      !cursorValid(cursor))throw Error('INVALID_RETENTION_BATCH');
  // Scan exact authoritative state collection using document-ID cursor.
  // Caller must durably carry returned cursor until exhausted, then restart.
  // No composite expiry index is assumed; actual due/hold policy is checked
  // transactionally, including immediate explicit cleanup requests.
  let query=firestore.collection(COLLECTION).where('state','in',CANDIDATE_STATES).orderBy('__name__').limit(limit);
  if(cursor!==null)query=query.startAfter(firestore.doc(COLLECTION+'/'+cursor));
  const page=await query.get();
  if(!Array.isArray(page.docs)||page.size!==page.docs.length||page.size>limit||
    page.docs.some(doc=>!cursorId(doc.id))||
    new Set(page.docs.map(doc=>doc.id)).size!==page.docs.length||
    (cursor!==null&&page.docs.some(doc=>doc.id===cursor)))throw Error('RETENTION_PAGE_INVALID');
  const results=[];
  for(const doc of page.docs){
   if(!objectId(doc.id)){
    // Do not leak corrupt document IDs in diagnostics or send them to a provider.
    const recordFingerprint=createHash('sha256').update(doc.id).digest('hex');
    await onAttention({recordFingerprint,reason:'invalid-object-identity'});
    results.push({recordFingerprint,status:'blocked',reason:'invalid-object-identity'});
    continue;
   }
   let outcome;
   try{outcome=await processObject(doc.id);}
   catch{await onAttention({objectId:doc.id,reason:'worker-state-unavailable'});outcome=blocked('worker-state-unavailable');}
   // A valid hold is not a deletion failure; operator attention still records
   // the unresolved item. Unconfirmed effects already alert inside processObject.
   if(['legal-hold','exact-generation-or-quota-evidence-unavailable','lease-evidence-invalid',
       'system-proof-unavailable','lease-recheck-denied'].includes(outcome.reason))
     await onAttention({objectId:doc.id,reason:outcome.reason});
   results.push({objectId:doc.id,...outcome});
  }
  return Object.freeze({results,nextCursor:page.size===limit?page.docs.at(-1).id:null});
 }
 // Exact readback, no provider operation and no broad Firestore query.
 async function readExactCompletion(id,queueExpected){
  const snapshot=await refFor(id).get(),t=snapshot.exists?snapshot.data():null,clock=now();
  if(!int(clock)||!matchesSupplementalQueueExpectation(t,queueExpected,clock)||
     !int(t.cleanupLease?.attemptStartedAt)||!verifiedCompletion(t,t.cleanupLease,{generation:t.generation,sha256:t.sha256},clock))
   return null;
  const p=t.deletionReceipt;
  // Do not infer previews/copies/references from derivedAbsent. Only expose
  // the existing bounded persisted evidence contract (no user fields).
  return Object.freeze({operationId:p.cleanupOperationId,generation:t.generation,sha256:t.sha256,
    reservationRef:p.cleanupReservationRef,evidenceRef:p.evidenceRef,checkedAt:p.checkedAt,
    authorizedListing:p.authorizedListing,objectAbsent:p.objectAbsent,derivedAbsent:p.derivedAbsent,
    versionsAbsent:p.versionsAbsent,cacheAbsent:p.cacheAbsent});
 }
 return Object.freeze({processObject,runBatch,readExactCompletion});
}


/** Bounded server-only controller around the existing guarded worker. This is
 * an injected composition, not a scheduler, provider credential, deployment or
 * grant. An operator must separately initialize the exact checkpoint and prove
 * the runtime and capacity. Each page is leased before it executes; only that
 * active lease can commit its cursor. If a process crashes after an external
 * effect, a later page may rescan; per-object irreversible fences remain in
 * the worker, so ambiguous provider cleanup is never automatically repeated.
 */
export function makePrivateRetentionSweep({firestore,worker,workerId,onAttention,now=Date.now}){
 if(!firestore||typeof firestore.doc!=='function'||typeof firestore.runTransaction!=='function'||
   !worker||typeof worker.runBatch!=='function'||!safeId(workerId)||
   typeof onAttention!=='function'||typeof now!=='function')throw Error('PRIVATE_RETENTION_SWEEP_UNAVAILABLE');
 const ref=firestore.doc(PRIVATE_RETENTION_CHECKPOINT_PATH);
 const validLease=l=>l&&safeId(l.leaseId)&&safeId(l.workerId)&&safeId(l.revision)&&cursorValid(l.cursor)&&
   int(l.acquiredAt)&&int(l.expiresAt)&&l.expiresAt-l.acquiredAt===PAGE_LEASE_MS;
 const checkpoint=(s,clock)=>s&&s.schema===1&&s.scope===COLLECTION&&s.enabled===true&&
   safeId(s.initializationRef)&&safeId(s.revision)&&cursorValid(s.cursor)&&
   int(s.cycleStartedAt)&&s.cycleStartedAt<=clock&&int(s.updatedAt)&&
   s.updatedAt>=s.cycleStartedAt&&s.updatedAt<=clock&&
   (s.lastCompletedAt===null||(int(s.lastCompletedAt)&&s.lastCompletedAt<=s.updatedAt))&&
   (s.lease===null||(validLease(s.lease)&&s.lease.revision===s.revision&&s.lease.cursor===s.cursor&&
     s.lease.acquiredAt<=clock&&s.lease.acquiredAt===s.updatedAt));
 const exactLease=(a,b)=>a&&b&&['leaseId','workerId','revision','cursor','acquiredAt','expiresAt'].every(k=>a[k]===b[k]);
 async function claim(){
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),s=snap.exists?snap.data():null,clock=now();
   if(!int(clock)||!checkpoint(s,clock))return blocked('checkpoint-unavailable-or-invalid');
   if(s.lease!==null&&s.lease.expiresAt>clock)return blocked('sweep-lease-busy');
   const lease={leaseId:randomUUID(),workerId,revision:s.revision,cursor:s.cursor,acquiredAt:clock,expiresAt:clock+PAGE_LEASE_MS};
   tx.update(ref,{lease,updatedAt:clock});
   return {status:'leased',lease,cycleStartedAt:s.cycleStartedAt};
  });
 }
 async function finish(lease,page){
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),s=snap.exists?snap.data():null,clock=now();
   if(!int(clock)||!checkpoint(s,clock)||!exactLease(s.lease,lease)||lease.expiresAt<=clock)
     return blocked('sweep-lease-lost');
   const exhausted=page.nextCursor===null;
   tx.update(ref,{cursor:page.nextCursor,lease:null,updatedAt:clock,
    ...(exhausted?{lastCompletedAt:clock,cycleStartedAt:clock}:{})});
   return {status:'page-recorded',cycleCompleted:exhausted,
    cycleAgeMs:clock-s.cycleStartedAt,processed:page.results.length,releaseAuthorized:false};
  });
 }
 async function runPage({limit=5}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_BATCH)throw Error('INVALID_RETENTION_BATCH');
  const acquired=await claim();
  if(acquired.status!=='leased')return Object.freeze({...acquired,releaseAuthorized:false});
  const cycleAgeMs=now()-acquired.cycleStartedAt;
  // This is a conservative operational warning, never a four-hour deadline
  // extension or a claim that the scheduler has sufficient capacity.
  if(cycleAgeMs>MAX_CYCLE_AGE_MS)await onAttention({reason:'retention-sweep-cycle-lag',cycleAgeMs});
  let page;
  try{
   page=await worker.runBatch({cursor:acquired.lease.cursor,limit});
   if(!page||!Array.isArray(page.results)||page.results.length>limit||!cursorValid(page.nextCursor)||
     (page.nextCursor!==null&&(page.nextCursor===acquired.lease.cursor||page.results.length!==limit)))
      throw Error('RETENTION_PAGE_INVALID');
  }catch{
   await onAttention({reason:'retention-sweep-page-unconfirmed'});
   return Object.freeze({...blocked('sweep-page-unconfirmed'),releaseAuthorized:false});
  }
  const done=await finish(acquired.lease,page);
  if(done.status!=='page-recorded')await onAttention({reason:'retention-sweep-checkpoint-not-advanced'});
  return Object.freeze({...done,releaseAuthorized:false});
 }
 return Object.freeze({runPage});
}
