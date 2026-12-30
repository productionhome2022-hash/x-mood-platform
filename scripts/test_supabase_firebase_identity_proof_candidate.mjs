import test from 'node:test';
import assert from 'node:assert/strict';
import {X509Certificate} from 'node:crypto';
import {rootCertificates} from 'node:tls';
import {createGoogleFirebaseKeyResolver} from '../workers/google-firebase-public-keys.mjs';
import disabled,{createPreparedFirebaseIdentityProof,IDENTITY_PROOF_ENDPOINT as endpoint,GATEWAY_CONFIGURATION} from '../workers/supabase-firebase-identity-proof-candidate.mjs';
import {proveExistingFirebaseIdentity} from '../workers/firebase-existing-session-proof-client.mjs';
import {createOwnerIdentityProofRuntime,createHostedSupabaseIdentityProofEndpoint,identityProofUidDigest,OWNER_IDENTITY_PROOF_SCOPE} from '../workers/supabase-identity-proof-runtime.mjs';
import {IDENTITY as R} from '../workers/verified-callable-boundary.mjs';
const AUTH_KEYS='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',APP_KEYS='https://firebaseappcheck.googleapis.com/v1/jwks';
const apiKey='AIza'+'a'.repeat(35);
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:lookup?'+new URLSearchParams({key:apiKey,fields:'users(localId,validSince,disabled,emailVerified)'});
const uid='synthetic-user';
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

function req({id=idToken,app=appToken,url=endpoint,headers={},method='POST',data={}}={}){
 return new Request(url,{method,headers:{Origin:R.brandedOrigin,'Content-Type':'application/json',Authorization:'Bearer '+id,'X-Firebase-AppCheck':app,...headers},...(method==='POST'?{body:JSON.stringify(data)}:{})});
}
const expected={status:'VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY',appAuthenticityVerified:true,accountTokenVerified:true,accountRevocationChecked:true,platformAdmission:false};
function fixture({admission=true,owner=true,runtimeConfig,readConfig,onFetch=()=>{},onOwnerBinding=()=>{},clock=()=>start,account={users:[{localId:uid,validSince:String(t-60),emailVerified:true}]},id=idToken}={}){
 const calls=[],checks=[];
 const fetchImpl=async(url,opt)=>{
 calls.push(url);assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');const override=await onFetch(url,opt);if(override)return override;
 if(url===AUTH_KEYS)return response(url,{'auth-kid':testCertificate},{headers:{'cache-control':'max-age=120'}});
 if(url===APP_KEYS)return response(url,{keys:[jwk]},{headers:{'cache-control':'max-age=120'}});
 if(url===AUTH){assert.equal(opt.method,'POST');assert.equal(opt.headers.Authorization,undefined);assert.equal(opt.headers['X-Firebase-AppCheck'],appToken);assert.deepEqual(JSON.parse(opt.body),{idToken:id});return response(url,account);}
 assert.fail('Unexpected outbound endpoint: '+url);
 };
 const handler=runtimeConfig!==undefined||readConfig!==undefined ? createOwnerIdentityProofRuntime({readConfig:readConfig??(()=>runtimeConfig),webApiKey:apiKey,expectedSourceSha:'a'.repeat(40),now:clock,fetchImpl}) : createPreparedFirebaseIdentityProof({webApiKey:apiKey,now:clock,readProofDeadline:()=>start+120000,verifyProofAdmission:async x=>{checks.push(x);return admission;},verifyOwnerBinding:async principal=>{await onOwnerBinding();return owner&&principal.uid===uid;},fetchImpl});
 return{handler,calls,checks};
}
test('default and missing explicit server admission are unavailable, no IO',async()=>{
 assert.equal(GATEWAY_CONFIGURATION.verify_jwt,true);
 assert.equal((await disabled.fetch(req())).status,404);
 const f=fixture({admission:false});
 assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.length,0);
});
test('existing verified Google or Email Link member, exact real signature/own account/no-data success',async()=>{
 for(const provider of ['google.com','password']){
 const id=await jwt(authPair,'auth-kid',{...idClaims,firebase:{sign_in_provider:provider}});
 const f=fixture({id});const r=await f.handler.fetch(req({id}));assert.equal(r.status,200);assert.deepEqual(await r.json(),expected);
 assert.equal(f.calls.length,3);assert.equal(f.calls[2],AUTH);assert.equal(f.checks[0].verifyJwt,true);
 assert.match(r.headers.get('cache-control'),/no-store/);
 }
});
test('guest/newly introduced sign-in provider, foreign project, forged signature, missing AppCheck and body injection denied',async()=>{
 for(const id of [await jwt(authPair,'auth-kid',{...idClaims,firebase:{sign_in_provider:'anonymous'}}),await jwt(authPair,'auth-kid',{...idClaims,firebase:{sign_in_provider:'custom'}}),await jwt(authPair,'auth-kid',{...idClaims,aud:'foreign'}),await jwt(pair,'auth-kid',idClaims)]){
 const f=fixture({id});assert.notEqual((await f.handler.fetch(req({id}))).status,200);assert.ok(!f.calls.includes(AUTH));
 }
 for(const request of [req({data:{uid:'attacker'}}),req({headers:{Origin:'https://invalid.example'}}),req({headers:{apikey:'not-allowed'}}),req({url:endpoint+'?uid=attacker'}),req({app:''})]){
 const f=fixture();assert.notEqual((await f.handler.fetch(request)).status,200);assert.equal(f.calls.length,0);
 }
});
test('missing, disabled, revoked and mismatched account do not disclose proof',async()=>{
 for(const account of [{users:[]},{users:[{localId:'other',validSince:'1',emailVerified:true}]},{users:[{localId:uid,validSince:String(t-59),emailVerified:true}]},{users:[{localId:uid,validSince:'1',emailVerified:false}]},{users:[{localId:uid,validSince:'1',emailVerified:true,disabled:true}]}]){
 const f=fixture({account}),r=await f.handler.fetch(req());assert.notEqual(r.status,200);assert.ok(!(await r.text()).includes(uid));
 }
});
function sdk({member=true,anonymous=false,emailVerified=true,provider='google.com'}={}){
 const events=[],app={options:{projectId:R.projectId,appId:R.webAppId}},user={isAnonymous:anonymous,emailVerified,
 getIdTokenResult:async refresh=>{events.push('refresh');assert.equal(refresh,true);return{signInProvider:provider,token:idToken}}};
 const auth={app,currentUser:member?user:null,authStateReady:async()=>events.push('ready')},appCheck={app};
 return{events,auth,appCheck,getAppCheckToken:async(a,refresh)=>{assert.equal(a,appCheck);assert.equal(refresh,true);events.push('appcheck');return{token:appToken}}};
}
test('browser helper uses existing authenticated session only, explicit gesture, same SDK app and exact bearer handoff; simulated gateway not live proof',async()=>{
 const client=sdk(),f=fixture();
 const output=await proveExistingFirebaseIdentity({...client,origin:R.brandedOrigin,explicitUserAction:true,fetchImpl:async(url,opt)=>{
 assert.equal(url,endpoint);assert.equal(opt.headers.Authorization,'Bearer '+idToken);assert.equal(opt.headers['X-Firebase-AppCheck'],appToken);
 assert.equal(opt.credentials,'omit');assert.equal(opt.redirect,'error');
 const result=await f.handler.fetch(new Request(url,{...opt,headers:{...opt.headers,Origin:R.brandedOrigin}}));
 Object.defineProperties(result,{url:{value:url},redirected:{value:false}});return result;
 }});
 assert.deepEqual(client.events,['ready','refresh','appcheck']);assert.deepEqual(output,{status:expected.status,platformAdmission:false});
});
test('no account creation or implicit login; signed-out, guest, unverified, wrong provider, wrong origin, no gesture, rejected gateway denied',async()=>{
 let traffic=0;const fetchImpl=async()=>{traffic++;throw Error('unexpected')};
 for(const options of [{member:false},{anonymous:true},{emailVerified:false},{provider:'custom'}]){
 const client=sdk(options);const output=await proveExistingFirebaseIdentity({...client,origin:R.brandedOrigin,explicitUserAction:true,fetchImpl});assert.equal(output.status,'PROOF_UNAVAILABLE');
 }
 for(const [origin,explicitUserAction] of [['https://foreign.invalid',true],[R.brandedOrigin,false]]){
 const client=sdk(),output=await proveExistingFirebaseIdentity({...client,origin,explicitUserAction,fetchImpl});assert.equal(output.status,'PROOF_UNAVAILABLE');assert.deepEqual(client.events,[]);
 }
 assert.equal(traffic,0);
 const client=sdk(),output=await proveExistingFirebaseIdentity({...client,origin:R.brandedOrigin,explicitUserAction:true,fetchImpl:async()=>new Response('invalid JWT',{status:401})});
 assert.equal(output.status,'PROOF_UNAVAILABLE');assert.equal(output.platformAdmission,false);
});

const uidSalt='a'.repeat(32);
const keyHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(apiKey))),b=>b.toString(16).padStart(2,'0')).join('');
const secureConfig={scope:OWNER_IDENTITY_PROOF_SCOPE,enabled:true,gatewayVerifyJwt:true,projectId:R.projectId,webAppId:R.webAppId,endpoint,sourceSha:'a'.repeat(40),approvalEvidenceSha256:'b'.repeat(64),webApiKeySha256:keyHash,ownerUidSalt:uidSalt,ownerUidSha256:await identityProofUidDigest(uidSalt,uid),notBeforeMs:start-1000,expiresAtMs:start+120000};
test('private runtime requires exact owner digest and rejects other owners before account API',async()=>{const f=fixture({runtimeConfig:JSON.stringify(secureConfig)});assert.equal((await f.handler.fetch(req())).status,200);assert.deepEqual(f.calls,[AUTH_KEYS,APP_KEYS,AUTH]);const wrong=fixture({runtimeConfig:JSON.stringify({...secureConfig,ownerUidSha256:await identityProofUidDigest(uidSalt,'different-user')})});assert.equal((await wrong.handler.fetch(req())).status,400);assert.deepEqual(wrong.calls,[AUTH_KEYS,APP_KEYS]);});
test('expired, missing, oversized, foreign scope or wrong key config cannot contact providers',async()=>{for(const cfg of [{...secureConfig,expiresAtMs:start},{...secureConfig,gatewayVerifyJwt:false},{...secureConfig,projectId:'foreign'},{...secureConfig,sourceSha:'bad'},{...secureConfig,sourceSha:'c'.repeat(40)}, {...secureConfig,unexpected:true},{...secureConfig,expiresAtMs:start+31*60*1000}]){const f=fixture({runtimeConfig:JSON.stringify(cfg)});assert.equal((await f.handler.fetch(req())).status,404);assert.deepEqual(f.calls,[]);}const wrong=fixture({runtimeConfig:JSON.stringify({...secureConfig,webApiKeySha256:'a'.repeat(64)})});assert.equal((await wrong.handler.fetch(req())).status,400);assert.deepEqual(wrong.calls,[]);let clock=start;const exp=fixture({runtimeConfig:JSON.stringify(secureConfig),clock:()=>clock});clock=start+120001;assert.equal((await exp.handler.fetch(req())).status,404);assert.deepEqual(exp.calls,[]);});


test('operator expiry during public-key fetch or own account lookup never returns positive proof',async()=>{
 for(const phase of [AUTH_KEYS,APP_KEYS,AUTH]){
  let clock=start;const f=fixture({runtimeConfig:JSON.stringify(secureConfig),clock:()=>clock,onFetch:async url=>{if(url===phase)clock=secureConfig.expiresAtMs;}});
  const result=await f.handler.fetch(req());assert.notEqual(result.status,200);assert.doesNotMatch(await result.text(),/VERIFIED_EXISTING|synthetic-user/);
  if(phase!==AUTH)assert.ok(!f.calls.includes(AUTH));
  else assert.equal(f.calls.filter(x=>x===AUTH).length,1);
 }
});
test('operator expiry during owner-binding await or account response body fails closed',async()=>{
 let time=start;let f=fixture({clock:()=>time,onOwnerBinding:async()=>{time=start+120000;}});
 assert.notEqual((await f.handler.fetch(req())).status,200);assert.ok(!f.calls.includes(AUTH));
 time=start;f=fixture({runtimeConfig:JSON.stringify(secureConfig),clock:()=>time,onFetch:async(url)=>{
  if(url!==AUTH)return;
  const body=new ReadableStream({pull(controller){time=secureConfig.expiresAtMs;controller.enqueue(new TextEncoder().encode(JSON.stringify({users:[{localId:uid,validSince:String(t-60),emailVerified:true}]})));controller.close();}});
  const r=new Response(body,{status:200,headers:{'content-type':'application/json'}});
  Object.defineProperties(r,{url:{value:url},redirected:{value:false}});return r;
 }});
 assert.notEqual((await f.handler.fetch(req())).status,200);assert.equal(f.calls.filter(x=>x===AUTH).length,1);
});
test('current local operator config removal, replacement and backwards clock cannot authorize in-flight proof',async()=>{
 for(const [phase,change] of [[AUTH_KEYS,'disable'],[AUTH,'disable'],[AUTH,'replace'],[AUTH,'backwards']]){
  let raw=JSON.stringify(secureConfig),clock=start;
  const f=fixture({readConfig:()=>raw,clock:()=>clock,onFetch:async url=>{if(url!==phase)return;if(change==='disable')raw='{"enabled":false}';if(change==='replace')raw=JSON.stringify({...secureConfig,approvalEvidenceSha256:'c'.repeat(64)});if(change==='backwards')clock=start-1;}});
  assert.equal(f.handler.configured,true);
  const result=await f.handler.fetch(req());assert.notEqual(result.status,200);assert.doesNotMatch(await result.text(),/VERIFIED_EXISTING|synthetic-user/);
  if(phase!==AUTH)assert.ok(!f.calls.includes(AUTH));
  if(change==='disable')assert.equal(f.handler.configured,false);
 }
});
test('fresh local reader may become unavailable after a successful proof; no default startup fallback',async()=>{
 let raw=JSON.stringify(secureConfig);const f=fixture({readConfig:()=>raw});
 assert.equal((await f.handler.fetch(req())).status,200);
 raw='{"enabled":false}';assert.equal(f.handler.configured,false);
 const oldCalls=f.calls.length;assert.equal((await f.handler.fetch(req())).status,404);assert.equal(f.calls.length,oldCalls);
 const disabled=createOwnerIdentityProofRuntime({configJson:JSON.stringify(secureConfig),webApiKey:apiKey,expectedSourceSha:'a'.repeat(40)});
 assert.equal((await disabled.fetch(req())).status,404);
});


test('preflight cannot succeed after a delayed operator admission check',async()=>{
 let time=start,checks=0,traffic=0;
 const f=createPreparedFirebaseIdentityProof({webApiKey:apiKey,now:()=>time,readProofDeadline:()=>start+10,
  verifyProofAdmission:async()=>{checks++;time=start+10;return true;},verifyOwnerBinding:async()=>true,
  fetchImpl:async()=>{traffic++;throw Error('unexpected');}});
 const r=await f.fetch(new Request(endpoint,{method:'OPTIONS',headers:{Origin:R.brandedOrigin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'}}));
 assert.notEqual(r.status,204);assert.equal(checks,1);assert.equal(traffic,0);
});

const hostedEnv={projectUrl:'https://wlhgbskmmrqlhcksomwm.supabase.co',deploymentId:'wlhgbskmmrqlhcksomwm_7549dcb2-aba2-4594-a165-f0acecebbd6d_3'};
const preflight=(url,headers={})=>new Request(url,{method:'OPTIONS',headers:{Origin:R.brandedOrigin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck',...headers}});
test('provider slug route is normalized only under the exact deployment; branded CORS preflight makes no private IO',async()=>{
 for(const url of [endpoint,'https://wlhgbskmmrqlhcksomwm.supabase.co/firebase-identity-proof','https://edge-runtime.supabase.com/firebase-identity-proof','http://localhost:9000/firebase-identity-proof','http://127.0.0.1:9000/firebase-identity-proof']){
  const f=fixture({runtimeConfig:JSON.stringify(secureConfig)}),receipts=[],h=createHostedSupabaseIdentityProofEndpoint(f.handler,{...hostedEnv,diagnosticLog:x=>receipts.push(x)});const r=await h.fetch(preflight(url));assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),R.brandedOrigin);assert.equal(f.calls.length,0);assert.equal(receipts[0].stage,'VERIFIER_RESPONSE');assert.equal(receipts[0].configured,true);assert.equal(receipts[0].httpStatus,204);assert.doesNotMatch(JSON.stringify(receipts),/authorization|firebase-identity-proof|uid|token/i);
 }
});
test('wrong provider environment, unreviewed route/host, path traversal and foreign origins fail closed without outbound requests',async()=>{
 for(const [env,url,headers] of [[{...hostedEnv,projectUrl:'https://foreign.supabase.co'},endpoint,{}],[{...hostedEnv,deploymentId:hostedEnv.deploymentId.replace('_3','_0')},endpoint,{}],[hostedEnv,'https://evil.example/firebase-identity-proof',{}],[hostedEnv,'https://edge-runtime.supabase.com/firebase-identity-proof/extra',{}],[hostedEnv,endpoint+'?next=1',{}],[hostedEnv,'https://edge-runtime.supabase.com/firebase-identity-proof',{Origin:'https://evil.example'}],[hostedEnv,endpoint,{'x-forwarded-authorization':'attacker'}],[hostedEnv,'https://edge-runtime.supabase.com/firebase-identity-proof',{'Access-Control-Request-Headers':'authorization,apikey'}]]){
  const f=fixture({runtimeConfig:JSON.stringify(secureConfig)}),h=createHostedSupabaseIdentityProofEndpoint(f.handler,env);assert.equal((await h.fetch(preflight(url,headers))).status,404);assert.deepEqual(f.calls,[]);
 }
});
test('normalized POST retains original bearer and body, still validates actual synthetic signatures and owner binding',async()=>{
 const url='https://edge-runtime.supabase.com/firebase-identity-proof';const f=fixture({runtimeConfig:JSON.stringify(secureConfig)}),h=createHostedSupabaseIdentityProofEndpoint(f.handler,hostedEnv);const valid=await h.fetch(req({url}));assert.equal(valid.status,200);assert.deepEqual(await valid.json(),expected);assert.deepEqual(f.calls,[AUTH_KEYS,APP_KEYS,AUTH]);
 const g=fixture({runtimeConfig:JSON.stringify(secureConfig)}),gh=createHostedSupabaseIdentityProofEndpoint(g.handler,hostedEnv);assert.notEqual((await gh.fetch(req({url,data:{uid:'attacker'}}))).status,200);assert.deepEqual(g.calls,[]);
});
test('default disabled provider endpoint stays 404; bounded preflight receipts never include raw input',async()=>{
 const f=fixture({runtimeConfig:'{"enabled":false}'}),receipts=[],h=createHostedSupabaseIdentityProofEndpoint(f.handler,{...hostedEnv,diagnosticLog:x=>receipts.push(x)});for(let n=0;n<10;n++)assert.equal((await h.fetch(preflight(endpoint))).status,404);assert.equal(receipts.length,6);assert.ok(receipts.every(x=>x.configured===false&&x.httpStatus===404));assert.deepEqual(f.calls,[]);
});
