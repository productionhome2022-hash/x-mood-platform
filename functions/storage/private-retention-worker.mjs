import {createHash,randomUUID} from 'node:crypto';

// Server-only orchestration for the supplemental media ledger. Neither this
// module nor the injected Firestore handle discovers credentials or calls a
// provider directly. The only possible effect is the existing guarded destroy.
const COLLECTION='supplementalPrivateMediaV1';
const CANDIDATE_STATES=['cleanup-required','cleanup-pending','released','quarantined','uploading','deleting'];
const EXPLICIT=new Set(['cleanup-required','cleanup-pending']);
const EXPIRABLE=new Set(['released','quarantined','uploading']);
const MAX_BATCH=25, LEASE_MS=45_000;
const objectId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const opId=(p,o)=>createHash('sha256').update('xmood-private-retention-v1\0'+p+'\0'+o).digest('hex');
const sameLease=(a,b)=>a&&b&&['leaseId','operationId','workerId','expiresAt'].every(k=>a[k]===b[k]);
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
 async function lease(id){
  const ref=refFor(id);
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),t=snap.exists?snap.data():null,clock=now();
   if(!int(clock)||!t)return blocked('missing-record');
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
   const acquired={leaseId:randomUUID(),operationId:opId(t.provider,id),workerId,expiresAt:clock+LEASE_MS};
   tx.update(ref,{cleanupLease:acquired});
   return {status:'leased',ticket:{provider:t.provider,objectId:id,kind:t.kind,target:t.target},lease:acquired};
  });
 }
 async function start(id,expected){
  const ref=refFor(id);
  return firestore.runTransaction(async tx=>{
   const snap=await tx.get(ref),t=snap.exists?snap.data():null,clock=now();
   if(!t||!int(clock)||activeHold(t)||hasCrossedEffect(t)||!validTicket(t,id,clock)||!isDue(t,clock)||
      !sameLease(t.cleanupLease,expected)||expected.expiresAt<=clock)return blocked('lease-recheck-denied');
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
  if(verifiedCompletion(t,lease,expected,now()))return {status:'deleted-confirmed'};
  await onAttention({objectId:id,operationId:lease.operationId,reason:'physical-absence-unconfirmed'});
  return blocked('reconciliation-required');
 }
 async function processObject(id){
  const acquired=await lease(id);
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
      (cursor!==null&&!objectId(cursor)))throw Error('INVALID_RETENTION_BATCH');
  // Scan exact authoritative state collection using document-ID cursor.
  // Caller must durably carry returned cursor until exhausted, then restart.
  // No composite expiry index is assumed; actual due/hold policy is checked
  // transactionally, including immediate explicit cleanup requests.
  let query=firestore.collection(COLLECTION).where('state','in',CANDIDATE_STATES).orderBy('__name__').limit(limit);
  if(cursor!==null)query=query.startAfter(refFor(cursor));
  const page=await query.get();
  const results=[];
  for(const doc of page.docs){
   if(!objectId(doc.id))continue;
   try{results.push({objectId:doc.id,...await processObject(doc.id)});}
   catch{await onAttention({objectId:doc.id,reason:'worker-state-unavailable'});results.push({objectId:doc.id,status:'blocked',reason:'worker-state-unavailable'});}
  }
  return Object.freeze({results,nextCursor:page.size===limit?page.docs.at(-1).id:null});
 }
 return Object.freeze({processObject,runBatch});
}
