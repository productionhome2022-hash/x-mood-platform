'use strict';
// Private candidate: exact existing Firestore core paths only.
// Does NOT create registry, owner claims, sessions, devices or nonce records.
// Must be called inside the same Firestore transaction as the final owner guard.
const PROJECT='mawda-app-2026';
const deny=()=>{throw Error('OWNER_CANONICAL_CORE_UNAVAILABLE');};
const h=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const normalized=x=>typeof x==='string'?x.trim().toLowerCase():'';
async function readCanonicalOwnerCore({db,tx,identity,privacy}){
 const uid=identity?.uid,email=normalized(identity?.email);
 if(identity?.projectId!==PROJECT||typeof uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(uid)||
    !email||!h(identity.authorityDigest)||!db||!tx||
    typeof privacy?.version!=='string'||! /^[A-Za-z0-9._-]{1,32}$/.test(privacy.version)||
    typeof privacy?.hasCurrentPrivacyAcknowledgement!=='function')deny();
 // No user-controlled document paths; all paths match the existing production source.
 const refs=[db.doc('platformSettings/platformOwner'),db.collection('users').doc(uid),
  db.collection('privacyAcknowledgements').doc(uid+'_'+privacy.version),
  db.collection('guestProfiles').doc(uid),db.collection('guestSessions').doc(uid)];
 const [r,p,a,gp,gs]=await Promise.all(refs.map(ref=>tx.get(ref)));
 if(!r.exists||!p.exists||!a.exists||gp.exists||gs.exists)deny();
 const registry=r.data(),profile=p.data(),ack=a.data();
 if(registry?.ownerUid!==uid||registry.identityModel!=='single_platform_owner'||
    registry.personalSequence!==1||registry.personalId!=='001'||registry.status!=='active'||
    registry.authorityDigest!==identity.authorityDigest||!h(registry.reconciledReceiptDigest)||
    normalized(registry.ownerEmail)!==email||
    profile?.uid!==uid||profile.memberId!==uid||profile.personalSequence!==1||profile.personalId!=='001'||
    normalized(profile.email)!==email||profile.emailVerified!==true||
    profile.ownerBootstrapStatus!=='active'||profile.accountStatus!=='active'||
    !privacy.hasCurrentPrivacyAcknowledgement(ack,uid,'member'))deny();
 // Derive privacy from the actual server-owned consent record, never a profile flag.
 // Caller still must verify Firebase MFA and all session/device/index/nonce checks.
 return {registry,profile:{...profile,currentPrivacyAcknowledged:true}};
}
module.exports={readCanonicalOwnerCore};
