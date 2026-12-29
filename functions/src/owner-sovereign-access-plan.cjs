'use strict';
// Trusted server boundary contract. No public callable, SDK, network, or claims setter.
// A real adapter must read its data inside the same serializable transaction as the
// nonce consumption + intended mutation/outbox. Caller-provided booleans are not proof.
const PROJECT='mawda-app-2026';
const MAX_AUTH_AGE=900;
const MAX_CRITICAL_AUTH_AGE=120;
const h=v=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const id=v=>typeof v==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const deny=()=>{throw new Error('OWNER_AUTHORIZATION_DENIED');};
const OPERATIONS=Object.freeze({
  'personal.profile.read':Object.freeze({scope:'personal',kind:'read'}),
  'personal.profile.update':Object.freeze({scope:'personal',kind:'mutation'}),
  'sovereign.dashboard.enter':Object.freeze({scope:'sovereign',kind:'read'}),
  'sovereign.dashboard.overview.read':Object.freeze({scope:'sovereign',kind:'read'}),
  'sovereign.security.session.revoke':Object.freeze({scope:'sovereign',kind:'critical'}),
  'sovereign.operations.command.enqueue':Object.freeze({scope:'sovereign',kind:'critical'}),
});
function authorize({trustedIdentity:i, token:t, account:a, snapshot:s, operation:o, proof:p, now}) {
  const policy=typeof o?.action==='string' && Object.hasOwn(OPERATIONS,o.action) ? OPERATIONS[o.action] : null;
  if(!policy||!id(o.target)||!h(o.payloadDigest)||!positive(now)||!i||i.projectId!==PROJECT||!id(i.uid)||!h(i.authorityDigest))deny();
  if(!t||t.projectId!==PROJECT||t.uid!==i.uid||t.platformOwner!==true||t.platformOwnerUid!==i.uid||t.signatureVerified!==true||!positive(t.authTime)||now<t.authTime||now-t.authTime>(policy.kind==='critical'?MAX_CRITICAL_AUTH_AGE:MAX_AUTH_AGE)||!positive(t.expiresAt)||now>=t.expiresAt||!id(t.factorId))deny();
  if(!a||a.uid!==i.uid||a.projectId!==PROJECT||a.disabled!==false||a.emailVerified!==true||a.exactProtectedEmailMatch!==true||a.revoked!==false||!positive(a.checkedAt)||now<a.checkedAt||now-a.checkedAt>10||!Array.isArray(a.factorIds)||!a.factorIds.includes(t.factorId)||!positive(a.revocationEpoch)||t.authTime<a.revocationEpoch)deny();
  if(!s||s.projectId!==PROJECT||s.databaseId!=='(default)'||s.serializable!==true||!s.registry||s.registry.ownerUid!==i.uid||s.registry.identityModel!=='single_platform_owner'||s.registry.personalSequence!==1||s.registry.personalId!=='001'||s.registry.status!=='active'||s.registry.authorityDigest!==i.authorityDigest||!h(s.registry.reconciledReceiptDigest))deny();
  if(!s.profile||s.profile.uid!==i.uid||s.profile.memberId!==i.uid||s.profile.personalSequence!==1||s.profile.personalId!=='001'||s.profile.ownerBootstrapStatus!=='active'||s.profile.accountStatus!=='active'||s.profile.emailVerified!==true||s.profile.currentPrivacyAcknowledged!==true)deny();
  for(const entry of [s.identityByUid,s.identityById])if(!entry||entry.uid!==i.uid||entry.personalSequence!==1||entry.personalId!=='001'||entry.kind!=='super_owner')deny();
  if(!s.session||s.session.uid!==i.uid||s.session.status!=='active'||s.session.revocationEpoch!==a.revocationEpoch||s.session.authTime!==t.authTime||s.session.factorId!==t.factorId||!h(s.session.sessionDigest)||!h(s.session.devicePublicKeyDigest)||!positive(s.session.expiresAt)||now>=s.session.expiresAt||s.session.privacyRevisionCurrent!==true||s.session.deviceTrusted!==true)deny();
  if(!p||p.uid!==i.uid||p.action!==o.action||p.scope!==policy.scope||p.target!==o.target||p.payloadDigest!==o.payloadDigest||p.sessionDigest!==s.session.sessionDigest||p.devicePublicKeyDigest!==s.session.devicePublicKeyDigest||p.signatureVerified!==true||p.attestationVerified!==true||!h(p.nonceDigest)||!positive(p.expiresAt)||now>=p.expiresAt||!positive(p.issuedAt)||now<p.issuedAt||now-p.issuedAt>30)deny();
  if(!s.nonce||s.nonce.digest!==p.nonceDigest||s.nonce.uid!==i.uid||s.nonce.status!=='unconsumed'||s.nonce.sessionDigest!==s.session.sessionDigest||s.nonce.action!==o.action||s.nonce.scope!==policy.scope||s.nonce.target!==o.target||s.nonce.payloadDigest!==o.payloadDigest||s.nonce.expiresAt!==p.expiresAt)deny();
  if(policy.scope==='personal'&&o.target!==i.uid)deny();
  if ((o.action==='sovereign.dashboard.enter'||o.action==='sovereign.dashboard.overview.read') && o.target!=='dashboard')deny();
  if(policy.kind==='critical'&&p.explicitActionConfirmation!==true)deny();
  // The protected adapter must also authorize the exact action/target semantic payload.
  // This generic gate never accepts a caller-selected handler or arbitrary provider command.
  return Object.freeze({actorUid:i.uid,personalId:'001',action:o.action,scope:policy.scope,kind:policy.kind,target:o.target,payloadDigest:o.payloadDigest,nonceDigest:p.nonceDigest,registryReceiptDigest:s.registry.reconciledReceiptDigest,expiresAt:Math.min(t.expiresAt,s.session.expiresAt,p.expiresAt)});
}
async function executeOwnerOperation(adapter,verifiedRequest){
  // Adapter is a private server dependency (never supplied by user/request). The adapter
  // must implement real cryptographic verification, fresh account lookup, and transactional
  // read/consume/dispatch with no side effect before commit. No implementation here is live.
  if(!adapter||typeof adapter.verifyEvidence!=='function'||typeof adapter.atomic!=='function')deny();
  const e=await adapter.verifyEvidence(verifiedRequest);
  return adapter.atomic(async tx=>{
    const s=await tx.readCanonicalState(e);
    const decision=authorize({...e,snapshot:s,now:tx.serverNowSeconds()});
    // Strict single-use nonce conditional consumption and canonical state read committed
    // together with action-specific projection/mutation or durable outbox + audit.
    await tx.consumeNonceExactly(decision);
    return tx.dispatchExact(decision);
  });
}
module.exports={authorize,executeOwnerOperation};
