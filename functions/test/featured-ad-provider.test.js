const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const {
  FEATURED_AD_PROVIDER_ID,
  FEATURED_AD_PROVIDER_DEPLOYMENT_ID,
  FEATURED_AD_PROVIDER_ENVIRONMENT,
  FEATURED_AD_PROVIDER_CREDENTIAL_VERSION,
  createFeaturedAdProviderNonce,
  verifyFeaturedAdProviderSignature,
  parseFeaturedAdProviderEvent,
  featuredAdProviderEventDocumentId,
} = require("../lib/featured-ad-provider");

const secret = "local-emulator-only-featured-ad-provider-secret";
const nowMs = 1_800_000_000_000;
const timestamp = String(Math.floor(nowMs / 1000));
const base = {
  providerId: FEATURED_AD_PROVIDER_ID,
  deploymentId: FEATURED_AD_PROVIDER_DEPLOYMENT_ID,
  environment: FEATURED_AD_PROVIDER_ENVIRONMENT,
  credentialVersion: FEATURED_AD_PROVIDER_CREDENTIAL_VERSION,
  eventId: "featured_event_20261212_00000001",
  sequence: 1,
  sessionId: "00000000-0000-4000-8000-000000000001",
  campaignId: "featured_campaign_12345678",
  memberId: "member_001",
  nonce: "A".repeat(43),
  issuedAtMs: nowMs,
  foregroundVisible: true,
  visibleDurationMs: 5000,
  progressPercent: 90,
};

function signature(body, ts = timestamp) {
  return createHmac("sha256", secret).update(ts + ".").update(body).digest("hex");
}

test("featured-ad session nonce is cryptographically random and URL-safe", () => {
  const first = createFeaturedAdProviderNonce();
  const second = createFeaturedAdProviderNonce();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.match(second, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test("provider signature verifies the exact fresh raw body and rejects tampering or stale timestamps", () => {
  const body = Buffer.from(JSON.stringify(base));
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: signature(body),
    secret, nowMs,
  }), true);
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: Buffer.from(body.toString("utf8") + " "),
    timestampHeader: timestamp, signatureHeader: signature(body), secret, nowMs,
  }), false);
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: signature(body),
    secret, nowMs: nowMs + 6 * 60 * 1000,
  }), false);
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: "bad",
    secret, nowMs,
  }), false);
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: body, timestampHeader: timestamp, signatureHeader: signature(body),
    secret: "short", nowMs,
  }), false);
  assert.equal(verifyFeaturedAdProviderSignature({
    rawBody: Buffer.alloc(0), timestampHeader: timestamp,
    signatureHeader: signature(Buffer.alloc(0)), secret, nowMs,
  }), false);
});

test("provider event parser accepts only the pinned emulator identity and exact schema", () => {
  assert.deepEqual(parseFeaturedAdProviderEvent(base, nowMs), base);
  for (const altered of [
    { ...base, providerId: "untrusted_provider" },
    { ...base, deploymentId: "another_deployment" },
    { ...base, environment: "production" },
    { ...base, credentialVersion: "production-v1" },
    { ...base, eventId: "short" },
    { ...base, sequence: 0 },
    { ...base, sessionId: "../other" },
    { ...base, campaignId: "bad/id" },
    { ...base, memberId: "member/other" },
    { ...base, nonce: "short" },
    { ...base, issuedAtMs: nowMs - 6 * 60 * 1000 },
    { ...base, visibleDurationMs: 15001 },
    { ...base, foregroundVisible: false, visibleDurationMs: 1 },
    { ...base, progressPercent: 101 },
    { ...base, extraField: true },
  ]) {
    assert.throws(() => parseFeaturedAdProviderEvent(altered, nowMs), /FEATURED_AD_PROVIDER_EVENT_INVALID/);
  }
});

test("provider event document identity is a deterministic hash of provider and event ID", () => {
  const first = featuredAdProviderEventDocumentId(base);
  const second = featuredAdProviderEventDocumentId({ ...base });
  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{64}$/);
});
