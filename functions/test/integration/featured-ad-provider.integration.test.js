const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash, createHmac, randomUUID } = require("node:crypto");
const { getApps } = require("firebase-admin/app");
if (getApps().length === 0) throw new Error("ADMIN_EMULATOR_CLIENT_INJECTION_NOT_IMPLEMENTED");
const { getFirestore } = require("firebase-admin/firestore");
const { completeFeaturedAdViewingSession, receiveFeaturedAdProviderEvent } = require("../../lib/index");
const { featuredAdCampaignMemberCounterId, createFeaturedAdRewardSnapshot, featuredAdRewardSnapshotHash } = require("../../lib/featured-ad-rewards");
const {
  FEATURED_AD_PROVIDER_ID,
  FEATURED_AD_PROVIDER_DEPLOYMENT_ID,
  FEATURED_AD_PROVIDER_ENVIRONMENT,
  FEATURED_AD_PROVIDER_CREDENTIAL_VERSION,
  createFeaturedAdProviderNonce,
  parseFeaturedAdProviderEvent,
  applyFeaturedAdProviderEvent,
} = require("../../lib/featured-ad-provider");

const db = getFirestore();
const previousFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;
process.env.FUNCTIONS_EMULATOR = "true";
test.after(() => {
  if (previousFunctionsEmulator === undefined) delete process.env.FUNCTIONS_EMULATOR;
  else process.env.FUNCTIONS_EMULATOR = previousFunctionsEmulator;
});

function memberRequest(uid, sessionId) {
  return {
    data: { sessionId },
    auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
  };
}

async function seedFixture(creativeType) {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const tag = Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  const uid = "featured_provider_member_" + tag;
  const campaignId = "featured_provider_campaign_" + tag;
  const sessionId = randomUUID();
  const nonce = createFeaturedAdProviderNonce();
  const now = Date.now();
  const userRef = db.collection("users").doc(uid);
  const campaignRef = db.collection("featuredAdCampaigns").doc(campaignId);
  const sessionRef = db.collection("featuredAdViewingSessions").doc(sessionId);
  const activeRef = db.collection("activeFeaturedAdViewingSessions").doc(uid);
  const policyRef = db.doc("platformSettings/featuredAdRewardPolicy");
  const priorPolicy = await policyRef.get();

  const policy = {
    enabled: true,
    rewardCoinsPerView: 5,
    maxRewardedViewsPerUtcDay: 10,
    maxRewardCoinsPerUtcDay: 50,
    maxRewardsPerCampaignRolling24h: 5,
    sameCampaignWindowMs: 86400000,
    videoCompletionPercent: 90,
    imageContinuousVisibleMs: 10000,
  };

  const rewardPolicySnapshot = createFeaturedAdRewardSnapshot({
    schema: 1, policyVersion: 1, campaignId, campaignVersion: 1, uid, sessionId,
    serverNonce: nonce, creativeType, mediaId: "media_" + tag,
    creativeGeneration: "1", creativeSha256: "a".repeat(64), budgetCoins: 100,
    startsAtMs: now - 10000, expiresAtMs: now + 120000, policy,
  });
  await Promise.all([
    userRef.set({ profileCompleted: true, accountStatus: "active", coins: 10 }),
    campaignRef.set({
      campaignId,
      status: "published",
      ownerApproved: true,
      ownerWithdrawn: false,
      paymentConfirmed: true,
      creativeApproved: true,
      creativeType,
      mediaId: "media_" + tag,
      version: 1,
      startsAtMs: now - 60000,
      endsAtMs: now + 3600000,
      rewardCoinsPerView: 5,
      rewardBudgetCoins: 100,
      spentRewardCoins: 0,
    }),
    sessionRef.set({
      uid,
      campaignId,
      campaignVersion: 1,
      creativeType,
      status: "active",
      startedAtMs: now - 10000,
      lastHeartbeatAtMs: now,
      expiresAtMs: now + 120000,
      rewardClaimed: false,
      serverNonce: nonce, rewardPolicySnapshot,
      rewardPolicySnapshotHash: featuredAdRewardSnapshotHash(rewardPolicySnapshot),
      providerId: FEATURED_AD_PROVIDER_ID,
      providerDeploymentId: FEATURED_AD_PROVIDER_DEPLOYMENT_ID,
      providerEnvironment: FEATURED_AD_PROVIDER_ENVIRONMENT,
      providerCredentialVersion: FEATURED_AD_PROVIDER_CREDENTIAL_VERSION,
      lastProviderSequence: 0,
      lastProviderEventAtMs: now - 10000,
      serverValidatedVisibility: false,
      serverValidatedPlayback: false,
      serverValidatedContinuousVisibleMs: 0,
      serverValidatedVisibleMs: 0,
      serverValidatedProgressPercent: 0,
    }),
    activeRef.set({ sessionId, campaignId, expiresAtMs: now + 120000 }),
    policyRef.set({ version: 1, policy }),
  ]);

  return {
    uid, campaignId, sessionId, nonce, now, userRef, campaignRef,
    sessionRef, activeRef, policyRef, priorPolicy,
  };
}

function makeEvent(fixture, issuedAtMs, overrides = {}) {
  const input = {
    providerId: FEATURED_AD_PROVIDER_ID,
    deploymentId: FEATURED_AD_PROVIDER_DEPLOYMENT_ID,
    environment: FEATURED_AD_PROVIDER_ENVIRONMENT,
    credentialVersion: FEATURED_AD_PROVIDER_CREDENTIAL_VERSION,
    eventId: "featured_event_" + randomUUID(),
    sequence: 1,
    sessionId: fixture.sessionId,
    campaignId: fixture.campaignId,
    memberId: fixture.uid,
    nonce: fixture.nonce,
    issuedAtMs,
    foregroundVisible: true,
    visibleDurationMs: 10000,
    progressPercent: 0,
    ...overrides,
  };
  return parseFeaturedAdProviderEvent(input, issuedAtMs);
}

function payloadHash(event) {
  return createHash("sha256").update(JSON.stringify(event)).digest("hex");
}

async function cleanupFixture(fixture) {
  const eventDocs = await fixture.sessionRef.collection("providerEvents").get().catch(() => null);
  const dayRef = fixture.userRef.collection("featuredAdRewardDays")
    .doc(new Date(fixture.now).toISOString().slice(0, 10));
  const memberRef = db.collection("featuredAdCampaignMembers")
    .doc(featuredAdCampaignMemberCounterId(fixture.uid, fixture.campaignId));
  const legacyMemberRef = db.collection("featuredAdCampaignMembers")
    .doc(fixture.uid + "_" + fixture.campaignId);
  const ledgerRef = fixture.userRef.collection("walletLedger")
    .doc("featured_ad_reward_" + fixture.sessionId);
  const claimRef = db.collection("featuredAdRewardClaims").doc(fixture.sessionId);
  await Promise.all([
    ...(eventDocs ? eventDocs.docs.map(doc => doc.ref.delete().catch(() => undefined)) : []),
    fixture.userRef.delete().catch(() => undefined),
    fixture.campaignRef.delete().catch(() => undefined),
    fixture.sessionRef.delete().catch(() => undefined),
    fixture.activeRef.delete().catch(() => undefined),
    dayRef.delete().catch(() => undefined),
    memberRef.delete().catch(() => undefined),
    legacyMemberRef.delete().catch(() => undefined),
    ledgerRef.delete().catch(() => undefined),
    claimRef.delete().catch(() => undefined),
    fixture.priorPolicy.exists
      ? fixture.policyRef.set(fixture.priorPolicy.data())
      : fixture.policyRef.delete(),
  ]);
}

test("signed emulator provider evidence qualifies an image session and credits one idempotent Beta Coins ledger entry", async () => {
  const fixture = await seedFixture("image");
  try {
    const event = makeEvent(fixture, fixture.now);
    const hash = payloadHash(event);
    const accepted = await applyFeaturedAdProviderEvent({
      event, payloadHash: hash, nowMs: fixture.now,
    });
    assert.deepEqual(accepted, { accepted: true, duplicate: false, sequence: 1 });

    const sessionAfterEvidence = (await fixture.sessionRef.get()).data();
    assert.equal(sessionAfterEvidence.serverValidatedVisibility, true);
    assert.equal(sessionAfterEvidence.serverValidatedContinuousVisibleMs, 10000);
    assert.equal(sessionAfterEvidence.serverValidatedPlayback, false);
    assert.equal(sessionAfterEvidence.lastProviderSequence, 1);

    const duplicate = await applyFeaturedAdProviderEvent({
      event, payloadHash: hash, nowMs: fixture.now,
    });
    assert.equal(duplicate.duplicate, true);

    const conflictingEvent = parseFeaturedAdProviderEvent({
      ...event, progressPercent: 1,
    }, fixture.now);
    await assert.rejects(
      () => applyFeaturedAdProviderEvent({
        event: conflictingEvent, payloadHash: payloadHash(conflictingEvent), nowMs: fixture.now,
      }),
      error => error && error.code === "provider_event_id_conflict",
    );

    const replayEvent = parseFeaturedAdProviderEvent({
      ...event, eventId: "featured_event_" + randomUUID(),
    }, fixture.now);
    await assert.rejects(
      () => applyFeaturedAdProviderEvent({
        event: replayEvent, payloadHash: payloadHash(replayEvent), nowMs: fixture.now,
      }),
      error => error && error.code === "provider_event_replayed_or_out_of_order",
    );

    const wrongNonceEvent = parseFeaturedAdProviderEvent({
      ...event, eventId: "featured_event_" + randomUUID(), sequence: 2,
      nonce: createFeaturedAdProviderNonce(),
    }, fixture.now);
    await assert.rejects(
      () => applyFeaturedAdProviderEvent({
        event: wrongNonceEvent, payloadHash: payloadHash(wrongNonceEvent), nowMs: fixture.now,
      }),
      error => error && error.code === "provider_session_binding_mismatch",
    );

    const completion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(completion.rewarded, true);
    assert.equal(completion.amountCoins, 5);
    const replayCompletion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(replayCompletion.rewarded, true);
    assert.equal(replayCompletion.idempotentReplay, true);

    const [user, ledger, claim, session, eventDocs] = await Promise.all([
      fixture.userRef.get(),
      fixture.userRef.collection("walletLedger").doc("featured_ad_reward_" + fixture.sessionId).get(),
      db.collection("featuredAdRewardClaims").doc(fixture.sessionId).get(),
      fixture.sessionRef.get(),
      fixture.sessionRef.collection("providerEvents").get(),
    ]);
    assert.equal(user.data().coins, 15);
    assert.ok(user.data().walletUpdatedAt);
    assert.equal(ledger.exists, true);
    assert.equal(ledger.data().amount, 5);
    assert.equal(claim.exists, true);
    assert.equal(session.data().rewardClaimed, true);
    assert.equal(eventDocs.size, 1);
    assert.equal((await fixture.activeRef.get()).exists, false);
  } finally {
    await cleanupFixture(fixture);
  }
});

test("provider visibility loss resets continuous image visibility and blocks settlement", async () => {
  const fixture = await seedFixture("image");
  try {
    const first = makeEvent(fixture, fixture.now);
    await applyFeaturedAdProviderEvent({
      event: first, payloadHash: payloadHash(first), nowMs: fixture.now,
    });

    const hiddenAt = Date.now();
    const hidden = makeEvent(fixture, hiddenAt, {
      eventId: "featured_event_" + randomUUID(),
      sequence: 2,
      foregroundVisible: false,
      visibleDurationMs: 0,
      progressPercent: 0,
    });
    await applyFeaturedAdProviderEvent({
      event: hidden, payloadHash: payloadHash(hidden), nowMs: hiddenAt,
    });

    const session = (await fixture.sessionRef.get()).data();
    assert.equal(session.serverValidatedVisibility, false);
    assert.equal(session.serverValidatedContinuousVisibleMs, 0);

    const completion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(completion.rewarded, false);
    assert.equal(completion.reason, "foreground_evidence_missing");
    assert.equal((await fixture.userRef.get()).data().coins, 10);
  } finally {
    await cleanupFixture(fixture);
  }
});

test("video provider evidence applies the configured completion threshold before settlement", async () => {
  const fixture = await seedFixture("video");
  try {
    const event = makeEvent(fixture, fixture.now, {
      visibleDurationMs: 5000,
      progressPercent: 89,
    });
    await applyFeaturedAdProviderEvent({
      event, payloadHash: payloadHash(event), nowMs: fixture.now,
    });
    const session = (await fixture.sessionRef.get()).data();
    assert.equal(session.serverValidatedVisibility, true);
    assert.equal(session.serverValidatedPlayback, false);
    assert.equal(session.serverValidatedProgressPercent, 89);

    const completion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(completion.rewarded, false);
    assert.equal(completion.reason, "foreground_evidence_missing");
    assert.equal((await fixture.userRef.get()).data().coins, 10);
  } finally {
    await cleanupFixture(fixture);
  }
});

test("video provider evidence at the configured threshold unlocks only one settlement", async () => {
  const fixture = await seedFixture("video");
  try {
    const event = makeEvent(fixture, fixture.now, {
      visibleDurationMs: 5000,
      progressPercent: 90,
    });
    await applyFeaturedAdProviderEvent({
      event, payloadHash: payloadHash(event), nowMs: fixture.now,
    });
    const session = (await fixture.sessionRef.get()).data();
    assert.equal(session.serverValidatedVisibility, true);
    assert.equal(session.serverValidatedPlayback, true);
    assert.equal(session.serverValidatedProgressPercent, 90);

    const completion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(completion.rewarded, true);
    assert.equal(completion.amountCoins, 5);
    assert.equal((await fixture.userRef.get()).data().coins, 15);
  } finally {
    await cleanupFixture(fixture);
  }
});


test("featured-ad HTTP provider receiver is exported and accepts signed emulator evidence only", async () => {
  const fixture = await seedFixture("image");
  const priorFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;
  const priorSecret = process.env.XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET;
  const secret = "local-featured-ad-provider-secret-32-characters";
  const headers = {};
  const makeResponse = () => ({ statusCode: 0, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
  try {
    process.env.XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET = secret;
    process.env.FUNCTIONS_EMULATOR = "false";
    const blocked = makeResponse();
    await receiveFeaturedAdProviderEvent({ method: "POST", rawBody: Buffer.from("{}"), get: () => "application/json" }, blocked);
    assert.equal(blocked.statusCode, 403);

    process.env.FUNCTIONS_EMULATOR = "true";
    const event = makeEvent(fixture, Date.now());
    const rawBody = Buffer.from(JSON.stringify(event));
    const timestamp = String(Math.floor(Date.now() / 1000));
    headers["content-type"] = "application/json";
    headers["x-x-mood-platform-featured-ad-timestamp"] = timestamp;
    headers["x-x-mood-platform-featured-ad-signature"] = createHmac("sha256", secret).update(timestamp + ".").update(rawBody).digest("hex");
    const accepted = makeResponse();
    await receiveFeaturedAdProviderEvent({ method: "POST", rawBody, get: (name) => headers[name.toLowerCase()] ?? null }, accepted);
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.body.accepted, true);
    assert.equal((await fixture.sessionRef.get()).data().serverValidatedVisibility, true);

    const completion = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(completion.rewarded, true);
    assert.equal(completion.amountCoins, 5);
    const replay = await completeFeaturedAdViewingSession.run(
      memberRequest(fixture.uid, fixture.sessionId),
    );
    assert.equal(replay.rewarded, true);
    assert.equal(replay.idempotentReplay, true);

    const [user, ledger, claim, session, eventDocs, campaign] = await Promise.all([
      fixture.userRef.get(),
      fixture.userRef.collection("walletLedger").doc("featured_ad_reward_" + fixture.sessionId).get(),
      db.collection("featuredAdRewardClaims").doc(fixture.sessionId).get(),
      fixture.sessionRef.get(),
      fixture.sessionRef.collection("providerEvents").get(),
      fixture.campaignRef.get(),
    ]);
    assert.equal(user.data().coins, 15);
    assert.ok(user.data().walletUpdatedAt);
    assert.equal(ledger.exists, true);
    assert.equal(ledger.data().amount, 5);
    assert.equal(ledger.data().type, "featured_ad_reward");
    assert.equal(claim.exists, true);
    assert.equal(session.data().rewardClaimed, true);
    assert.equal(campaign.data().spentRewardCoins, 5);
    assert.equal(eventDocs.size, 1);
    assert.equal((await fixture.activeRef.get()).exists, false);
  } finally {
    if (priorFunctionsEmulator === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = priorFunctionsEmulator;
    if (priorSecret === undefined) delete process.env.XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET;
    else process.env.XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET = priorSecret;
    await cleanupFixture(fixture);
  }
});

test("production environment cannot settle featured-ad rewards even when persisted session flags claim provider validation", async () => {
  const fixture = await seedFixture("image");
  const priorFunctionsEmulator = process.env.FUNCTIONS_EMULATOR;
  try {
    await fixture.sessionRef.update({ serverValidatedVisibility: true, serverValidatedPlayback: true, serverValidatedProgressPercent: 100, serverValidatedContinuousVisibleMs: 15000 });
    process.env.FUNCTIONS_EMULATOR = "false";
    const result = await completeFeaturedAdViewingSession.run(memberRequest(fixture.uid, fixture.sessionId));
    assert.equal(result.rewarded, false);
    assert.equal((await fixture.userRef.get()).data().coins, 10);
    assert.equal((await fixture.userRef.collection("walletLedger").doc("featured_ad_reward_" + fixture.sessionId).get()).exists, false);
  } finally {
    if (priorFunctionsEmulator === undefined) process.env.FUNCTIONS_EMULATOR = "true";
    else process.env.FUNCTIONS_EMULATOR = priorFunctionsEmulator;
    await cleanupFixture(fixture);
  }
});

test("legacy featured campaign counters are read during hash-key migration and cannot reset reward caps", async () => {
  const fixture = await seedFixture("image");
  const legacyRef = db.collection("featuredAdCampaignMembers").doc(fixture.uid + "_" + fixture.campaignId);
  try {
    await legacyRef.set({ rewardedViews: 5, rewardTimestampsMs: [fixture.now - 5000, fixture.now - 4000, fixture.now - 3000, fixture.now - 2000, fixture.now - 1000] });
    const event = makeEvent(fixture, fixture.now);
    await applyFeaturedAdProviderEvent({ event, payloadHash: payloadHash(event), nowMs: fixture.now });
    const result = await completeFeaturedAdViewingSession.run(memberRequest(fixture.uid, fixture.sessionId));
    assert.equal(result.rewarded, false);
    assert.equal(result.reason, "campaign_rolling_cap");
    assert.equal((await fixture.userRef.get()).data().coins, 10);
    assert.equal((await fixture.userRef.collection("walletLedger").doc("featured_ad_reward_" + fixture.sessionId).get()).exists, false);
    assert.equal((await legacyRef.get()).exists, true);
    const migratedRef = db.collection("featuredAdCampaignMembers").doc(featuredAdCampaignMemberCounterId(fixture.uid, fixture.campaignId));
    assert.equal((await migratedRef.get()).exists, false);
  } finally {
    await legacyRef.delete().catch(() => undefined);
    await cleanupFixture(fixture);
  }
});

test("provider and settlement retain original policy after later owner edit, and bind ledger/claim to snapshot", async () => {
  const fixture = await seedFixture("image");
  try {
    const original = (await fixture.sessionRef.get()).data();
    const newPolicy = {...original.rewardPolicySnapshot.policy, rewardCoinsPerView: 1, imageContinuousVisibleMs: 20000};
    await fixture.policyRef.set({version: 2, policy: newPolicy});
    const event = makeEvent(fixture, fixture.now);
    await applyFeaturedAdProviderEvent({event,payloadHash:payloadHash(event),nowMs:fixture.now});
    const result = await completeFeaturedAdViewingSession.run(memberRequest(fixture.uid, fixture.sessionId));
    assert.equal(result.amountCoins, 5);
    const ledger = (await fixture.userRef.collection("walletLedger").doc("featured_ad_reward_" + fixture.sessionId).get()).data();
    const claim = (await db.collection("featuredAdRewardClaims").doc(fixture.sessionId).get()).data();
    assert.equal(ledger.policyVersion, 1);
    assert.equal(ledger.rewardPolicySnapshotHash, original.rewardPolicySnapshotHash);
    assert.equal(claim.rewardPolicySnapshotHash, original.rewardPolicySnapshotHash);
  } finally { await cleanupFixture(fixture); }
});
test("legacy unbound session cannot receive provider evidence or new wallet credit", async () => {
  const fixture = await seedFixture("image");
  try {
    const {FieldValue} = require("firebase-admin/firestore");
    await fixture.sessionRef.update({rewardPolicySnapshot:FieldValue.delete(),rewardPolicySnapshotHash:FieldValue.delete()});
    const event = makeEvent(fixture, fixture.now);
    await assert.rejects(() => applyFeaturedAdProviderEvent({event,payloadHash:payloadHash(event),nowMs:fixture.now}), /provider_reward_snapshot_invalid/);
    await assert.rejects(() => completeFeaturedAdViewingSession.run(memberRequest(fixture.uid,fixture.sessionId)), e=>e.code==="failed-precondition");
    assert.equal((await fixture.userRef.get()).data().coins,10);
    assert.equal((await db.collection("featuredAdRewardClaims").doc(fixture.sessionId).get()).exists,false);
  } finally { await cleanupFixture(fixture); }
});
