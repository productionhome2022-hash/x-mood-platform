// Local trusted server adapter; not a Worker binding, API route or IAM grant.
// The queue candidate publishes only task IDs. Its durable exact.ref must be
// the authoritative opaque supplemental object UUID (not the queue task ID).
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
function expectation(t,now,readOnly=false){
 const e=t?.exact;
 if(!e||!uuid(e.ref)||!hash(e.generation)||!hash(e.cleanupOperationId)||
   !['direct-media','public-room-media','rented-room-media'].includes(e.kind)||
   !int(e.mediaSentAtMs)||!int(t.due)||!int(t.expires)||!int(now)||t.expires!==t.due+300_000||t.due>now||(!readOnly&&now>=t.expires))
  throw Error('SUPPLEMENTAL_QUEUE_BRIDGE_DENIED');
 return Object.freeze({provider:'supabase',objectId:e.ref,operationId:e.cleanupOperationId,
   generationFingerprint:e.generation,deleteBy:t.due,sentAt:e.mediaSentAtMs,signalExpiresAt:t.expires,
   linkedScope:e.kind==='direct-media'?'direct':'room'});
}
export function makeSupplementalQueueBridge({worker,now=Date.now}){
 if(!worker||typeof worker.processObject!=='function'||typeof worker.readExactCompletion!=='function'||typeof now!=='function')
  throw Error('SUPPLEMENTAL_QUEUE_BRIDGE_DENIED');
 async function executeExact(task){
  const q=expectation(task,now());
  // Shared worker verifies expectation inside lease + start, and actual
  // Supabase service checks it again inside one-shot cleanup transaction.
  const result=await worker.processObject(q.objectId,q);
  if(result?.status!=='deleted-confirmed')throw Error('SUPPLEMENTAL_QUEUE_EFFECT_UNCONFIRMED');
 }
 async function readPersistedPartialEvidence(task){
  const q=expectation(task,now(),true);
  return worker.readExactCompletion(q.objectId,q);
 }
 // Existing narrow deletion receipt cannot prove every constitutional
 // absence field required by the queue candidate. Do not mark the queue
 // task verified or fabricate the missing previews/copies/references proof.
 async function readIndependentEvidence(task){await readPersistedPartialEvidence(task);return null;}
 return Object.freeze({executeExact,readPersistedPartialEvidence,readIndependentEvidence});
}
