const test=require("node:test"),assert=require("node:assert/strict");
const {Timestamp}=require("firebase-admin/firestore");
const {finalizeTemporaryChatWithFirestore}=require("../lib/temporary-chat-retention-sweep");
const chatPath="directChats/local-chat",messagePath=chatPath+"/messages/first",receiptPath=chatPath+"/readReceipts/alice";
const first=Timestamp.fromMillis(Date.now()-5*3600000);
const chat={retentionMode:"temporary",temporaryRetentionStartedAt:first,participantUids:["alice","bob"]};
function fixture(records,opts={}){
 const operations=[];let calls=0;
 function ref(path){return {path,id:path.split("/").at(-1),collection:id=>query(path+"/"+id),
   async listCollections(){
     if(path===chatPath)return (opts.unknown?["messages","readReceipts","unknown"]:["messages","readReceipts"]).map(id=>query(path+"/"+id));
     return opts.nested&&path===messagePath?[query(path+"/nested")]:[];
   }};}
 function snap(path){const data=records[path];return {ref:ref(path),id:path.split("/").at(-1),exists:!!data,data:()=>data};}
 function query(path,filters=[],limit=Infinity){
   return {id:path.split("/").at(-1),path,doc:id=>ref(path+"/"+id),
     where:(field,op,value)=>query(path,[...filters,[field,value]],limit),
     limit:n=>query(path,filters,n),async listDocuments(){return Object.keys(records).filter(p=>p.startsWith(path+"/")&&p.split("/").length===path.split("/").length+1).map(ref);},
     async get(){const docs=(await this.listDocuments()).map(r=>snap(r.path)).filter(s=>filters.every(([field,value])=>s.data()[field]===value)).slice(0,limit);return {docs,size:docs.length};}};
 }
 const db={collection:query,async runTransaction(fn){calls++;if(opts.beforeTx)opts.beforeTx(records);const pending=[];
   const result=await fn({get:async target=>target.get?target.get():snap(target.path),
     update:(r,d)=>pending.push(["update",r.path,d]),delete:r=>pending.push(["delete",r.path]),set:(r,d)=>pending.push(["set",r.path,d])});
   operations.push(...pending);return result;
 }};
 return {db,chatRef:ref(chatPath),operations,calls:()=>calls};
}
test("a legal hold arriving after discovery but before transactional reads prevents all deletion/queueing",async()=>{
 const records={[chatPath]:chat,[messagePath]:{createdAt:first},[receiptPath]:{uid:"alice"}};
 const f=fixture(records,{beforeTx:r=>r[messagePath]={...r[messagePath],legalHoldStatus:"active"}});
 assert.deepEqual(await finalizeTemporaryChatWithFirestore(f.db,f.chatRef),{chats:0,messages:0,notifications:0,mediaAssets:0,failures:0});
 assert.equal(f.operations.length,1);assert.equal(f.operations[0][2].retentionDeletionStatus,"legal_hold_blocked");
});
test("atomic finalization queues only linked dedicated instance and preserves unrelated/shared assets",async()=>{
 const linked={mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:"local-chat",status:"security_approved"};
 const f=fixture({[chatPath]:chat,[messagePath]:{createdAt:first,mediaId:"asset",mediaIds:["sticker"]},[receiptPath]:{uid:"alice"},
   "mediaAssets/asset":linked,"mediaAssets/sticker":{mediaPurpose:"sticker",status:"security_approved"},
   "users/alice/notifications/first":{chatId:"local-chat"},"users/bob/notifications/first":{chatId:"other"}});
 assert.deepEqual(await finalizeTemporaryChatWithFirestore(f.db,f.chatRef),{chats:1,messages:1,notifications:1,mediaAssets:1,failures:0});
 assert.equal(f.calls(),1);assert.ok(f.operations.some(o=>o[1]==="mediaAssets/asset"&&o[2].status==="manual_deletion_pending"));
 assert.ok(!f.operations.some(o=>o[1]==="mediaAssets/sticker"||o[1]==="users/bob/notifications/first"));
 assert.ok(f.operations.some(o=>o[0]==="delete"&&o[1]===chatPath));
});
test("linked media hold prevents parent and other asset mutation regardless of stale discovery",async()=>{
 const linked={mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:"local-chat",status:"security_approved"};
 const f=fixture({[chatPath]:chat,[messagePath]:{createdAt:first,mediaId:"a"},"mediaAssets/a":linked,"mediaAssets/b":{...linked,legalHoldStatus:"active"}});
 assert.equal((await finalizeTemporaryChatWithFirestore(f.db,f.chatRef)).chats,0);
 assert.equal(f.operations.length,1);assert.equal(f.operations[0][1],chatPath);
});
test("unknown subcollections, nested descendants, and message overflow fail before mutation",async()=>{
 for(const options of [{unknown:true},{nested:true},{}]){
   const records={[chatPath]:chat,[messagePath]:{createdAt:first}};
   if(!options.unknown&&!options.nested)for(let i=0;i<101;i++)records[chatPath+"/messages/m"+i]={createdAt:first};
   const f=fixture(records,options);
   await assert.rejects(finalizeTemporaryChatWithFirestore(f.db,f.chatRef),/TEMPORARY_CHAT_(UNKNOWN_DESCENDANTS|ATOMIC_LIMIT_EXCEEDED)/);
   assert.equal(f.operations.length,0);assert.equal(f.calls(),0);
 }
});
test("canonical child membership changes between inventory and transaction fail closed",async()=>{
 const f=fixture({[chatPath]:chat,[messagePath]:{createdAt:first}},{beforeTx:r=>r[chatPath+"/messages/new"]={createdAt:first}});
 await assert.rejects(finalizeTemporaryChatWithFirestore(f.db,f.chatRef),/TEMPORARY_CHAT_DESCENDANT_INVENTORY_CHANGED/);
 assert.equal(f.operations.length,0);
});
test("current first clock not due or mode changed never deletes despite stale expiry",async()=>{
 for(const current of [{...chat,retentionMode:"normal"},{...chat,temporaryRetentionStartedAt:Timestamp.now(),temporaryRetentionExpiresAt:first}]){
   const f=fixture({[chatPath]:current,[messagePath]:{createdAt:first}});
   assert.equal((await finalizeTemporaryChatWithFirestore(f.db,f.chatRef)).chats,0);assert.equal(f.operations.length,0);
 }
});
function supplementalFixture({ticketOverride={},omitTicket=false}={}){
 const mediaId="11111111-1111-4111-8111-111111111111",objectId="22222222-2222-4222-8222-222222222222",cap=first.toMillis()+4*3600000, sentAt=first.toMillis()+1000;
 const assetPath="mediaAssets/"+mediaId,ticketPath="supplementalPrivateMediaV1/"+objectId;
 const rows={[chatPath]:chat,[messagePath]:{createdAt:Timestamp.fromMillis(sentAt),mediaId,senderUid:"alice"},
   [assetPath]:{mediaPurpose:"chat",linkedScope:"direct",linkedConversationId:"local-chat",linkedMessageId:"first",ownerUid:"alice",status:"security_approved",storageBackend:"supplemental-supabase",supplementalObjectId:objectId,mediaSentAt:Timestamp.fromMillis(sentAt),retentionExpiresAt:Timestamp.fromMillis(cap-1000)}};
 if(!omitTicket)rows[ticketPath]={provider:"supabase",objectId,canonicalAssetId:mediaId,uid:"alice",target:"local-chat",linkedScope:"direct",kind:"private-media",messageId:"first",sentAt,createdAt:sentAt-1,deleteBy:cap+5000,sha256:"a".repeat(64),generation:'"gen"',state:"released",...ticketOverride};
 return {...fixture(rows),assetPath,ticketPath,cap};
}
test("supplemental full expiry commits matching content-free closure before canonical metadata deletion",async()=>{
 const f=supplementalFixture();await finalizeTemporaryChatWithFirestore(f.db,f.chatRef);
 const a=f.operations.find(o=>o[0]==="update"&&o[1]===f.assetPath)[2];
 const t=f.operations.find(o=>o[0]==="update"&&o[1]===f.ticketPath)[2];
 const audit=f.operations.find(o=>o[0]==="set"&&o[1].startsWith("chatRetentionDeletionAudit/"))[2];
 assert.deepEqual(t.canonicalRetentionClosure,a.supplementalRetentionClosure);
 assert.equal(t.deleteBy,f.cap-1000);assert.equal(a.retentionExpiresAt.toMillis(),f.cap-1000);
 assert.equal(t.state,"cleanup-pending");assert.equal(a.status,"manual_deletion_pending");
 assert.deepEqual(audit.supplementalClosureRefs,[t.canonicalRetentionClosure.closureId]);
 assert.ok(f.operations.findIndex(o=>o[1]===f.ticketPath)<f.operations.findIndex(o=>o[0]==="delete"&&o[1]===chatPath));
 assert.equal("uid" in t.canonicalRetentionClosure,false);
});
test("supplemental full expiry rejects missing and conflicting canonical tickets without writes",async()=>{
 for(const options of [{omitTicket:true},{ticketOverride:{uid:"bob"}},{ticketOverride:{sentAt:0}}]){
  const f=supplementalFixture(options);await assert.rejects(finalizeTemporaryChatWithFirestore(f.db,f.chatRef),/SUPPLEMENTAL_TEMPORARY_CLOSURE_TICKET_BINDING_INVALID/);
  assert.deepEqual(f.operations,[]);
 }
});
test("supplemental full expiry preserves held or already fenced canonical evidence",async()=>{
 for(const ticketOverride of [{activeLegalHoldId:"hold"},{state:"deleting",cleanupLease:{attemptStartedAt:1}}]){
  const f=supplementalFixture({ticketOverride});assert.equal((await finalizeTemporaryChatWithFirestore(f.db,f.chatRef)).chats,0);
  assert.equal(f.operations.length,1);assert.equal(f.operations[0][1],chatPath);
  assert.equal(f.operations[0][2].retentionDeletionStatus,ticketOverride.activeLegalHoldId?"legal_hold_blocked":"deletion_pending");
 }
});
