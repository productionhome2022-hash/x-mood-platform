/* Server-only owner proof. No Firebase Admin, IAM, database or Supabase admin
 * API. A private, expiring operator admission and exact salted owner UID bind
 * only this proof, not a platform account, role or entitlement. No default.
 * Do not deploy before independently approved exact source and provider scope. */
import {IDENTITY} from './verified-callable-boundary.mjs';
import {createPreparedFirebaseIdentityProof,IDENTITY_PROOF_ENDPOINT} from './supabase-firebase-identity-proof-candidate.mjs';
const scope='NO_DATA_EXISTING_OWNER_IDENTITY_PROOF_ONLY',maxDuration=30*60*1000;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),salt=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{22,128}$/.test(x),stamp=x=>Number.isSafeInteger(x)&&x>=0;
const encode=new TextEncoder();
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
export const identityProofUidDigest=(uidSalt,uid)=>{if(!salt(uidSalt)||typeof uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('INVALID_UID_BINDING');return digest('X-MOOD-OWNER-PROOF-v1\0uid\0'+uidSalt+'\0'+uid);};
const unavailable=()=>new Response(JSON.stringify({error:'NOT_AVAILABLE'}),{status:404,headers:{'Cache-Control':'private, no-store, max-age=0','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'}});
const disabled=()=>Object.freeze({configured:false,fetch:unavailable});
function admission(raw,now){try{if(typeof raw!=='string'||raw.length>4096)throw Error();const v=JSON.parse(raw);if(!v||Array.isArray(v)||Object.keys(v).sort().join(',')!=='approvalEvidenceSha256,enabled,endpoint,expiresAtMs,gatewayVerifyJwt,notBeforeMs,ownerUidSalt,ownerUidSha256,projectId,scope,sourceSha,webApiKeySha256,webAppId'||v.scope!==scope||v.enabled!==true||v.gatewayVerifyJwt!==true||v.projectId!==IDENTITY.projectId||v.webAppId!==IDENTITY.webAppId||v.endpoint!==IDENTITY_PROOF_ENDPOINT||!sha(v.sourceSha)||!hex(v.approvalEvidenceSha256)||!hex(v.webApiKeySha256)||!salt(v.ownerUidSalt)||!hex(v.ownerUidSha256)||!stamp(v.notBeforeMs)||!stamp(v.expiresAtMs)||v.expiresAtMs<=v.notBeforeMs||v.expiresAtMs-v.notBeforeMs>maxDuration||!stamp(now)||now<v.notBeforeMs||now>=v.expiresAtMs)return null;return Object.freeze(v);}catch{return null;}}
/** Trusted in-process config reader only; never supplied by an HTTP request.
 * Re-reading Deno.env detects changes visible to this instance. It cannot
 * guarantee provider-wide hot secret propagation or cancel existing IO.
 * The absolute configured expiry remains mandatory even if the environment
 * is stale. No generic IAM, account role or database authority is created. */
export function createOwnerIdentityProofRuntime({readConfig,webApiKey,expectedSourceSha,now=Date.now,fetchImpl=globalThis.fetch}={}){
 if(typeof readConfig!=='function'||typeof now!=='function'||typeof fetchImpl!=='function'||typeof webApiKey!=='string'||! /^AIza[A-Za-z0-9_-]{35}$/.test(webApiKey)||!sha(expectedSourceSha))return disabled();
 const current=()=>{try{const raw=readConfig(),config=admission(raw,now());return config&&config.sourceSha===expectedSourceSha?{raw,config}:null;}catch{return null;}};
 const keyHash=digest(webApiKey);
 return Object.freeze({get configured(){return current()!==null;},async fetch(request){
  const first=current();if(!first)return unavailable();
  const {raw,config}=first;
  let previous=now(),revoked=false;
  const readProofDeadline=()=>{
   if(revoked)return null;
   const fresh=current(),t=now();
   if(!stamp(t)||!stamp(previous)||t<previous||!fresh||fresh.raw!==raw||t>=config.expiresAtMs){revoked=true;return null;}
   previous=t;return config.expiresAtMs;
  };
  const handler=createPreparedFirebaseIdentityProof({webApiKey,now,fetchImpl,readProofDeadline,
   verifyProofAdmission:async i=>readProofDeadline()!==null&&i.endpoint===config.endpoint&&i.verifyJwt===true&&i.projectId===config.projectId&&i.scope==='NO_DATA_IDENTITY_PROOF_ONLY'&&await keyHash===config.webApiKeySha256&&readProofDeadline()!==null,
   verifyOwnerBinding:async p=>readProofDeadline()!==null&&await identityProofUidDigest(config.ownerUidSalt,p.uid)===config.ownerUidSha256&&readProofDeadline()!==null});
  const result=await handler.fetch(request);
  return readProofDeadline()!==null?result:unavailable();
 }});
}
export const OWNER_IDENTITY_PROOF_SCOPE=scope;
export default disabled();

// Hosted Supabase routing prefixes handlers with the function slug and can
// strip the public /functions/v1 prefix. This adapter accepts only the exact
// deployed function and reviewed runtime URL forms, then reconstructs the
// canonical endpoint before passing the original headers/body to the same
// independent verifier. Never infer authority from a client-supplied header.
const providerOrigin = 'https://wlhgbskmmrqlhcksomwm.supabase.co';
const deploymentPrefix = 'wlhgbskmmrqlhcksomwm_7549dcb2-aba2-4594-a165-f0acecebbd6d_';
const runtimeOrigins = new Set([providerOrigin,'https://edge-runtime.supabase.com','http://localhost:9000','http://127.0.0.1:9000']);
const exactPaths = new Set(['/firebase-identity-proof','/functions/v1/firebase-identity-proof']);
const fixedMethod = r=>r.method==='POST'||r.method==='OPTIONS';
const forbiddenHeaders = ['apikey','x-supabase-auth','x-forwarded-authorization','proxy-authorization','x-original-url','x-rewrite-url','x-http-method-override','cookie'];
export function createHostedSupabaseIdentityProofEndpoint(runtime,{projectUrl,deploymentId,diagnosticLog=()=>{}}={}){
 const trustedDeployment=typeof projectUrl==='string'&&projectUrl.replace(/\/$/,'')===providerOrigin&&typeof deploymentId==='string'&&deploymentId.startsWith(deploymentPrefix)&&/^[1-9][0-9]*$/.test(deploymentId.slice(deploymentPrefix.length));
 let diagnosticCount=0; const emit=(request,stage,details={})=>{
  // No raw URL, header value, body, token, personal identifier, IP or grant.
  // At most a few fixed, preflight-only receipts per runtime instance.
  if(request.method!=='OPTIONS'||diagnosticCount>=6||typeof diagnosticLog!=='function')return;
  diagnosticCount++;try{diagnosticLog(Object.freeze({event:'OWNER_IDENTITY_PREFLIGHT_V2',stage,configured:runtime?.configured===true,trustedDeployment,...details}));}catch{}
 };
 return Object.freeze({async fetch(request){
  if(!(request instanceof Request)||!runtime||typeof runtime.fetch!=='function')return unavailable();
  const originMatch=request.headers.get('Origin')===IDENTITY.brandedOrigin;
  const forbidden=forbiddenHeaders.some(h=>request.headers.has(h));
  if(!trustedDeployment||!fixedMethod(request)||!originMatch||forbidden){emit(request,'BOUNDARY_DENIED',{originMatch,forbidden});return unavailable();}
  let u;try{u=new URL(request.url);}catch{emit(request,'URL_INVALID');return unavailable();}
  const route= u.pathname==='/firebase-identity-proof'?'SLUG':u.pathname==='/functions/v1/firebase-identity-proof'?'PUBLIC_PATH':'OTHER';
  const host=u.origin===providerOrigin?'PROJECT':u.origin==='https://edge-runtime.supabase.com'?'EDGE_RUNTIME':runtimeOrigins.has(u.origin)?'LOOPBACK':'OTHER';
  if(!runtimeOrigins.has(u.origin)||!exactPaths.has(u.pathname)||u.search||u.hash||u.username||u.password){emit(request,'ROUTE_DENIED',{route,host});return unavailable();}
  try{
   const forwarded=request.url===IDENTITY_PROOF_ENDPOINT?request:new Request(IDENTITY_PROOF_ENDPOINT,{method:request.method,headers:request.headers,body:request.method==='POST'?request.body:null,duplex:'half',redirect:'error'});
   const result=await runtime.fetch(forwarded);
   emit(request,'VERIFIER_RESPONSE',{route,host,httpStatus:[204,400,404].includes(result.status)?result.status:0});
   return result;
  }catch{emit(request,'TRANSPORT_DENIED',{route,host});return unavailable();}
 }});
}
