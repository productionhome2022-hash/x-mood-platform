import test from 'node:test';
import assert from 'node:assert/strict';
import {X509Certificate} from 'node:crypto';
import {rootCertificates} from 'node:tls';
import {createGoogleFirebaseKeyResolver} from '../workers/google-firebase-public-keys.mjs';
import disabled,{createPreparedSupabaseUserPrivacyRuntime,SUPABASE_USER_PRIVACY_ENDPOINT as endpoint,APPROVED_PRIVACY_RULES_SHA256 as rulesHash} from '../workers/supabase-user-privacy-runtime-candidate.mjs';
import {createHostedSupabaseUserPrivacyRead} from '../workers/supabase-user-privacy-edge-runtime.mjs';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {IDENTITY as R} from '../workers/verified-callable-boundary.mjs';
import {PRIVACY_POLICY_VERSION,PRIVACY_POLICY_HASH} from '../functions/src/privacy-acknowledgement.ts';
const AUTH_KEYS='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',APP_KEYS='https://firebaseappcheck.googleapis.com/v1/jwks';
const apiKey='AIza'+'a'.repeat(35);
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:lookup?'+new URLSearchParams({key:apiKey,fields:'users(localId,validSince,disabled,emailVerified)'});
const uid='synthetic-user',name='projects/'+R.projectId+'/databases/(default)/documents/privacyAcknowledgements/'+uid+'_'+PRIVACY_POLICY_VERSION;
const mask=new URLSearchParams();for(const k of ['uid','actorType','policyVersion','policyHash'])mask.append('mask.fieldPaths',k);
const FIRE='https://firestore.googleapis.com/v1/'+name+'?'+mask;
const start=Date.parse('2026-12-30T00:00:00Z'),err=e=>e.message==='GOOGLE_FIREBASE_KEYS_UNAVAILABLE';
function response(url,body,{status=200,headers={},redirected=false}={}){
 const x=new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}});
 Object.defineProperties(x,{url:{value:url},redirected:{value:redirected}});return x;
}
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']);
const publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
const jwk={...publicJwk,kid:'app-kid',alg:'RS256',use:'sig'};
test('real X509 DER parser imports actual RSA SPKI from a valid system public certificate; fixed endpoint and cache',async()=>{
 const cert=rootCertificates.find(p=>{const x=new X509Certificate(p);return x.publicKey.asymmetricKeyType==='rsa'&&x.publicKey.asymmetricKeyDetails.modulusLength>=2048&&x.publicKey.asymmetricKeyDetails.modulusLength<=4096&&Date.parse(x.validFrom)<=start&&Date.parse(x.validTo)>start+3600000});
 assert.ok(cert);let now=start,calls=0;
 const resolver=createGoogleFirebaseKeyResolver({now:()=>now,fetchImpl:async(url,opt)=>{calls++;assert.equal(url,AUTH_KEYS);assert.equal(opt.method,'GET');assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');return response(url,{'auth-kid':cert},{headers:{'cache-control':'public, max-age=120','age':'10'}})}});
 const key=await resolver({kind:'auth',source:AUTH_KEYS,kid:'auth-kid'});assert.equal(key.algorithm.modulusLength,new X509Certificate(cert).publicKey.asymmetricKeyDetails.modulusLength);
 assert.equal(await resolver({kind:'auth',source:AUTH_KEYS,kid:'auth-kid'}),key);assert.equal(calls,1);
 await assert.rejects(resolver({kind:'auth',source:'https://invalid.example/',kid:'auth-kid'}),err);
 await assert.rejects(resolver({kind:'auth',source:AUTH_KEYS,kid:'random-kid'}),err);assert.equal(calls,1);
 now+=110001;await resolver({kind:'auth',source:AUTH_KEYS,kid:'auth-kid'});assert.equal(calls,2);
});
test('real JWKS key verifies WebCrypto RS256 signature; unknown kid and rotations bounded; no stale after failed refresh',async()=>{
 let now=start,calls=0,broken=false;
 const resolver=createGoogleFirebaseKeyResolver({now:()=>now,fetchImpl:async(url)=>{calls++;assert.equal(url,APP_KEYS);if(broken)throw Error('private-error');return response(url,{keys:[jwk]},{headers:{'cache-control':'max-age=120'}})}});
 const args={kind:'appcheck',source:APP_KEYS,kid:jwk.kid};const [a,b]=await Promise.all([resolver(args),resolver(args)]);assert.equal(a,b);assert.equal(calls,1);
 const bytes=new TextEncoder().encode('test');const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,bytes);
 assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',a,signature,bytes),true);
 await assert.rejects(resolver({...args,kid:'unknown'}),err);assert.equal(calls,1);
 now+=120001;broken=true;await assert.rejects(resolver(args),err);assert.equal(calls,2);await assert.rejects(resolver(args),err);assert.equal(calls,2);
});
test('invalid X509, JWKS private material/duplicate kid and cache or redirect are denied',async()=>{
 for(const data of [{keys:[{...jwk,d:'private'}]},{keys:[jwk,jwk]},{keys:[{...jwk,alg:'HS256'}]},{keys:[{...jwk,n:'AA'}]}]){
  const r=createGoogleFirebaseKeyResolver({now:()=>start,fetchImpl:async url=>response(url,data,{headers:{'cache-control':'max-age=120'}})});
  await assert.rejects(r({kind:'appcheck',source:APP_KEYS,kid:jwk.kid}),err);
 }
 for(const config of [{redirected:true,headers:{'cache-control':'max-age=120'}},{headers:{'cache-control':'no-store, max-age=120'}},{headers:{'cache-control':'max-age=120, max-age=180'}},{headers:{'cache-control':'max-age=120','age':'120'}}]){
  const r=createGoogleFirebaseKeyResolver({now:()=>start,fetchImpl:async url=>response(url,{keys:[jwk]},config)});
  await assert.rejects(r({kind:'appcheck',source:APP_KEYS,kid:jwk.kid}),err);
 }
 const r=createGoogleFirebaseKeyResolver({now:()=>start,fetchImpl:async url=>response(url,{'auth-kid':'-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----'},{headers:{'cache-control':'max-age=120'}})});
 await assert.rejects(r({kind:'auth',source:AUTH_KEYS,kid:'auth-kid'}),err);
});
// Generate a real synthetic self-signed X.509 certificate entirely in memory;
// no test private key file and no actual provider key are used.
const asm=(tag,body)=>{const a=Buffer.from(body);const n=a.length;const size=n<128?Buffer.from([n]):n<256?Buffer.from([0x81,n]):Buffer.from([0x82,n>>8,n&255]);return Buffer.concat([Buffer.from([tag]),size,a])};
const seq=(...values)=>asm(0x30,Buffer.concat(values));
const integer=n=>asm(2,Buffer.from([n]));
const utf=s=>asm(0x0c,Buffer.from(s));
const utc=s=>asm(23,Buffer.from(s));
const alg=seq(asm(6,Buffer.from('2a864886f70d01010b','hex')),asm(5,Buffer.alloc(0)));
const cn=seq(asm(0x31,seq(asm(6,Buffer.from('550403','hex')),utf('synthetic-local-fixture'))));
const authPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']);
const spki=Buffer.from(await crypto.subtle.exportKey('spki',authPair.publicKey));
const tbs=seq(asm(0xa0,integer(2)),integer(1),alg,cn,seq(utc('261229000000Z'),utc('271229000000Z')),cn,spki);
const certSig=Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',authPair.privateKey,tbs));
const certificate=seq(tbs,alg,asm(3,Buffer.concat([Buffer.from([0]),certSig])));
const testCertificate='-----BEGIN CERTIFICATE-----\n'+certificate.toString('base64').match(/.{1,64}/g).join('\n')+'\n-----END CERTIFICATE-----\n';
assert.ok(new X509Certificate(testCertificate).verify(new X509Certificate(testCertificate).publicKey));
const t=start/1000,idClaims={iss:'https://securetoken.google.com/'+R.projectId,aud:R.projectId,sub:uid,iat:t-5,exp:t+600,auth_time:t-60,email_verified:true,firebase:{sign_in_provider:'password'}};
const appClaims={iss:'https://firebaseappcheck.googleapis.com/'+R.projectNumber,aud:['projects/'+R.projectNumber],sub:R.webAppId,iat:t-5,exp:t+300};
async function jwt(key,kid,claims,header={}){
 const b=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const bytes=b({alg:'RS256',typ:'JWT',kid,...header})+'.'+b(claims);
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,new TextEncoder().encode(bytes));return bytes+'.'+Buffer.from(sig).toString('base64url');
}
const idToken=await jwt(authPair,'auth-kid',idClaims),appToken=await jwt(pair,'app-kid',appClaims);
const policy={acknowledged:true,policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH};
const baseFields={uid:{stringValue:uid},actorType:{stringValue:'member'},policyVersion:{stringValue:PRIVACY_POLICY_VERSION},policyHash:{stringValue:PRIVACY_POLICY_HASH}};
const digest='a'.repeat(64),apiKeyDigest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(apiKey))).toString('hex');
const accepted=(at)=>({...R,scope:'OWN_CURRENT_PRIVACY_ACK_GET_READ_ONLY',endpoint,policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH,
 accepted:true,gatewayJwtVerificationEnabled:true,gatewayFirebaseTokenAccepted:true,firestoreAppCheckEnforced:true,
 ownCurrentRevisionGetOnlyVerified:true,noListOrWriteVerified:true,publicWebApiKeySha256:apiKeyDigest,
 rulesContentSha256:rulesHash,providerFreeNoChargeVerified:true,quotaCapacityVerified:true,quotaEvidenceSha256:digest,
 ownerDecisionSha256:digest,rulesReadbackSha256:digest,gatewayAcceptanceSha256:digest,runtimeAcceptanceSha256:digest,verifiedAtMs:at,expiresAtMs:at+120000});
function req({url=endpoint,headers={},data={},method='POST',id=idToken,appTokenValue=appToken}={}){
 return new Request(url,{method,headers:{Origin:R.brandedOrigin,'Content-Type':'application/json',Authorization:'Bearer '+id,'X-Firebase-AppCheck':appTokenValue,...headers},
 ...(method==='POST'?{body:JSON.stringify({data})}:{})});
}
function fixture(overrides={}){
 let now=start,revoked=false;const calls=[],checks=[];const activeId=overrides.id??idToken,activeApp=overrides.app??appToken;
 const opts={webApiKey:apiKey,now:()=>now,
  verifyRuntimeAdmission:async expected=>{checks.push(expected);return revoked?undefined:(overrides.admission?.(now,checks.length)??accepted(now))},
  fetchImpl:async(url,opt)=>{
   calls.push({url,opt});assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');
   if(url===AUTH_KEYS)return response(url,{'auth-kid':testCertificate},{headers:{'cache-control':'max-age=120'}});
   if(url===APP_KEYS)return response(url,{keys:[jwk]},{headers:{'cache-control':'max-age=120'}});
   if(url===AUTH){assert.equal(opt.method,'POST');assert.equal(opt.headers.Authorization,undefined);assert.equal(opt.headers['X-Firebase-AppCheck'],activeApp);
    assert.deepEqual(JSON.parse(opt.body),{idToken:activeId});return response(url,overrides.accountAt?.(calls.filter(x=>x.url===AUTH).length)??overrides.account??{users:[{localId:uid,validSince:String(t-60),emailVerified:true}]},{status:overrides.authStatus??200})}
   if(url===FIRE){assert.equal(opt.method,'GET');assert.equal(opt.body,undefined);assert.equal(opt.headers.Authorization,'Bearer '+activeId);assert.equal(opt.headers['X-Firebase-AppCheck'],activeApp);
    return response(url,overrides.record??{name,fields:baseFields},{status:overrides.fireStatus??200})}
   assert.fail('Unexpected outbound endpoint: '+url);
  }};
 const sourceSha='a'.repeat(40),deploymentId='wlhgbskmmrqlhcksomwm_12345678-1234-1234-1234-123456789abc_1';
 const config={...accepted(start),sourceSha,deploymentId,...overrides.hostedConfig};
 const handler=overrides.hosted?createHostedSupabaseUserPrivacyRead({...opts,expectedSourceSha:sourceSha,deploymentId,projectUrl:'https://wlhgbskmmrqlhcksomwm.supabase.co',
   readConfig:()=>revoked?null:JSON.stringify(config),...overrides.hostedRuntime}):createPreparedSupabaseUserPrivacyRuntime(opts);
 return{handler,calls,checks,revoke:()=>{revoked=true},advance:n=>{now+=n}};
}
test('default runtime and missing accepted deployment config do not perform network traffic',async()=>{
 assert.equal((await disabled.fetch(req())).status,404);
 let calls=0;const h=createPreparedSupabaseUserPrivacyRuntime({webApiKey:apiKey,fetchImpl:async()=>{calls++;throw Error('unexpected')}});
 assert.equal((await h.fetch(req())).status,404);assert.equal(calls,0);
 for(const change of [{accepted:false},{gatewayJwtVerificationEnabled:false},{gatewayFirebaseTokenAccepted:false},{firestoreAppCheckEnforced:false},{ownCurrentRevisionGetOnlyVerified:false},{noListOrWriteVerified:false},{publicWebApiKeySha256:'b'.repeat(64)},{expiresAtMs:start},{scope:'GENERAL_DB'}]){
  const f=fixture({admission:now=>({...accepted(now),...change})});assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.length,0);
 }
});
test('real signature verification, exact self end-user Auth lookup and own Firestore GET with same Firebase tokens',async()=>{
 const f=fixture(),res=await f.handler.fetch(req());assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:policy});
 assert.equal(res.headers.get('access-control-allow-origin'),R.brandedOrigin);assert.match(res.headers.get('cache-control'),/no-store/);
 assert.equal(f.calls.length,5);assert.deepEqual(new Set(f.calls.slice(0,2).map(x=>x.url)),new Set([AUTH_KEYS,APP_KEYS]));
 assert.deepEqual(f.calls.slice(2).map(x=>x.url),[AUTH,FIRE,AUTH]);assert.equal(f.checks.length,4);
 // Keys may cache; account and document lookups never cache; admission checked each time.
 assert.equal((await f.handler.fetch(req())).status,200);assert.equal(f.calls.length,8);assert.equal(f.checks.length,8);
 f.revoke();assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.length,8);
});
test('foreign route/origin, native Supabase bearer override, client UID/body and methods rejected',async()=>{
 const f=fixture();
 for(const request of [req({url:endpoint+'/other'}),req({url:endpoint+'?uid=other'}),req({headers:{Origin:'https://foreign.invalid'}}),req({headers:{'x-forwarded-authorization':'abc'}}),req({headers:{apikey:'synthetic'}}),req({headers:{cookie:'x'}}),req({method:'GET'}),req({data:{uid:'attacker'}}),req({data:{path:'users/foreign'}})]){
  assert.notEqual((await f.handler.fetch(request)).status,200);
 }
 assert.equal(f.calls.length,0);
});
test('CORS only exact approved POST preflight; no account or privacy reads',async()=>{
 const f=fixture();const p=await f.handler.fetch(req({method:'OPTIONS',headers:{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'}}));
 assert.equal(p.status,204);assert.equal(p.headers.get('access-control-allow-origin'),R.brandedOrigin);assert.equal(f.calls.length,0);
 const denied=await f.handler.fetch(req({method:'OPTIONS',headers:{'Access-Control-Request-Method':'DELETE'}}));assert.notEqual(denied.status,204);
});
test('foreign project, wrong app, forged signature, unsupported provider and tenant claims denied before account lookup',async()=>{
 const cases=[
  {id:await jwt(authPair,'auth-kid',{...idClaims,aud:'foreign'})},
  {id:await jwt(authPair,'auth-kid',{...idClaims,firebase:{sign_in_provider:'custom'}})},
  {id:await jwt(authPair,'auth-kid',{...idClaims,firebase:{sign_in_provider:'password',tenant:'foreign'}})},
  {id:await jwt(pair,'auth-kid',idClaims)},
  {app:await jwt(pair,'app-kid',{...appClaims,sub:'wrong-app'})},
  {app:await jwt(pair,'app-kid',{...appClaims,exp:t-1})}
 ];
 for(const c of cases){const f=fixture(c);const res=await f.handler.fetch(req({id:c.id??idToken,appTokenValue:c.app??appToken}));assert.notEqual(res.status,200);assert.ok(f.calls.every(x=>[AUTH_KEYS,APP_KEYS].includes(x.url)));}
});
test('revoked, missing, disabled, mismatched and unverified account rejected before Firestore',async()=>{
 for(const account of [{users:[{localId:uid,validSince:String(t-59),emailVerified:true}]},{users:[{localId:uid,emailVerified:true}]},{users:[{localId:uid,validSince:'1',disabled:true,emailVerified:true}]},{users:[{localId:'other',validSince:'1',emailVerified:true}]},{users:[{localId:uid,validSince:'1',emailVerified:false}]},{users:[]}]){
  const f=fixture({account});const res=await f.handler.fetch(req());assert.notEqual(res.status,200);assert.ok(!f.calls.some(c=>c.url===FIRE));
 }
});
test('actual policy mismatch or exact missing returns false; denied and foreign doc are not mistaken for missing',async()=>{
 for(const c of [{record:{name,fields:{...baseFields,policyVersion:{stringValue:'old'}}}},{record:{name,fields:{...baseFields,actorType:{stringValue:'guest'}}}},{record:{error:{status:'NOT_FOUND'}},fireStatus:404}]){
  const f=fixture(c);const res=await f.handler.fetch(req());assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:{...policy,acknowledged:false}});
 }
 for(const c of [{record:{name:name+'_other',fields:baseFields}},{record:{error:{status:'PERMISSION_DENIED'}},fireStatus:403},{record:{error:{status:'PERMISSION_DENIED'}},fireStatus:404}]){
  const f=fixture(c);const res=await f.handler.fetch(req());assert.notEqual(res.status,200);const body=JSON.stringify(await res.json());assert.ok(!body.includes(uid)&&!body.includes(idToken)&&!body.includes(apiKey));
 }
});

test('current Google, email link password-provider and anonymous paths require independent actual verified credentials',async()=>{
 for(const provider of ['google.com','password','anonymous']){
  const guest=provider==='anonymous';
  const id=await jwt(authPair,'auth-kid',{...idClaims,email_verified:!guest,firebase:{sign_in_provider:provider}});
  const f=fixture({id,account:{users:[{localId:uid,validSince:String(t-60),emailVerified:!guest}]},record:{name,fields:{...baseFields,actorType:{stringValue:guest?'guest':'member'}}}});
  const res=await f.handler.fetch(req({id}));assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:policy});
 }
});

test('missing App Check fails before any provider or key IO',async()=>{
 const f=fixture(); const request=req();request.headers.delete('X-Firebase-AppCheck');
 assert.notEqual((await f.handler.fetch(request)).status,200);assert.equal(f.calls.length,0);
});

test('deny changed approved rules content, unverified free quota and operator evidence change before or after self GET',async()=>{
 for(const c of [{rulesContentSha256:'c'.repeat(64)},{providerFreeNoChargeVerified:false},{quotaCapacityVerified:false}]){
  const f=fixture({admission:now=>({...accepted(now),...c})});assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.length,0);
 }
 for(const n of [2,3,4]){
  const f=fixture({admission:(now,call)=>({...accepted(now),...(call>=n?{runtimeAcceptanceSha256:'b'.repeat(64)}:{})})});
  assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.filter(x=>x.url===FIRE).length,n===2?0:1);
 }
});
test('account revoked during self-only document GET cannot release earlier acknowledgement',async()=>{
 const f=fixture({accountAt:n=>({users:[{localId:uid,validSince:String(n===1?t-60:t-59),emailVerified:true}]})});
 assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.filter(x=>x.url===FIRE).length,1);assert.equal(f.calls.filter(x=>x.url===AUTH).length,2);
});

test('hosted exact slug and canonical routes issue only one self GET after actual signature verification; no other privileges',async()=>{
 for(const url of [endpoint,'http://localhost:9000/firebase-callable/getPrivacyAcknowledgementStatus','https://edge-runtime.supabase.com/firebase-callable/getPrivacyAcknowledgementStatus']){
  const f=fixture({hosted:true});const out=await f.handler.fetch(req({url}));assert.equal(out.status,200);assert.deepEqual(await out.json(),{result:policy});
  assert.deepEqual(f.calls.slice(2).map(x=>x.url),[AUTH,FIRE,AUTH]);
  f.revoke();assert.equal((await f.handler.fetch(req({url}))).status,404);assert.equal(f.calls.length,5);
 }
});
test('unaccepted runtime, changed binding or rules, missing gateway or quota proof and unknown route deny before network',async()=>{
 for(const opt of [{hostedConfig:{gatewayJwtVerificationEnabled:false}},{hostedConfig:{gatewayFirebaseTokenAccepted:false}},
  {hostedConfig:{rulesContentSha256:'c'.repeat(64)}},{hostedConfig:{sourceSha:'b'.repeat(40)}},{hostedConfig:{deploymentId:'foreign'}},
  {hostedConfig:{quotaCapacityVerified:false}},{hostedConfig:{extra:'forbidden'}},{hostedRuntime:{projectUrl:'https://foreign.invalid'}},
  {hostedRuntime:{deploymentId:'invalid'}},{hostedRuntime:{readConfig:()=>undefined}}]){
  const f=fixture({hosted:true,...opt});assert.equal((await f.handler.fetch(req())).status,404);assert.equal(f.calls.length,0);
 }
 const f=fixture({hosted:true});for(const url of [endpoint+'/write',endpoint+'?uid=other','http://localhost:9000/getPrivacyAcknowledgementStatus','https://foreign.invalid/firebase-callable/getPrivacyAcknowledgementStatus']){
  assert.equal((await f.handler.fetch(req({url}))).status,404);assert.equal(f.calls.length,0);
 }
 f.advance(60001);assert.equal((await f.handler.fetch(req())).status,404);assert.equal(f.calls.length,0);
});
test('build-only artifact pins exact approved rule bytes, exact source and JWT enabled with no acceptance or deploy config',()=>{
 const builder=createRequire(import.meta.url)('./build-user-privacy-read-edge.cjs');
 const inputs=Object.fromEntries(builder.inputs.map(p=>[p,fs.readFileSync(path.join(builder.root,p))]));
 const sha='a'.repeat(40),{out,manifest}=builder.assemble(sha,inputs);
 assert.equal(manifest.liveGatewayAcceptance,'NOT_RUN');assert.equal(manifest.releaseAuthorized,false);assert.equal(manifest.writeAcknowledgement,false);assert.equal(manifest.rulesSha256,rulesHash);
 assert.match(out['supabase/config.toml'].toString(),/verify_jwt = true/);assert.doesNotMatch(out['supabase/config.toml'].toString(),/false/);
 assert.match(out['supabase/functions/firebase-callable/index.ts'].toString(),new RegExp(sha));assert.doesNotMatch(out['supabase/functions/firebase-callable/index.ts'].toString(),/SOURCE_SHA_BUILD_INJECTION_REQUIRED/);
 assert.deepEqual(out,builder.assemble(sha,inputs).out);assert.ok(Object.keys(out).every(p=>!p.includes('.env')&&!p.includes('secret')));
 assert.throws(()=>builder.assemble(sha,{...inputs,'firestore.rules':Buffer.from('forged')}),/APPROVED_RULES/);
 assert.throws(()=>builder.assemble(sha,{...inputs,'workers/supabase-user-privacy-edge-entrypoint.ts':Buffer.from('changed')}),/CHANGED/);
});
