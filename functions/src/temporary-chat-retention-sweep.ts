import { createHash } from "node:crypto";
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
const SUPPLEMENTAL_COLLECTION = "supplementalPrivateMediaV1";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const GENERATION = /^"[A-Za-z0-9_-]{1,128}"$/;
function activeRetentionHold(data: Record<string, unknown> | undefined): boolean {
  return data?.legalHoldStatus === "active" || Boolean(data?.activeLegalHoldId);
}
function exactClosureId(fields: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(["xmood-supplemental-temporary-closure-v1", ...fields])).digest("hex");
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
    if (activeRetentionHold(chat)) return blocked();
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
    if ([...messages.docs,...receipts.docs].some(doc=>activeRetentionHold(doc.data()))) return blocked();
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
    if(dedicated.some(doc=>activeRetentionHold(doc.data()))) return blocked();
    const queued=dedicated.filter(doc=>!["self_destructed","manually_deleted"].includes(String(doc.data().status)));
    // A linked supplemental provider ticket must be reconciled in THIS
    // transaction before deleting canonical chat/message metadata. The
    // later worker may rely on closure proof, not absence-as-no-hold.
    const canonical=temporaryChatExpiryAtMs(first.toMillis());
    const auditId=chatRef.id+"_"+first.toMillis();
    const closureClock=Date.now();
    const supplementalClosures: Array<{
      assetRef: DocumentReference; ticketRef: DocumentReference; cap: number;
      closure: Record<string, unknown>; closureId: string;
    }>=[];
    for(const doc of queued){
      const asset=doc.data();
      if(asset.storageBackend!=="supplemental-supabase") continue;
      const objectId=asset.supplementalObjectId;
      if(typeof objectId!=="string"||!UUID.test(objectId)||!UUID.test(doc.id)||
         !validDocId(asset.linkedMessageId)||!validDocId(asset.ownerUid)||
         !(asset.mediaSentAt instanceof Timestamp)||!(asset.retentionExpiresAt instanceof Timestamp))
        throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_CANONICAL_ASSET_INVALID");
      const message=messages.docs.find(x=>x.id===asset.linkedMessageId);
      if(!message||message.data().mediaId!==doc.id||message.data().senderUid!==asset.ownerUid||
         !(message.data().createdAt instanceof Timestamp)||message.data().createdAt.toMillis()!==asset.mediaSentAt.toMillis())
        throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_MESSAGE_BINDING_INVALID");
      const ticketRef=db.collection(SUPPLEMENTAL_COLLECTION).doc(objectId);
      const snap=await tx.get(ticketRef),ticket=snap.data();
      if(!snap.exists||!ticket||ticket.provider!=="supabase"||ticket.objectId!==objectId||
         ticket.canonicalAssetId!==doc.id||ticket.uid!==asset.ownerUid||
         ticket.target!==chatRef.id||ticket.linkedScope!=="direct"||
         !["private-media","recorded-voice","recorded-video"].includes(String(ticket.kind))||
         ticket.messageId!==message.id||ticket.sentAt!==asset.mediaSentAt.toMillis()||
         !Number.isSafeInteger(ticket.createdAt)||ticket.createdAt>ticket.sentAt||
         !Number.isSafeInteger(ticket.deleteBy)||ticket.deleteBy<=ticket.createdAt||
         typeof ticket.sha256!=="string"||!SHA256.test(ticket.sha256)||
         typeof ticket.generation!=="string"||!GENERATION.test(ticket.generation)||
         ticket.canonicalRetentionClosure!==undefined||asset.supplementalRetentionClosure!==undefined)
        throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_TICKET_BINDING_INVALID");
      if(activeRetentionHold(ticket)) return blocked();
      // An already fenced provider effect must reconcile before this metadata
      // disappears. Access remains expired independently of a successful sweep.
      if(ticket.state==="deleting"||ticket.cleanupLease?.attemptStartedAt!==undefined||ticket.cleanupReceipt!==undefined){
        tx.update(chatRef,{retentionDeletionStatus:"deletion_pending",retentionDeletionCheckedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
        return zero;
      }
      if(!["released","cleanup-pending"].includes(String(ticket.state)))
        throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_STATE_INVALID");
      const cap=Math.min(canonical,asset.retentionExpiresAt.toMillis(),ticket.deleteBy,
        chat.temporaryRetentionExpiresAt instanceof Timestamp?chat.temporaryRetentionExpiresAt.toMillis():canonical);
      if(!Number.isSafeInteger(cap)||cap<=ticket.sentAt||cap>closureClock)
        throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_DEADLINE_INVALID");
      const fields=[auditId,chatRef.id,message.id,doc.id,objectId,ticket.generation,ticket.sha256,
        ticket.sentAt,first.toMillis(),cap,closureClock] as const;
      const closureId=exactClosureId(fields);
      const closure={schema:1,scope:"temporary-chat-canonical-metadata-closure",closureId,
        auditId,chatId:chatRef.id,messageId:message.id,mediaId:doc.id,objectId,
        generation:ticket.generation,sha256:ticket.sha256,sentAtMs:ticket.sentAt,
        firstMessageAtMs:first.toMillis(),deleteByMs:cap,closedAtMs:closureClock};
      supplementalClosures.push({assetRef:doc.ref,ticketRef,cap,closure,closureId});
    }
    if(supplementalClosures.length>0&&(await tx.get(db.collection("chatRetentionDeletionAudit").doc(auditId))).exists)
      throw new Error("SUPPLEMENTAL_TEMPORARY_CLOSURE_AUDIT_ALREADY_EXISTS");
    // Exact notifications only. Legacy same-ID records must not declare another chat.
    const notificationDocs=new Map<string,DocumentReference>();
    for(const uid of participants){
      const notifications=db.collection("users").doc(uid).collection("notifications");
      const page=await tx.get(notifications.where("chatId","==",chatRef.id).limit(MAX_NOTIFICATIONS_PER_PARTICIPANT+1));
      requireBounded(page.size,MAX_NOTIFICATIONS_PER_PARTICIPANT);
      if(page.docs.some(doc=>activeRetentionHold(doc.data()))) return blocked();
      for(const doc of page.docs) notificationDocs.set(doc.ref.path,doc.ref);
      for(const message of messages.docs){
        const legacyRef=notifications.doc(message.id);
        if(notificationDocs.has(legacyRef.path)) continue;
        const legacy=await tx.get(legacyRef);
        if(!legacy.exists) continue;
        const data=legacy.data()??{};
        if(data.chatId!==undefined && data.chatId!==null && data.chatId!==chatRef.id) continue;
        if(activeRetentionHold(data)) return blocked();
        notificationDocs.set(legacyRef.path,legacyRef);
      }
    }
    requireBounded(messages.size+receipts.size+queued.length+supplementalClosures.length+notificationDocs.size+2,MAX_WRITES);
    // All reads complete. Hold transactions touching any message/asset/parent
    // cause contention/retry; no queue/delete occurs on a failed or stale read.
    for(const doc of queued){
      const asset=doc.data();
      const supplemental=supplementalClosures.find(x=>x.assetRef.path===doc.ref.path);
      const cap=supplemental?.cap??(asset.retentionExpiresAt instanceof Timestamp?Math.min(canonical,asset.retentionExpiresAt.toMillis()):canonical);
      tx.update(doc.ref,{status:"manual_deletion_pending",retentionExpiresAt:Timestamp.fromMillis(cap),
        ...(supplemental?{supplementalRetentionClosure:supplemental.closure}:{}),
        manualDeletionRequestedAt:FieldValue.serverTimestamp(),deletionReason:"temporary_chat_full_expiry",updatedAt:FieldValue.serverTimestamp()});
    }
    for(const supplemental of supplementalClosures){
      tx.update(supplemental.ticketRef,{state:"cleanup-pending",deleteBy:supplemental.cap,
        canonicalRetentionClosure:supplemental.closure,cleanupRequiredAt:closureClock,accessRevokedAt:closureClock});
    }
    for(const ref of notificationDocs.values())tx.delete(ref);
    for(const doc of [...messages.docs,...receipts.docs])tx.delete(doc.ref);
    tx.set(db.collection("chatRetentionDeletionAudit").doc(auditId),{
      chatId:chatRef.id,auditId,retentionMode:"temporary",firstMessageAt:first,
      deletionStartedAt:FieldValue.serverTimestamp(),deletedAt:FieldValue.serverTimestamp(),
      deletedMessageCount:messages.size,queuedMediaCount:queued.length,
      supplementalClosureRefs:supplementalClosures.map(x=>x.closureId),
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
