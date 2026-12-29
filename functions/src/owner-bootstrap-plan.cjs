'use strict';
// Pure planning boundary, not a Firebase writer or an authentication verifier.
// Only a trusted, isolated server adapter may supply evidence. Never expose as callable.
const projectId = 'mawda-app-2026';
const fail = code => { throw new Error(code); };
const exact = (a,b) => a !== null && typeof a === 'object' && !Array.isArray(a) && Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => Object.hasOwn(a,k) && a[k] === b[k]);
const atom = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const hash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const time = v => Number.isSafeInteger(v) && v > 0;
function planOwnerBootstrap({ protectedIdentity: id, evidence: e, snapshot: s, now, privacyPolicy: p }) {
  if (!id || id.projectId !== projectId || !atom(id.uid) || typeof id.email !== 'string' || id.email !== id.email.trim().toLowerCase() || !/^[^@\s]+@[^@\s]+$/.test(id.email) || !hash(id.approvalDigest) || !hash(id.sourceDigest) || !time(now)) fail('PROTECTED_IDENTITY_INVALID');
  if (!e || e.projectId !== projectId || e.uid !== id.uid || e.email !== id.email || e.emailVerified !== true || e.disabled !== false || e.revoked !== false || e.tokenSignatureVerified !== true || e.accountLookupMatched !== true || e.mfaEnrolled !== true || e.mfaCompleted !== true || e.ownerApprovalDigest !== id.approvalDigest || e.sourceDigest !== id.sourceDigest || !time(e.authTime) || now < e.authTime || now-e.authTime > 900 || !time(e.checkedAt) || now < e.checkedAt || now-e.checkedAt > 30 || !time(e.expiresAt) || now >= e.expiresAt) fail('TRUSTED_PROOF_REQUIRED');
  if (!p || typeof p.version !== 'string' || !hash(p.hash) || !e.privacy || e.privacy.uid !== id.uid || e.privacy.actorType !== 'member' || e.privacy.version !== p.version || e.privacy.hash !== p.hash || e.privacy.explicit !== true || !time(e.privacy.acknowledgedAt) || e.privacy.acknowledgedAt > now) fail('PRIVACY_PROOF_REQUIRED');
  if (!e.device || e.device.uid !== id.uid || !hash(e.device.publicKeyDigest) || !hash(e.device.challengeDigest) || e.device.signatureVerified !== true || e.device.attestationVerified !== true || e.device.fresh !== true || !time(e.device.expiresAt) || now >= e.device.expiresAt) fail('DEVICE_PROOF_REQUIRED');
  // The adapter must hold the shared, serializable membership/guest allocator interlock
  // for every read and planned create. A console screenshot or client count is not evidence.
  if (!s || s.projectId !== projectId || s.databaseId !== '(default)' || s.serializable !== true || s.globalAllocatorInterlock !== true || s.inventoryComplete !== true || !time(s.checkedAt) || now < s.checkedAt || now-s.checkedAt > 30) fail('ATOMIC_INVENTORY_REQUIRED');
  const expected = {schemaVersion:1,ownerUid:id.uid,personalSequence:1,personalId:'001',identityModel:'single_platform_owner',bootstrapApprovalDigest:id.approvalDigest,sourceDigest:id.sourceDigest};
  const profile = {uid:id.uid,memberId:id.uid,personalSequence:1,personalId:'001',email:id.email,emailVerified:true,profileVisibility:'private',profileCompleted:false,ownerBootstrapStatus:'pending_reconciliation'};
  const identity = {uid:id.uid,personalSequence:1,personalId:'001',kind:'super_owner'};
  const allocation = {lastSequence:1,nextSequence:2};
  const device = {uid:id.uid,publicKeyDigest:e.device.publicKeyDigest,challengeDigest:e.device.challengeDigest,consumed:true};
  const records = {ownerRegistry:expected,ownerProfile:profile,identityById:identity,identityByUid:identity,allocator:allocation,deviceBinding:device};
  if (s.foreignOrLegacyIdentityConflict !== false || s.accountGuestIdentityExists !== false || s.otherAllocationExists !== false) fail('IDENTITY_CONFLICT');
  if (s.existingClaims !== 'none') fail('CLAIM_STATE_REQUIRES_RECONCILIATION');
  const empty = Object.keys(records).every(k => s.records?.[k] === null);
  if (!empty) {
    if (Object.keys(records).every(k => exact(s.records?.[k],records[k])) && s.challengeState === 'consumed-by-exact-bootstrap' && s.bootstrapReceiptMatch === true) return {state:'ALREADY_PENDING_RECONCILIATION', releaseAuthorized:false, claimsAuthorized:false, creates:[]};
    fail('PARTIAL_OR_CONFLICTING_BOOTSTRAP');
  }
  if (s.globalIdentityCount !== 0 || s.memberCount !== 0 || s.guestCount !== 0 || s.challengeState !== 'fresh-unconsumed' || s.bootstrapReceiptMatch !== false) fail('EMPTY_UNIQUE_BOOTSTRAP_REQUIRED');
  // All creates and the one-use challenge precondition must commit together, or none do.
  // No claims, display fields, wallet/rewards, new Auth user, or active session created.
  return {state:'PENDING_RECONCILIATION',releaseAuthorized:false,claimsAuthorized:false,creates:records,consumeChallengeDigest:e.device.challengeDigest,bootstrapReceiptDigest:id.approvalDigest};
}
module.exports={planOwnerBootstrap};
