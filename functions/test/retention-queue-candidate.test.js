const test=require("node:test");
const assert=require("node:assert/strict");
const {makeRetentionQueueCandidate}=require("../lib/retention-queue-candidate");
const H=3600000, REF="12345678-1234-4123-8123-123456789abc";
function fixture({kind="direct-media",mode="temporary",changes={},capacity=10}={}){
 let clock=2*H, exact={ref:REF,kind,mode,generation:"g-1",cleanupOperationId:"canonical-cleanup-1",mediaSentAtMs:2*H,firstMessageAtMs:H,legalHold:false,...changes};
 const tasks=new Map(),res=new Map(),signals=[],events=[];let calls=0,sendError=false,effectError=false,proof=true,free=true,valid=true,advance=0;
 let serial=Promise.resolve();
 const ledger={transaction(f){const run=serial.then(async()=>{
 const workingTasks=structuredClone(tasks),workingRes=structuredClone(res);
 const result=await f({
   exact:async()=>structuredClone(exact),
   task:async id=>structuredClone(workingTasks.get(id)||null),
   byOperation:async op=>structuredClone([...workingTasks.values()].find(t=>t.operationId===op)||null),
   reserve:async (op,expires)=>{if(workingRes.size>=capacity)return null;let r={ref:"quota-"+(workingRes.size+1),operationId:op,freeOnly:free,jurisdiction:"eu",reservedUntil:expires,
     queueWrite:1,queueRead:1,queueDelete:1,worker:1,canonical:1,providerCleanup:1,reconciliation:1,noOverage:true,heldUntilReconciled:true,independentSweepCapacityProtected:true};workingRes.set(r.ref,r);return structuredClone(r);},
   reservation:async id=>structuredClone(workingRes.get(id)||null),
   create:t=>workingTasks.set(t.id,structuredClone(t)),update:t=>workingTasks.set(t.id,structuredClone(t)),
 });tasks.clear();res.clear();for(const [k,v] of workingTasks)tasks.set(k,v);for(const [k,v] of workingRes)res.set(k,v);return result;});serial=run.catch(()=>{});return run;}};
 const candidate=makeRetentionQueueCandidate({ledger,now:()=>clock,authorize:async()=>proof,
  send:async(body,delay)=>{signals.push({body,delay}); if(sendError)throw Error('uncertain');},
  executeExact:async()=>{calls++;if(effectError)throw Error('uncertain');},
  readIndependentEvidence:async(t)=>({operationId:t.operationId,cleanupOperationId:t.exact.cleanupOperationId,generation:t.exact.generation,reservation:t.reservation,
    evidenceRef:"abs-1",checkedAt:clock,authorized:true,originalAbsent:valid,versionsAbsent:true,derivativesAbsent:true,
    previewsAbsent:true,copiesAbsent:true,referencesAbsent:true,cachesAbsent:true}),
  attention:async(status,id)=>{events.push({status,id});clock+=advance;}});
 return {candidate,tasks,res,signals,events,setClock:t=>clock=t,change:e=>exact={...exact,...e},deny:()=>proof=false,
   exhaust:()=>free=false,sendError:()=>sendError=true,effectError:()=>effectError=true,invalidEvidence:()=>valid=false,
   advanceOnAttention:n=>advance=n,calls:()=>calls};
}
async function prepare(f){
 const s=await f.candidate.schedule(REF,"trusted");assert.equal(s.status,"scheduled");
 assert.equal((await f.candidate.dispatch(s.taskId,"trusted")).status,"signal-sent");
 return s.taskId;
}
test("earliest canonical temporary deadline, opaque payload only and no duplicate send",async()=>{
 const f=fixture(),id=await prepare(f);
 assert.deepEqual(f.signals,[{body:{taskId:id},delay:3*3600}]);
 assert.equal((await f.candidate.schedule(REF,"trusted")).taskId,id);
 assert.equal((await f.candidate.dispatch(id,"trusted")).status,"dispatch-denied");
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"early");assert.equal(f.calls(),0);
 f.setClock(5*H);
 const result=await f.candidate.consume({taskId:id},"trusted");
 assert.equal(result.status,"independent-evidence-recorded");assert.equal(result.deletedConfirmed,false);
 assert.equal(f.tasks.get(id).verifiedEvidence.originalAbsent,true);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"already-fenced");assert.equal(f.calls(),1);
});
test("rooms and temporary whole-chat derive respective authoritative deadline",async()=>{
 for(const kind of ["public-room-media","rented-room-media","temporary-chat"]){
  const f=fixture({kind}),id=await prepare(f),due=kind==="temporary-chat"?5*H:6*H;
  assert.equal(f.tasks.get(id).due,due);
 }
});
test("malformed, untrusted or future timestamps never reserve or dispatch",async()=>{
 for(const f of [fixture({changes:{mediaSentAtMs:3*H}}),fixture({changes:{firstMessageAtMs:undefined}}),fixture({kind:"story"}),fixture({changes:{legalHold:true}})]){
  assert.notEqual((await f.candidate.schedule(REF,"trusted")).status,"scheduled");assert.equal(f.tasks.size,0);
 }
 const f=fixture();f.deny();assert.equal((await f.candidate.schedule(REF,"trusted")).status,"unauthorized");
 assert.equal((await f.candidate.consume({taskId:REF,message:"not permitted"},"trusted")).status,"unauthorized-or-malformed");
});
test("free quota, EU and exact reservation mandatory before effects",async()=>{
 const missing=fixture();missing.exhaust();assert.equal((await missing.candidate.schedule(REF,"trusted")).status,"capacity-or-clock-unavailable");assert.equal(missing.res.size,0);
 const f=fixture(),id=await prepare(f);f.res.get("quota-1").jurisdiction="us";f.setClock(5*H);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"capacity-denied");assert.equal(f.calls(),0);
});
test("hold, exact generation mismatch and expired signal deny cleanup",async()=>{
 for(const [changes,delta,status] of [[{legalHold:true},0,"canonical-denied"],[{generation:"g-2"},0,"canonical-denied"],[{},300000,"signal-expired"]]){
 const f=fixture(),id=await prepare(f);f.change(changes);f.setClock(5*H+delta);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,status);assert.equal(f.calls(),0);
 }
});
test("lost dispatch never resends, independently delivered signal can be processed",async()=>{
 const f=fixture(),s=await f.candidate.schedule(REF,"trusted");f.sendError();
 assert.equal((await f.candidate.dispatch(s.taskId,"trusted")).status,"dispatch-uncertain");
 assert.equal((await f.candidate.dispatch(s.taskId,"trusted")).status,"dispatch-denied");
 assert.equal(f.signals.length,1);f.setClock(5*H);
 assert.equal((await f.candidate.consume({taskId:s.taskId},"trusted")).status,"independent-evidence-recorded");
});
test("ambiguous effect and incomplete evidence never authorize retry or completion",async()=>{
 for(const effect of ["effectError","invalidEvidence"]){
 const f=fixture(),id=await prepare(f);f[effect]();f.setClock(5*H);
 assert.notEqual((await f.candidate.consume({taskId:id},"trusted")).status,"independent-evidence-recorded");
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"already-fenced");assert.equal(f.calls(),1);
 assert.equal(f.tasks.get(id).execution,"attempted");
 }
});
test("late signals report open failure and asynchronous attention may expire claim safely",async()=>{
 const f=fixture(),id=await prepare(f);f.setClock(5*H+1);f.advanceOnAttention(300000);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"execution-fence-clock-invalid");
 assert.equal(f.calls(),0);assert.ok(f.events.some(e=>e.status==="late-deletion-open"));
});
test("concurrent delivery has one canonical cleanup effect",async()=>{
 const f=fixture(),id=await prepare(f);f.setClock(5*H);
 await Promise.all([f.candidate.consume({taskId:id},"trusted"),f.candidate.consume({taskId:id},"trusted")]);
 assert.equal(f.calls(),1);
});

test("expired uncertain task retains allocation and stops new work instead of speculative refund",async()=>{
 const f=fixture({capacity:1}),id=await prepare(f);f.effectError();f.setClock(5*H);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"effect-uncertain");
 f.setClock(6*H);f.change({generation:"g-2",cleanupOperationId:"canonical-cleanup-2",mode:"normal",mediaSentAtMs:6*H});
 assert.equal((await f.candidate.schedule(REF,"trusted")).status,"capacity-or-clock-unavailable");
 assert.equal(f.tasks.size,1);assert.equal(f.res.size,1);
});
test("canonical operation identity must match, even if queue task and generation match",async()=>{
 const f=fixture(),id=await prepare(f);f.change({cleanupOperationId:"canonical-other"});f.setClock(5*H);
 assert.equal((await f.candidate.consume({taskId:id},"trusted")).status,"canonical-denied");
 assert.equal(f.calls(),0);
});

// Model of Firestore's transaction boundary only; every durable ledger API
// below is the actual production-candidate implementation. The verified
// hosted private composition lane separately executes real local Firestore.
test("durable ledger composes queue candidate, retains reservations and rolls back an unattached allocation",async()=>{
 const {createHash,randomUUID}=require("node:crypto");
 const {makeDurableRetentionQueueLedger,RETENTION_QUEUE_LEDGER_PATH}=await import("../storage/retention-queue-ledger.mjs");
 const base=RETENTION_QUEUE_LEDGER_PATH,quota=base+"/syntheticQuota/test",clock0=2*H;
 let clock=clock0,send=0,effects=0,held=false,omitQuota=false;
 const ref=randomUUID(),gen=createHash("sha256").update("synthetic-generation").digest("hex"),cleanup=createHash("sha256").update("xmood-private-retention-v1\0supabase\0"+ref).digest("hex");
 const exact={ref,kind:"direct-media",generation:gen,cleanupOperationId:cleanup,mediaSentAtMs:clock0,firstMessageAtMs:H,mode:"temporary",legalHold:false};
 const op=createHash("sha256").update(JSON.stringify(["xmood-retention-queue-v1",exact.kind,ref,gen])).digest("hex");
 const rows=new Map([[base,{schema:1,initialized:true,scope:"supplemental-retention-task-ledger-only",authorityRevision:"local-synthetic"}],[quota,{held:0}]]);let serial=Promise.resolve();
 const firestore={doc:p=>p,runTransaction(fn){const run=serial.then(async()=>{
  const next=structuredClone(rows);let wrote=false;const tx={get:async p=>{assert.equal(wrote,false,"all reads before writes");return {exists:next.has(p),data:()=>structuredClone(next.get(p))};},
   create:(p,d)=>{assert.equal(next.has(p),false);next.set(p,structuredClone(d));wrote=true;},set:(p,d)=>{next.set(p,structuredClone(d));wrote=true;},update:(p,d)=>{assert.ok(next.has(p));next.set(p,{...next.get(p),...d});wrote=true;}};
  const out=await fn(tx);rows.clear();for(const [p,d] of next)rows.set(p,d);return out;
 });serial=run.catch(()=>{});return run;}};
 const ledger=makeDurableRetentionQueueLedger({firestore,resolveExactInTransaction:async(tx,key)=>key===ref?{...exact,legalHold:held}:null,
  reserveQuotaInTransaction:async(tx,r)=>{const q=(await tx.get(quota)).data();if(q.held)return null;
   const reservation={ref:randomUUID(),operationId:r.operationId,freeOnly:true,jurisdiction:"eu",reservedUntil:r.expires,queueWrite:1,queueRead:1,queueDelete:1,worker:1,canonical:1,providerCleanup:1,reconciliation:1,noOverage:true,heldUntilReconciled:true,independentSweepCapacityProtected:true};
   tx.update(quota,{held:1,reservation});return omitQuota?null:reservation;},
  readQuotaInTransaction:async(tx,key)=>{const q=(await tx.get(quota)).data();return q?.reservation?.ref===key?q.reservation:null;}});
 const candidate=makeRetentionQueueCandidate({ledger,now:()=>clock,authorize:async()=>true,send:async()=>{send++;},executeExact:async()=>{effects++;},readIndependentEvidence:async()=>null,attention:async()=>{}});
 omitQuota=true;assert.equal((await candidate.schedule(ref,"local")).status,"capacity-or-clock-unavailable");assert.equal(rows.get(quota).held,0);
 omitQuota=false;
 await assert.rejects(ledger.transaction(async tx=>{await tx.exact(ref);await tx.byOperation(op);await tx.reserve(op,5*H+300000);return null;}),/DENIED/);assert.equal(rows.get(quota).held,0);
 const [a,b]=await Promise.all([candidate.schedule(ref,"local"),candidate.schedule(ref,"local")]);assert.equal(a.taskId,b.taskId);const taskId=a.taskId;
 assert.equal(rows.get(quota).held,1);assert.equal(rows.get(base+"/operations/"+op).taskId,taskId);
 await assert.rejects(ledger.transaction(async tx=>{const t=await tx.task(taskId);tx.update({...t,dispatch:"attempted"});}),/DENIED/);
 held=true;assert.equal((await candidate.dispatch(taskId,"local")).status,"dispatch-denied");assert.equal(send,0);held=false;
 await Promise.all([candidate.dispatch(taskId,"local"),candidate.dispatch(taskId,"local")]);assert.equal(send,1);
 clock=5*H;await Promise.all([candidate.consume({taskId},"local"),candidate.consume({taskId},"local")]);assert.equal(effects,1);
 assert.equal(rows.get(base+"/tasks/"+taskId).execution,"attempted");assert.equal(rows.get(quota).held,1);
 assert.equal((await candidate.consume({taskId},"local")).deletedConfirmed,false);
});
