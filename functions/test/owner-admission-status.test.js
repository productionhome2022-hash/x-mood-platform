'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {makeOwnerAdmissionStatusCallable}=require('../lib/owner-admission-status');
const UID='synthetic-owner-uid', email='synthetic-owner@example.invalid';
const APP_ID='1:697303475139:web:8869603bda6f1a3c3ed376';
const req=()=>({auth:{uid:UID,token:{platformOwner:true,platformOwnerUid:UID,email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_second_factor:'totp'}}},data:{uid:'attacker-supplied'},app:{appId:APP_ID},rawRequest:{headers:{authorization:'Bearer synthetic.token.value'}}});
const expected={admitted:false,status:'CANONICAL_OWNER_ADMISSION_UNAVAILABLE'};
function fixture(state={}){const calls=[];const callable=makeOwnerAdmissionStatusCallable({readRegistry:async()=>{calls.push('registry');if(state.error)throw Error('private-provider-error');return state.registry;},readProfile:async uid=>{assert.equal(uid,UID);calls.push('profile');return state.profile;},readAccount:async (uid,request)=>{assert.equal(uid,UID);assert.equal(request.app.appId,APP_ID);assert.equal(request.rawRequest.headers.authorization,'Bearer synthetic.token.value');calls.push('account');return state.account;}});return{calls,callable};}
const registry={ownerUid:UID,identityModel:'single_platform_owner',ownerEmail:email};const profile={uid:UID,memberId:UID,personalSequence:1,personalId:'001',email};const account={uid:UID,email,disabled:false,emailVerified:true};
test('real onCall handler: ordinary or unauthenticated caller, foreign app and unverified or non-TOTP identity denied before reads',async()=>{const {callable,calls}=fixture();assert.ok(callable.__endpoint.callableTrigger);await assert.rejects(callable.run({auth:null,data:{},rawRequest:{}}),e=>e.code==='unauthenticated');for(const mutate of [r=>r.auth.token.platformOwner=false,r=>delete r.app,r=>r.app.appId='foreign',r=>r.auth.token.email_verified=false,r=>r.auth.token.firebase.sign_in_second_factor='phone']){const r=req();mutate(r);await assert.rejects(callable.run(r),e=>e.code==='permission-denied');}assert.deepEqual(calls,[]);});
test('real onCall handler: invalid or revoked provider evidence blocks before any registry read',async()=>{for(const a of [null,{...account,disabled:true},{...account,emailVerified:false},{...account,uid:'foreign'}]){const {callable,calls}=fixture({registry,profile,account:a});assert.deepEqual(await callable.run(req()),expected);assert.deepEqual(calls,['account']);}});
test('real onCall handler: no owner registry or foreign registry never queries profile',async()=>{for(const r of [undefined,{...registry,ownerUid:'foreign'}]){const {callable,calls}=fixture({registry:r,account});assert.deepEqual(await callable.run(req()),expected);assert.deepEqual(calls,['account','registry']);}});
test('real onCall handler: missing/invalid profile remains blocked after provider check',async()=>{for(const p of [undefined,{...profile,personalId:'002'},{...profile,memberId:'wrong'}]){const {callable,calls}=fixture({registry,profile:p,account});assert.deepEqual(await callable.run(req()),expected);assert.deepEqual(calls,['account','registry','profile']);}});
test('real onCall handler: exact registry/profile/account still cannot authorize',async()=>{const {callable,calls}=fixture({registry,profile,account});assert.deepEqual(await callable.run(req()),expected);assert.deepEqual(calls,['account','registry','profile']);});
test('real onCall handler: provider error returns same non-disclosing blocked result',async()=>{const {callable,calls}=fixture({account,error:true});assert.deepEqual(await callable.run(req()),expected);assert.deepEqual(calls,['account','registry']);});

test('source regression: canonical interlock used across owner endpoints, no admission claim-only navigation',()=>{
 const fs=require('node:fs'),path=require('node:path'); const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 const index=read('src/index.ts'),media=read('src/media.ts'),biometric=read('src/biometric-lifecycle.ts');
 for(const source of [index,media,biometric]){assert.match(source,/hasPlatformOwnerSession\(/);assert.doesNotMatch(source,/hasOwnerTokenMetadata\(/);}
 assert.match(index,/getOwnerOperationsOverview\s*=\s*onCall\(async \(request\) => \{\n\s*requireOwner\(request\);/);
 assert.match(index,/readAccount: \(uid, request\) => verifyOwnerProviderAccount\(uid, request\.rawRequest\.headers\.authorization, request\.app\?\.appId, getAuth\(\)\)/);
 assert.match(index,/readRegistry: async \(\) => \(await db\.doc\("platformSettings\/platformOwner"\)\.get\(\)\)\.data\(\)/);
 const main=read('../lib/screens/main_user_screen.dart'),screen=read('../lib/screens/super_admin_screen.dart'),service=read('../lib/services/super_admin_security_service.dart');
 assert.doesNotMatch(main,/SuperAdminScreen\(|claims\?\['platformOwner'\]/);
 assert.match(screen,/_ownerEntry = _verifyOwnerEntry\(\);/);
 assert.match(screen,/if \(!mounted \|\| _ownerSessionInvalidated \|\| !admitted \|\| FirebaseAuth\.instance\.currentUser\?\.uid != uid\) \{\s*return false;\s*\}\s*_admittedOwnerUid = uid;\s*_loadOverview\(\);\s*_loadCatalog\(\);/);
 assert.match(screen,/if \(_ownerSessionInvalidated \|\| snapshot.data != true \|\|[\s\S]*?_admittedOwnerUid == null \|\|[\s\S]*?FirebaseAuth\.instance\.currentUser\?\.uid != _admittedOwnerUid\) \{[\s\S]*?return _buildAdmittedDashboard\(context\);/);
 assert.match(service,/httpsCallable\('getOwnerAdmissionStatus'\)/);
 const profile=read('../lib/screens/profile_screen.dart');
 assert.match(profile,/if \(!_profileSessionCurrent \|\| widget.profileUserId != uid\) return false;/);
 assert.match(profile,/final admitted = await _ownerSecurity.hasCanonicalOwnerAdmission\(\);/);
 assert.match(profile,/if \(!await _checkOwnSovereignAdmission\(\) \|\| !mounted\)/);
 assert.match(profile,/if \(admission.data != true\) return const SizedBox.shrink\(\);/);
 assert.match(profile,/MaterialPageRoute\(builder: \(_\) => const SuperAdminScreen\(\)\)/);
});
