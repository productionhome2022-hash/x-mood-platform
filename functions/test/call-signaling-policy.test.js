const test = require("node:test");
const assert = require("node:assert/strict");
const { isCallMemberBusyInSession } = require("../lib/call-signaling.js");

test("caller remains reserved while a call is ringing", () => {
  assert.equal(isCallMemberBusyInSession("caller", {
    callerUid: "caller", status: "ringing", acceptedUids: [],
  }), true);
});

test("pending group invitees remain reserved from invitation through acceptance", () => {
  const pending = {
    callerUid: "caller", scope: "room", status: "ringing",
    participantUids: ["caller", "invitee"], acceptedUids: [], rejectedUids: [], leftUids: [],
  };
  assert.equal(isCallMemberBusyInSession("invitee", pending), true);
  assert.equal(isCallMemberBusyInSession("outsider", pending), false);
});

test("accepted room participants are reserved while other invitees remain pending", () => {
  const partiallyAccepted = {
    callerUid: "caller", scope: "room", status: "accepted",
    participantUids: ["caller", "accepted_member", "pending_member"],
    acceptedUids: ["accepted_member"], rejectedUids: [], leftUids: [],
  };
  assert.equal(isCallMemberBusyInSession("caller", partiallyAccepted), true);
  assert.equal(isCallMemberBusyInSession("accepted_member", partiallyAccepted), true);
  assert.equal(isCallMemberBusyInSession("pending_member", partiallyAccepted), true);
});

test("rejected or departed participants do not retain a reservation", () => {
  assert.equal(isCallMemberBusyInSession("member", {
    callerUid: "caller", status: "accepted", acceptedUids: ["member"],
    rejectedUids: ["member"], leftUids: [],
  }), false);
  assert.equal(isCallMemberBusyInSession("member", {
    callerUid: "caller", status: "accepted", acceptedUids: ["member"],
    rejectedUids: [], leftUids: ["member"],
  }), false);
});

test("terminal calls never reserve participants", () => {
  for (const status of ["rejected", "cancelled", "ended", "missed"]) {
    assert.equal(isCallMemberBusyInSession("caller", {
      callerUid: "caller", status, acceptedUids: [],
    }), false);
  }
});


test("group invitation conflict clears only on rejection departure or terminal state", () => {
  const base = {scope:"room", callerUid:"caller", participantUids:["caller","invitee"], acceptedUids:[], rejectedUids:[], leftUids:[]};
  for (const status of ["ringing", "accepted"]) {
    assert.equal(isCallMemberBusyInSession("invitee", {...base,status}), true);
    assert.equal(isCallMemberBusyInSession("invitee", {...base,status,rejectedUids:["invitee"]}), false);
    assert.equal(isCallMemberBusyInSession("invitee", {...base,status,leftUids:["invitee"]}), false);
  }
  for (const status of ["rejected", "cancelled", "ended", "missed"]) assert.equal(isCallMemberBusyInSession("invitee", {...base,status}), false);
});

test("direct-call busy semantics remain independent and unchanged", () => {
  const base = {scope:"direct", callerUid:"caller", participantUids:["caller","peer"], acceptedUids:[]};
  assert.equal(isCallMemberBusyInSession("caller", {...base,status:"ringing"}),true);
  assert.equal(isCallMemberBusyInSession("peer", {...base,status:"ringing"}),false);
  assert.equal(isCallMemberBusyInSession("peer", {...base,status:"accepted",acceptedUids:["peer"]}),true);
  assert.equal(isCallMemberBusyInSession("peer", {...base,status:"ended",acceptedUids:["peer"]}),false);
});
