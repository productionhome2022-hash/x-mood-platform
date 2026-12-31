import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { normalizeEmail, isExpectedConfig, profileFields } from './policy.mjs';
import vm from 'node:vm';
const config={projectId:'mawda-app-2026',appId:'1:697303475139:web:8869603bda6f1a3c3ed376',authDomain:'mawda-app-2026.firebaseapp.com',apiKey:'AIzaExample'};
test('reject malformed email and non-production Firebase configuration',()=>{
 assert.equal(normalizeEmail(' user@example.org '),'user@example.org');
 for(const v of [null,'','a','a@b','a b@example.org'])assert.equal(normalizeEmail(v),'');
 assert.equal(isExpectedConfig(config),true);
 for(const key of ['projectId','appId','authDomain','apiKey'])assert.equal(isExpectedConfig({...config,[key]:''}),false);
 assert.deepEqual(profileFields({uid:'u',email:'e',emailVerified:true}),{uid:'u',email:'e',verified:true});
});
test('build preserves every unrelated predecessor file, scopes auth and protects proof headers',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'xmood-auth-test-'));
 const out=path.join(tmp,'artifact');
 try{
  execFileSync(process.execPath,[new URL('./build.mjs',import.meta.url).pathname,out],{env:process.env,stdio:'pipe'});
  const hashes=JSON.parse(await fs.readFile(new URL('./predecessor-files.json',import.meta.url),'utf8'));
  const crypto=await import('node:crypto');
  for(const [name,hash] of Object.entries(hashes)){
   if(['index.html','landing.js','landing-worker.js'].includes(name))continue;
   const bytes=await fs.readFile(path.join(out,'site',name));
   assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),hash,name);
  }
  const html=await fs.readFile(path.join(out,'site/index.html'),'utf8');
  assert.match(html,/id="desktop-login"/);assert.match(html,/id="email-link-open"/);
  assert.match(html,/id="auth-profile"[^>]*hidden/);assert.doesNotMatch(html,/connect-src 'none'/);
  const hosting=JSON.parse(await fs.readFile(path.join(out,'hosting.json'),'utf8'));
  assert.equal(hosting.hosting.target,'branded');
  assert.equal(hosting.hosting.headers.length,5);
  assert.match(hosting.hosting.headers[3].headers.find(h=>h.key==='Content-Security-Policy').value,/identitytoolkit\.googleapis\.com/);
  assert.equal(hosting.hosting.headers[1].source,'/security-appcheck-proof.html');
  assert.equal(hosting.hosting.headers[2].source,'/security-identity-proof.html');
  const bundle=await fs.readFile(path.join(out,'site/auth-client.js'),'utf8');
  assert.ok(bundle.length>10000);new vm.Script(bundle);
  let listener; const worker=await fs.readFile(path.join(out,'site/landing-worker.js'),'utf8');
  vm.runInNewContext(worker,{URL,Set,Response,self:{location:{origin:'https://x-mood-platform.web.app'},addEventListener:(n,f)=>{if(n==='fetch')listener=f;}},fetch:async()=>new Response('ok')});
  async function request(url,method='GET',mode='cors'){
   let response;listener({request:{url,method,mode},respondWith:p=>response=Promise.resolve(p)});
   return (await response).status;
  }
  assert.equal(await request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword','POST'),200);
  assert.equal(await request('https://evil.example/steal','POST'),404);
  assert.equal(await request('https://x-mood-platform.web.app/?mode=signIn&oobCode=test','GET','navigate'),200);
  assert.equal(await request('https://x-mood-platform.web.app/api/private'),404);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
