'use strict';
// Private composition only. No public callable, writer or new record paths.
// Missing canonical authority ref mapping MUST keep this adapter unconfigured.
const crypto=require('node:crypto');
const {readCanonicalOwnerCore}=require('./owner-firebase-core-records.cjs');
const {authorize}=require('./owner-sovereign-access-plan.cjs');
const PROJECT='mawda-app-2026',APP='1:697303475139:web:8869603bda6f1a3c3ed376';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const h=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const deny=()=>{throw Error('OWNER_AUTHORIZATION_DENIED');};
const scopes=Object.freeze({'personal.profile.read':'personal','sovereign.dashboard.enter':'sovereign'});
const payloadDigest=sha('{}');
const email=x=>typeof x==='string'?x.trim().toLowerCase():'';
function signedMessage({uid,action,scope,target,sessionDigest,devicePublicKeyDigest,nonceDigest,issuedAt,expiresAt}){
 return Buffer.from(JSON.stringify(['xmood-owner-read-v1',PROJECT,uid,action,scope,target,payloadDigest,
  sessionDigest,devicePublicKeyDigest,nonceDigest,issuedAt,expiresAt]),'utf8');
}
function makePrivateOwnerRead({auth,db,identity,privacy,resolveAuthorityRefs,nowSeconds}){
 // The production binding is not present; these are private server dependencies.
 if(!auth||!db||!identity||identity.projectId!==PROJECT||!h(identity.authorityDigest)||
    !email(identity.email)||typeof resolveAuthorityRefs!=='function'||typeof nowSeconds!=='function')deny();
 const i=Object.freeze({...identity});
 return async function ownerRead(trustedContext,request){
  // trustedContext must originate from Firebase verified App Check context, never request.data.
  if(trustedContext?.appId!==APP||trustedContext?.uid!==i.uid||typeof trustedContext.idToken!=='string'||
     !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trustedContext.idToken)||
     trustedContext.idToken.length>8192)deny();
  const action=request?.action;
  if(typeof action!=='string'||!Object.hasOwn(scopes,action)||!h(request.sessionDigest)||!h(request.nonceDigest)||
     typeof request.signature!=='string'||! /^[A-Za-z0-9_-]{86}$/.test(request.signature))deny();
  const scope=scopes[action],target=scope==='personal'?i.uid:'dashboard';
  let t,a;
  try{t=await auth.verifyIdToken(trustedContext.idToken,true);a=await auth.getUser(i.uid);}catch{deny();}
  const checkedAt=nowSeconds(),factorId=t?.firebase?.second_factor_identifier;
  const revocationEpoch=Math.floor(Date.parse(a?.tokensValidAfterTime||'')/1000);
  if(t?.aud!==PROJECT||t.iss!=='https://securetoken.google.com/'+PROJECT||t.uid!==i.uid||t.sub!==i.uid||
     t.email_verified!==true||email(t.email)!==email(i.email)||t.firebase?.tenant!==undefined||
     !['google.com','password'].includes(t.firebase?.sign_in_provider)||t.firebase?.sign_in_second_factor!=='totp'||
     typeof factorId!=='string'||a?.uid!==i.uid||a.disabled!==false||a.emailVerified!==true||
     email(a.email)!==email(i.email)||!Number.isSafeInteger(revocationEpoch))deny();
  const factorIds=(a.multiFactor?.enrolledFactors||[]).filter(f=>f.factorId==='totp').map(f=>f.uid);
  const refs=resolveAuthorityRefs({uid:i.uid,sessionDigest:request.sessionDigest,nonceDigest:request.nonceDigest});
  // No guessed collection paths or fallback to client-provided references.
  const names=['identityByUid','identityById','session','nonce'];
  if(!refs||names.some(n=>!refs[n])||typeof refs.deviceForDigest!=='function')deny();
  return db.runTransaction(async tx=>{
   const core=await readCanonicalOwnerCore({db,tx,identity:i,privacy});
   const snaps=await Promise.all(names.map(n=>tx.get(refs[n])));
   if(snaps.some(s=>!s.exists))deny();
   const s=Object.fromEntries(names.map((n,j)=>[n,snaps[j].data()]));
   const devicePublicKeyDigest=s.session?.devicePublicKeyDigest;
   if(!h(devicePublicKeyDigest)||s.session.sessionDigest!==request.sessionDigest||s.nonce.digest!==request.nonceDigest)deny();
   const dSnap=await tx.get(refs.deviceForDigest(devicePublicKeyDigest));
   if(!dSnap.exists)deny();
   const d=dSnap.data(),now=nowSeconds();
   if(d.uid!==i.uid||d.status!=='approved'||d.publicKeyDigest!==devicePublicKeyDigest||
      d.authorityDigest!==i.authorityDigest||d.attestationStatus!=='verified'||
      !h(d.attestationReceiptDigest)||!h(d.constitutionalApprovalDigest)||
      !Number.isSafeInteger(d.attestationExpiresAt)||d.attestationExpiresAt<=now)deny();
   let key;try{key=crypto.createPublicKey({key:d.publicKeyJwk,format:'jwk'});}catch{deny();}
   if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||
      sha(key.export({type:'spki',format:'der'}))!==devicePublicKeyDigest)deny();
   const proof={uid:i.uid,action,scope,target,payloadDigest,sessionDigest:request.sessionDigest,devicePublicKeyDigest,
    nonceDigest:request.nonceDigest,issuedAt:s.nonce.issuedAt,expiresAt:s.nonce.expiresAt};
   proof.signatureVerified=crypto.verify('sha256',signedMessage(proof),{key,dsaEncoding:'ieee-p1363'},
    Buffer.from(request.signature,'base64url'));
   proof.attestationVerified=true;
   const decision=authorize({trustedIdentity:i,token:{projectId:PROJECT,uid:t.uid,platformOwner:t.platformOwner,
    platformOwnerUid:t.platformOwnerUid,signatureVerified:true,authTime:t.auth_time,expiresAt:t.exp,factorId},
    account:{uid:a.uid,projectId:PROJECT,disabled:a.disabled,emailVerified:a.emailVerified,
    exactProtectedEmailMatch:true,revoked:false,checkedAt,factorIds,revocationEpoch},
    snapshot:{...core,...s,projectId:PROJECT,databaseId:'(default)',serializable:true},
    operation:{action,scope,target,payloadDigest},proof,now});
   tx.update(refs.nonce,{status:'consumed',consumedAt:now});
   // Response is a minimal projection, not a reusable token or a permission grant.
   return scope==='personal'?{personalId:decision.personalId,role:'Super Owner',email:a.email}:
    {personalId:decision.personalId,entryAllowed:true,expiresAt:decision.expiresAt};
  });
 };
}
module.exports={makePrivateOwnerRead,signedMessage,payloadDigest};
