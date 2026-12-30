import test from 'node:test';
import assert from 'node:assert/strict';
import disabled,{createIsolatedSupabaseCallable,SUPABASE_CALLABLE_FIXTURE_URL as endpoint} from '../workers/supabase-callable-fixture.mjs';
import {IDENTITY} from '../workers/verified-callable-boundary.mjs';
import {createIsolatedFirebaseRestPrivacyStatus} from '../workers/firebase-rest-privacy-status.mjs';
import {PRIVACY_POLICY_VERSION as version,PRIVACY_POLICY_HASH as hash} from '../functions/src/privacy-acknowledgement.ts';
const now=1800000000000,t=now/1000,uid='fixture-user';
const gen=()=>crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']);
const auth=await gen(),app=await gen();
const idClaims={iss:'https://securetoken.google.com/'+IDENTITY.projectId,aud:IDENTITY.projectId,sub:uid,
 iat:t-10,exp:t+3590,auth_time:t-60,email_verified:true,firebase:{sign_in_provider:'password'}};
const appClaims={iss:'https://firebaseappcheck.googleapis.com/'+IDENTITY.projectNumber,aud:['projects/'+IDENTITY.projectNumber],
 sub:IDENTITY.webAppId,iat:t-10,exp:t+500};
async function sign(pair,kid,claims,header={}){
 const b=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const msg=b({alg:'RS256',typ:'JWT',kid,...header})+'.'+b(claims);
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(msg));
 return msg+'.'+Buffer.from(sig).toString('base64url');
}
const id=await sign(auth,'auth',idClaims), appToken=await sign(app,'appcheck',appClaims);
const doc='projects/'+IDENTITY.projectId+'/databases/(default)/documents/privacyAcknowledgements/'+uid+'_'+version;
const fields=Object.fromEntries(Object.entries({uid,actorType:'member',policyVersion:version,policyHash:hash}).map(([k,v])=>[k,{stringValue:v}]));
function fake(url,status,value,edited={}){
 const res=new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 Object.defineProperty(res,'url',{value:url});
 if(edited.redirected!==undefined)Object.defineProperty(res,'redirected',{value:edited.redirected});
 return res;
}
function setup(overrides={}){
 const calls=[];
 const options={mode:'isolated_test',now:()=>now,
  resolveTrustedPublicKey:async({kind,kid,source})=>{calls.push(['key',kind]);assert.equal(source,kind==='auth'?'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com':'https://firebaseappcheck.googleapis.com/v1/jwks');return kind===kid?(kind==='auth'?auth.publicKey:app.publicKey):null;},
  resolveVerifiedCredential:async x=>({...x,verified:true,leastPrivilegeVerified:true,serverOnly:true,evidenceRef:'fixture',accessToken:'unit-only-opaque-credential',issuedAtMs:now-1000,expiresAtMs:now+60000}),
  fetchImpl:async(url,init)=>{calls.push(['rest',url,init.method,init]);
   if(new URL(url).hostname==='identitytoolkit.googleapis.com')return fake(url,200,{users:[{localId:uid,disabled:false,emailVerified:true,validSince:String(t-100)}]});
   return fake(url,200,{name:doc,fields});},...overrides};
 return {handler:createIsolatedSupabaseCallable(options),calls,options};
}
function request({url=endpoint,method='POST',origin=IDENTITY.brandedOrigin,body=JSON.stringify({data:null}),headers={}}={}){
 return new Request(url,{method,headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+id,
 'X-Firebase-AppCheck':appToken,...headers},...(method==='POST'?{body}:{})});
}
test('default and non-isolated configurations deny without touching dependencies',async()=>{
 const h=setup({mode:'production'});assert.equal((await disabled.fetch(request())).status,404);
 assert.equal((await h.handler.fetch(request())).status,404);assert.deepEqual(h.calls,[]);
});
test('exact Supabase route verifies both signatures, reaches only canonical account/Firestore reads',async()=>{
 const h=setup();const res=await h.handler.fetch(request());assert.equal(res.status,200);
 assert.deepEqual(await res.json(),{result:{acknowledged:true,policyVersion:version,policyHash:hash}});
 const rest=h.calls.filter(x=>x[0]==='rest');
 assert.deepEqual(rest.map(([,u,m])=>[new URL(u).hostname,m]),[['identitytoolkit.googleapis.com','POST'],['firestore.googleapis.com','GET']]);
 assert.equal(rest[0][3].body,JSON.stringify({localId:[uid]}));
 assert.equal(rest[1][3].redirect,'error');
 assert.equal(new URL(rest[1][1]).pathname,'/v1/'+doc);
 assert.deepEqual(new URL(rest[1][1]).searchParams.getAll('mask.fieldPaths'),['uid','actorType','policyVersion','policyHash']);
 assert.equal(res.headers.get('access-control-allow-origin'),IDENTITY.brandedOrigin);
});
test('unknown paths, origins, methods, body or gateway override never invoke a trusted dependency',async()=>{
 for(const bad of [{url:endpoint+'/extra'},{url:endpoint+'?uid=other'},{url:endpoint.replace('wlhgbskmmrqlhcksomwm','wrong')},
 {url:endpoint.replace('getPrivacyAcknowledgementStatus','recordPrivacyAcknowledgement')},{method:'GET'},
 {origin:'https://foreign.invalid'},{body:JSON.stringify({data:{uid:'other'}})},{body:'x'.repeat(2050)},
 {headers:{apikey:'fixture'}},{headers:{'x-forwarded-authorization':'Bearer forged'}},{headers:{'x-http-method-override':'DELETE'}}]){
 const h=setup();assert.notEqual((await h.handler.fetch(request(bad))).status,200);assert.deepEqual(h.calls,[]);
 }
});
test('preflight delegates only approved Firebase headers and never credentials or REST',async()=>{
 const h=setup();const headers={'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'};
 assert.equal((await h.handler.fetch(request({method:'OPTIONS',headers}))).status,204);
 assert.equal((await h.handler.fetch(request({method:'OPTIONS',headers:{...headers,'Access-Control-Request-Headers':headers['Access-Control-Request-Headers']+',apikey'}}))).status,404);
 assert.deepEqual(h.calls,[]);
});
test('native Supabase token, expired, wrong project, wrong signature, wrong algorithm and unverified member denied',async()=>{
 const parts=id.split('.');parts[1]=Buffer.from(JSON.stringify({...idClaims,sub:'attacker'})).toString('base64url');
 const bad=[parts.join('.'),await sign(auth,'auth',{...idClaims,iss:'https://wlhgbskmmrqlhcksomwm.supabase.co/auth/v1',role:'authenticated'}),
 await sign(auth,'auth',{...idClaims,aud:'foreign'}),await sign(auth,'auth',{...idClaims,exp:t-1}),await sign(auth,'auth',{...idClaims,email_verified:false}),
 await sign(app,'auth',idClaims),await sign(auth,'auth',idClaims,{alg:'none'})];
 for(const token of bad){const h=setup();assert.notEqual((await h.handler.fetch(request({headers:{Authorization:'Bearer '+token}}))).status,200);assert(!h.calls.some(x=>x[0]==='rest'))}
});
test('wrong App Check audience, app, signature, absent token denied',async()=>{
 for(const token of ['',id,await sign(app,'appcheck',{...appClaims,sub:'foreign'}),await sign(app,'appcheck',{...appClaims,aud:['projects/0']})]){
 const h=setup();assert.notEqual((await h.handler.fetch(request({headers:{'X-Firebase-AppCheck':token}}))).status,200);assert(!h.calls.some(x=>x[0]==='rest'))}
});
test('revoked, disabled, mismatched and malformed accounts never read Firestore',async()=>{
 for(const changed of [{disabled:true},{validSince:String(t-5)},{localId:'other'},{validSince:'bad'}]){
 const h=setup({fetchImpl:async url=>{assert.equal(new URL(url).hostname,'identitytoolkit.googleapis.com');
 return fake(url,200,{users:[{localId:uid,disabled:false,emailVerified:true,validSince:String(t-100),...changed}]})}});
 assert.notEqual((await h.handler.fetch(request())).status,200);
 }
});
test('wrong operation, broad or stale credential cannot touch provider',async()=>{
 let calls=0;
 for(const invalid of [{projectId:'foreign'},{leastPrivilegeVerified:false},{serverOnly:false},{requiredPermission:'owner'},{expiresAtMs:now-1},{issuedAtMs:now+1},{uid:'other'},{url:'https://foreign.invalid'}]){
 const h=setup({resolveVerifiedCredential:async x=>({...x,verified:true,leastPrivilegeVerified:true,serverOnly:true,evidenceRef:'fixture',accessToken:'unit-only-opaque-credential',issuedAtMs:now-10,expiresAtMs:now+60000,...invalid}),fetchImpl:async()=>{calls++;throw Error('unexpected')}});
 assert.notEqual((await h.handler.fetch(request())).status,200);
 }
 assert.equal(calls,0);
});
test('provider redirect, foreign document, malformed record, denied vs missing all distinguished',async()=>{
 for(const make of [u=>fake('https://foreign.invalid',200,{name:doc,fields}),u=>fake(u,200,{name:doc,fields},{redirected:true}),u=>fake(u,200,{name:doc+'_other',fields}),
 u=>fake(u,200,{name:doc,fields:{}}),u=>fake(u,403,{error:{status:'PERMISSION_DENIED'}}),u=>fake(u,404,{error:{status:'PERMISSION_DENIED'}})]){
 const h=setup({fetchImpl:async url=>make(url)});const a=createIsolatedFirebaseRestPrivacyStatus(h.options);
 await assert.rejects(a.readCanonicalPrivacyStatus({uid,actorType:'member'}),/UNAVAILABLE/);
 }
 const h=setup({fetchImpl:async url=>fake(url,404,{error:{status:'NOT_FOUND'}})});const a=createIsolatedFirebaseRestPrivacyStatus(h.options);
 assert.deepEqual(await a.readCanonicalPrivacyStatus({uid,actorType:'member'}),{acknowledged:false,policyVersion:version,policyHash:hash});
});
test('REST direct injection invalid UID and non-isolated mode denied',async()=>{
 const h=setup(),a=createIsolatedFirebaseRestPrivacyStatus(h.options);
 await assert.rejects(a.readVerifiedAccount('../other'),/UNAVAILABLE/);assert.deepEqual(h.calls,[]);
 assert.throws(()=>createIsolatedFirebaseRestPrivacyStatus({...h.options,mode:'production'}),/UNAVAILABLE/);
});
