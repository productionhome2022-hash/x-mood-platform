'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const a=require('./security_identity_proof/assemble.cjs');
const root=path.resolve(__dirname,'..');
const sdk=Object.fromEntries(Object.keys(a.sdkHashes).map(f=>[f,fs.readFileSync(path.join(root,'functions/node_modules/firebase',f))]));
const sources=Object.fromEntries(Object.entries(a.sources).map(([out,src])=>[out,fs.readFileSync(path.join(root,src))]));
const lock=JSON.parse(fs.readFileSync(path.join(root,'functions/package-lock.json')));
const jwk=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey.export({format:'jwk'});
const cfg={apiKey:'AIza'+'A'.repeat(35),siteKey:'6'+'B'.repeat(39),authDomain:'mawda-app-2026.firebaseapp.com',verificationPublicJwk:jwk,releaseEnabled:false};
const prior={'index.html':Buffer.from('original landing'),'security-appcheck-proof.html':Buffer.from('old proof'),'security-proof/provider-config.mjs':Buffer.from('old config')};
test('locked SDK actual bytes include local pinned auth import; old files and control headers preserved',()=>{
 const files=a.assemble(prior,sources,sdk,lock,cfg);assert.equal(Object.keys(files).length,Object.keys(prior).length+9);
 for(const [p,b]of Object.entries(prior))assert.deepEqual(files[p],b);
 assert.match(files['security-identity-proof/firebase-auth.js'].toString(),/\.\/firebase-app\.js/);
 assert.doesNotMatch(files['security-identity-proof/firebase-auth.js'].toString(),/https:\/\/www\.gstatic\.com\/firebasejs\/11\.10\.0\/firebase-app\.js/);
 assert.match(files['security-identity-proof/provider-config.mjs'].toString(),/PROOF_RELEASE_ENABLED=false/);
 assert.doesNotMatch(files['security-identity-proof/proof.css'].toString(),/diff --git/);
 assert.match(files['security-identity-proof/proof-runtime.mjs'].toString(),/FIREBASE_APPCHECK_DEBUG_TOKEN/);
 assert.equal(a.headers[0].source,'/security-identity-proof.html');
 const header=Object.fromEntries(a.headers[0].headers.map(x=>[x.key,x.value]));assert.equal(header['Cache-Control'],'no-store');assert.equal(header['Referrer-Policy'],'no-referrer');assert.match(header['Content-Security-Policy'],/frame-ancestors 'none'/);assert.doesNotMatch(header['Content-Security-Policy'],/unsafe-inline|unsafe-eval/);
});
test('artifact rejects a mismatched SDK byte, collisions, private data and invalid operator keys',()=>{
 assert.throws(()=>a.assemble(prior,sources,{...sdk,'firebase-auth.js':Buffer.from('modified')},lock,cfg),/SDK_BYTES_MISMATCH/);
 assert.throws(()=>a.assemble({...prior,'security-identity-proof.html':Buffer.from('old')},sources,sdk,lock,cfg),/BASE_LANDING_COLLISION/);
 assert.throws(()=>a.assemble(prior,sources,sdk,lock,{...cfg,ownerUid:'private'}),/UNEXPECTED_PRIVATE_OR_PUBLIC_CONFIG/);
 assert.throws(()=>a.assemble(prior,sources,sdk,lock,{...cfg,verificationPublicJwk:{...jwk,d:'private'}}),/PUBLIC_CONFIG_INCOMPLETE/);
});
