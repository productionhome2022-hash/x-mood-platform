const test = require("node:test");
const assert = require("node:assert/strict");
const { validateDirectMessageInput } = require("../lib/direct-message");

test("normalizes a valid direct message request", () => {
  assert.deepEqual(validateDirectMessageInput({
    recipientUid: " recipient-1 ",
    text: "  Hello X-Mood-Platform  ",
    clientMessageId: "message_123",
  }), {
    recipientUid: "recipient-1",
    text: "Hello X-Mood-Platform",
    clientMessageId: "message_123",
  });
});

test("rejects empty, oversized and malformed messages", () => {
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "u2", text: " ", clientMessageId: "message_123",
  }), /INVALID_MESSAGE_TEXT/);
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "u2", text: "x".repeat(4001), clientMessageId: "message_123",
  }), /INVALID_MESSAGE_TEXT/);
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "u2", text: "Hello", clientMessageId: "bad id",
  }), /INVALID_CLIENT_MESSAGE_ID/);
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "", text: "Hello", clientMessageId: "message_123",
  }), /INVALID_RECIPIENT/);
});

test("rejects media attachment fields until the dedicated scanned-media delivery path exists", () => {
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "u2",
    text: "not an attachment",
    clientMessageId: "message_123",
    mediaId: "123e4567-e89b-12d3-a456-426614174000",
    mediaContentType: "image/png",
  }), /UNSUPPORTED_DIRECT_MESSAGE_FIELDS/);
});

test("accepts only the three owner-approved conversation retention modes", () => {
  for (const retentionMode of ["temporary", "normal", "important"]) {
    assert.equal(validateDirectMessageInput({
      recipientUid: "u2", text: "Hello", clientMessageId: "message_123", retentionMode,
    }).retentionMode, retentionMode);
  }
  assert.throws(() => validateDirectMessageInput({
    recipientUid: "u2", text: "Hello", clientMessageId: "message_123", retentionMode: "forever",
  }), /INVALID_RETENTION_MODE/);
});

test("direct and room access routes enforce server deadlines before content projection",()=>{
  const fs=require("node:fs"),path=require("node:path"),src=fs.readFileSync(path.join(__dirname,"../src/index.ts"),"utf8");
  assert.match(src,/function directTemporaryAccessDeadlineMs[\s\S]*?temporaryRetentionStartedAt instanceof Timestamp[\s\S]*?temporaryChatExpiryAtMs\(firstMs\)/);
  assert.match(src,/function directChatAccessExpired[\s\S]*?deadlineMs === null \|\| deadlineMs <= nowMs/);
  assert.match(src,/function directTextReadable[\s\S]*?createdMs \+ lifetimeMs > nowMs/);
  const direct=src.slice(src.indexOf("export const getDirectMessages"),src.indexOf("export const getMyDirectChats"));
  assert.match(direct,/directChatAccessExpired\(chatDataForRetention\)/);
  assert.match(direct,/where\("createdAt", ">", Timestamp.fromMillis\(Date.now\(\) - textLifetimeMs\)\)/);
  assert.match(direct,/if \(!directTextReadable\(chatData, data.createdAt\)\) return null/);
  assert.match(direct,/orderedMessageDocs, chatId, "direct", chatDataForRetention/);
  assert.match(direct,/temporaryRetentionExpiresAt: directTemporaryAccessDeadlineMs\(chatData\)/);
  const inbox=src.slice(src.indexOf("export const getMyDirectChats"),src.indexOf("export const deleteDirectMessageForMe"));
  assert.match(inbox,/directTextReadable\(chat.data, chat.data.lastMessageAt\)/);
  assert.match(inbox,/lastMessagePreview: lastMessageAt !== null/);
  const send=src.slice(src.indexOf("export const sendDirectMessage"),src.indexOf("async function assertMediaExpiryNotReachedForManualDelete"));
  assert.match(send,/directChatAccessExpired\(currentChatData\)/);
  assert.match(send,/typeof existingChatData.firstMessageId === "string"/);
  assert.match(send,/temporaryChatExpiryAtMs\(firstMessageAt!.toMillis\(\)\)/);
  const room=src.slice(src.indexOf("export const getRoomMessages"),src.indexOf("export const deleteRoomMessageForMe"));
  assert.match(room,/chatTextRetentionMs\("normal"\)/);
  assert.match(room,/directTextReadable\(\{ retentionMode: "normal" \}, data.createdAt\)/);
  const receipts=src.slice(src.indexOf("export const markDirectChatRead"),src.indexOf("export const sendOwnerDirectChatMessage"));
  assert.match(receipts,/directTextReadable\(freshChat.data\(\) \?\? \{\}, latestCreatedAt\)/);
});

test("manual media deletion uses authoritative expiry, not a later stored timestamp", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../src/index.ts"), "utf8");
  const guard = src.slice(src.indexOf("async function assertMediaExpiryNotReachedForManualDelete"), src.indexOf("async function collectUnavailableConversationMediaIds"));
  assert.match(guard, /asset\.mediaPurpose === "chat" \|\| asset\.mediaPurpose === "room"/);
  assert.match(guard, /await transaction\.get\(db\.collection\("directChats"\)\.doc\(asset\.linkedConversationId\)\)/);
  assert.match(guard, /chatMediaExpiryAtMs\(/);
  assert.match(guard, /chatMediaDeliveryExpiryAtMs\(canonical, expiryMs/);
  assert.match(guard, /expiryMs !== null && expiryMs <= Date\.now\(\)/);
});
