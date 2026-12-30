import test from 'node:test';
import assert from 'node:assert/strict';
import {PROOF_PAGE,PROJECT_ID,APP_ID,createExistingOwnerEmailProof} from '../tool/security_identity_proof/owner-email-link-flow.mjs';
import {createSealedOwnerProofAdmission,SIGNED_OWNER_PROOF_GRANT_FIELDS} from '../tool/security_identity_proof/sealed-owner-proof-grant.mjs';
const now=Date.parse('2026-12-30T03:12:00Z'),email='fixture-owner@example.invalid',uid='synthetic-existing-owner',apiKey='AIza'+'a'.repeat(35),flowId='f'.repeat(32),salt='s'.repeat(32),uidSalt='u'.repeat(32);
const enc=new TextEncoder(),digest=async(kind,salt,value)=>Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode('X-MOOD-OWNER-PROOF-v1\0'+kind+'\0'+salt+'\0'+value))).toString('hex');
const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const publicJwk=await crypto.subtle.exportKey('jwk',keys.publicKey),other=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const hash='a'.repeat(64);
const payload={scope:'EXISTING_OWNER_EMAIL_LINK_NO_DATA_PROOF',projectId:PROJECT_ID,appId:APP_ID,callback:PROOF_PAGE,phase:'start',flowId,verifiedAtMs:now,expiresAtMs:now+120000,
 expectedExistingAccountVerified:true,ownerDecisionVerified:true,signupDisabledVerified:true,signupInterlockHeld:true,emailLinkProviderEnabledVerified:true,brandedCallbackVerified:true,platformAdmission:false,
 ownerDecisionSha256:hash,providerReadbackSha256:hash,existingAccountReadbackSha256:hash,emailSalt:salt,emailSha256:await digest('email',salt,email.toLowerCase()),uidSalt,uidSha256:await digest('uid',uidSalt,uid)};
assert.deepEqual(Object.keys(payload),SIGNED_OWNER_PROOF_GRANT_FIELDS);
async function grant(overrides={},key=keys.privateKey){
 const p=Buffer.from(JSON.stringify({...payload,...overrides})).toString('base64url');
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(p));return p+'.'+Buffer.from(sig).toString('base64url');
}
const startGrant=await grant(),redeemGrant=await grant({phase:'redeem'});const callback=PROOF_PAGE+'?'+new URLSearchParams({mode:'signIn',oobCode:'synthetic-action-code',apiKey,continueUrl:PROOF_PAGE+'?proofState='+flowId});
const outcome={status:'VERIFIED_EXISTING_OWNER_IDENTITY_ONLY',platformAdmission:false};
function fixture(overrides={}){
 const calls=[],user={uid,email,emailVerified:true,isAnonymous:false,...overrides.user},sdk={
 getAppCheckToken:async()=>{calls.push('appcheck');return 'appcheck-token-synthetic'},
 sendSignInLinkToEmail:async(e,c)=>{calls.push('send');assert.equal(e,email);assert.deepEqual(c,{url:PROOF_PAGE+'?proofState='+flowId,handleCodeInApp:true})},
 isSignInWithEmailLink:()=>true,parseActionCodeURL:link=>({operation:'EMAIL_SIGNIN',apiKey,continueUrl:new URL(link).searchParams.get('continueUrl')}),
 signInWithEmailLink:async(e,link)=>{calls.push('redeem');assert.equal(e,email);assert.equal(link,callback);return{user}},
 getAdditionalUserInfo:()=>({isNewUser:overrides.isNewUser??false}),
 getIdTokenResult:async(u,refresh)=>{assert.equal(u,user);assert.equal(refresh,true);calls.push('token');return{signInProvider:'password',token:'firebase-verified-token-synthetic'}},
 proveGateway:async(u)=>{assert.equal(u,user);calls.push('gateway');return overrides.gateway??{status:'VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY',platformAdmission:false}},
 signOut:async()=>{calls.push('signout');if(overrides.cleanupFailure)throw Error('cleanup')},
 };
 const authorize=createSealedOwnerProofAdmission({verificationPublicJwk:publicJwk,now:()=>now});
 const flow=createExistingOwnerEmailProof({sdk,authorize,apiKey,origin:new URL(PROOF_PAGE).origin,now:()=>now});
 return {calls,flow,sdk};
}
test('real P-256 grant authorizes only exact approved email and flow, expires and pins signing key',async()=>{
 const verify=createSealedOwnerProofAdmission({verificationPublicJwk:publicJwk,now:()=>now});
 assert.equal((await verify({phase:'start',email,authorizationCode:startGrant})).flowId,flowId);
 assert.equal((await verify({phase:'confirm',email,authorizationCode:redeemGrant,flowId,userUid:uid})).exactExpectedUidVerified,true);
 for(const args of [{email:'other@example.invalid'},{authorizationCode:await grant({},other.privateKey)},{authorizationCode:await grant({verifiedAtMs:now-120001})},{authorizationCode:await grant({signupDisabledVerified:false})},{authorizationCode:await grant({signupInterlockHeld:false})},{authorizationCode:await grant({expiresAtMs:now})},{phase:'redeem'},{flowId:'x'.repeat(32)}]){
 await assert.rejects(verify({phase:'start',email,authorizationCode:startGrant,...args}));
 }
 await assert.rejects(verify({phase:'confirm',email,authorizationCode:redeemGrant,flowId,userUid:'wrong-uid'}));
 await assert.rejects(createSealedOwnerProofAdmission()({phase:'start',email,authorizationCode:startGrant}));
});
test('start uses explicit action, no sign-in, a single email link with branded opaque state',async()=>{
 const f=fixture(),r=await f.flow.start({email,authorizationCode:startGrant,explicitUserAction:true});
 assert.equal(r.status,'LINK_SENT');assert.deepEqual(f.calls,['appcheck','send']);
});
test('no send if user action absent, wrong email, failed provider proof, wrong signature or wrong phase',async()=>{
 for(const args of [{explicitUserAction:false},{email:'other@example.invalid'},{authorizationCode:await grant({signupDisabledVerified:false})},{authorizationCode:await grant({brandedCallbackVerified:false})},{authorizationCode:await grant({},other.privateKey)},{authorizationCode:redeemGrant}]){
 const f=fixture(),r=await f.flow.start({email,authorizationCode:startGrant,explicitUserAction:true,...args});
 assert.equal(r.status,'PROOF_UNAVAILABLE');assert.ok(!f.calls.includes('send')&&!f.calls.includes('redeem')&&!f.calls.includes('appcheck'));
 }
});
test('fresh redeem independently verifies exact existing account, UID hash, token, gateway, and isolates signout',async()=>{
 const f=fixture(),r=await f.flow.finish({email,authorizationCode:redeemGrant,link:callback,explicitUserAction:true});
 assert.deepEqual(r,outcome);assert.deepEqual(f.calls,['appcheck','redeem','token','appcheck','gateway','signout']);
});
test('strict callback and independent fresh redeem grant required',async()=>{
 for(const args of [{link:callback.replace('x-mood-platform.web.app','other.example.invalid')},{link:callback+'&proofState=wrong'},{link:callback+'&oobCode=duplicate'},{link:callback+'&tenantId=foreign'},{link:callback.replace(apiKey,'foreign')},{authorizationCode:startGrant},{authorizationCode:await grant({phase:'redeem',signupDisabledVerified:false})},{authorizationCode:await grant({phase:'redeem',verifiedAtMs:now-120001})}]){
 const f=fixture(),r=await f.flow.finish({email,authorizationCode:redeemGrant,link:callback,explicitUserAction:true,...args});
 assert.equal(r.status,'PROOF_UNAVAILABLE');assert.ok(!f.calls.includes('redeem')&&!f.calls.includes('gateway'));
 }
});
test('unexpected signup, wrong UID/email, guest, unverified, gateway refusal, cleanup failure cannot yield successful proof',async()=>{
 for(const opt of [{isNewUser:true},{user:{uid:'wrong-uid'}},{user:{email:'other@example.invalid'}},{user:{isAnonymous:true}},{user:{emailVerified:false}},{gateway:{status:'PROOF_UNAVAILABLE'}},{cleanupFailure:true}]){
 const f=fixture(opt),r=await f.flow.finish({email,authorizationCode:redeemGrant,link:callback,explicitUserAction:true});
 assert.equal(r.status,'PROOF_UNAVAILABLE');assert.ok(f.calls.includes('signout'));
 if(opt.isNewUser||opt.user)assert.ok(!f.calls.includes('gateway'));
 }
});
