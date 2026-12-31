'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {makePrivateOwnerRead,signedMessage,payloadDigest}=require('../src/owner-firebase-read-composition.cjs');
function fixture(action='sovereign.dashboard.enter'){
 const uid='synthetic-owner',email='owner@example.invalid',projectId='mawda-app-2026',now=1800000000;
 const H='a'.repeat(64),S='b'.repeat(64),N='c'.repeat(64),R='d'.repeat(64),factorId='factor';
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const D=crypto.createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
 const identity={uid,email,projectId,authorityDigest:H};
 const version='2026-12-08.1',hash='cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df';
 const token={uid,sub:uid,aud:projectId,iss:'https://securetoken.google.com/'+projectId,email,email_verified:true,
 platformOwner:true,platformOwnerUid:uid,auth_time:now-20,exp:now+60,
 firebase:{sign_in_provider:'password',sign_in_second_factor:'totp',second_factor_identifier:factorId}};
 const account={uid,email,disabled:false,emailVerified:true,tokensValidAfterTime:new Date((now-100)*1000).toISOString(),
 multiFactor:{enrolledFactors:[{uid:factorId,factorId:'totp'}]}};
 const scope=action.startsWith('personal.')?'personal':'sovereign',target=scope==='personal'?uid:'dashboard';
 const binding={uid,personalSequence:1,personalId:'001',kind:'super_owner'};
 // Symbol references stand in for UNKNOWN canonical mappings; no new production paths.
 const byUid=Symbol('uid index'),byId=Symbol('id index'),session=Symbol('session'),nonce=Symbol('nonce'),device=Symbol('device');
 const docs=new Map([
 ['platformSettings/platformOwner',{ownerUid:uid,ownerEmail:email,identityModel:'single_platform_owner',
 personalSequence:1,personalId:'001',status:'active',authorityDigest:H,reconciledReceiptDigest:R}],
 ['users/'+uid,{uid,memberId:uid,email,emailVerified:true,personalSequence:1,personalId:'001',
 ownerBootstrapStatus:'active',accountStatus:'active',currentPrivacyAcknowledged:false}],
 ['privacyAcknowledgements/'+uid+'_'+version,{uid,actorType:'member',policyVersion:version,policyHash:hash}],
 [byUid,{...binding}],[byId,{...binding}],
 [session,{uid,status:'active',revocationEpoch:now-100,authTime:now-20,factorId,sessionDigest:S,devicePublicKeyDigest:D,
 expiresAt:now+40,privacyRevisionCurrent:true,deviceTrusted:true}],
 [nonce,{uid,digest:N,status:'unconsumed',sessionDigest:S,action,scope,target,payloadDigest,expiresAt:now+10,issuedAt:now-1}],
 [device,{uid,status:'approved',publicKeyDigest:D,authorityDigest:H,publicKeyJwk:publicKey.export({format:'jwk'}),
 attestationStatus:'verified',attestationReceiptDigest:H,constitutionalApprovalDigest:R,attestationExpiresAt:now+60}]]);
 const ctx={uid,appId:'1:697303475139:web:8869603bda6f1a3c3ed376',idToken:'synthetic.test.token'};
 const req={action,sessionDigest:S,nonceDigest:N,signature:crypto.sign('sha256',signedMessage({...docs.get(nonce),
 devicePublicKeyDigest:D,nonceDigest:N}),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')};
 let failCommit=false,resolve=true;const reads=[];
 const db={doc:p=>p,collection:p=>({doc:id=>p+'/'+id}),runTransaction:async cb=>{
 const staged=[];const r=await cb({get:async p=>{reads.push(p);return {exists:docs.has(p),data:()=>structuredClone(docs.get(p))};},
 update:(p,v)=>staged.push([p,v])});if(failCommit)throw Error('commit failed');
 for(const [p,v] of staged)Object.assign(docs.get(p),v);return r;}};
 const auth={verifyIdToken:async(raw,revoked)=>{assert.equal(raw,ctx.idToken);assert.equal(revoked,true);return token;},
 getUser:async u=>{assert.equal(u,uid);return account;}};
 const privacy={version,hasCurrentPrivacyAcknowledgement:(a,u,k)=>a.uid===u&&a.actorType===k&&a.policyVersion===version&&a.policyHash===hash};
 const read=makePrivateOwnerRead({auth,db,identity,privacy,nowSeconds:()=>now,
 resolveAuthorityRefs:()=>resolve?{identityByUid:byUid,identityById:byId,session,nonce,deviceForDigest:()=>device}:null});
 return {ctx,req,read,docs,token,account,reads,nonce:docs.get(nonce),device:docs.get(device),
 profile:docs.get('users/'+uid),privacy:docs.get('privacyAcknowledgements/'+uid+'_'+version),
 failCommit:()=>{failCommit=true;},noMapping:()=>{resolve=false;}};
}
test('actual five canonical paths joined to signed private nonce; no repeat entry',async()=>{
 const f=fixture();assert.deepEqual(await f.read(f.ctx,f.req),{personalId:'001',entryAllowed:true,expiresAt:1800000010});
 assert.deepEqual(f.reads.slice(0,5),['platformSettings/platformOwner','users/synthetic-owner',
 'privacyAcknowledgements/synthetic-owner_2026-12-08.1','guestProfiles/synthetic-owner','guestSessions/synthetic-owner']);
 assert.equal(f.nonce.status,'consumed');await assert.rejects(f.read(f.ctx,f.req));});
test('personal projection is distinct and grants no reusable token',async()=>{
 const f=fixture('personal.profile.read');assert.deepEqual(await f.read(f.ctx,f.req),
 {personalId:'001',role:'Super Owner',email:'owner@example.invalid'});});
test('missing canonical mapping denies before any Firestore read',async()=>{
 const f=fixture();f.noMapping();await assert.rejects(f.read(f.ctx,f.req));assert.equal(f.reads.length,0);});
test('failed transaction returns no result and consumes no nonce',async()=>{
 const f=fixture();f.failCommit();await assert.rejects(f.read(f.ctx,f.req),/commit failed/);assert.equal(f.nonce.status,'unconsumed');});
for(const [name,mutate] of Object.entries({
 callerControlledApp:f=>{f.req.appId=f.ctx.appId;delete f.ctx.appId;},foreignContext:f=>f.ctx.uid='foreign',
 tokenWithoutMfa:f=>delete f.token.firebase.sign_in_second_factor, revokedFactor:f=>f.account.multiFactor.enrolledFactors=[],
 badSignature:f=>f.req.signature='A'.repeat(86),wrongOperation:f=>f.req.action='personal.profile.read',
 mutation:f=>f.req.action='personal.profile.update',stalePrivacy:f=>{f.profile.currentPrivacyAcknowledged=true;f.privacy.policyHash='bad';},
 ownerIdMismatch:f=>f.profile.personalId='002',revokedDevice:f=>f.device.status='revoked',
 absentAttestation:f=>delete f.device.attestationReceiptDigest,guestConflict:f=>f.docs.set('guestSessions/synthetic-owner',{}),
 targetTamper:f=>f.nonce.target='other',expiredNonce:f=>f.nonce.expiresAt=1800000000
})){test('deny '+name,async()=>{const f=fixture();mutate(f);await assert.rejects(f.read(f.ctx,f.req));assert.equal(f.nonce.status,'unconsumed');});}
