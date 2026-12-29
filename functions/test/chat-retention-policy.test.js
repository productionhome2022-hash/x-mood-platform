const test = require("node:test");
const assert = require("node:assert/strict");
const {
  TEMPORARY_CHAT_RETENTION_MS,
  NORMAL_CHAT_TEXT_RETENTION_MS,
  IMPORTANT_CHAT_TEXT_RETENTION_MS,
  resolveChatRetentionMode,
  chatTextRetentionMs,
  chatTextExpiryAtMs,
  temporaryChatExpiryAtMs,
  isTemporaryChatDeletionDue,
  isChatTextDeletionDue,
} = require("../lib/chat-retention-policy");

test("legacy conversations resolve to normal and a persisted mode is immutable", () => {
  assert.equal(resolveChatRetentionMode(undefined), "normal");
  assert.equal(resolveChatRetentionMode(null, "important"), "important");
  assert.equal(resolveChatRetentionMode("temporary", "important"), "temporary");
  assert.throws(() => resolveChatRetentionMode("unknown"), /CHAT_RETENTION_MODE_CORRUPT/);
  assert.throws(() => resolveChatRetentionMode(undefined, "unknown"), /CHAT_RETENTION_MODE_INVALID/);
});

test("normal and important text retention have exact seven and thirty day boundaries", () => {
  const createdAt = 1_800_000_000_000;
  assert.equal(chatTextRetentionMs("normal"), NORMAL_CHAT_TEXT_RETENTION_MS);
  assert.equal(chatTextRetentionMs("important"), IMPORTANT_CHAT_TEXT_RETENTION_MS);
  assert.equal(chatTextExpiryAtMs(createdAt, "normal"), createdAt + 7 * 24 * 60 * 60 * 1000);
  assert.equal(chatTextExpiryAtMs(createdAt, "important"), createdAt + 30 * 24 * 60 * 60 * 1000);
  assert.equal(isChatTextDeletionDue(createdAt, "normal", createdAt + NORMAL_CHAT_TEXT_RETENTION_MS - 1), false);
  assert.equal(isChatTextDeletionDue(createdAt, "normal", createdAt + NORMAL_CHAT_TEXT_RETENTION_MS), true);
  assert.equal(isChatTextDeletionDue(createdAt, "important", createdAt + IMPORTANT_CHAT_TEXT_RETENTION_MS - 1), false);
  assert.equal(isChatTextDeletionDue(createdAt, "important", createdAt + IMPORTANT_CHAT_TEXT_RETENTION_MS), true);
});

test("temporary expiry is fixed at first message and never moves when later messages arrive", () => {
  const firstMessageAt = 1_800_000_000_000;
  const deadline = firstMessageAt + TEMPORARY_CHAT_RETENTION_MS;
  assert.equal(temporaryChatExpiryAtMs(firstMessageAt), deadline);
  assert.equal(isTemporaryChatDeletionDue("temporary", firstMessageAt, deadline - 1), false);
  assert.equal(isTemporaryChatDeletionDue("temporary", firstMessageAt, deadline), true);
  // A hundred subsequent messages do not enter the expiry calculation.
  const laterMessageAt = firstMessageAt + 3 * 60 * 60 * 1000;
  assert.equal(temporaryChatExpiryAtMs(firstMessageAt), deadline);
  assert.equal(isTemporaryChatDeletionDue("temporary", firstMessageAt, laterMessageAt), false);
  assert.equal(isTemporaryChatDeletionDue("normal", firstMessageAt, deadline + 1), false);
  assert.equal(isTemporaryChatDeletionDue("important", firstMessageAt, deadline + 1), false);
});

test("temporary mode does not independently expire individual text messages", () => {
  assert.equal(chatTextRetentionMs("temporary"), null);
  assert.equal(chatTextExpiryAtMs(1_800_000_000_000, "temporary"), null);
  assert.equal(isChatTextDeletionDue(1_800_000_000_000, "temporary", 9_999_999_999_999), false);
});

test("retention policy rejects invalid clocks", () => {
  assert.throws(() => chatTextExpiryAtMs(-1, "normal"), /INVALID_RETENTION_CLOCK/);
  assert.throws(() => temporaryChatExpiryAtMs(-1), /INVALID_RETENTION_CLOCK/);
  assert.throws(() => isTemporaryChatDeletionDue("temporary", 1, -1), /INVALID_RETENTION_CLOCK/);
});

const { chatMediaExpiryAtMs, chatMediaDeliveryExpiryAtMs, CHAT_MEDIA_RETENTION_MS } = require("../lib/chat-retention-policy");
test("normal, important and room media use exactly server mediaSentAt; upload creation never governs", () => {
  const sent=1800000000000, expected=sent+CHAT_MEDIA_RETENTION_MS;
  for(const mode of ["normal","important",undefined]) assert.equal(chatMediaExpiryAtMs({scope:"direct",mediaSentAtMs:sent,retentionMode:mode}),expected);
  assert.equal(chatMediaExpiryAtMs({scope:"room",mediaSentAtMs:sent}),expected);
  assert.equal(chatMediaExpiryAtMs({scope:"direct",mediaSentAtMs:undefined,createdAtMs:sent}),null);
  assert.equal(chatMediaExpiryAtMs({scope:"room",mediaSentAtMs:null,createdAtMs:sent}),null);
});
test("temporary media expires at earlier first successful message clock, even when sent just before deadline", () => {
  const first=1800000000000, deadline=first+CHAT_MEDIA_RETENTION_MS;
  for(const sent of [first,first+1,first+3*3600000,deadline-1]) assert.equal(chatMediaExpiryAtMs({scope:"direct",retentionMode:"temporary",mediaSentAtMs:sent,temporaryFirstMessageAtMs:first}),deadline);
  assert.equal(chatMediaExpiryAtMs({scope:"direct",retentionMode:"temporary",mediaSentAtMs:deadline,temporaryFirstMessageAtMs:first}),deadline);
});
test("invalid authoritative media/temporary first clocks are denied; no fallback to upload or last activity", () => {
  const sent=1800000000000;
  for(const mediaSentAtMs of [undefined,null,-1,"1800000000000",NaN,Number.MAX_SAFE_INTEGER]) assert.equal(chatMediaExpiryAtMs({scope:"direct",mediaSentAtMs}),null);
  for(const temporaryFirstMessageAtMs of [undefined,null,-1,sent+1,"1800000000000"]) assert.equal(chatMediaExpiryAtMs({scope:"direct",retentionMode:"temporary",mediaSentAtMs:sent,temporaryFirstMessageAtMs}),null);
  assert.equal(chatMediaExpiryAtMs({scope:"direct",retentionMode:"unknown",mediaSentAtMs:sent}),null);
  assert.equal(chatMediaExpiryAtMs({scope:"catalogue",mediaSentAtMs:sent}),null);
});
test("stored later expiry never extends canonical deadline; earlier access revocation remains closed", () => {
  const sent=1800000000000, deadline=sent+CHAT_MEDIA_RETENTION_MS;
  assert.equal(chatMediaDeliveryExpiryAtMs(deadline,deadline+3600000),deadline);
  assert.equal(chatMediaDeliveryExpiryAtMs(deadline,deadline-500,deadline+3600000),deadline-500);
  assert.equal(chatMediaDeliveryExpiryAtMs(null,deadline),null);
  assert.equal(chatMediaDeliveryExpiryAtMs(deadline,undefined),deadline);
});
test("source contracts: canonical send and URL cap, authoritative sweep queries and no shared catalogue delete",()=>{
 const fs=require("node:fs"),path=require("node:path");const read=p=>fs.readFileSync(path.join(__dirname,"../..",p),"utf8");
 const media=read("functions/src/media.ts"),retention=read("functions/src/retention.ts"),temporary=read("functions/src/temporary-chat-retention-sweep.ts");
 assert.equal((media.match(/mediaSentAt: sentAt, retentionExpiresAt: Timestamp.fromMillis\(effectiveMediaExpiryMs\)/g)||[]).length,2);
 assert.equal((media.match(/let effectiveMediaExpiryMs=mediaExpiryMs/g)||[]).length,2);
 assert.equal((media.match(/deleteByMs:mediaExpiryMs/g)||[]).length,2);
 assert.equal((media.match(/route\.bindSend\(tx/g)||[]).length,2);
 assert.match(media,/chatMediaDeliveryExpiryAtMs\(canonicalExpiryMs/);
 assert.match(media,/if \(mediaExpiryMs <= deliveryNow\) throw/);
 assert.match(media,/Math.min\(deliveryNow \+ 2 \* 60 \* 1000, mediaExpiryMs\)/);
 assert.match(retention,/where\("mediaSentAt", "<=", Timestamp.fromMillis\(dueAt.toMillis\(\) - CHAT_MEDIA_RETENTION_MS\)\)/);
 assert.match(temporary,/where\("temporaryRetentionStartedAt","<=",Timestamp.fromMillis\(now-TEMPORARY_CHAT_RETENTION_MS\)\)/);
 assert.match(retention,/freshCanonicalExpiry = await canonicalLinkedChatExpiryMs\(db, fresh, transaction\)/);
 assert.match(temporary,/asset.mediaPurpose==="chat" && asset.linkedScope==="direct" && asset.linkedConversationId===chatRef.id/);
 assert.match(temporary,/retentionExpiresAt:Timestamp.fromMillis\(cap\)/);
 const late=retention.slice(retention.indexOf("async function handleLateExpiredChatMediaDerivative"),retention.indexOf("// Storage trigger registration"));assert.doesNotMatch(late,/asset.createdAt.toMillis\(\) \+ CHAT_MEDIA_RETENTION_MS/);
 const indexes=JSON.parse(read("firestore.indexes.json")).indexes;
 for(const [group,fields] of [["mediaAssets",["mediaPurpose","status","mediaSentAt"]],["directChats",["retentionMode","temporaryRetentionStartedAt"]]]) assert.ok(indexes.some(i=>i.collectionGroup===group&&i.queryScope==="COLLECTION"&&JSON.stringify(i.fields.map(f=>f.fieldPath))===JSON.stringify(fields)&&i.fields.every(f=>f.order==="ASCENDING")));
});

test("authoritative media and message server clocks must match exactly, not merely the same milliseconds", () => {
 const {authoritativeSendClockMatches}=require("../lib/chat-retention-policy");
 const s={seconds:1800000000,nanoseconds:5000001}, now=1800000000006;
 assert.equal(authoritativeSendClockMatches(s,s,now),true);
 assert.equal(authoritativeSendClockMatches(s,{...s,nanoseconds:5000000},now),false);
 assert.equal(authoritativeSendClockMatches(s,s,now-1),false);
 assert.equal(authoritativeSendClockMatches(s,null,now),false);
 assert.equal(authoritativeSendClockMatches({...s,nanoseconds:1e9},{...s,nanoseconds:1e9},now),false);
});
test("temporary access fails future clocks and retains earlier access cap",()=>{
 const {temporaryChatAccessDeadlineAtMs}=require("../lib/chat-retention-policy"),first=1800000000000;
 assert.equal(temporaryChatAccessDeadlineAtMs(first,first-1),null);
 assert.equal(temporaryChatAccessDeadlineAtMs(first,first,first+100),first+100);
 assert.equal(temporaryChatAccessDeadlineAtMs(first,first,first+5*3600000),first+4*3600000);
});
test("sticker send and direct media delivery share the earliest clock guard; shared catalogue is untouched",()=>{
 const fs=require("node:fs"),path=require("node:path"),media=fs.readFileSync(path.join(__dirname,"../src/media.ts"),"utf8"),index=fs.readFileSync(path.join(__dirname,"../src/index.ts"),"utf8");
 assert.match(media,/authoritativeSendClockMatches\(asset.mediaSentAt, message.createdAt, Date.now\(\)\)/);
 assert.match(media,/asset.mediaPurpose !== \(scope === "direct" \? "chat" : "room"\)/);
 assert.equal((media.match(/if \(temporaryConversationAccessBlocked\(chatData\)\)/g)||[]).length,3);
 assert.match(media,/tx.update\(assetRef, \{ stickerLastSentAt: now, updatedAt: now \}\)/);
 assert.match(index,/firstMs > nowMs/);
});
