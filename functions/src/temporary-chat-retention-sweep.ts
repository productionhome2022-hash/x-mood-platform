import { FieldValue, Timestamp, type Firestore, type DocumentReference, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { TEMPORARY_CHAT_RETENTION_MS, isTemporaryChatDeletionDue, temporaryChatExpiryAtMs } from "./chat-retention-policy";
import { backfillLegacyTemporaryChatClocks } from "./chat-text-retention-sweep";

const PAGE_SIZE = 150;
const MAX_MESSAGES = 100;
const MAX_RECEIPTS = 4;
const MAX_ASSETS = 100;
const MAX_NOTIFICATIONS_PER_PARTICIPANT = 100;
const MAX_WRITES = 450;
const KNOWN_CHILDREN = new Map([["messages",MAX_MESSAGES],["readReceipts",MAX_RECEIPTS]]);
type SafeLogger = { error(message: string, context: { errorName: string }): void };
type Counts = { chats: number; messages: number; notifications: number; mediaAssets: number; failures: number };
type Inventory = Map<string, Set<string>>;

function validDocId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && !value.includes("/");
}
function requireBounded(count: number, limit: number): void {
  if (count > limit) throw new Error("TEMPORARY_CHAT_ATOMIC_LIMIT_EXCEEDED");
}
function requireExactInventory(docs: readonly QueryDocumentSnapshot[], expected: Set<string>): void {
  if (docs.length !== expected.size || docs.some(doc => !expected.has(doc.id))) throw new Error("TEMPORARY_CHAT_DESCENDANT_INVENTORY_CHANGED");
}

/** Firestore does not support a transactional recursive descendant listing.
 * Examine every canonical child document (including non-existent parents with
 * descendants) before admission. Do not call recursiveDelete; only explicitly
 * enumerated transaction-read docs can be removed. Unknown structure blocks. */
async function inspectKnownDescendants(chatRef: DocumentReference): Promise<Inventory> {
  const inventory: Inventory = new Map([...KNOWN_CHILDREN.keys()].map(k=>[k,new Set<string>()]));
  for (const collection of await chatRef.listCollections()) {
    const limit = KNOWN_CHILDREN.get(collection.id);
    if (limit === undefined) throw new Error("TEMPORARY_CHAT_UNKNOWN_DESCENDANTS");
    const refs = await collection.listDocuments();
    requireBounded(refs.length,limit);
    for (const ref of refs) {
      if ((await ref.listCollections()).length !== 0) throw new Error("TEMPORARY_CHAT_UNKNOWN_DESCENDANTS");
      inventory.get(collection.id)!.add(ref.id);
    }
  }
  return inventory;
}
function referencedMediaIds(data: Record<string, unknown>): string[] {
  const ids = new Set<string>();
  if (validDocId(data.mediaId)) ids.add(data.mediaId);
  if (Array.isArray(data.mediaIds)) for (const id of data.mediaIds) if (validDocId(id)) ids.add(id);
  if (Array.isArray(data.attachments)) for (const item of data.attachments) {
    if (item && typeof item === "object" && validDocId((item as Record<string,unknown>).mediaId)) ids.add((item as Record<string,string>).mediaId);
  }
  return [...ids];
}

/** Bounded, all-or-none metadata finalization. Media document queueing is
 * atomic with parent/message deletion but never performs a Storage operation.
 * Existing production writers use parent transactions; unknown descendants
 * cannot be atomically enumerated, hence no unconditional recursive deletion. */
export async function finalizeTemporaryChatWithFirestore(db: Firestore, chatRef: DocumentReference): Promise<Counts> {
  const zero: Counts={chats:0,messages:0,notifications:0,mediaAssets:0,failures:0};
  const inventory=await inspectKnownDescendants(chatRef);
  return db.runTransaction(async tx=>{
    const fresh=await tx.get(chatRef);
    if (!fresh.exists) return zero;
    const chat=fresh.data()??{}, first=chat.temporaryRetentionStartedAt;
    if (chat.retentionMode!=="temporary" || chat.retentionDeletionStatus==="completed") return zero;
    if (!(first instanceof Timestamp)) throw new Error("TEMPORARY_CHAT_FIRST_MESSAGE_CLOCK_MISSING");
    if (first.toMillis()>Date.now() || !isTemporaryChatDeletionDue(chat.retentionMode,first.toMillis(),Date.now())) return zero;
    const blocked=()=>{
      tx.update(chatRef,{retentionDeletionStatus:"legal_hold_blocked",retentionDeletionCheckedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
      return zero;
    };
    if (chat.legalHoldStatus==="active") return blocked();
    const participants=chat.participantUids;
    if (!Array.isArray(participants) || participants.length!==2 || !participants.every(validDocId) || participants[0]===participants[1]) throw new Error("TEMPORARY_CHAT_PARTICIPANTS_INVALID");
    const [messages,receipts,linked]=await Promise.all([
      tx.get(chatRef.collection("messages").limit(MAX_MESSAGES+1)),
      tx.get(chatRef.collection("readReceipts").limit(MAX_RECEIPTS+1)),
      tx.get(db.collection("mediaAssets").where("linkedConversationId","==",chatRef.id).limit(MAX_ASSETS+1)),
    ]);
    requireBounded(messages.size,MAX_MESSAGES);requireBounded(receipts.size,MAX_RECEIPTS);requireBounded(linked.size,MAX_ASSETS);
    requireExactInventory(messages.docs,inventory.get("messages")!);
    requireExactInventory(receipts.docs,inventory.get("readReceipts")!);
    if ([...messages.docs,...receipts.docs].some(doc=>doc.data().legalHoldStatus==="active")) return blocked();
    const assets=new Map(linked.docs.map(doc=>[doc.id,doc]));
    const references = new Set(messages.docs.flatMap(doc=>referencedMediaIds(doc.data())));
    requireBounded(references.size,MAX_ASSETS);
    for(const id of references) if(!assets.has(id)){
      const snapshot=await tx.get(db.collection("mediaAssets").doc(id));
      if(snapshot.exists) assets.set(id,snapshot as QueryDocumentSnapshot);
    }
    requireBounded(assets.size,MAX_ASSETS);
    const dedicated=[...assets.values()].filter(doc=>{
      const asset=doc.data();
      return asset.mediaPurpose==="chat" && asset.linkedScope==="direct" && asset.linkedConversationId===chatRef.id;
    });
    if(dedicated.some(doc=>doc.data().legalHoldStatus==="active")) return blocked();
    const queued=dedicated.filter(doc=>!["self_destructed","manually_deleted"].includes(String(doc.data().status)));
    // Exact notifications only. Legacy same-ID records must not declare another chat.
    const notificationDocs=new Map<string,DocumentReference>();
    for(const uid of participants){
      const notifications=db.collection("users").doc(uid).collection("notifications");
      const page=await tx.get(notifications.where("chatId","==",chatRef.id).limit(MAX_NOTIFICATIONS_PER_PARTICIPANT+1));
      requireBounded(page.size,MAX_NOTIFICATIONS_PER_PARTICIPANT);
      if(page.docs.some(doc=>doc.data().legalHoldStatus==="active")) return blocked();
      for(const doc of page.docs) notificationDocs.set(doc.ref.path,doc.ref);
      for(const message of messages.docs){
        const legacyRef=notifications.doc(message.id);
        if(notificationDocs.has(legacyRef.path)) continue;
        const legacy=await tx.get(legacyRef);
        if(!legacy.exists) continue;
        const data=legacy.data()??{};
        if(data.chatId!==undefined && data.chatId!==null && data.chatId!==chatRef.id) continue;
        if(data.legalHoldStatus==="active") return blocked();
        notificationDocs.set(legacyRef.path,legacyRef);
      }
    }
    requireBounded(messages.size+receipts.size+queued.length+notificationDocs.size+2,MAX_WRITES);
    // All reads complete. Hold transactions touching any message/asset/parent
    // cause contention/retry; no queue/delete occurs on a failed or stale read.
    const canonical=temporaryChatExpiryAtMs(first.toMillis());
    for(const doc of queued){
      const asset=doc.data();
      const cap=asset.retentionExpiresAt instanceof Timestamp?Math.min(canonical,asset.retentionExpiresAt.toMillis()):canonical;
      tx.update(doc.ref,{status:"manual_deletion_pending",retentionExpiresAt:Timestamp.fromMillis(cap),
        manualDeletionRequestedAt:FieldValue.serverTimestamp(),deletionReason:"temporary_chat_full_expiry",updatedAt:FieldValue.serverTimestamp()});
    }
    for(const ref of notificationDocs.values())tx.delete(ref);
    for(const doc of [...messages.docs,...receipts.docs])tx.delete(doc.ref);
    const auditId=chatRef.id+"_"+first.toMillis();
    tx.set(db.collection("chatRetentionDeletionAudit").doc(auditId),{
      chatId:chatRef.id,auditId,retentionMode:"temporary",firstMessageAt:first,
      deletionStartedAt:FieldValue.serverTimestamp(),deletedAt:FieldValue.serverTimestamp(),
      deletedMessageCount:messages.size,queuedMediaCount:queued.length,
      outcome:"conversation_data_deleted_media_queued",createdAt:FieldValue.serverTimestamp(),
    },{merge:true});
    tx.delete(chatRef);
    return {chats:1,messages:messages.size,notifications:notificationDocs.size,mediaAssets:queued.length,failures:0};
  });
}
export async function runTemporaryChatRetentionSweepWithFirestore(db:Firestore,logger:SafeLogger):Promise<Counts>{
  const now=Date.now(),dueAt=Timestamp.fromMillis(now);
  const counts:Counts={chats:0,messages:0,notifications:0,mediaAssets:0,failures:await backfillLegacyTemporaryChatClocks(db)};
  let cursor:QueryDocumentSnapshot|undefined,firstCursor:QueryDocumentSnapshot|undefined;
  const seen=new Set<string>();
  while(true){
    let byCap=db.collection("directChats").where("retentionMode","==","temporary")
      .where("temporaryRetentionExpiresAt","<=",dueAt).orderBy("temporaryRetentionExpiresAt","asc").limit(PAGE_SIZE);
    if(cursor)byCap=byCap.startAfter(cursor);
    let byFirst=db.collection("directChats").where("retentionMode","==","temporary")
      .where("temporaryRetentionStartedAt","<=",Timestamp.fromMillis(now-TEMPORARY_CHAT_RETENTION_MS)).orderBy("temporaryRetentionStartedAt","asc").limit(PAGE_SIZE);
    if(firstCursor)byFirst=byFirst.startAfter(firstCursor);
    const [capPage,firstPage]=await Promise.all([byCap.get(),byFirst.get()]);
    if(!capPage.empty)cursor=capPage.docs[capPage.docs.length-1];
    if(!firstPage.empty)firstCursor=firstPage.docs[firstPage.docs.length-1];
    if(capPage.empty&&firstPage.empty)break;
    for(const doc of [...capPage.docs,...firstPage.docs]){
      if(seen.has(doc.id))continue;seen.add(doc.id);
      try{
        const result=await finalizeTemporaryChatWithFirestore(db,doc.ref);
        for(const key of Object.keys(counts) as (keyof Counts)[])counts[key]+=result[key];
      }catch(error){
        counts.failures++;
        logger.error("Temporary chat finalization failed closed; no partial deletion was committed.",{errorName:error instanceof Error?error.name:"unknown"});
      }
    }
    if(capPage.size<PAGE_SIZE&&firstPage.size<PAGE_SIZE)break;
  }
  return counts;
}
