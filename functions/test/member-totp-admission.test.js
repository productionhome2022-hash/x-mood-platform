'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {makeMemberTotpStatusCallable,assertNewMembershipAdmissionReady}=require('../lib/member-totp-admission');
const {PRIVACY_POLICY_VERSION,PRIVACY_POLICY_HASH}=require('../lib/privacy-acknowledgement');
const uid='synthetic-member-uid', email='synthetic-member@example.invalid';
const request=()=>({auth:{uid,token:{email_verified:true,firebase:{sign_in_provider:'google.com'}}},data:{uid:'attacker-supplied'},app:{appId:'synthetic-app-id'},rawRequest:{}});
const expected={available:false,status:'MEMBER_TOTP_UNAVAILABLE',canCreateMembership:false};
const account={uid,email,emailVerified:true,disabled:false,providerData:[{providerId:'google.com'}]};const privacy={uid,actorType:'member',policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH};const profile={uid,memberId:uid,email,emailVerified:true,profileCompleted:true,status:'active'};
function fixture(state={}){const calls=[];const callable=makeMemberTotpStatusCallable({readAccount:async u=>{assert.equal(u,uid);calls.push('account');if(state.error)throw Error('private-provider-error');return state.account;},readMember:async u=>{assert.equal(u,uid);calls.push('member');return state.member;},readPrivacy:async u=>{assert.equal(u,uid);calls.push('privacy');return state.privacy;}});return{calls,callable};}
test('actual protected onCall: guest, unauthenticated, unverified, owner claim denied before reads',async()=>{const {calls,callable}=fixture();assert.ok(callable.__endpoint.callableTrigger);await assert.rejects(callable.run({auth:null,data:{},rawRequest:{}}),e=>e.code==='unauthenticated');for(const mutate of [r=>r.auth.token.firebase.sign_in_provider='anonymous',r=>r.auth.token.email_verified=false,r=>r.auth.token.platformOwner=true,r=>r.auth.token.platformOwnerUid='foreign']){const r=request();mutate(r);await assert.rejects(callable.run(r),e=>e.code==='permission-denied');}assert.deepEqual(calls,[]);});
test('actual onCall: wrong UID, disabled, unverified and anonymous auth account do not read profile',async()=>{for(const a of [{...account,uid:'other'},{...account,disabled:true},{...account,emailVerified:false},{...account,providerData:[{providerId:'anonymous'}]}]){const {callable,calls}=fixture({account:a});assert.deepEqual(await callable.run(request()),expected);assert.deepEqual(calls,['account']);}});
test('actual onCall: wrong privacy revision does not read member',async()=>{const {callable,calls}=fixture({account,privacy:{...privacy,policyHash:'wrong'}});assert.deepEqual(await callable.run(request()),expected);assert.deepEqual(calls,['account','privacy']);});
test('actual onCall: eligible email + completed member or pending new identity still blocked until provider/device proof',async()=>{for(const member of [undefined,profile]){const {callable,calls}=fixture({account,privacy,member});assert.deepEqual(await callable.run(request()),expected);assert.deepEqual(calls,['account','privacy','member']);}});
test('actual onCall: source failure returns generic unavailable, no private details',async()=>{const {callable,calls}=fixture({error:true});assert.deepEqual(await callable.run(request()),expected);assert.deepEqual(calls,['account']);});
test('new membership is blocked; existing member replay not changed',()=>{assert.throws(()=>assertNewMembershipAdmissionReady(false),e=>e.code==='failed-precondition');assert.doesNotThrow(()=>assertNewMembershipAdmissionReady(true));});
const {planMemberTotpCeremony}=require('../lib/member-totp-ceremony-plan');
const now=10000, d='a'.repeat(64),s='b'.repeat(64),c='c'.repeat(64);
function ceremony(action='enroll'){return{now,uid,projectId:'mawda-app-2026',action,provider:{identityPlatformVerified:true,totpEnabledVerified:true,officialAppBindingVerified:true,receiptDigest:d,freeCapabilityVerified:true},identity:{uid,accountVerified:true,tokenVerified:true,revoked:false,emailVerified:true,guest:false,owner:false,primary:'mobile_email_secure_link',primaryCeremonyVerified:true,authTime:now-50,reauthTime:now-20,sessionDigest:s,privacyCurrent:true},membership:{uid,state:'active',canonicalIdentityVerified:true,eligibilityVerified:true,registrationIntentVerified:false,allocatorReservationVerified:false},device:{uid,publicKeyDigest:d,proofVerified:true,attestationVerified:true,noOtherMemberBinding:true,status:action==='step_up_new_device'?'new_candidate':'trusted'},challenge:{uid,action,sessionDigest:s,devicePublicKeyDigest:d,digest:c,issuedAt:now-5,expiresAt:now+30,unconsumed:true},factor:{uid,kind:'totp',providerAssertionVerified:true,enrolledFactorMatched:true,sessionDigest:s,challengeDigest:c,verifiedAt:now-1}};}
test('enrollment plan only after verified provider + email + device + recent reauth, never grants membership',()=>{const r=planMemberTotpCeremony(ceremony());assert.equal(r.action,'enroll');assert.equal(r.releaseAuthorized,false);assert.equal(r.membershipCreated,false);});
for(const [name,mutate] of Object.entries({identityPlatformOnly:f=>f.provider.totpEnabledVerified=false,unverifiedApp:f=>f.provider.officialAppBindingVerified=false,chargeable:f=>f.provider.freeCapabilityVerified=false,privateGuest:f=>f.identity.guest=true,owner:f=>f.identity.owner=true,unverifiedEmail:f=>f.identity.emailVerified=false,staleReauth:f=>{f.identity.authTime=now-200;f.identity.reauthTime=now-121;},wrongAccount:f=>f.identity.uid='foreign',fakePrimary:f=>f.identity.primaryCeremonyVerified=false,smsPrimary:f=>f.identity.primary='sms',missingPrivacy:f=>f.identity.privacyCurrent=false,deviceUntrusted:f=>f.device.proofVerified=false,otherMemberDevice:f=>f.device.noOtherMemberBinding=false,deviceMismatch:f=>f.challenge.devicePublicKeyDigest=s,challengeUsed:f=>f.challenge.unconsumed=false,wrongAction:f=>f.challenge.action='step_up_sensitive',expired:f=>f.challenge.expiresAt=now,wrongSession:f=>f.challenge.sessionDigest=d})){test(`ceremony rejects ${name}`,()=>{const f=ceremony();mutate(f);assert.throws(()=>planMemberTotpCeremony(f),/DENIED/);});}
test('pending registration needs verified explicit intent plus allocator reservation and still creates no membership',()=>{const f=ceremony();f.membership.state='pending_registration';assert.throws(()=>planMemberTotpCeremony(f));f.membership.registrationIntentVerified=true;f.membership.allocatorReservationVerified=true;assert.equal(planMemberTotpCeremony(f).membershipCreated,false);});
test('step-up new device requires actual provider assertion, not enrollment alone or reused session',()=>{const f=ceremony('step_up_new_device');assert.equal(planMemberTotpCeremony(f).action,'step_up_new_device');f.factor.providerAssertionVerified=false;assert.throws(()=>planMemberTotpCeremony(f));f.factor.providerAssertionVerified=true;f.factor.challengeDigest=d;assert.throws(()=>planMemberTotpCeremony(f));});
test('source regression new membership interlock precedes writes; mobile status no fake auth',()=>{const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'../..',p),'utf8');const index=read('functions/src/index.ts');const section=index.slice(index.indexOf('export const completeMemberProfile'),index.indexOf('export const completeMemberProfile')+13000);assert.ok(section.indexOf('assertNewMembershipAdmissionReady(userSnapshot.exists)')<section.indexOf('transaction.create(userRef'));assert.ok(section.indexOf('assertNewMembershipAdmissionReady(userSnapshot.exists)')>section.indexOf('alreadyCompleted: true'));const login=read('lib/screens/login_screen.dart');assert.match(login,/if \(handheldPlatform\) \{[\s\S]*?Google Sign-In[\s\S]*?Email Secure Link/);assert.match(login,/Google Sign-In', icon: Icons.login, onTap: _showUpcoming/);assert.match(login,/Email Secure Link', icon: Icons.mail_outline, onTap: _showUpcoming/);const upcoming=login.slice(login.indexOf('void _showUpcoming()'),login.indexOf('Widget _brandStatement'));assert.match(upcoming,/ScaffoldMessenger/);assert.doesNotMatch(upcoming,/FirebaseAuth|signIn|signUp|httpsCallable/);const auth=read('lib/services/auth_service.dart');assert.match(auth,/Canonical membership admission is not available/);assert.match(auth,/Canonical guest admission is not available/);assert.doesNotMatch(auth,/createUserWithEmailAndPassword|signInAnonymously/);const widget=read('lib/widgets/member_totp_status_card.dart');assert.doesNotMatch(widget,/generateSecret|multiFactor\.enroll|secretKey/);assert.match(widget,/OutlinedButton\(onPressed: null/);});

const {createIsolatedMemberTotpOwnAccountReader}=require("../lib/member-totp-provider-proof");
const {createIsolatedMemberTotpEnrollmentProtocol}=require("../lib/member-totp-enrollment-protocol");
const base=1800000000000,appId="1:697303475139:web:8869603bda6f1a3c3ed376",project="mawda-app-2026";
const apiKey="AIza"+"A".repeat(35),token0="aa.bb.cc",appToken="dd.ee.ff";
const creds=(idToken=token0)=>({idToken,appCheckToken:appToken});
function providerFixture(){
 let clock=base,failFetch=false;
 const token={uid,sub:uid,aud:project,iss:"https://securetoken.google.com/"+project,email,email_verified:true,
   auth_time:base/1000-10,iat:base/1000-5,exp:base/1000+120,firebase:{sign_in_provider:"google.com"}};
 const app={appId,token:{sub:appId,iss:"https://firebaseappcheck.googleapis.com/697303475139",aud:["projects/697303475139"],iat:base/1000-5,exp:base/1000+120}};
 const user={localId:uid,email,emailVerified:true,disabled:false,validSince:String(base/1000-100)};
 const calls=[];
 const options={mode:"isolated_test",webApiKey:apiKey,now:()=>clock,verifyIdToken:async(t,checkRevoked)=>{
     assert.equal(checkRevoked,false);assert.equal(typeof t,"string");return structuredClone(token);},
   verifyAppCheckToken:async t=>{assert.equal(t,appToken);return structuredClone(app);},fetchImpl:async(url,init)=>{
     calls.push({url,method:init.method,body:JSON.parse(init.body),headers:init.headers});if(failFetch)throw Error("private provider details");
     const r=new Response(JSON.stringify({users:[user]}),{status:200,headers:{"content-type":"application/json"}});
     Object.defineProperty(r,"url",{value:url});return r;}};
 return {token,app,user,calls,options,read:createIsolatedMemberTotpOwnAccountReader(options),setClock:t=>clock=t,now:()=>clock,
  failFetch:()=>{failFetch=true;},enroll:(t=base+5000,id="factor-synthetic")=>{user.mfaInfo=[{mfaEnrollmentId:id,enrolledAt:new Date(t).toISOString(),totpInfo:{}}];},
  mfa:(t=base+20000,id="factor-synthetic")=>{token.auth_time=t/1000;token.iat=t/1000;token.firebase.sign_in_second_factor="totp";token.firebase.second_factor_identifier=id;}};
}
test("exact own-account REST proof requires no Admin OAuth, reads only projection, returns no raw factor/token/email",async()=>{
 const f=providerFixture();f.enroll(base-1000);f.mfa(base-1000);
 const proof=await f.read(creds());
 assert.equal(proof.uid,uid);assert.equal(proof.signedTotpFactorDigest,proof.factors[0].digest);
 assert.equal(proof.factors[0].type,"totp");
 const q=f.calls[0],url=new URL(q.url);
 assert.equal(url.origin,"https://identitytoolkit.googleapis.com");assert.equal(url.pathname,"/v1/accounts:lookup");
 assert.equal(q.method,"POST");assert.deepEqual(q.body,{idToken:token0});
 assert.equal(q.headers.Authorization,undefined);assert.equal(url.searchParams.has("targetProjectId"),false);
 assert.match(url.searchParams.get("fields"),/mfaInfo\(mfaEnrollmentId,enrolledAt,totpInfo\)/);
 const serialized=JSON.stringify(proof);
 for(const privateValue of [email,token0,"factor-synthetic",appToken])assert.equal(serialized.includes(privateValue),false);
});
test("own-account TOTP proof rejects owner/guest, bad app, revoked or foreign account and unmatched signed factor",async()=>{
 for(const mutation of [
  f=>f.token.platformOwner=true,f=>f.token.platformOwnerUid=uid,f=>f.token.firebase.sign_in_provider="anonymous",
  f=>f.token.aud="foreign",f=>f.app.appId="foreign",f=>f.user.localId="other",f=>f.user.disabled=true,
  f=>f.user.validSince=String(base/1000),f=>f.user.emailVerified=false,f=>f.token.firebase.sign_in_second_factor="phone",
  f=>{f.enroll(base-1000);f.mfa(base-1000,"different");},f=>{f.enroll(base-1000);f.user.mfaInfo[0].totpInfo={secret:"never"};},
  f=>f.failFetch(),
 ]){
  const f=providerFixture();mutation(f);await assert.rejects(f.read(creds()),/MEMBER_TOTP_PROVIDER_PROOF_UNAVAILABLE/);
 }
 const f=providerFixture();await assert.rejects(createIsolatedMemberTotpOwnAccountReader({...f.options,mode:"production"})(creds()),/UNAVAILABLE/);
 assert.equal(f.calls.length,0);
});
function protocolFixture(){
 const p=providerFixture(),docs=new Map();let consumed=false,tail=Promise.resolve(),failCommit=false;
 let evidenceMutation=()=>{};
 const store={runTransaction(work){const run=tail.then(async()=>{
   let localConsumed=consumed;const local=new Map([...docs].map(([k,v])=>[k,structuredClone(v)]));let write=false;
   const result=await work({getCeremony:async key=>{assert.equal(write,false);return local.get(key)||null;},
     consumePrepareNonce:(u,d)=>{assert.equal(u,uid);assert.equal(d,c);assert.equal(localConsumed,false);localConsumed=true;write=true;},
     createCeremony:(d,v)=>{assert.equal(local.has(d),false);local.set(d,structuredClone(v));write=true;},
     setCeremony:(d,v)=>{assert.equal(local.has(d),true);local.set(d,structuredClone(v));write=true;}});
   if(failCommit)throw Error("fixture commit failure");
   consumed=localConsumed;docs.clear();for(const [k,v] of local)docs.set(k,v);
   return result;
 });tail=run.catch(()=>{});return run;}};
 const protocol=createIsolatedMemberTotpEnrollmentProtocol({mode:"isolated_test",now:p.now,store,readOwnAccount:p.read,
   readAuthority:async(tx,q)=>{
    assert.equal(q.uid,uid);assert.equal(q.challengeDigest,c);
    const e=ceremony("enroll");e.now=Math.floor(p.now()/1000);e.identity.authTime=p.token.auth_time;e.identity.reauthTime=p.token.auth_time;
    e.identity.primary="mobile_google";e.challenge.issuedAt=base/1000-4;e.challenge.expiresAt=base/1000+100;
    e.challenge.unconsumed=!consumed;
    const a={evidence:e,canonicalOwnerExclusionVerified:true,deviceChallengeVerified:true,sessionContinuityVerified:true,
      accountFactorProjectionVerified:true,actualProviderReadbackVerified:true,freeQuotaReserved:true,protectedRouteInterlockVerified:true};
    evidenceMutation(a,q);return a;}});
 return {p,docs,protocol,consumed:()=>consumed,failCommit:()=>{failCommit=true;},mutate:f=>evidenceMutation=f,
  run:(stage,token=token0)=>protocol(stage,c,creds(token),"synthetic-device-proof")};
}
test("one-use exact enrollment permit, fresh provider enrollment, fresh signed TOTP assertion; never grants membership or owner",async()=>{
 const f=protocolFixture(),a=await f.run("prepare");
 assert.equal(a.status,"SDK_ENROLLMENT_PERMIT");assert.equal(f.consumed(),true);
 await assert.rejects(f.run("prepare"),/UNAVAILABLE/);
 f.p.setClock(base+10000);f.p.enroll();
 const b=await f.run("reconcile","new.enroll.token");
 assert.equal(b.status,"PROVIDER_ENROLLED_AWAITING_FRESH_TOTP");
 await assert.rejects(f.run("verify","new.refresh.token"),/UNAVAILABLE/);
 f.p.setClock(base+20000);f.p.mfa();
 const r=await f.run("verify","new.mfa.token");
 assert.equal(r.status,"MEMBER_TOTP_FACTOR_PROOF_RECORDED");
 for(const v of [a,b,r])for(const field of ["releaseAuthorized","membershipCreated","deviceTrusted","ownerAuthorized"])assert.equal(v[field],false);
 assert.equal(f.docs.get(c).state,"factor-proof-recorded");
 await assert.rejects(f.run("verify","new.mfa.token"),/UNAVAILABLE/);
 assert.equal(JSON.stringify(f.docs.get(c)).includes("factor-synthetic"),false);
});
test("no permit on wrong canonical owner/device/continuity/provider/quota, stale reauth or failed commit",async()=>{
 for(const flag of ["canonicalOwnerExclusionVerified","deviceChallengeVerified","sessionContinuityVerified",
   "accountFactorProjectionVerified","actualProviderReadbackVerified","freeQuotaReserved","protectedRouteInterlockVerified"]){
  const f=protocolFixture();f.mutate(a=>a[flag]=false);await assert.rejects(f.run("prepare"),/UNAVAILABLE/);
  assert.equal(f.consumed(),false);assert.equal(f.docs.size,0);
 }
 const f=protocolFixture();f.mutate(a=>a.evidence.identity.reauthTime++);await assert.rejects(f.run("prepare"),/UNAVAILABLE/);
 const g=protocolFixture();g.failCommit();await assert.rejects(g.run("prepare"),/UNAVAILABLE/);assert.equal(g.consumed(),false);assert.equal(g.docs.size,0);
});
test("preexisting/ambiguous/stale factor or token replay cannot prove enrollment or MFA",async()=>{
 const existing=protocolFixture();existing.p.enroll(base-1000);await assert.rejects(existing.run("prepare"),/UNAVAILABLE/);
 const legacy=protocolFixture();legacy.p.user.mfaInfo=[{mfaEnrollmentId:"legacy-factor",enrolledAt:new Date(base-1000).toISOString()}];
 await assert.rejects(legacy.run("prepare"),/UNAVAILABLE/);
 for(const alter of [
  f=>f.p.enroll(base-1000),
  f=>{f.p.enroll();f.p.user.mfaInfo.push({mfaEnrollmentId:"extra",enrolledAt:new Date(base+5000).toISOString(),totpInfo:{}});},
  f=>{f.p.enroll();f.mutate(a=>a.evidence.device.publicKeyDigest=s);},
 ]){
  const f=protocolFixture();await f.run("prepare");f.p.setClock(base+10000);alter(f);
  await assert.rejects(f.run("reconcile","new.enroll.token"),/UNAVAILABLE/);
  assert.equal(f.docs.get(c).state,"sdk-permit-consumed");
 }
 const f=protocolFixture();await f.run("prepare");f.p.setClock(base+10000);f.p.enroll();
 await assert.rejects(f.run("reconcile"),/UNAVAILABLE/);
 await f.run("reconcile","new.enroll.token");
 f.p.setClock(base+20000);f.p.mfa(base-1000);
 await assert.rejects(f.run("verify","new.mfa.token"),/UNAVAILABLE/);
 f.p.mfa();f.p.setClock(base+100000);
 await assert.rejects(f.run("verify","new.mfa.token"),/UNAVAILABLE/);
 assert.equal(f.docs.get(c).state,"enrolled-awaiting-mfa");
});
