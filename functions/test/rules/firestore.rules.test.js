const { requireVerifiedRulesRoute } = require("../../scripts/verified-firestore-rules-preflight.cjs");
const local = requireVerifiedRulesRoute();
// All authenticated contexts and seed records below are official Rules SDK
// synthetic fixtures in the isolated Firestore emulator, never live accounts.

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
} = require("firebase/firestore");

let env;

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: local.projectId,
    firestore: {
      host: local.endpoints.firestore.host,
      port: local.endpoints.firestore.port,
      rules: readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8"),
    },
  });
});

test.after(async () => {
  await env.cleanup();
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/alice"), { uid: "alice", coins: 1200 });
    await setDoc(doc(db, "users/bob"), { uid: "bob", coins: 800 });
    await setDoc(doc(db, "users/alice/walletLedger/transfer-1"), {
      transferId: "transfer-1",
      amount: -100,
    });
    await setDoc(doc(db, "coinTransfers/transfer-1"), {
      senderUid: "alice",
      recipientUid: "bob",
      grossAmount: 100,
    });
    await setDoc(doc(db, "platformSettings/registration"), {
      enabled: true,
      minimumAge: 18,
    });
  });
});

test("a member can read only their own profile", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  const bob = env.authenticatedContext("bob").firestore();

  await assertSucceeds(getDoc(doc(alice, "users/alice")));
  await assertFails(getDoc(doc(alice, "users/bob")));
  await assertFails(getDocs(collection(alice, "users")));
  await assertFails(getDoc(doc(bob, "users/alice")));
});

test("members cannot self-assign biometric verification or mutate server-managed profiles", async () => {
  const alice = env.authenticatedContext("alice").firestore();

  await assertFails(setDoc(doc(alice, "users/alice"), {
    uid: "alice",
    biometricVerification: { status: "verified" },
  }, { merge: true }));
  await assertFails(setDoc(doc(alice, "users/alice"), {
    biometricVerification: { status: "verified" },
    platformOwner: true,
  }, { merge: true }));
});

test("a member can read their own wallet ledger but cannot write it", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  const bob = env.authenticatedContext("bob").firestore();

  await assertSucceeds(
    getDoc(doc(alice, "users/alice/walletLedger/transfer-1")),
  );
  await assertSucceeds(
    getDocs(collection(alice, "users/alice/walletLedger")),
  );
  await assertFails(
    getDoc(doc(bob, "users/alice/walletLedger/transfer-1")),
  );
  await assertFails(
    setDoc(doc(alice, "users/alice/walletLedger/fake-credit"), {
      amount: 999999,
    }),
  );
});

test("only a sender or recipient can read a transfer document", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  const bob = env.authenticatedContext("bob").firestore();
  const mallory = env.authenticatedContext("mallory").firestore();

  await assertSucceeds(getDoc(doc(alice, "coinTransfers/transfer-1")));
  await assertSucceeds(getDoc(doc(bob, "coinTransfers/transfer-1")));
  await assertFails(getDoc(doc(mallory, "coinTransfers/transfer-1")));
  await assertFails(getDocs(collection(alice, "coinTransfers")));
  await assertFails(
    setDoc(doc(alice, "coinTransfers/fake-transfer"), {
      senderUid: "alice",
      recipientUid: "mallory",
      grossAmount: 1000000,
    }),
  );
});

test("platform settings and all other server-managed documents are denied", async () => {
  const alice = env.authenticatedContext("alice").firestore();

  await assertFails(getDoc(doc(alice, "platformSettings/registration")));
  await assertFails(
    setDoc(doc(alice, "platformSettings/registration"), {
      enabled: true,
      minimumAge: 1,
    }),
  );
  await assertFails(
    setDoc(doc(alice, "adminAuditLogs/fake"), { action: "owner_escalation" }),
  );
});


test("media metadata and access audit collections are server-only", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  const bob = env.authenticatedContext("bob").firestore();

  await assertFails(getDoc(doc(alice, "mediaAssets/media-1")));
  await assertFails(getDocs(collection(alice, "mediaAssets")));
  await assertFails(setDoc(doc(alice, "mediaAssets/fake"), {
    ownerUid: "alice",
    objectPath: "quarantine/alice/fake",
    status: "security_approved",
  }));
  await assertFails(getDoc(doc(bob, "mediaAccessAudit/audit-1")));
  await assertFails(setDoc(doc(alice, "mediaAccessAudit/fake"), {
    actorUid: "alice",
    action: "owner_media_inspection_url_issued",
  }));
});


test("biometric requests, playback grants and verification audit records are server-only", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  await assertFails(getDoc(doc(alice, "biometricVerificationRequests/request-1")));
  await assertFails(getDocs(collection(alice, "biometricVerificationRequests")));
  await assertFails(setDoc(doc(alice, "biometricVerificationRequests/fake"), {
    uid: "alice", status: "verified",
  }));
  await assertFails(getDoc(doc(alice, "biometricOwnerPlaybackGrants/request-1_alice")));
  await assertFails(setDoc(doc(alice, "biometricOwnerPlaybackGrants/fake"), {
    reviewerUid: "alice", expiresAt: Date.now() + 60000,
  }));
  await assertFails(getDoc(doc(alice, "verificationAuditLogs/biometric_reward_fake")));
});


test("featured-ad viewing, reward-policy, campaign-version, financial-ledger and audit paths are server-only", async () => {
  const alice = env.authenticatedContext("alice").firestore();
  const protectedPaths = [
    "featuredAdCampaigns/campaign-12345678",
    "featuredAdViewingSessions/00000000-0000-4000-8000-000000000001",
    "featuredAdViewingSessions/00000000-0000-4000-8000-000000000001/providerEvents/event-12345678",
    "activeFeaturedAdViewingSessions/alice",
    "users/alice/featuredAdRewardDays/2026-11-23",
    "featuredAdCampaignMembers/alice_campaign-12345678",
    "platformSettings/featuredAdRewardPolicy",
    "timedAdCampaigns/campaign-12345678",
    "timedAdCampaignVersions/campaign-12345678/versions/1",
    "featuredAdFinancials/campaign-12345678",
    "featuredAdFinancials/campaign-12345678/events/event-12345678",
    "callSessions/call_20261212_00000001/providerMediaEvents/event_20261212_00000001",
    "callSessions/call_20261212_00000001/providerMediaIntervals/connection_20261212_00000001",
    "callMediaProviderAudit/audit_20261212_00000001",
    "featuredAdFinancialVersions/campaign-12345678/versions/1",
    "adminAuditLogs/featured_ad_finance_event-12345678",
  ];
  for (const path of protectedPaths) {
    await assertFails(getDoc(doc(alice, path)));
    await assertFails(setDoc(doc(alice, path), { status: "published", coins: 999999 }));
  }
});

// Supplementary provider control ledgers are server-only. Even a forged
// owner-looking client token must not manage credentials, quota or deletion.
test("supplemental storage, retention and call provider records deny direct client access", async () => {
  const paths = [
    "supplementalPrivateMediaV1/probe-object",
    "canonicalSupplementalIntentsV1/probe-intent",
    "callProviderBindings/probe-call",
    "callProviderResourceEvidence/probe-provider",
    "callProviderQuotaLedgers/probe-provider",
    "callProviderReservations/probe-call",
    "callSessions/probe-call/providerConsents/probe-user",
  ];
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const path of paths) await setDoc(doc(db,path),{fixture:true,ownerUid:"alice"});
  });
  for (const db of [env.unauthenticatedContext().firestore(),env.authenticatedContext("alice").firestore(),env.authenticatedContext("owner",{superOwner:true,role:"super_owner"}).firestore()]) {
    for (const path of paths) {
      await assertFails(getDoc(doc(db,path)));
      await assertFails(getDocs(collection(db,path.split("/").slice(0,-1).join("/"))));
      await assertFails(setDoc(doc(db,path),{fixture:false}));
      await assertFails(deleteDoc(doc(db,path)));
    }
  }
});

/* Exact current privacy self-read only; all account claims are synthetic
 * official Rules SDK contexts, never real users or credentials. */
const privacyVersion="2026-12-08.1";
const privacyHash="cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df";
const privacyPath=(uid,version=privacyVersion)=>"privacyAcknowledgements/"+uid+"_"+version;
const privacyRecord=(uid,actorType="member",overrides={})=>({
  uid,actorType,policyVersion:privacyVersion,policyHash:privacyHash,...overrides
});
const memberPrivacy=(uid,provider="google.com",verified=true)=>env.authenticatedContext(uid,{
  firebase:{sign_in_provider:provider},email_verified:verified
}).firestore();
const guestPrivacy=uid=>env.authenticatedContext(uid,{
  firebase:{sign_in_provider:"anonymous"},email_verified:false
}).firestore();
async function seedPrivacy(path,data){
  await env.withSecurityRulesDisabled(context=>setDoc(doc(context.firestore(),path),data));
}

test("privacy member can get only own exact current acknowledgement with verified Google or email link token",async()=>{
  await seedPrivacy(privacyPath("alice"),privacyRecord("alice","member",{locale:"ar",appVersion:"1.0",createdAt:new Date(),acknowledgedAt:new Date()}));
  await seedPrivacy(privacyPath("bob"),privacyRecord("bob"));
  for(const provider of ["google.com","password"]){
    const alice=memberPrivacy("alice",provider);
    const snapshot=await assertSucceeds(getDoc(doc(alice,privacyPath("alice"))));
    assert.equal(snapshot.exists(),true);
    assert.equal(snapshot.data().uid,"alice");
    await assertFails(getDoc(doc(alice,privacyPath("bob"))));
  }
  await assertFails(getDoc(doc(memberPrivacy("bob"),privacyPath("alice"))));
});

test("privacy get denies unauthenticated, unverified, unsupported provider and owner-looking claims",async()=>{
  await seedPrivacy(privacyPath("alice"),privacyRecord("alice"));
  for(const db of [env.unauthenticatedContext().firestore(),
    memberPrivacy("alice","google.com",false),memberPrivacy("alice","password",false),
    memberPrivacy("alice","phone"),memberPrivacy("alice","custom"),memberPrivacy("alice","apple.com"),
    env.authenticatedContext("alice",{email_verified:true,role:"super_owner",superOwner:true}).firestore()]){
    await assertFails(getDoc(doc(db,privacyPath("alice"))));
  }
  const owner=env.authenticatedContext("owner",{firebase:{sign_in_provider:"google.com"},email_verified:true,role:"super_owner",superOwner:true}).firestore();
  await assertFails(getDoc(doc(owner,privacyPath("alice"))));
});

test("privacy guest can get own canonical guest record, never member actor or another guest",async()=>{
  await seedPrivacy(privacyPath("guest-a"),privacyRecord("guest-a","guest"));
  await seedPrivacy(privacyPath("guest-b"),privacyRecord("guest-b","guest"));
  await seedPrivacy(privacyPath("alice"),privacyRecord("alice","member"));
  const guest=guestPrivacy("guest-a");
  const own=await assertSucceeds(getDoc(doc(guest,privacyPath("guest-a"))));
  assert.equal(own.data().actorType,"guest");
  await assertFails(getDoc(doc(guest,privacyPath("guest-b"))));
  await assertFails(getDoc(doc(guestPrivacy("alice"),privacyPath("alice"))));
  await assertFails(getDoc(doc(memberPrivacy("guest-a"),privacyPath("guest-a"))));
});

test("privacy missing exact own document is readable as nonexistent only for canonical eligible actors",async()=>{
  for(const db of [memberPrivacy("absent"),memberPrivacy("absent","password"),guestPrivacy("absent")]){
    const snapshot=await assertSucceeds(getDoc(doc(db,privacyPath("absent"))));
    assert.equal(snapshot.exists(),false);
    await assertFails(getDoc(doc(db,privacyPath("other-absent"))));
    await assertFails(getDoc(doc(db,privacyPath("absent","old"))));
  }
  for(const db of [env.unauthenticatedContext().firestore(),memberPrivacy("absent","google.com",false),memberPrivacy("absent","custom")]){
    await assertFails(getDoc(doc(db,privacyPath("absent"))));
  }
});

test("privacy corrupt own path cannot leak foreign UID, wrong revision/hash/actor, extra data or malformed metadata",async()=>{
  const variants=[
    {uid:"bob"}, {actorType:"guest"},{policyVersion:"old"},{policyHash:"0".repeat(64)},
    {internalSecret:"foreign-sensitive"},{appVersion:{foreign:"private"}},{locale:"private"},
    {acknowledgedAt:"private"},{createdAt:{private:true}}
  ];
  for(const [index,overrides] of variants.entries()){
    const uid="bad-"+index;
    await seedPrivacy(privacyPath(uid),privacyRecord(uid,"member",overrides));
    await assertFails(getDoc(doc(memberPrivacy(uid),privacyPath(uid))));
  }
  await seedPrivacy(privacyPath("old-user","old"),privacyRecord("old-user","member"));
  await assertFails(getDoc(doc(memberPrivacy("old-user"),privacyPath("old-user","old"))));
  await seedPrivacy(privacyPath("missing-revision"),{uid:"missing-revision",actorType:"member",policyHash:privacyHash});
  await assertFails(getDoc(doc(memberPrivacy("missing-revision"),privacyPath("missing-revision"))));
});

test("privacy collection list, exact query, create, update and delete are denied for every eligible actor",async()=>{
  await seedPrivacy(privacyPath("alice"),privacyRecord("alice"));
  await seedPrivacy(privacyPath("guest-a"),privacyRecord("guest-a","guest"));
  const {query,where,documentId,updateDoc}=require("firebase/firestore");
  for(const [uid,db,actor] of [["alice",memberPrivacy("alice"),"member"],["guest-a",guestPrivacy("guest-a"),"guest"]]){
    const existing=doc(db,privacyPath(uid));
    await assertFails(getDocs(collection(db,"privacyAcknowledgements")));
    await assertFails(getDocs(query(collection(db,"privacyAcknowledgements"),where(documentId(),"==",uid+"_"+privacyVersion))));
    await assertFails(setDoc(doc(db,privacyPath(uid,"old")),privacyRecord(uid,actor)));
    await assertFails(setDoc(existing,privacyRecord(uid,actor)));
    await assertFails(updateDoc(existing,{policyVersion:"other"}));
    await assertFails(deleteDoc(existing));
  }
  for(const [uid,db,actor] of [["new-member",memberPrivacy("new-member"),"member"],["new-guest",guestPrivacy("new-guest"),"guest"]]){
    await assertFails(setDoc(doc(db,privacyPath(uid)),privacyRecord(uid,actor)));
  }
});

test("privacy self-read grants no access to nested acknowledgement records or other server-only collections",async()=>{
  await seedPrivacy(privacyPath("alice"),privacyRecord("alice"));
  await seedPrivacy(privacyPath("alice")+"/private/secret",{uid:"alice"});
  const alice=memberPrivacy("alice");
  await assertSucceeds(getDoc(doc(alice,privacyPath("alice"))));
  await assertFails(getDoc(doc(alice,privacyPath("alice")+"/private/secret")));
  await assertFails(getDocs(collection(alice,privacyPath("alice")+"/private")));
  await assertFails(getDoc(doc(alice,"platformSettings/registration")));
  await assertFails(getDoc(doc(alice,"adminAuditLogs/secret")));
});
