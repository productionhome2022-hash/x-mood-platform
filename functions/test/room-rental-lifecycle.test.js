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
