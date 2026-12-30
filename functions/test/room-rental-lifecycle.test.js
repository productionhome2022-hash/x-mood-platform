"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {ROOM_RENTAL_GRACE_MS,verifiedRoomRentalLifecycleBinding,isRoomRentalLifecycleId,canRenewVerifiedRoomRental}=require("../lib/room-rental-lifecycle");
const {isActiveRentedPrivateRoom}=require("../lib/room-call-policy");
const at=n=>({toMillis:()=>n}),now=Date.now(),expiry=now+1000,roomId="room",rentalId="rental",room={roomId,rentalId,ownerUid:"payer",kind:"private",isRented:true,status:"active",expiresAt:at(expiry)},rental={roomId,rentalId,ownerUid:"payer",status:"active",expiresAt:at(expiry)};
function bind(r=room,x=rental,state="active"){return verifiedRoomRentalLifecycleBinding({roomId,rentalId,room:r,rental:x,state});}
test("rental lifecycle requires exact room, private type, receipt, current owner, status and immutable expiry",()=>{
 assert.deepEqual(bind(),{ownerUid:"payer",expiresAtMs:expiry,graceEndsAtMs:expiry+ROOM_RENTAL_GRACE_MS});
 for(const row of [{roomId:"foreign"},{rentalId:"wrong"},{kind:"public"},{isRented:false},{ownerUid:"other"},{status:"closed"},{expiresAt:at(expiry+1)}])assert.equal(bind({...room,...row}),null);
 for(const row of [{roomId:"foreign"},{rentalId:"wrong"},{ownerUid:"other"},{status:"renewed"},{expiresAt:at(expiry+1)},{currentRoomOwnerUid:"other"},{currentRoomOwnerUid:"payer"}])assert.equal(bind(room,{...rental,...row}),null);
 assert.equal(verifiedRoomRentalLifecycleBinding({roomId,rentalId,room,rental:undefined,state:"active"}),null);
 for(const id of ["a/b","a\\b","a\x01b"," room","..","",null])assert.equal(isRoomRentalLifecycleId(id),false);
});
test("transfer marker binds exact operative owner without rewriting historical payer and preserves call admission",()=>{
 const next={...room,ownerUid:"next"},receipt={...rental,currentRoomOwnerUid:"next",currentRoomOwnerTransferredAt:at(now)};
 assert.equal(bind(next,rental),null);assert.equal(bind(next,{...receipt,currentRoomOwnerTransferredAt:null}),null);
 assert.equal(bind(next,receipt).ownerUid,"next");assert.equal(receipt.ownerUid,"payer");
 assert.equal(isActiveRentedPrivateRoom(next,receipt,now),true);assert.equal(isActiveRentedPrivateRoom(next,rental,now),false);assert.equal(isActiveRentedPrivateRoom(next,{...receipt,currentRoomOwnerTransferredAt:null},now),false);
});
test("canonical grace ends at expiry plus 24h even for a historical delayed scan; missing clocks and mismatched receipts deny",()=>{
 const frozen={...room,status:"frozen",freezeExpiresAt:at(expiry+ROOM_RENTAL_GRACE_MS+30000)},grace={...rental,status:"grace_period"};
 assert.equal(bind(frozen,grace,"frozen").graceEndsAtMs,expiry+ROOM_RENTAL_GRACE_MS);
 assert.equal(bind({...frozen,freezeExpiresAt:undefined},grace,"frozen"),null);
 assert.equal(bind(frozen,{...grace,graceExpiresAt:at(expiry+ROOM_RENTAL_GRACE_MS+1)},"frozen"),null);
 assert.equal(bind(frozen,{...grace,graceExpiresAt:at(expiry+ROOM_RENTAL_GRACE_MS)},"frozen").graceEndsAtMs,expiry+ROOM_RENTAL_GRACE_MS);
});

test("new renewal charge denies exactly at authoritative grace deadline and binds the operative owner and prior expiry",()=>{
 const binding=bind();assert.equal(canRenewVerifiedRoomRental(binding,"payer",expiry,expiry+ROOM_RENTAL_GRACE_MS-1),true);
 for(const clock of [expiry+ROOM_RENTAL_GRACE_MS,expiry+ROOM_RENTAL_GRACE_MS+1,NaN])assert.equal(canRenewVerifiedRoomRental(binding,"payer",expiry,clock),false);
 assert.equal(canRenewVerifiedRoomRental(binding,"wrong",expiry,now),false);assert.equal(canRenewVerifiedRoomRental(binding,"payer",expiry+1,now),false);assert.equal(canRenewVerifiedRoomRental(null,"payer",expiry,now),false);
 const transferred=bind({...room,ownerUid:"next"},{...rental,currentRoomOwnerUid:"next",currentRoomOwnerTransferredAt:at(now)});assert.equal(canRenewVerifiedRoomRental(transferred,"next",expiry,now),true);assert.equal(canRenewVerifiedRoomRental(transferred,"payer",expiry,now),false);
});

const {ROOM_RENTAL_LIFECYCLE_PAGE_SIZE,scanDueRoomRentals}=require("../lib/room-rental-lifecycle");
test("rental scan pages past a full rejected batch in BOTH phases using independent snapshot cursors and one cutoff",async()=>{
 const size=ROOM_RENTAL_LIFECYCLE_PAGE_SIZE,cutoff=1_800_000_000_000;
 assert.equal(size,100);
 // All rows have the same expiry: a cursor on expiry only would skip the
 // eligible target. The injected query adapter must receive the exact last
 // snapshot and fixed phase cutoff, not an offset or a successful row.
 const rows=Object.fromEntries(["active","frozen"].map(phase=>[phase,Array.from({length:size+1},(_,i)=>({id:phase+String(i).padStart(3,"0"),expiry:cutoff-ROOM_RENTAL_GRACE_MS,eligible:i===size}))]));
 const queries=[],attempted=[],reports=[];
 const result=await scanDueRoomRentals({cutoffMs:cutoff,
  listPage:async(phase,at,after,limit)=>{queries.push({phase,at,after,limit});const start=after===undefined?0:rows[phase].indexOf(after)+1;assert.ok(start>=0);return rows[phase].slice(start,start+limit);},
  transition:async(row,phase)=>{attempted.push(row.id);return row.eligible?"transitioned":"blocked";},
  report:(phase,failure,id)=>reports.push({phase,failure,id}),
 });
 assert.deepEqual(queries.map(x=>[x.phase,x.at,x.after?.id,x.limit]),[
  ["active",cutoff,undefined,size],["active",cutoff,rows.active[size-1].id,size],
  ["frozen",cutoff-ROOM_RENTAL_GRACE_MS,undefined,size],["frozen",cutoff-ROOM_RENTAL_GRACE_MS,rows.frozen[size-1].id,size],
 ]);
 for(const phase of ["active","frozen"]){
  assert.deepEqual(result[phase],{pages:2,candidates:size+1,transitioned:1,blocked:size,stale:0,failures:0,scanComplete:true});
  assert.ok(attempted.includes(rows[phase][size].id));
 }
 assert.equal(reports.length,size*2);assert.ok(reports.every(r=>r.failure==="binding_blocked"));
});

test("candidate failure does not abort later rows or the closing phase; true errors are recorded and retried on next scan",async()=>{
 const cutoff=1_800_000_000_000,active=[{id:"bad"},{id:"good"},{id:"stale"}],frozen=[{id:"close"}];
 const reports=[],attempted=[];let fail=true;
 const args={cutoffMs:cutoff,listPage:async phase=>phase==="active"?active:frozen,
  transition:async row=>{attempted.push(row.id);if(row.id==="bad"&&fail)throw new TypeError("private must not be logged");return row.id==="stale"?"stale":"transitioned";},
  report:(...args)=>reports.push(args)};
 const first=await scanDueRoomRentals(args);
 assert.deepEqual(attempted,["bad","good","stale","close"]);
 assert.deepEqual(first.active,{pages:1,candidates:3,transitioned:1,blocked:0,stale:1,failures:1,scanComplete:true});
 assert.equal(first.frozen.transitioned,1);
 assert.deepEqual(reports,[["active","transition_failed","bad","TypeError"]]);
 fail=false;attempted.length=0;reports.length=0;
 const second=await scanDueRoomRentals(args);assert.equal(second.active.failures,0);assert.equal(second.active.transitioned,2);
 assert.ok(attempted.includes("bad"));assert.equal(reports.length,0);
});

test("query and cursor failures terminate the affected phase without an infinite loop and still run the other phase",async()=>{
 const cutoff=1_800_000_000_000,size=ROOM_RENTAL_LIFECYCLE_PAGE_SIZE;
 const rows=Array.from({length:size},(_,i)=>({id:"repeat"+i}));
 const reports=[],queries=[];
 const result=await scanDueRoomRentals({cutoffMs:cutoff,
  listPage:async(phase,at,after)=>{queries.push([phase,after?.id]);if(phase==="frozen")throw new Error("private");return rows;},
  transition:async()=>"blocked",
  report:(...args)=>reports.push(args),
 });
 assert.deepEqual(queries,[["active",undefined],["active",rows[size-1].id],["frozen",undefined]]);
 assert.equal(result.active.candidates,size);assert.equal(result.active.scanComplete,false);assert.equal(result.active.failures,1);
 assert.equal(result.frozen.scanComplete,false);assert.equal(result.frozen.failures,1);
 assert.ok(reports.some(r=>r[1]==="cursor_stalled"&&r[2]===rows[size-1].id));
 assert.ok(reports.some(r=>r[0]==="frozen"&&r[1]==="query_failed"&&r[3]==="Error"));
 await assert.rejects(()=>scanDueRoomRentals({cutoffMs:NaN}),/INVALID_ROOM_RENTAL_SCAN_CLOCK/);
});

test("duplicate candidates never execute twice in one phase, malformed oversized pages fail closed",async()=>{
 const size=ROOM_RENTAL_LIFECYCLE_PAGE_SIZE,cutoff=1_800_000_000_000;
 const first=Array.from({length:size},(_,i)=>({id:"first"+i})),seen=[],failure=[];
 const result=await scanDueRoomRentals({cutoffMs:cutoff,
  listPage:async(phase,_,after)=>phase==="frozen"?Array.from({length:size+1},(_,i)=>({id:"bad"+i})):after?[first[0],{id:"new"}]:first,
  transition:async row=>{seen.push(row.id);return "transitioned";},
  report:(...args)=>failure.push(args),
 });
 assert.equal(seen.length,size+1);assert.equal(new Set(seen).size,seen.length);
 assert.equal(result.active.scanComplete,true);assert.equal(result.active.transitioned,size+1);
 assert.equal(result.frozen.candidates,0);assert.equal(result.frozen.scanComplete,false);assert.equal(result.frozen.failures,1);
 assert.deepEqual(failure,[["frozen","invalid_page"]]);
});

test("scheduler query uses the tracked composite index and exact snapshot cursor; no success claim after partial scan",()=>{
 const fs=require("node:fs"),path=require("node:path"),root=path.resolve(__dirname,"../..");
 const index=JSON.parse(fs.readFileSync(path.join(root,"firestore.indexes.json"),"utf8"));
 assert.ok(index.indexes.some(entry=>entry.collectionGroup==="rooms"&&entry.queryScope==="COLLECTION"&&
  JSON.stringify(entry.fields)===JSON.stringify([
   {fieldPath:"isRented",order:"ASCENDING"},{fieldPath:"status",order:"ASCENDING"},{fieldPath:"expiresAt",order:"ASCENDING"},
  ])),"Firestore adds the final __name__ ASC ordering implicitly");
 const source=fs.readFileSync(path.join(root,"functions/src/index.ts"),"utf8"),start=source.indexOf("export const processExpiredRoomRentals ="),end=source.indexOf("/** Public member-facing package catalogue",start);
 const scheduler=source.slice(start,end);
 assert.match(scheduler,/cutoffMs:now\.toMillis\(\)/);
 assert.match(scheduler,/where\("isRented","==",true\)[\s\S]*where\("status","==",state\)\.where\("expiresAt","<=",Timestamp\.fromMillis\(cutoffMs\)\)/);
 assert.match(scheduler,/orderBy\("expiresAt","asc"\)\.orderBy\(FieldPath\.documentId\(\),"asc"\)\.limit\(limit\)/);
 assert.match(scheduler,/query=query\.startAfter\(cursor\)/);
 assert.doesNotMatch(scheduler,/\.limit\(100\)\.get\(/);
 assert.match(scheduler,/if\(result\.active\.failures\|\|result\.frozen\.failures\|\|!result\.active\.scanComplete\|\|!result\.frozen\.scanComplete\)[\s\S]*throw new Error\("ROOM_RENTAL_LIFECYCLE_SCAN_INCOMPLETE"\)/);
 assert.match(scheduler,/scan completed with unresolved bindings/);
});
