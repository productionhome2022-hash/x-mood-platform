const test = require("node:test");
const assert = require("node:assert/strict");
const { Timestamp } = require("firebase-admin/firestore");
const { runChatTextRetentionSweepWithFirestore, backfillLegacyTemporaryChatClocks } = require("../lib/chat-text-retention-sweep");
const old = Timestamp.fromMillis(Date.now()-8*86400000);
const recent = Timestamp.fromMillis(Date.now()-1000);
const first = Timestamp.fromMillis(Date.now()-3*3600000);
const later = Timestamp.fromMillis(Date.now()-2*3600000);
const path = "directChats/test/messages/message";
const roomPath = "rooms/test/messages/message";
const parent = "directChats/test";
const logger = { error() {} };

// Deterministic transaction boundary test-double, not emulator/runtime evidence.
// Candidate snapshots are deliberately stale; transaction reads are current.
function fixture(records, candidates, migrations = []) {
  const ops = [];
  function ref(path) {
    return {path,id:path.split("/").at(-1),get:async()=>snap(path),
      parent:{parent:path.includes("/messages/")?ref(path.split("/").slice(0,2).join("/")):null},
      collection:key=>q(path+"/"+key)};
  }
  function snap(path, override) {
    const data = override ?? records[path];
    return {ref:ref(path),id:path.split("/").at(-1),exists:!!data,data:()=>data};
  }
  function q(path) {
    return { path, doc(id){return ref(path+"/"+id)}, where(){return this}, orderBy(){return this},
      limit(){return this}, startAfter(){return this}, async get(){
        let docs = path==="messages"?candidates.map(p=>snap(p,{createdAt:old})):
          path==="directChats"?migrations.map(p=>snap(p,{retentionMode:"temporary"})):
          Object.keys(records).filter(p=>p.startsWith(path+"/")).map(p=>snap(p));
        return {docs,size:docs.length,empty:docs.length===0};
      }};
  }
  const db = {collectionGroup:q,collection:q, async runTransaction(fn){
    const queued=[];
    const result = await fn({
      get:async target=>target.ref?target:target.get(), // real ref/query shape
      delete:r=>queued.push(["delete",r.path]),update:(r,d)=>queued.push(["update",r.path,d]),
      set:(r,d)=>queued.push(["set",r.path,d]),
    });
    ops.push(...queued);
    return result;
  }};
  return {db,ops};
}
test("stale search candidate cannot delete fresh held, changed-to-important, recent or temporary message",async()=>{
  for(const [chat,message] of [
    [{retentionMode:"normal"},{createdAt:old,legalHoldStatus:"active"}],
    [{retentionMode:"important"},{createdAt:old}],
    [{retentionMode:"normal"},{createdAt:recent}],
    [{retentionMode:"temporary"},{createdAt:old}],
    [{retentionMode:"normal",legalHoldStatus:"active"},{createdAt:old}],
  ]){
    const f=fixture({[parent]:chat,[path]:message},[path]);
    assert.deepEqual(await runChatTextRetentionSweepWithFirestore(f.db,logger),{messages:0,failures:0});
    assert.deepEqual(f.ops,[]);
  }
});
test("due message, matching notification and stale exact preview update share one transaction",async()=>{
 const f=fixture({[parent]:{retentionMode:"normal",lastMessageId:"message",lastMessageAt:old},[path]:{createdAt:old,recipientUid:"recipient"}},[path]);
 assert.deepEqual(await runChatTextRetentionSweepWithFirestore(f.db,logger),{messages:1,failures:0});
 assert.deepEqual(f.ops.map(o=>o.slice(0,2)),[["delete","users/recipient/notifications/message"],["update",parent],["delete",path]]);
 assert.ok(f.ops[1][2].lastMessagePreview);
});
test("different preview stays intact and a room hold blocks its old message",async()=>{
 const f=fixture({[parent]:{retentionMode:"normal",lastMessageId:"other",lastMessageAt:old},[path]:{createdAt:old},"rooms/test":{legalHoldStatus:"active"},[roomPath]:{createdAt:old}},[path,roomPath]);
 assert.deepEqual(await runChatTextRetentionSweepWithFirestore(f.db,logger),{messages:1,failures:0});
 assert.equal(f.ops[0][2].lastMessagePreview,undefined);
 assert.ok(!f.ops.some(o=>o[1]===roomPath));
});
test("migration repairs missing expiry from immutable first clock, never from later message",async()=>{
 const f=fixture({[parent]:{retentionMode:"temporary",temporaryRetentionStartedAt:first},[path]:{createdAt:later}},[],[parent]);
 assert.equal(await backfillLegacyTemporaryChatClocks(f.db),0);
 const update=f.ops.find(o=>o[0]==="update"&&o[1]===parent)[2];
 assert.equal(update.temporaryRetentionStartedAt,undefined);
 assert.equal(update.temporaryRetentionExpiresAt.toMillis(),first.toMillis()+4*3600000);
});
test("migration refuses a missing or mismatching original first-message identifier and malformed existing clock",async()=>{
 for(const data of [{retentionMode:"temporary",firstMessageId:"gone"},{retentionMode:"temporary",temporaryRetentionStartedAt:"invalid"}]){
   const f=fixture({[parent]:data,[path]:{createdAt:later}},[],[parent]);
   assert.equal(await backfillLegacyTemporaryChatClocks(f.db),1);
   assert.ok(!f.ops.some(o=>o[2]?.temporaryRetentionStartedAt));
 }
});
test("legacy fallback preserves an earlier expiry rather than extends it",async()=>{
 const cap=Timestamp.fromMillis(first.toMillis()+1000);
 const f=fixture({[parent]:{retentionMode:"temporary",firstMessageId:"message",temporaryRetentionExpiresAt:cap},[path]:{createdAt:first}},[],[parent]);
 assert.equal(await backfillLegacyTemporaryChatClocks(f.db),0);
 const update=f.ops.find(o=>o[0]==="update"&&o[1]===parent)[2];
 assert.equal(update.temporaryRetentionStartedAt.toMillis(),first.toMillis());
 assert.equal(update.temporaryRetentionExpiresAt.toMillis(),cap.toMillis());
});
