const test = require("node:test");
const assert = require("node:assert/strict");
const { isActiveRentedPrivateRoom, areRoomCallParticipantsMembers, areDirectCallParticipantsEligible, roomCallParticipantLimit, hasExactRoomCallRentalBinding, associatedRoomCallParticipants, areRoomCallProfilesEligible } = require("../lib/room-call-policy");

function stamp(ms) { return { toMillis: () => ms }; }

const room = {
  roomId: "room-1",
  ownerUid: "owner-1",
  kind: "private",
  isRented: true,
  rentalId: "rental-1",
  status: "active",
  expiresAt: stamp(20_000),
};
const rental = {
  rentalId: "rental-1",
  roomId: "room-1",
  ownerUid: "owner-1",
  status: "active",
  expiresAt: stamp(20_000),
};

test("active private rented room with matching live rental is eligible", () => {
  assert.equal(isActiveRentedPrivateRoom(room, rental, 10_000), true);
});

test("public, non-rented, or inactive rooms are rejected", () => {
  assert.equal(isActiveRentedPrivateRoom({ ...room, kind: "public" }, rental, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom({ ...room, isRented: false }, rental, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom({ ...room, status: "closed" }, rental, 10_000), false);
});

test("missing, mismatched, or inactive rental records are rejected", () => {
  assert.equal(isActiveRentedPrivateRoom(room, null, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom(room, { ...rental, roomId: "other" }, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom(room, { ...rental, ownerUid: "other" }, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom(room, { ...rental, status: "grace_period" }, 10_000), false);
});

test("room or rental expiry at or before server time is rejected", () => {
  assert.equal(isActiveRentedPrivateRoom({ ...room, expiresAt: stamp(10_000) }, rental, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom(room, { ...rental, expiresAt: stamp(10_000) }, 10_000), false);
  assert.equal(isActiveRentedPrivateRoom({ ...room, expiresAt: null }, rental, 1), false);
});

test("malformed timestamps and invalid clocks fail closed", () => {
  assert.equal(isActiveRentedPrivateRoom({ ...room, expiresAt: { toMillis: () => { throw new Error("bad"); } } }, rental, 1), false);
  assert.equal(isActiveRentedPrivateRoom(room, rental, -1), false);
});


test("room-call membership snapshots fail closed unless every selected participant remains a member", () => {
  assert.equal(areRoomCallParticipantsMembers([{ exists: true }, { exists: true }]), true);
  assert.equal(areRoomCallParticipantsMembers([{ exists: true }, { exists: false }]), false);
  assert.equal(areRoomCallParticipantsMembers([{ exists: true }]), false);
  assert.equal(areRoomCallParticipantsMembers([]), false);
  assert.equal(areRoomCallParticipantsMembers(null), false);
  assert.equal(areRoomCallParticipantsMembers([{ exists: true }, null]), false);
});

test("direct-call relationship revalidation requires the exact current two-member chat", () => {
  const caller = { age: 30, blockedUids: [] };
  const peer = { age: 29, blockedUids: [] };
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], caller, peer), true);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "other"], caller, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller"], caller, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "caller", ["caller", "peer"], caller, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer", "other"], caller, peer), false);
});

test("direct-call relationship revalidation rejects cross-age-class and mutual blocks", () => {
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], { age: 17 }, { age: 18 }), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], { age: 17 }, { age: 16 }), true);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], { age: 30, blockedUids: ["peer"] }, { age: 29 }), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], { age: 30 }, { age: 29, blockedUids: ["caller"] }), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], { age: "30" }, { age: 29 }), false);
});

test("direct-call relationship revalidation fails closed on missing snapshots and malformed identity", () => {
  const caller = { age: 30 };
  const peer = { age: 29 };
  assert.equal(areDirectCallParticipantsEligible("", "peer", ["", "peer"], caller, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", "caller,peer", caller, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], null, peer), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], caller, null), false);
  assert.equal(areDirectCallParticipantsEligible("caller", "peer", ["caller", "peer"], [], peer), false);
});


test("group-call maxima are fixed independently of rented-room capacity", () => {
  assert.equal(roomCallParticipantLimit("audio"), 5);
  assert.equal(roomCallParticipantLimit("video"), 4);
  // Extra legacy arguments representing room capacity are intentionally ignored.
  assert.equal(roomCallParticipantLimit("audio", 2), 5);
  assert.equal(roomCallParticipantLimit("video", 2), 4);
  assert.equal(roomCallParticipantLimit("audio", 1), 5);
  assert.equal(roomCallParticipantLimit("video", 1), 4);
  assert.equal(roomCallParticipantLimit("audio", 1000), 5);
  assert.equal(roomCallParticipantLimit("video", 1000), 4);
  assert.equal(roomCallParticipantLimit("invalid"), null);
});


test("exact session rental binding rejects missing, stale, different document and re-rented room identities", () => {
  assert.equal(hasExactRoomCallRentalBinding("room-1", "rental-1", room, rental, 10000), true);
  for(const [rid,lid,rr,ll] of [["other", "rental-1", room, rental], ["room-1", "other", room, rental], ["room-1", undefined, room, rental], ["room-1", "rental-1", {...room,rentalId:"rental-2"}, {...rental,rentalId:"rental-2"}], ["room-1", "rental-1", {...room,kind:"public"},rental], ["room-1", "rental-1",room,{...rental,ownerUid:"other"}]]) {
    assert.equal(hasExactRoomCallRentalBinding(rid,lid,rr,ll,10000),false);
  }
  assert.equal(hasExactRoomCallRentalBinding("room-1","rental-1", room, rental,20000),false);
});

test("current group roster includes pending invitees and removes only rejected or departed members", () => {
  const ids=["caller","accepted","pending","rejected","left"];
  assert.deepEqual(associatedRoomCallParticipants("caller",ids,["rejected"],["left"],"audio"),["caller","accepted","pending"]);
  assert.equal(associatedRoomCallParticipants("caller",ids,[],[],"video"),null);
  assert.equal(associatedRoomCallParticipants("caller",["caller","caller"],[],[],"audio"),null);
  assert.equal(associatedRoomCallParticipants("caller",ids,["outside"],[],"audio"),null);
  assert.equal(associatedRoomCallParticipants("caller",ids,["caller"],[],"audio"),null);
});

test("all associated group accounts remain eligible including pending invitees", () => {
  const ids=["caller","accepted","pending"];
  const make=()=>ids.map(uid=>({uid,exists:true,data:{profileCompleted:true,accountStatus:"active",age:30,blockedUids:[]}}));
  assert.equal(areRoomCallProfilesEligible("caller",ids,make(),10000),true);
  for (const change of [{exists:false},{data:{profileCompleted:true,accountStatus:"suspended",age:30}},{data:{profileCompleted:false,accountStatus:"active",age:30}},{data:{profileCompleted:true,accountStatus:"active",age:17}},{data:{profileCompleted:true,accountStatus:"active",age:30,blockedUids:["caller"]}}]) {
    const profiles=make(); profiles[2]={...profiles[2],...change}; assert.equal(areRoomCallProfilesEligible("caller",ids,profiles,10000),false);
  }
  const profiles=make(); profiles[0].data.blockedUids=["pending"];assert.equal(areRoomCallProfilesEligible("caller",ids,profiles,10000),false);
  assert.equal(areRoomCallProfilesEligible("caller",ids,make().slice(0,2),10000),false);
});
