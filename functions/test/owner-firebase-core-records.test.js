'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readCanonicalOwnerCore}=require('../src/owner-firebase-core-records.cjs');
function fixture(){
 const uid='synthetic-owner',email='owner@example.invalid',authorityDigest='a'.repeat(64);
 const identity={uid,email,authorityDigest,projectId:'mawda-app-2026'};
 const version='2026-12-08.1',hash='cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df';
 const docs={'platformSettings/platformOwner':{ownerUid:uid,ownerEmail:email,identityModel:'single_platform_owner',
  personalSequence:1,personalId:'001',status:'active',authorityDigest,reconciledReceiptDigest:'b'.repeat(64)},
  ['users/'+uid]:{uid,memberId:uid,email,emailVerified:true,personalSequence:1,personalId:'001',
  ownerBootstrapStatus:'active',accountStatus:'active',currentPrivacyAcknowledged:false},
  ['privacyAcknowledgements/'+uid+'_'+version]:{uid,actorType:'member',policyVersion:version,policyHash:hash}};
 const paths=[],db={doc:p=>p,collection:p=>({doc:id=>p+'/'+id})};
 const tx={get:async p=>{paths.push(p);return {exists:Object.hasOwn(docs,p),data:()=>docs[p]};}};
 const privacy={version,hasCurrentPrivacyAcknowledgement:(value,u,actor)=>value.uid===u&&value.actorType===actor&&
  value.policyVersion===version&&value.policyHash===hash};
 return {docs,paths,identity,run:()=>readCanonicalOwnerCore({db,tx,identity,privacy}),
  registry:docs['platformSettings/platformOwner'],profile:docs['users/'+uid],ack:docs['privacyAcknowledgements/'+uid+'_'+version]};
}
test('exact canonical record paths, actual privacy receipt and guest conflict checks; no writes or permission grant',async()=>{
 const f=fixture(),r=await f.run();assert.deepEqual(f.paths,['platformSettings/platformOwner','users/synthetic-owner',
 'privacyAcknowledgements/synthetic-owner_2026-12-08.1','guestProfiles/synthetic-owner','guestSessions/synthetic-owner']);
 assert.equal(r.profile.currentPrivacyAcknowledged,true);
 assert.equal(f.profile.currentPrivacyAcknowledged,false);
 assert.equal(r.admitted,undefined);
});
for(const [name,mutation] of Object.entries({
 wrongProject:f=>f.identity.projectId='other',invalidUid:f=>f.identity.uid='../other',
 wrongRegistryOwner:f=>f.registry.ownerUid='foreign',wrongRegistryEmail:f=>f.registry.ownerEmail='foreign@example.invalid',
 staleAuthority:f=>f.registry.authorityDigest='c'.repeat(64),pendingRegistry:f=>f.registry.status='pending',
 unreconciled:f=>delete f.registry.reconciledReceiptDigest,wrongProfileId:f=>f.profile.personalId='002',
 wrongProfileEmail:f=>f.profile.email='foreign@example.invalid',inactiveProfile:f=>f.profile.accountStatus='suspended',
 staleConsent:f=>f.ack.policyHash='x',wrongActor:f=>f.ack.actorType='guest',
 missingConsent:f=>delete f.docs['privacyAcknowledgements/synthetic-owner_2026-12-08.1'],
 existingGuestProfile:f=>f.docs['guestProfiles/synthetic-owner']={},
 existingGuestSession:f=>f.docs['guestSessions/synthetic-owner']={}
})){test('deny '+name,async()=>{const f=fixture();mutation(f);await assert.rejects(f.run(),/OWNER_CANONICAL_CORE_UNAVAILABLE/);});}
