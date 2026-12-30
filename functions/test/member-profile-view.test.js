const test = require("node:test");
const assert = require("node:assert/strict");
const { canViewMemberProfile, projectPublicMemberProfile } = require("../lib/member-profile-view");

test("profile visibility is private unless explicitly public", () => {
  assert.equal(projectPublicMemberProfile("member-1", { fullName: "A" }), null);
  assert.equal(projectPublicMemberProfile("member-1", { profileVisibility: "private" }), null);
});

test("public projection returns only the approved profile allowlist", () => {
  const result = projectPublicMemberProfile("member-1", {
    profileVisibility: "public",
    fullName: "Member One",
    username: "member_one",
    bio: "Hello",
    age: 29,
    email: "private@example.test",
    coins: 9000,
    phone: "+000000",
    interests: ["reading"],
    goals: ["friendship"],
  });
  assert.deepEqual(result, {
    uid: "member-1",
    displayName: "Member One",
    username: "member_one",
    bio: "Hello",
    profession: "",
    country: "",
    region: "",
    gender: "",
    maritalStatus: "",
    interests: ["reading"],
    goals: ["friendship"],
    socialLinks: {},
  });
  assert.equal(Object.hasOwn(result, "age"), false);
  assert.equal(Object.hasOwn(result, "email"), false);
  assert.equal(Object.hasOwn(result, "coins"), false);
});

test("display name falls back safely and text is bounded", () => {
  const result = projectPublicMemberProfile("member-2", {
    profileVisibility: "public",
    fullName: " ",
    bio: "x".repeat(600),
  });
  assert.equal(result.displayName, "X-Mood-Platform Member");
  assert.equal(result.bio.length, 500);
});

test("only the owner or an explicitly public member profile can be viewed", () => {
  assert.equal(canViewMemberProfile("member-1", "member-1", "private"), true);
  assert.equal(canViewMemberProfile("member-2", "member-1", "public"), true);
  assert.equal(canViewMemberProfile("member-2", "member-1", "private"), false);
  assert.equal(canViewMemberProfile("member-2", "member-1", undefined), false);
  assert.equal(canViewMemberProfile("member-2", "member-1", "unexpected"), false);
});


const LINK_NOW = 1_800_000_000_000;
const TARGET = "member-social";
const VIEWER = "member-viewer";
// Synthetic data only: this tests the read predicate, not an actual Owner
// review, enrollment, account or provider authorization.
function activeLinkLease(uid = TARGET) {
  return {
    status: "verified", verificationMethod: "super_owner_manual_review",
    trustModel: "server_authoritative_owner_decision", reviewerRole: "super_owner",
    reviewerMfaVerified: true, decision: "accepted", reviewerUid: "fixture_reviewer",
    reviewRequestId: "fixture_review_request_01", accountUid: uid,
    acceptedAt: new Date(LINK_NOW - 10_000), reviewerMfaAt: new Date(LINK_NOW - 11_000),
    expiresAt: new Date(LINK_NOW + 60_000),
  };
}
const canonicalLinks = {
  instagram: "https://www.instagram.com/fixture/", x: "https://x.com/fixture",
  facebook: "https://facebook.com/fixture", whatsapp: "https://wa.me/000000000",
};
function publicLinkData(extra = {}) {
  return {
    profileVisibility: "public", profileCompleted: true,
    biometricVerification: activeLinkLease(), hiddenSocialLinks: ["whatsapp"],
    profileSocialLinks: canonicalLinks,
    approvedSocialLinks: { x: "https://x.com/stale_fixture", whatsapp: "https://wa.me/111111111" },
    ...extra,
  };
}
const project = (data, viewer = VIEWER, nowMs = LINK_NOW) => projectPublicMemberProfile(TARGET, publicLinkData(data), viewer, nowMs);

test("public projection reads only canonical validated links with active account-bound lease and explicit privacy", () => {
  const result = project({ profileSocialLinks: {
    ...canonicalLinks, evil: "https://instagram.com.attacker.example/fixture",
    unsafe: "http://www.instagram.com/fixture", facebook: "https://facebook.com@bad.example/fixture",
  } });
  assert.deepEqual(result.socialLinks, { instagram: canonicalLinks.instagram, x: canonicalLinks.x });
  for (const key of ["profileSocialLinks","approvedSocialLinks","biometricVerification","hiddenSocialLinks"]) {
    assert.equal(Object.hasOwn(result,key),false,`${key} not projected`);
  }
  assert.deepEqual(project({profileSocialLinks:undefined}).socialLinks,{},"legacy approvedSocialLinks is never publication authority");
  assert.deepEqual(projectPublicMemberProfile(TARGET,publicLinkData(),undefined,LINK_NOW).socialLinks,{},"no viewer cannot obtain links");
});

test("missing, cross-account, malformed, incomplete or expired biometric verification denies every link", () => {
  for (const data of [
    {profileCompleted:false}, {profileCompleted:undefined}, {biometricVerification:null},
    {biometricVerification:activeLinkLease("another-member")},
    {biometricVerification:{status:"verified"}},
    {biometricVerification:{...activeLinkLease(),reviewerMfaVerified:false}},
    {biometricVerification:{...activeLinkLease(),expiresAt:new Date(LINK_NOW)}},
    {biometricVerification:{...activeLinkLease(),revokedAt:new Date(LINK_NOW-100)}},
  ]) {
    assert.deepEqual(project(data).socialLinks,{});
    assert.deepEqual(project(data,TARGET).socialLinks,{},"existing self biometric condition preserved");
  }
  assert.deepEqual(project({},VIEWER,LINK_NOW+60_000).socialLinks,{},"same stored record must be rechecked at expiry");
});

test("hidden links stay hidden in any other viewer projection and own management remains available", () => {
  assert.deepEqual(project({}).socialLinks, {
    instagram:canonicalLinks.instagram,x:canonicalLinks.x,facebook:canonicalLinks.facebook,
  });
  assert.deepEqual(project({},TARGET).socialLinks,canonicalLinks);
  assert.deepEqual(project({},"fixture_privileged_role_uid").socialLinks,project({}).socialLinks);
  assert.deepEqual(project({hiddenSocialLinks:["instagram","x","facebook","whatsapp"]}).socialLinks,{});
  assert.deepEqual(project({hiddenSocialLinks:[]}).socialLinks,canonicalLinks);
  for(const rawHidden of [undefined,null,{},"whatsapp",["whatsapp",null],["unknown"],[" whatsapp"],Array(1)]) {
    assert.deepEqual(project({hiddenSocialLinks:rawHidden}).socialLinks,{},"ambiguous privacy is not public permission");
    assert.deepEqual(project({hiddenSocialLinks:rawHidden},TARGET).socialLinks,canonicalLinks);
  }
});

test("shared read helper never exposes private controls to another viewer", () => {
  const {projectMemberSocialLinkAccess}=require("../lib/member-social-links-access");
  const other=projectMemberSocialLinkAccess(publicLinkData(),TARGET,VIEWER,LINK_NOW);
  assert.equal(other.canManage,false);
  assert.deepEqual(other.hiddenProviders,[]);
  assert.deepEqual(other.visibleLinks,project({}).socialLinks);
  const own=projectMemberSocialLinkAccess(publicLinkData(),TARGET,TARGET,LINK_NOW);
  assert.equal(own.canManage,true);
  assert.deepEqual(own.hiddenProviders,["whatsapp"]);
  assert.deepEqual(own.visibleLinks,canonicalLinks);
});

test("projection omits malformed containers and private profiles before link decisions", () => {
  assert.deepEqual(project({profileSocialLinks:["https://instagram.com/fixture"]}).socialLinks,{});
  assert.equal(project({profileVisibility:"private"}),null);
  assert.equal(project({profileVisibility:undefined}),null);
});

const { projectCoinVisibility } = require("../lib/member-profile-view");

test("coin balance is visible only to the profile owner or sole Super Owner", () => {
  assert.deepEqual(projectCoinVisibility({
    viewerUid: "member-1", targetUid: "member-1", targetCoins: 9000,
    hideCoinsActive: true, viewerIsSoleOwner: false,
  }), { visible: true, hiddenByPrivacy: false, balance: 9000 });
  assert.deepEqual(projectCoinVisibility({
    viewerUid: "member-2", targetUid: "member-1", targetCoins: 9000,
    hideCoinsActive: true, viewerIsSoleOwner: false,
  }), { visible: false, hiddenByPrivacy: true });
  assert.deepEqual(projectCoinVisibility({
    viewerUid: "moderator-1", targetUid: "member-1", targetCoins: 9000,
    hideCoinsActive: true, viewerIsSoleOwner: false,
  }), { visible: false, hiddenByPrivacy: true });
  assert.deepEqual(projectCoinVisibility({
    viewerUid: "owner-uid", targetUid: "member-1", targetCoins: 9000,
    hideCoinsActive: true, viewerIsSoleOwner: true,
  }), { visible: true, hiddenByPrivacy: false, balance: 9000 });
  assert.throws(() => projectCoinVisibility({
    viewerUid: "member-1", targetUid: "member-1", targetCoins: -1,
    hideCoinsActive: false, viewerIsSoleOwner: false,
  }), /INVALID_COIN_BALANCE/);
});
