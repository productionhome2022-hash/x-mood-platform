const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const load=()=>import("../storage/private-retention-worker.mjs");
const provider="supabase",generation='"sha-etag"',sha256="a".repeat(64),baseTime=1800000000000;
function ticket(objectId,overrides={}){
 return {provider,objectId,kind:"private-media",target:"target",state:"released",bytes:100,generation,sha256,
  createdAt:baseTime-5*3600000,deleteBy:baseTime-3600000,uploadUntil:baseTime-4*3600000,
  uploadReceipt:{provider,objectId,operation:"upload",atomic:true,durable:true,cleanupReserved:true,cleanupAllocationRef:"allocation"},...overrides};
}
// Deterministic serialized transaction fixture; this is protocol evidence,
// not real Firestore/provider execution. No external traffic or credentials.
function fixture(records){
 let mutex=Promise.resolve(),clock=baseTime;
 const ref=id=>({id,path:"supplementalPrivateMediaV1/"+id,async get(){return snap(id)}});
 const snap=id=>({id,exists:records.has(id),data:()=>structuredClone(records.get(id))});
 function query(cursor=null,limit=25){return {where(){return this},orderBy(){return this},limit(n){return query(cursor,n)},startAfter(r){return query(r.id,limit)},async get(){
  const ids=[...records.keys()].sort().filter(id=>!cursor||id>cursor).slice(0,limit);
  return {docs:ids.map(snap),size:ids.length};
 }};}
 const db={doc:path=>ref(path.split("/").at(-1)),collection:()=>query(),runTransaction(fn){
  const next=mutex.then(async()=>{
   const mutations=[];const result=await fn({get:r=>r.get(),update:(r,patch)=>mutations.push([r.id,structuredClone(patch)])});
   for(const [id,patch] of mutations)records.set(id,{...records.get(id),...patch});
   return result;
  });
  mutex=next.catch(()=>{});return next;
 }};
 const attention=[],effects=[];
 const confirm=(id,{invalid=false}={})=>{
  const t=records.get(id),lease=t.cleanupLease;
  records.set(id,{...t,state:"deleted",cleanupReceipt:{reservationRef:"cleanup-reservation",operationId:lease.operationId},
   deletionReceipt:{provider,objectId:id,cleanupOperationId:lease.operationId,cleanupReservationRef:"cleanup-reservation",leaseId:lease.leaseId,
    generation,sha256,authorizedListing:true,objectAbsent:!invalid,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,evidenceRef:"absence-proof",checkedAt:clock}});
 };
 async function make(overrides={}){
  const {makePrivateRetentionWorker}=await load();
  return makePrivateRetentionWorker({firestore:db,workerId:"worker-a",now:()=>clock,onAttention:async p=>attention.push(p),
   issueCleanupProof:async p=>p,storage:{destroy:async proof=>{effects.push(proof);confirm(proof.objectId);}},...overrides});
 }
 return {db,records,attention,effects,confirm,make,setClock:v=>{clock=v;}};
}
test("a successful actual orchestration entry requires durable exact absence receipt; duplicate worker cannot repeat effect",async()=>{
 const id=randomUUID(),f=fixture(new Map([[id,ticket(id)]])),w=await f.make();
 assert.deepEqual(await w.processObject(id),{status:"deleted-confirmed"});
 assert.deepEqual(await w.processObject(id),{status:"deleted-confirmed"});
 assert.equal(f.effects.length,1);assert.equal(f.records.get(id).cleanupLease.attemptStartedAt,baseTime);
});
test("provider exception after attempt fence never repeats effect, even when lease expires",async()=>{
 const id=randomUUID(),f=fixture(new Map([[id,ticket(id)]]));
 const w=await f.make({storage:{destroy:async proof=>{f.effects.push(proof);throw Error("uncertain");}}});
 assert.equal((await w.processObject(id)).reason,"reconciliation-required");
 f.setClock(baseTime+100000);
 assert.equal((await w.processObject(id)).reason,"reconciliation-required");
 assert.equal(f.effects.length,1);assert.equal(f.attention.length,2);
});
test("missing or false terminal absence is never treated as success, including later terminal replay",async()=>{
 const id=randomUUID(),f=fixture(new Map([[id,ticket(id)]]));
 const w=await f.make({storage:{destroy:async proof=>{f.effects.push(proof);f.confirm(id,{invalid:true});}}});
 assert.equal((await w.processObject(id)).reason,"reconciliation-required");
 assert.equal((await w.processObject(id)).reason,"reconciliation-required");assert.equal(f.effects.length,1);
});
test("proof failure before fence is lease-recoverable; immutable operation id survives new lease",async()=>{
 const id=randomUUID(),f=fixture(new Map([[id,ticket(id)]])),bad=await f.make({issueCleanupProof:async()=>{throw Error("no authority");}});
 assert.equal((await bad.processObject(id)).reason,"system-proof-unavailable");
 const lease=f.records.get(id).cleanupLease;
 assert.equal(lease.attemptStartedAt,undefined);
 const good=await f.make({workerId:"worker-b"});
 assert.equal((await good.processObject(id)).reason,"lease-busy");
 f.setClock(baseTime+46000);
 assert.equal((await good.processObject(id)).status,"deleted-confirmed");
 assert.notEqual(f.records.get(id).cleanupLease.leaseId,lease.leaseId);
 assert.equal(f.records.get(id).cleanupLease.operationId,lease.operationId);
});
test("hold acquired after lease and before effect, future deadline, in-flight upload, unknown generation all fail closed",async()=>{
 const ids=Array.from({length:5},()=>randomUUID()),f=fixture(new Map(ids.map(id=>[id,ticket(id)])));
 const w=await f.make({issueCleanupProof:async p=>{f.records.set(p.objectId,{...f.records.get(p.objectId),legalHoldStatus:"active"});return p;}});
 assert.equal((await w.processObject(ids[0])).reason,"lease-recheck-denied");
 const g=await f.make();
 f.records.set(ids[1],ticket(ids[1],{legalHoldStatus:"active"}));
 f.records.set(ids[2],ticket(ids[2],{deleteBy:baseTime+1000}));
 f.records.set(ids[3],ticket(ids[3],{state:"uploading",uploadUntil:baseTime+1000}));
 f.records.set(ids[4],ticket(ids[4],{generation:undefined}));
 for(const id of ids.slice(1))assert.equal((await g.processObject(id)).status,"blocked");
 assert.equal(f.effects.length,0);
});
test("two workers race on same eligible object; exactly one may cross effect boundary",async()=>{
 const id=randomUUID(),f=fixture(new Map([[id,ticket(id)]])),a=await f.make(),b=await f.make({workerId:"worker-b"});
 const results=await Promise.all([a.processObject(id),b.processObject(id)]);
 assert.equal(results.filter(r=>r.status==="deleted-confirmed").length,1);assert.equal(f.effects.length,1);
});
test("bounded queue page passes cursor and only handles explicit approved cleanup or due exact ticket",async()=>{
 const ids=Array.from({length:3},()=>randomUUID()).sort();
 const f=fixture(new Map([[ids[0],ticket(ids[0],{deleteBy:baseTime+100000})],[ids[1],ticket(ids[1],{state:"cleanup-pending",deleteBy:baseTime+100000})],[ids[2],ticket(ids[2])]]));
 const w=await f.make(),a=await w.runBatch({limit:2});
 assert.equal(a.nextCursor,ids[1]);assert.equal(a.results[0].reason,"not-due");assert.equal(a.results[1].status,"deleted-confirmed");
 const b=await w.runBatch({cursor:a.nextCursor,limit:2});assert.equal(b.nextCursor,null);assert.equal(b.results[0].objectId,ids[2]);assert.equal(f.effects.length,2);
 await assert.rejects(w.runBatch({limit:26}),/INVALID_RETENTION_BATCH/);
});
test("malformed ledger identity advances cursor without provider effect or raw identifier leakage",async()=>{
 const good=randomUUID(),bad="000-corrupt-ledger",f=fixture(new Map([[bad,ticket(bad)],[good,ticket(good)]]));
 const w=await f.make();
 const a=await w.runBatch({limit:1});
 assert.equal(a.nextCursor,bad);
 assert.equal(a.results[0].reason,"invalid-object-identity");
 assert.match(a.results[0].recordFingerprint,/^[a-f0-9]{64}$/);
 assert.equal(JSON.stringify(a.results[0]).includes(bad),false);
 assert.equal(JSON.stringify(f.attention).includes(bad),false);
 assert.equal(f.effects.length,0);
 const b=await w.runBatch({cursor:a.nextCursor,limit:2});
 assert.equal(b.nextCursor,null);assert.equal(b.results[0].objectId,good);assert.equal(f.effects.length,1);
 await assert.rejects(w.runBatch({cursor:"other/collection"}),/INVALID_RETENTION_BATCH/);
});

function sweepFixture({initial=true,overrides={},runBatch}={}){
 let clock=baseTime,record=initial?{schema:1,scope:"supplementalPrivateMediaV1",enabled:true,
  initializationRef:"fixture-initial",revision:"fixture-revision",cursor:null,cycleStartedAt:clock,
  updatedAt:clock,lastCompletedAt:null,lease:null,...overrides}:null;
 let mutex=Promise.resolve();const calls=[],attention=[],writes=[];
 const ref={async get(){return{exists:record!==null,data:()=>structuredClone(record)}}};
 const firestore={doc:p=>{assert.equal(p,"platformSettings/supplementalPrivateRetentionSweepV1");return ref},runTransaction(fn){
  const next=mutex.then(async()=>{
   const mutations=[];const result=await fn({get:r=>r.get(),update:(r,patch)=>{assert.equal(r,ref);mutations.push(structuredClone(patch))}});
   for(const patch of mutations){assert.notEqual(record,null);record={...record,...patch};writes.push(patch);}
   return result;
  });mutex=next.catch(()=>{});return next;
 }};
 async function make(workerId="worker-a"){
  const {makePrivateRetentionSweep}=await load();
  return makePrivateRetentionSweep({firestore,workerId,now:()=>clock,onAttention:async p=>attention.push(p),
   worker:{runBatch:async q=>{calls.push(q);return runBatch?runBatch(q):{results:[{status:"blocked"}],nextCursor:null};}}});
 }
 return {make,calls,writes,attention,read:()=>structuredClone(record),setClock:v=>{clock=v},replace:v=>{record=v}};
}

test("sweep refuses missing, disabled, malformed or wrong-scope checkpoint without provisioning or work",async()=>{
 for(const args of [{initial:false},{overrides:{enabled:false}},{overrides:{scope:"foreign"}},{overrides:{cursor:"other/collection"}},{overrides:{lease:{spoofed:true}}},{overrides:{lastCompletedAt:baseTime+1}}]){
   const f=sweepFixture(args),w=await f.make();
   const result=await w.runPage();assert.equal(result.reason,"checkpoint-unavailable-or-invalid");
   assert.equal(result.releaseAuthorized,false);assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
 }
});

test("durable cursor resumes across workers and restarts only after exhaustion",async()=>{
 const middle="corrupt-opaque-doc";
 const f=sweepFixture({runBatch:q=>q.cursor===null?{results:[{status:"blocked"}],nextCursor:middle}:{results:[],nextCursor:null}});
 const a=await f.make(),b=await f.make("worker-b");
 const first=await a.runPage({limit:1});
 assert.equal(first.status,"page-recorded");assert.equal(first.cycleCompleted,false);assert.equal(f.read().cursor,middle);
 f.setClock(baseTime+1000);
 const last=await b.runPage({limit:1});
 assert.equal(last.cycleCompleted,true);assert.equal(f.read().cursor,null);assert.equal(f.read().lastCompletedAt,baseTime+1000);
 assert.deepEqual(f.calls,[{cursor:null,limit:1},{cursor:middle,limit:1}]);assert.equal(f.read().lease,null);
});

test("overlapping invocations cannot advance same checkpoint; crashed lease expires and resumes without advancing",async()=>{
 let resolvePage;const pending=new Promise(r=>resolvePage=r);let entered;
 const began=new Promise(r=>entered=r);
 let num=0;const f=sweepFixture({runBatch:async()=>{if(++num===1){entered();return pending;}return {results:[],nextCursor:null}}});
 const a=await f.make(),b=await f.make("worker-b"),inflight=a.runPage();
 await began;
 assert.equal((await b.runPage()).reason,"sweep-lease-busy");assert.equal(f.calls.length,1);
 f.setClock(baseTime+121000);assert.equal((await b.runPage()).status,"page-recorded");
 resolvePage({results:[{status:"blocked"},{status:"blocked"},{status:"blocked"},{status:"blocked"},{status:"blocked"}],nextCursor:randomUUID()});
 assert.equal((await inflight).reason,"sweep-lease-lost");assert.equal(f.read().cursor,null);
 assert.equal(f.read().lastCompletedAt,baseTime+121000);
 assert.ok(f.attention.some(x=>x.reason==="retention-sweep-checkpoint-not-advanced"));
});

test("failure or corrupt page cannot advance cursor; lag alert never grants release authority",async()=>{
 const previous=randomUUID();
 const f=sweepFixture({overrides:{cursor:previous,cycleStartedAt:baseTime-16*60_000},
  runBatch:async()=>({results:[{}],nextCursor:previous})});
 const a=await f.make();const result=await a.runPage({limit:1});
 assert.equal(result.reason,"sweep-page-unconfirmed");assert.equal(result.releaseAuthorized,false);
 assert.equal(f.read().cursor,previous);assert.notEqual(f.read().lease,null);
 assert.ok(f.attention.some(x=>x.reason==="retention-sweep-cycle-lag"));
 assert.ok(f.attention.some(x=>x.reason==="retention-sweep-page-unconfirmed"));
});
