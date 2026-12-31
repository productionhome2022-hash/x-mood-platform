import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeEmail,isExpectedConfig} from './policy.mjs';
test('only the production Firebase project is accepted',()=>{
 assert.equal(normalizeEmail(' a@example.org '),'a@example.org');
 assert.equal(normalizeEmail('not-an-email'),'');
 assert.equal(isExpectedConfig({projectId:'other'}),false);
});
test('all admission and privileged operations require a signed challenge',async()=>{
 const s=await fs.readFile(new URL('./client.mjs',import.meta.url),'utf8');
 for(const action of ['owner_pending','owner_state','member_session','guest_session','device_list','owner_members','support_submit'])
  assert.ok(s.includes("prove('"+action+"'")||s.includes("?'"+action+"'"),action);
 assert.match(s,/showFactor\('owner_session'/);assert.match(s,/prove\(totpPurpose/);
 assert.match(s,/crypto\.subtle\.sign/);assert.match(s,/namedCurve:'P-256'/);
 assert.doesNotMatch(s,/SUPABASE_SERVICE_ROLE_KEY|service_role/);
});
test('owner enrollment is not automatic and profile consent is explicit',async()=>{
 const s=await fs.readFile(new URL('./client.mjs',import.meta.url),'utf8');
 const h=await fs.readFile(new URL('./panels.html',import.meta.url),'utf8');
 assert.match(s,/p\.result\.status!=='approved'/);
 assert.match(s,/owner_session/);assert.match(h,/type="checkbox" required/);
 assert.match(h,/device-fingerprint/);
});
