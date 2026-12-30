import {createHash, randomUUID} from "node:crypto";
import {CHAT_MEDIA_RETENTION_MS, chatMediaExpiryAtMs, temporaryChatExpiryAtMs} from "./chat-retention-policy";

// Candidate only. No Cloudflare binding, Firestore IAM, deployment, or route.
type Kind = "direct-media" | "public-room-media" | "rented-room-media" | "temporary-chat";
type Exact = {ref: string; kind: Kind; generation: string; cleanupOperationId:string; mediaSentAtMs?: number;
  firstMessageAtMs?: number; mode?: "normal"|"important"|"temporary"; legalHold: boolean};
type Task = {id:string; operationId:string; exact:Exact; due:number; expires:number;
  reservation: string; dispatch: "pending"|"attempted"; execution: "pending"|"attempted"|"verified"; verifiedEvidence?:Evidence};
type Reservation = {ref:string; operationId:string; freeOnly:true; jurisdiction:"eu"; reservedUntil:number;
  queueWrite:number; queueRead:number; queueDelete:number; worker:number; canonical:number;
  providerCleanup:number; reconciliation:number; noOverage:true; heldUntilReconciled:true; independentSweepCapacityProtected:true};
type Tx = {
  exact(ref:string): Promise<Exact|null>;
  task(id:string):Promise<Task|null>;
  byOperation(operationId:string):Promise<Task|null>;
  // Must reserve account-wide free capacity across all affected quotas and
  // cycle boundaries, atomically with task creation; no implicit refill.
  // Expiry is never a refund. Keep uncertain allocations until independent
  // evidence or proven unused capacity; protect independent sweep allocations.
  // Transaction rejection MUST roll back all writes, including reservations.
  reserve(operationId:string, expires:number):Promise<Reservation|null>;
  reservation(ref:string):Promise<Reservation|null>;
  create(t:Task):void;
  update(t:Task):void;
};
type Ledger = {transaction<T>(f:(tx:Tx)=>Promise<T>):Promise<T>};
type Outcome = {status:string; deletedConfirmed:false};
type Evidence = {operationId:string; cleanupOperationId:string; generation:string; reservation:string; evidenceRef:string;
  checkedAt:number; authorized:true; originalAbsent:true; versionsAbsent:true;
  derivativesAbsent:true; previewsAbsent:true; copiesAbsent:true; referencesAbsent:true; cachesAbsent:true};
const uuid = (x:unknown):x is string => typeof x==="string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const opaque = (x:unknown):x is string => typeof x==="string" && /^[A-Za-z0-9_-]{1,128}$/.test(x);
const time = (x:unknown):x is number => typeof x==="number" && Number.isSafeInteger(x) && x>=0 && x<=Number.MAX_SAFE_INTEGER-2*CHAT_MEDIA_RETENTION_MS;
const count=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
const blocked = (status:string):Outcome => ({status,deletedConfirmed:false});
function dueAt(e:Exact, now:number):number|null {
  if(!uuid(e.ref)||!opaque(e.generation)||!opaque(e.cleanupOperationId)||typeof e.legalHold!=="boolean")return null;
  if(e.kind==="temporary-chat")return e.mode==="temporary"&&time(e.firstMessageAtMs)&&e.firstMessageAtMs<=now
    ?temporaryChatExpiryAtMs(e.firstMessageAtMs):null;
  if(!["direct-media","public-room-media","rented-room-media"].includes(e.kind)
    ||!time(e.mediaSentAtMs)||e.mediaSentAtMs>now)return null;
  if(e.kind==="direct-media"&&!["normal","important","temporary"].includes(String(e.mode)))return null;
  return chatMediaExpiryAtMs({scope:e.kind==="direct-media"?"direct":"room",mediaSentAtMs:e.mediaSentAtMs,
    retentionMode:e.mode,temporaryFirstMessageAtMs:e.firstMessageAtMs});
}
const operation=(e:Exact)=>createHash("sha256").update(JSON.stringify(["xmood-retention-queue-v1",e.kind,e.ref,e.generation])).digest("hex");
const sameExact=(a:Exact,b:Exact)=>a.ref===b.ref&&a.kind===b.kind&&a.generation===b.generation&&a.cleanupOperationId===b.cleanupOperationId&&
  a.mediaSentAtMs===b.mediaSentAtMs&&a.firstMessageAtMs===b.firstMessageAtMs&&a.mode===b.mode;
const expiresAt=(kind:Kind,due:number)=>due+(kind==="temporary-chat"?60_000:300_000);
const quota=(r:Reservation|null,expires:number,operationId:string)=>r&&r.operationId===operationId&&opaque(r.ref)&&r.freeOnly===true&&r.noOverage===true&&
  r.jurisdiction==="eu"&&r.heldUntilReconciled===true&&r.independentSweepCapacityProtected===true&&time(r.reservedUntil)&&r.reservedUntil>=expires&&
  [r.queueWrite,r.queueRead,r.queueDelete,r.worker,r.canonical,r.providerCleanup,r.reconciliation].every(count);
const signal=(x:unknown):x is {taskId:string}=>!!x&&typeof x==="object"&&!Array.isArray(x)&&
  Object.keys(x).length===1&&Object.prototype.hasOwnProperty.call(x,"taskId")&&uuid((x as {taskId?:unknown}).taskId);
const validTask=(t:Task|null,id:string,clock:number):t is Task=>!!t&&t.id===id&&uuid(id)&&opaque(t.reservation)&&
  ["pending","attempted"].includes(t.dispatch)&&["pending","attempted","verified"].includes(t.execution)&&
  dueAt(t.exact,clock)===t.due&&t.operationId===operation(t.exact)&&t.expires===expiresAt(t.exact.kind,t.due);

/** Trusted backend contracts, not implementations. Auth is bound to the exact
 * action and opaque identifier. The consumer must only act through this
 * restricted authority, not receive Firestore or provider credentials.
 * executeExact MUST converge with existing cleanup's canonical resource/operation
 * fence USING exact.cleanupOperationId, not this queue task operationId, and
 * claim atomic hold, generation and one-shot cleanup reservation before effects.
 * A separate task fence alone cannot prevent sweep races.
 */
export function makeRetentionQueueCandidate(deps:{
  ledger:Ledger; now:()=>number;
  authorize:(action:"schedule"|"dispatch"|"consume",ref:string, proof:unknown)=>Promise<boolean>;
  send:(body:{taskId:string},delaySeconds:number)=>Promise<void>;
  executeExact:(t:Readonly<Task>)=>Promise<void>;
  readIndependentEvidence:(t:Readonly<Task>)=>Promise<Evidence|null>;
  attention:(status:string,taskId:string)=>Promise<void>;
}){
  const {ledger,now,authorize,send,executeExact,readIndependentEvidence,attention}=deps;
  const report=async(status:string,id:string)=>{await attention(status,id);return blocked(status);};
  // A successful reserve followed by a failed validation must roll back, not
  // commit stranded capacity in a taskless transaction.
  const reservationRejected=Symbol("reservation-rejected");
  async function schedule(ref:string,proof:unknown):Promise<Outcome&{taskId?:string}> {
    if(!uuid(ref)||!await authorize("schedule",ref,proof))return blocked("unauthorized");
    try{return await ledger.transaction(async tx=>{
      const e=await tx.exact(ref),clock=now();
      if(!e||e.ref!==ref||!time(clock)||e.legalHold)return blocked("canonical-unavailable-or-held");
      const due=dueAt(e,clock);
      if(due===null||due<=clock)return blocked("already-due-or-invalid"); // independent reconciliation remains due
      const operationId=operation(e),old=await tx.byOperation(operationId);
      if(old){return validTask(old,old.id,now())&&sameExact(old.exact,e)&&old.due===due
        ?{...blocked("existing-task"),taskId:old.id}:blocked("operation-conflict");}
      const expires=expiresAt(e.kind,due),r=await tx.reserve(operationId,expires);
      if(!quota(r,expires,operationId)||!time(now())||now()>=due)throw reservationRejected;
      const id=randomUUID();
      tx.create({id,operationId,exact:e,due,expires,reservation:r!.ref,dispatch:"pending",execution:"pending"});
      return {...blocked("scheduled"),taskId:id};
    });}catch(e){if(e===reservationRejected)return blocked("capacity-or-clock-unavailable");throw e;}
  }
  async function dispatch(id:string,proof:unknown):Promise<Outcome>{
    if(!uuid(id)||!await authorize("dispatch",id,proof))return blocked("unauthorized");
    const claim=await ledger.transaction(async tx=>{
      const t=await tx.task(id),clock=now();
      if(!time(clock)||!validTask(t,id,clock)||t.dispatch!=="pending")return null;
      const e=await tx.exact(t.exact.ref),r=await tx.reservation(t.reservation),n=now();
      if(!e||!time(n)||e.legalHold||!sameExact(e,t.exact)||dueAt(e,n)!==t.due||
        !quota(r,t.expires,t.operationId)||r!.ref!==t.reservation||n>=t.due)return null;
      tx.update({...t,dispatch:"attempted"});return t;
    });
    if(!claim)return blocked("dispatch-denied");
    const clock=now();
    if(!time(clock)||clock>=claim.due)return report("dispatch-fenced-too-late",id);
    const delay=Math.ceil((claim.due-clock)/1000);
    if(delay>86_400)return report("delay-out-of-range",id);
    try{await send({taskId:id},delay);}catch{return report("dispatch-uncertain",id);}
    // Delivery, successful receive and physical deletion are all unproven.
    return blocked("signal-sent");
  }
  async function consume(body:unknown,proof:unknown):Promise<Outcome>{
    if(!signal(body)||!await authorize("consume",body.taskId,proof))return blocked("unauthorized-or-malformed");
    const id=body.taskId;
    const claim=await ledger.transaction(async tx=>{
      const t=await tx.task(id),clock=now();
      if(!time(clock)||!validTask(t,id,clock)||t.dispatch!=="attempted")return {status:"unknown-task"};
      if(t.execution!=="pending")return {status:"already-fenced"};
      const e=await tx.exact(t.exact.ref),r=await tx.reservation(t.reservation),n=now();
      if(!e||!time(n)||e.legalHold||!sameExact(e,t.exact)||dueAt(e,n)!==t.due)return {status:"canonical-denied"};
      if(n<t.due)return {status:"early"};
      if(n>=t.expires)return {status:"signal-expired"};
      if(!quota(r,t.expires,t.operationId)||r!.ref!==t.reservation)return {status:"capacity-denied"};
      tx.update({...t,execution:"attempted"});return {status:"claimed",task:t};
    });
    if(!claim.task)return report(claim.status,id);
    const t=claim.task,clock=now();
    if(!time(clock)||clock<t.due||clock>=t.expires)return report("execution-fence-clock-invalid",id);
    if(clock>t.due)await attention("late-deletion-open",id);
    const afterAlert=now();
    if(!time(afterAlert)||afterAlert<t.due||afterAlert>=t.expires)return report("execution-fence-clock-invalid",id);
    // Exact executor rechecks current canonical data and shared deletion fence.
    // No repeat after an ambiguous effect, including a failed receipt write.
    try{await executeExact(t);}catch{return report("effect-uncertain",id);}
    let evidence:Evidence|null;
    try{evidence=await readIndependentEvidence(t);}catch{return report("absence-unconfirmed",id);}
    const n=now();
    if(!evidence||evidence.operationId!==t.operationId||evidence.cleanupOperationId!==t.exact.cleanupOperationId||evidence.generation!==t.exact.generation||
      evidence.reservation!==t.reservation||!opaque(evidence.evidenceRef)||!time(n)||
      !time(evidence.checkedAt)||evidence.checkedAt<afterAlert||evidence.checkedAt>n||
      ![evidence.authorized,evidence.originalAbsent,evidence.versionsAbsent,evidence.derivativesAbsent,
        evidence.previewsAbsent,evidence.copiesAbsent,evidence.referencesAbsent,evidence.cachesAbsent].every(v=>v===true))
      return report("absence-unconfirmed",id);
    // Only durable independent evidence is accepted. Even here the return
    // value is deliberately not a public deletion receipt.
    const committed=await ledger.transaction(async tx=>{
      const current=await tx.task(id);
      if(!time(now())||!validTask(current,id,now())||current.execution!=="attempted"||
        current.operationId!==t.operationId||current.reservation!==t.reservation||!sameExact(current.exact,t.exact))return false;
      tx.update({...current,execution:"verified",verifiedEvidence:evidence!});return true;
    });
    if(!committed)return report("evidence-state-unconfirmed",id);
    return blocked("independent-evidence-recorded");
  }
  return Object.freeze({schedule,dispatch,consume});
}
