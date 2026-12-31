import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {identityRoute,canSubmitMemberEnrollment} from './policy.mjs';
const guest={uid:'guest-1',isAnonymous:true,emailVerified:false};
const member={uid:'member-1',isAnonymous:false,emailVerified:true};
test('unregistered anonymous support or guest identity cannot reach member enrollment',()=>{
 assert.equal(identityRoute(guest,{kind:'unregistered'},true),'guest-pending');
 assert.equal(identityRoute(guest,{kind:'member'},true),'denied');
 assert.equal(identityRoute(guest,{kind:'owner'},true),'denied');
 assert.equal(identityRoute(guest,{kind:'guest'}),'guest');
 assert.equal(canSubmitMemberEnrollment(guest,guest.uid),false);
});
test('unregistered verified identity requires explicit enrollment action',()=>{
 assert.equal(identityRoute(member,{kind:'unregistered'}),'registration-required');
 assert.equal(identityRoute(member,{kind:'unregistered'},true),'enroll');
 assert.equal(identityRoute(member,{kind:'suspended'},true),'denied');
 assert.equal(identityRoute(member,{kind:'guest'},true),'denied');
 assert.equal(identityRoute(member,{},true),'denied');
 assert.equal(identityRoute({...member,emailVerified:false},{kind:'unregistered'},true),'denied');
});
test('returning members and owners keep existing routes, not registration',()=>{
 assert.equal(identityRoute(member,{kind:'member'},true),'member');
 assert.equal(identityRoute(member,{kind:'owner'},true),'owner');
 assert.equal(canSubmitMemberEnrollment(member,member.uid),true);
 assert.equal(canSubmitMemberEnrollment(member,'different-uid'),false);
 assert.equal(canSubmitMemberEnrollment(member,null),false);
});
test('both current lineage clients use the tested route and same-UID submit guard',async()=>{
 for(const p of ['../landing-connection-repair/client.mjs','../profile-sovereign-navigation/client.mjs']){
  const s=await fs.readFile(new URL(p,import.meta.url),'utf8');
  assert.match(s,/const route=identityRoute\(auth\.currentUser,who,explicitRegistration\)/);
  assert.match(s,/await enterIdentity\(true\)/);
  assert.match(s,/if\(!canSubmitMemberEnrollment\(auth\.currentUser,enrollmentUid\)\)throw/);
  assert.equal((s.match(/await requireAnonymousExit\(\)/g)||[]).length,4);
  assert.match(s,/if\(session\)throw Error\('ACTIVE_GUEST_SESSION'\)/);
  assert.match(s,/who\.kind!=='unregistered'\)throw Error\('ACTIVE_GUEST_SESSION'\)/);
  assert.match(s,/if\(!confirm\(/);
 }
});
