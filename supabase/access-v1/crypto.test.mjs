import test from 'node:test';
import assert from 'node:assert/strict';
import {b64u,unb64,deviceKey,hash,base32,totp,verifyTotp,verifyFirebase,handle} from '../functions/xmood-access-v1/index.ts';
const enc=new TextEncoder();
test('base64url and SHA256 are stable',async()=>{
 const b=new Uint8Array([251,255]);assert.equal(b64u(b),'-_8');assert.deepEqual(unb64('-_8'),b);
 assert.equal(await hash('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('RFC 6238 SHA1 and invalid/replayed formats',async()=>{
 const secret=base32(enc.encode('12345678901234567890'));
 assert.equal(await totp(secret,1),'287082');assert.equal(await verifyTotp(secret,'287082',59),1);
 await assert.rejects(()=>verifyTotp(secret,'abcdef',59));
 await assert.rejects(()=>verifyTotp(secret,'000000',59));
});
test('public P256 keys only; canonical fingerprint',async()=>{
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pub=await crypto.subtle.exportKey('jwk',pair.publicKey), priv=await crypto.subtle.exportKey('jwk',pair.privateKey);
 const a=await deviceKey(pub),b=await deviceKey({...pub,ext:true});
 assert.equal(a.keyHash,b.keyHash);await assert.rejects(()=>deviceKey(priv));
 const msg=enc.encode('challenge'),sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,msg);
 assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},a.key,sig,msg),true);
});
test('Firebase tokens require correct issuer, audience, expiry and signature',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test';
 const pack=x=>b64u(enc.encode(JSON.stringify(x)));
 const claims={aud:'mawda-app-2026',iss:'https://securetoken.google.com/mawda-app-2026',sub:'uid',exp:2000,iat:1000,auth_time:1000,firebase:{sign_in_provider:'password'}};
 const make=async p=>{const input=pack({alg:'RS256',kid:'test'})+'.'+pack(p);return input+'.'+b64u(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,enc.encode(input))));};
 const token=await make(claims);assert.equal((await verifyFirebase(token,async()=>[jwk],1100)).sub,'uid');
 await assert.rejects(()=>verifyFirebase(token,async()=>[jwk],2001));
 await assert.rejects(async()=>verifyFirebase(await make({...claims,aud:'other'}),async()=>[jwk],1100));
 await assert.rejects(()=>verifyFirebase(token,async()=>[],1100));
});
test('endpoint denies untrusted origin and missing bearer before database access',async()=>{
 const env={url:'https://example.invalid',key:'not-used'};
 assert.equal((await handle(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://evil.example'},body:'{}'}),env)).status,403);
 assert.equal((await handle(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://x-mood-platform.web.app'},body:'{}'}),env)).status,401);
});

test('device fingerprint rejects noncanonical base64url tail aliases without changing canonical hash',async()=>{
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pub=await crypto.subtle.exportKey('jwk',pair.publicKey);
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const canonical=await deviceKey(pub);
 assert.equal(canonical.keyHash,await hash(JSON.stringify({crv:'P-256',kty:'EC',x:pub.x,y:pub.y})));
 for(const field of ['x','y']){
  const end=abc.indexOf(pub[field].at(-1));
  assert.equal(end%4,0);
  for(let i=1;i<=3;i++){
   const alias={...pub,[field]:pub[field].slice(0,-1)+abc[end+i]};
   assert.deepEqual(unb64(alias[field]),unb64(pub[field]));
   await assert.rejects(()=>deviceKey(alias),/DEVICE_KEY_INVALID/);
  }
  for(const value of [pub[field]+'=',pub[field].slice(0,-1),'!'.repeat(43)]){
   await assert.rejects(()=>deviceKey({...pub,[field]:value}),/DEVICE_KEY_INVALID/);
  }
 }
});
