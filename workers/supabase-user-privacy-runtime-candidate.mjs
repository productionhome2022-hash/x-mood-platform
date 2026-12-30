/* Source-only candidate; default handler is unavailable. No IAM service
 * account, WIF, provider secret, write or gateway setting is included.
 * The deployment controller is a missing server-only dependency. It must
 * establish actual owner acceptance, exact read-only Rules, App Check and
 * the existing verified Supabase gateway path before accepting any traffic. */
import {IDENTITY,verifyFirebaseCallerTokens} from './verified-callable-boundary.mjs';
import {createGoogleFirebaseKeyResolver} from './google-firebase-public-keys.mjs';
import {PRIVACY_POLICY_VERSION,PRIVACY_POLICY_HASH,hasCurrentPrivacyAcknowledgement} from '../functions/src/privacy-acknowledgement.ts';
export const SUPABASE_USER_PRIVACY_ENDPOINT='https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/firebase-callable/getPrivacyAcknowledgementStatus';
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const FIRESTORE='https://firestore.googleapis.com/v1/';
const ROOT='projects/'+IDENTITY.projectId+'/databases/(default)/documents/privacyAcknowledgements/';
const fields=['uid','actorType','policyVersion','policyHash'];
const mask=new URLSearchParams();for(const k of fields)mask.append('mask.fieldPaths',k);
export const USER_PRIVACY_SCOPE='OWN_CURRENT_PRIVACY_ACK_GET_READ_ONLY';
export const APPROVED_PRIVACY_RULES_SHA256='8148618cc84e44ec5b202f83a47cff2a6eb16319939fba5fd85a6ef7e326395e';
const SCOPE=USER_PRIVACY_SCOPE;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uidOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const fail=()=>{throw Error('USER_PRIVACY_RUNTIME_UNAVAILABLE')};
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const identity=Object.freeze({...IDENTITY,scope:SCOPE,endpoint:SUPABASE_USER_PRIVACY_ENDPOINT,policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH});
function ms(now){const t=now();if(!stamp(t))fail();return t}
function reply(status,body,cors=false,extra={}){
 return new Response(body===null?null:JSON.stringify(body),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 ...(cors?{'Access-Control-Allow-Origin':IDENTITY.brandedOrigin,Vary:'Origin'}:{}),...extra}});
}
const unavailable=()=>reply(404,{error:{status:'NOT_FOUND',message:'Not available'}});
const blocked=()=>reply(400,{error:{status:'FAILED_PRECONDITION',message:'Verified service unavailable'}},true);
async function readJsonBody(body,maxBytes){
 const reader=body?.getReader();if(!reader)fail();
 const chunks=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;if(!(x.value instanceof Uint8Array))fail();total+=x.value.byteLength;if(total>maxBytes)fail();chunks.push(x.value)}}
 finally{await reader.cancel().catch(()=>undefined)}
 const bytes=new Uint8Array(total);let at=0;for(const x of chunks){bytes.set(x,at);at+=x.length}
 const data=JSON.parse(dec.decode(bytes));if(!obj(data))fail();return data;
}
function exactAdmission(r,webApiKeySha256,at){
 // This validates the *shape* of a result from the independently trusted
 // deployment controller, not authenticity of user-provided hashes.
 // No production controller is provided or inferred by this candidate.
 if(!obj(r)||Object.entries(identity).some(([k,v])=>r[k]!==v)||
  r.accepted!==true||r.gatewayJwtVerificationEnabled!==true||r.gatewayFirebaseTokenAccepted!==true||
  r.firestoreAppCheckEnforced!==true||r.ownCurrentRevisionGetOnlyVerified!==true||r.noListOrWriteVerified!==true||
  r.rulesContentSha256!==APPROVED_PRIVACY_RULES_SHA256||r.providerFreeNoChargeVerified!==true||
  r.quotaCapacityVerified!==true||!digest(r.quotaEvidenceSha256)||r.publicWebApiKeySha256!==webApiKeySha256||!digest(r.ownerDecisionSha256)||!digest(r.rulesReadbackSha256)||
  !digest(r.gatewayAcceptanceSha256)||!digest(r.runtimeAcceptanceSha256)||
  !stamp(r.verifiedAtMs)||r.verifiedAtMs>at||at-r.verifiedAtMs>60000||
  !stamp(r.expiresAtMs)||r.expiresAtMs<=at+1000||r.expiresAtMs-r.verifiedAtMs>300000)fail();
 return Object.freeze({...r});
}
function bodyOk(data){
 if(Object.keys(data).length!==1||!Object.hasOwn(data,'data')||
 !(data.data===null||(obj(data.data)&&Object.keys(data.data).length===0)))fail();
}
async function providerJson(fetchImpl,url,options,{statuses=[200],timeout=3000}={}){
 try{
  if(!Number.isSafeInteger(timeout)||timeout<1)fail();
  const response=await fetchImpl(url,{...options,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(timeout)});
  if(!response||response.url!==url||response.redirected!==false||!statuses.includes(response.status)||
   !/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??''))fail();
  const length=response.headers.get('content-length');if(length!==null&&(! /^\d+$/.test(length)||Number(length)>16384))fail();
  return {data:await readJsonBody(response.body,16384),status:response.status};
 }catch{fail()}
}
const forbidden=['apikey','x-supabase-auth','x-forwarded-authorization','proxy-authorization','x-original-url','x-rewrite-url','x-http-method-override','cookie'];
/** Production-shaped candidate. Only private server startup code may inject
 * the accepted configuration verifier and exact approved public Firebase Web
 * API key. No request parameter can enable the route or select a credential.
 * Omitted configuration leaves every request unavailable (never fixture mode).
 */
export function createPreparedSupabaseUserPrivacyRuntime({webApiKey,verifyRuntimeAdmission,fetchImpl=globalThis.fetch,now=Date.now}={}){
 if(typeof webApiKey!=='string'||! /^AIza[A-Za-z0-9_-]{35}$/.test(webApiKey)||
  ![verifyRuntimeAdmission,fetchImpl,now].every(x=>typeof x==='function'))return Object.freeze({fetch:unavailable});
 const keys=createGoogleFirebaseKeyResolver({fetchImpl,now});
 const keyDigestPromise=crypto.subtle.digest('SHA-256',enc.encode(webApiKey)).then(d=>Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join(''));
 return Object.freeze({async fetch(request){
  if(!(request instanceof Request)||request.url!==SUPABASE_USER_PRIVACY_ENDPOINT||
   !['POST','OPTIONS'].includes(request.method)||request.headers.get('Origin')!==IDENTITY.brandedOrigin||
   forbidden.some(header=>request.headers.has(header)))return unavailable();
  try{
   const keyDigest=await keyDigestPromise,at=ms(now);
   const admission=exactAdmission(await verifyRuntimeAdmission(Object.freeze({...identity,publicWebApiKeySha256:keyDigest})),keyDigest,ms(now));
   if(ms(now)<at)fail();
   function freshness(principal){
    const t=ms(now);if(t<at||t>=admission.expiresAtMs-500||
      (principal&&t>=principal.expiresAtMs-500))fail();return t;
   }
   if(request.method==='OPTIONS'){
    const allowed=['authorization','content-type','x-firebase-appcheck','firebase-instance-id-token'];
    const headers=request.headers.get('Access-Control-Request-Headers')?.toLowerCase().split(',').map(x=>x.trim())??[];
    if(request.headers.get('Access-Control-Request-Method')!=='POST'||headers.some(x=>!allowed.includes(x)))return unavailable();
    freshness();return reply(204,null,true,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':allowed.join(',')});
   }
   if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')??''))fail();
   bodyOk(await readJsonBody(request.body,2048));
   const bearer=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(request.headers.get('authorization')??'');
   const appToken=request.headers.get('x-firebase-appcheck');if(!bearer||!appToken)fail();
   const idToken=bearer[1];freshness();
   const principal=await verifyFirebaseCallerTokens({idToken,appCheckToken:appToken,resolveTrustedPublicKey:keys,now});
   if(!uidOk(principal.uid)||!['guest','member'].includes(principal.actorType))fail();
   function timeout(){const t=freshness(principal);return Math.min(3000,admission.expiresAtMs-t-500,principal.expiresAtMs-t-500)}
   const authQuery=new URLSearchParams({key:webApiKey,fields:'users(localId,validSince,disabled,emailVerified)'});
   // Official end-user Firebase account lookup: never an OAuth admin request
   // and never a client-supplied UID. Verify the revocation epoch before DB.
   async function verifyAccount(){
   const accountReply=await providerJson(fetchImpl,AUTH+'?'+authQuery,{method:'POST',
    headers:{Accept:'application/json','Content-Type':'application/json','X-Firebase-AppCheck':appToken},body:JSON.stringify({idToken})},{timeout:timeout()});
   if(!Array.isArray(accountReply.data.users)||accountReply.data.users.length!==1)fail();
   const account=accountReply.data.users[0];
   if(!obj(account)||account.localId!==principal.uid||
    (account.disabled!==undefined&&typeof account.disabled!=='boolean')||account.disabled===true||
    typeof account.validSince!=='string'||! /^\d{1,12}$/.test(account.validSince)||!stamp(Number(account.validSince))||
    principal.authTimeSeconds<Number(account.validSince)||
    (account.emailVerified!==undefined&&typeof account.emailVerified!=='boolean')||
    (principal.actorType==='member'&&(!principal.emailVerified||account.emailVerified!==true)))fail();
   freshness(principal);
   }
   async function confirmAdmission(){
    const current=exactAdmission(await verifyRuntimeAdmission(Object.freeze({...identity,publicWebApiKeySha256:keyDigest})),keyDigest,ms(now));
    if(['ownerDecisionSha256','rulesReadbackSha256','gatewayAcceptanceSha256','runtimeAcceptanceSha256','quotaEvidenceSha256'].some(k=>current[k]!==admission[k]))fail();
    freshness(principal);
   }
   await verifyAccount();
   await confirmAdmission();
   // This is the ONLY Firestore path. The Firebase end-user ID token and
   // App Check token are forwarded, preserving Firebase Security Rules.
   // No general DB IAM identity or client-provided path is accepted.
   const name=ROOT+principal.uid+'_'+PRIVACY_POLICY_VERSION;
   const record=await providerJson(fetchImpl,FIRESTORE+name+'?'+mask,{method:'GET',headers:{
    Authorization:'Bearer '+idToken,'X-Firebase-AppCheck':appToken,Accept:'application/json'}},{statuses:[200,404],timeout:timeout()});
   let acknowledged=false;
   if(record.status===404){if(record.data.error?.status!=='NOT_FOUND')fail()}
   else{
    if(record.data.name!==name||!obj(record.data.fields))fail();
    const values={};for(const k of fields){const value=record.data.fields[k]?.stringValue;if(typeof value==='string')values[k]=value}
    acknowledged=hasCurrentPrivacyAcknowledgement(values,principal.uid,principal.actorType);
   }
   // An account or operator admission revoked while the read was in flight
   // must not release an earlier valid result. No second database read and
   // no admin token. Preserve the initial admission/token deadline.
   await confirmAdmission();
   await verifyAccount();
   await confirmAdmission();
   return reply(200,{result:{acknowledged,policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH}},true);
  }catch{return blocked()}
 }});
}
export default Object.freeze({fetch:unavailable});
