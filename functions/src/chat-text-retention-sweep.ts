import { FieldPath, FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { TEMPORARY_CHAT_RETENTION_MS, NORMAL_CHAT_TEXT_RETENTION_MS, resolveChatRetentionMode,
  isChatTextDeletionDue, chatTextRetentionMs, temporaryChatExpiryAtMs, type ChatRetentionMode } from "./chat-retention-policy";

const BATCH_SIZE = 150;
type SafeLogger = { error(message: string, context: { errorName: string }): void };

export function isSupportedChatMessagePath(path: string): boolean {
  const parts = path.split("/");
  return parts.length === 4 &&
    (parts[0] === "directChats" || parts[0] === "rooms") &&
    parts[1].length > 0 && parts[2] === "messages" && parts[3].length > 0;
}

/** Production wrapper supplies the real Firestore SDK. Query results are only
 * candidates; all destructive decisions and preview updates use transaction reads. */
export async function runChatTextRetentionSweepWithFirestore(
  db: Firestore, logger: SafeLogger,
): Promise<{ messages: number; failures: number }> {
  const scanCutoff = Timestamp.fromMillis(Date.now() - NORMAL_CHAT_TEXT_RETENTION_MS);
  let messages = 0, failures = 0;
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    let query = db.collectionGroup("messages").where("createdAt", "<=", scanCutoff)
      .orderBy("createdAt", "asc").limit(BATCH_SIZE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    if (page.empty) break;
    cursor = page.docs[page.docs.length - 1];
    for (const candidate of page.docs) {
      if (!isSupportedChatMessagePath(candidate.ref.path)) continue;
      try {
        const deleted = await db.runTransaction(async tx => {
          const fresh = await tx.get(candidate.ref);
          if (!fresh.exists) return false;
          const data = fresh.data() ?? {};
          if (data.legalHoldStatus === "active" || !(data.createdAt instanceof Timestamp)) return false;
          const direct = candidate.ref.path.startsWith("directChats/");
          const parent = candidate.ref.parent.parent;
          if (!parent) throw new Error("CHAT_MESSAGE_PARENT_MISSING");
          const conversation = await tx.get(parent);
          const chat = conversation.data() ?? {};
          if (chat.legalHoldStatus === "active") return false;
          let mode: ChatRetentionMode = "normal";
          if (direct) {
            if (!conversation.exists) throw new Error("CHAT_MESSAGE_PARENT_MISSING");
            mode = resolveChatRetentionMode(chat.retentionMode);
          }
          // Room retention is independent of direct-chat modes.
          if (mode === "temporary") return false;
          const now = Date.now(), lifetime = chatTextRetentionMs(mode);
          if (lifetime === null || !isChatTextDeletionDue(data.createdAt.toMillis(), mode, now)) return false;
          if (direct) {
            const recipient = typeof data.recipientUid === "string" ? data.recipientUid : "";
            if (recipient && !recipient.includes("/")) {
              tx.delete(db.collection("users").doc(recipient).collection("notifications").doc(candidate.id));
            }
            const last = chat.lastMessageAt;
            const update: Record<string, unknown> = {
              messageDeletionRevision: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp(),
            };
            // Do not purge a different held/new preview; only the deleted
            // latest message or a legacy preview with exact same timestamp.
            if ((chat.lastMessageId === candidate.id ||
                (typeof chat.lastMessageId !== "string" && last instanceof Timestamp && last.isEqual(data.createdAt))) &&
                (!(last instanceof Timestamp) || last.toMillis() <= now - lifetime)) {
              Object.assign(update, {
                lastMessagePreview: FieldValue.delete(), lastMessageAt: FieldValue.delete(),
                lastMessageSenderUid: FieldValue.delete(), textRetentionPurgedAt: FieldValue.serverTimestamp(),
              });
            }
            // Keep lastMessageId as immutable history evidence; never reset first clock.
            tx.update(parent, update);
          }
          tx.delete(candidate.ref);
          return true;
        });
        if (deleted) messages++;
      } catch (error) {
        failures++;
        logger.error("Chat text retention transaction failed closed; scheduled sweep will retry.", {
          errorName: error instanceof Error ? error.name : "unknown",
        });
      }
    }
    if (page.size < BATCH_SIZE) break;
  }
  return { messages, failures };
}

/** Backfill only missing authoritative clocks; an established timestamp is immutable.
 * Transaction reads prevent stale migration pages from overwriting concurrent writes. */
export async function backfillLegacyTemporaryChatClocks(db: Firestore): Promise<number> {
  const progress = db.collection("chatRetentionControl").doc("temporary-first-message-clock-v2-immutable");
  const control = await progress.get();
  if (control.data()?.completed === true) return 0;
  const cursorId = typeof control.data()?.cursorChatId === "string" ? control.data()!.cursorChatId : null;
  let query = db.collection("directChats").where("retentionMode", "==", "temporary")
    .orderBy(FieldPath.documentId()).limit(BATCH_SIZE);
  if (cursorId) query = query.startAfter(cursorId);
  const page = await query.get();
  let failures = 0;
  for (const candidate of page.docs) {
    const status = await db.runTransaction(async tx => {
      const current = await tx.get(candidate.ref);
      const data = current.data() ?? {};
      if (!current.exists || data.retentionMode !== "temporary") return "skipped";
      const knownFirst = data.temporaryRetentionStartedAt;
      const knownExpiry = data.temporaryRetentionExpiresAt;
      let first: Timestamp;
      if (knownFirst instanceof Timestamp) {
        first = knownFirst;
        if (knownExpiry instanceof Timestamp) return "skipped";
      } else {
        // Malformed existing clock is not absence. Never replace it.
        if (knownFirst !== undefined && knownFirst !== null) return "invalid";
        const earliest = await tx.get(candidate.ref.collection("messages").orderBy("createdAt", "asc").limit(1));
        const firstDoc = earliest.docs[0];
        const stamp = firstDoc?.data().createdAt;
        if (!(stamp instanceof Timestamp) ||
            (typeof data.firstMessageId === "string" && data.firstMessageId !== firstDoc.id)) {
          tx.update(candidate.ref, { retentionMigrationStatus: "first_message_clock_unavailable",
            retentionMigrationCheckedAt: FieldValue.serverTimestamp() });
          return "invalid";
        }
        first = stamp;
      }
      if (first.toMillis() < 0 || first.toMillis() > Date.now()) return "invalid";
      const deadline = temporaryChatExpiryAtMs(first.toMillis());
      const capped = knownExpiry instanceof Timestamp ? Math.min(knownExpiry.toMillis(), deadline) : deadline;
      tx.update(candidate.ref, {
        ...(knownFirst instanceof Timestamp ? {} : { temporaryRetentionStartedAt: first }),
        temporaryRetentionExpiresAt: Timestamp.fromMillis(capped),
        temporaryRetentionClockVersion: 1,
        retentionMigrationStatus: knownFirst instanceof Timestamp ? "first_message_expiry_repaired" : "first_message_clock_backfilled",
        retentionMigrationCheckedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return "repaired";
    });
    if (status === "invalid") failures++;
  }
  // Existing one-time migration control. A concurrent worker may not overwrite
  // a newer cursor or completion; only the worker observing the same cursor advances.
  await db.runTransaction(async tx => {
    const current = await tx.get(progress);
    if (current.data()?.completed === true ||
        (current.data()?.cursorChatId ?? null) !== cursorId) return;
    tx.set(progress, {
      cursorChatId: page.empty ? FieldValue.delete() : page.docs[page.docs.length - 1].id,
      completed: page.size < BATCH_SIZE,
      processedAt: FieldValue.serverTimestamp(), failures: FieldValue.increment(failures),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  return failures;
}
