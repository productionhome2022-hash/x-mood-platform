import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeEmail,isExpectedConfig,authErrorKey} from './policy.mjs';
test('reject malformed identities and wrong projects',()=>{
 assert.equal(normalizeEmail(' user@example.org '),'user@example.org');
 for(const e of [null,'','a','a@b','a b@example.org'])assert.equal(normalizeEmail(e),'');
 assert.equal(isExpectedConfig({projectId:'other'}),false);
});
test('classify provider errors without leaking raw messages or account existence',()=>{
 const cases={'auth/operation-not-allowed':'configError','auth/unauthorized-continue-uri':'domainError',
 'auth/too-many-requests':'rateError','auth/network-request-failed':'networkError',
 'auth/expired-action-code':'linkError','auth/user-not-found':'invalid','auth/wrong-password':'invalid'};
 for(const [code,want] of Object.entries(cases))assert.equal(authErrorKey({code,message:'private'}),want);
 assert.equal(authErrorKey(new Error('private')),'genericError');
});
test('both desktop and mobile open the same verified email-link flow',async()=>{
 const s=await fs.readFile(new URL('./client.mjs',import.meta.url),'utf8');
 assert.match(s,/\['email-link-open','email-link-desktop'\]/);
 assert.match(s,/await sendSignInLinkToEmail\(auth, email,/);
 assert.match(s,/catch \(error\) \{ report\(authErrorKey\(error\)\); \}/);
 assert.doesNotMatch(s,/sendPasswordResetEmail\(auth, email\); \} catch/);
});
