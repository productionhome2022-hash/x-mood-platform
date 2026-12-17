const test = require("node:test");
const assert = require("node:assert/strict");
const { expectedSafeDerivativeContract } = require("../lib/media-derivative-contract");

test("trusted media callback expects the purpose-aware audio pipeline contract", () => {
  assert.deepEqual(expectedSafeDerivativeContract("audio", "room"), {
    filename: "audio-v3.mp3",
    contentType: "audio/mpeg",
    pipeline: "ffmpeg-audio-purpose-limit-v3",
    maxBytes: 5 * 1024 * 1024,
  });
});

test("trusted media callback keeps the established non-audio derivative contracts", () => {
  assert.equal(expectedSafeDerivativeContract("gif", "chat").pipeline, "gif-sanitize-preserve-animation-v2");
  assert.equal(expectedSafeDerivativeContract("video", "chat").pipeline, "ffmpeg-video-transcode-v2");
  assert.equal(expectedSafeDerivativeContract("document", "chat").pipeline, "pdf-raster-flatten-v1");
  assert.equal(expectedSafeDerivativeContract("unknown", "chat"), null);
  assert.deepEqual(expectedSafeDerivativeContract("gif", "sticker"), { filename: "animation-sticker-v2.gif", contentType: "image/gif", pipeline: "gif-sticker-sanitize-preserve-animation-v2", maxBytes: 512 * 1024 });
});

test("safe derivative categories accept only purposes allowed by the media upload policy", () => {
  const { safeDerivativePurposeAllowed } = require("../lib/media-derivative-contract");
  for (const purpose of ["chat", "room", "profile_album", "avatar_cover", "story"]) {
    assert.equal(safeDerivativePurposeAllowed("gif", purpose, "member"), true, purpose);
  }
  assert.equal(safeDerivativePurposeAllowed("gif", "advertisement", "platform_owner"), true);
  assert.equal(safeDerivativePurposeAllowed("gif", "advertisement", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("gif", "sticker", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("gif", "sticker", "platform_owner"), true);
  assert.equal(safeDerivativePurposeAllowed("audio", "chat", "member"), true);
  assert.equal(safeDerivativePurposeAllowed("audio", "room", "member"), true);
  assert.equal(safeDerivativePurposeAllowed("audio", "biometric", "member"), true);
  assert.equal(safeDerivativePurposeAllowed("audio", "profile_album", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("video", "advertisement", "platform_owner"), true);
  assert.equal(safeDerivativePurposeAllowed("video", "advertisement", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("video", "story", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("video", "biometric", "member"), true);
  assert.equal(safeDerivativePurposeAllowed("document", "chat", "platform_owner"), true);
  assert.equal(safeDerivativePurposeAllowed("document", "room", "member"), false);
  assert.equal(safeDerivativePurposeAllowed("document", "profile_album", "platform_owner"), false);
});
