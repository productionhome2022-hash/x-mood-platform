'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const b=require('../scripts/build-owner-identity-proof-edge.cjs');const sha='a'.repeat(40);const inputs=()=>Object.fromEntries([b.entry,b.config,...b.modules.map(x=>'workers/'+x)].map(p=>[p,fs.readFileSync(path.join(b.root,p))]));
test('no-data edge artifact requires exact source and retains Verify JWT true, no credential or auth data',()=>{let {out,manifest}=b.assemble(sha,inputs());assert.equal(manifest.gatewayVerifyJwt,true);assert.equal(manifest.releaseAuthorized,false);assert.equal(manifest.platformAdmission,false);assert.equal(manifest.iamGrants,'NONE');assert.equal(manifest.databaseAccess,'NONE');let e=out[b.entry].toString();assert.ok(e.includes("'"+sha+"'"));assert.match(e,/\.\.\/_shared\/supabase-identity-proof-runtime.mjs/);assert.match(e,/createHostedSupabaseIdentityProofEndpoint/);assert.match(e,/DENO_DEPLOYMENT_ID/);assert.match(e,/readConfig:\s*\(\)\s*=>\s*Deno\.env\.get\('XMOOD_OWNER_IDENTITY_PROOF_CONFIG'\)/);assert.doesNotMatch(e,/configJson:/);assert.doesNotMatch(e,/SOURCE_SHA_BUILD_INJECTION_REQUIRED|service_role|SUPABASE_DB_URL|GOOGLE_APPLICATION_CREDENTIALS/);assert.equal(manifest.files.length,6);assert.ok(out['artifact.sha256']);});
test('wrong gateway mode or source marker fails artifact build',()=>{let a=inputs();a[b.config]=Buffer.from(a[b.config].toString().replace('verify_jwt = true','verify_jwt = false'));assert.throws(()=>b.assemble(sha,a));a=inputs();a[b.entry]=Buffer.from('bad');assert.throws(()=>b.assemble(sha,a));assert.throws(()=>b.assemble('bad',inputs()));});

test('gateway validation is scoped to the exact function, never a different table',()=>{
 const original=inputs(),config=original[b.config].toString();
 const {out}=b.assemble(sha,original);
 assert.match(config,/\[functions\.xmood-access-v1\][\s\S]*verify_jwt = false/);
 const scoped=out[b.config].toString();
 assert.match(scoped,/\[functions\.firebase-identity-proof\][\s\S]*verify_jwt = true/);
 assert.doesNotMatch(scoped,/xmood-access-v1|verify_jwt = false/);
 for(const bad of [
  config.replace('verify_jwt = true','verify_jwt = false'),
  config.replace('[functions.firebase-identity-proof]','[functions.other]'),
  config.replace('verify_jwt = true','verify_jwt = true\nverify_jwt = false'),
  config+'\n[functions.firebase-identity-proof]\nverify_jwt = true\n',
  config.replace('./functions/firebase-identity-proof/index.ts','./functions/other/index.ts'),
  config.replace('project_id = "wlhgbskmmrqlhcksomwm"','project_id = "other"')
 ])assert.throws(()=>b.assemble(sha,{...original,[b.config]:Buffer.from(bad)}));
});
