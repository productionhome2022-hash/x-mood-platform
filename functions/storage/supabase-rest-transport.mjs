import {assertScopedWorkloadClaims} from "./supabase-workload-credential.mjs";
import { createHash } from 'node:crypto';

// Private Storage REST transport only; never exposed as a user endpoint.
// No provider SDK, default credentials, network or secret resolution.
const ACCOUNT='egrtunjiqjleliskeulp';
const PROJECT='wlhgbskmmrqlhcksomwm';
const ORIGIN='https://wlhgbskmmrqlhcksomwm.supabase.co';
const ENDPOINT=ORIGIN+'/storage/v1';
const BUCKET='x-mood-platform-media';
const PREFIX='xmood/private/v1/';
const ROOT=ENDPOINT+'/object/';
const CACHE='private, no-store, max-age=0';
const MAX=6_000_000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SUBJECT=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const ETAG=/^"[A-Za-z0-9_-]{1,128}"$/;
const MIME=new Set(['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','video/mp4','video/webm']);
const fail=()=>{throw new Error('SUPABASE_PRIVATE_TRANSPORT_UNAVAILABLE');};
const id=x=>typeof x==='string'&&ID.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const digest=x=>createHash('sha256').update(x).digest('hex');
const ownKeys=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function keyFrom(url,expectedRoot) {
  if(typeof url!=='string'||!url.startsWith(expectedRoot))fail();
  const key=url.slice(expectedRoot.length);
  if(!key.startsWith(PREFIX)||!UUID.test(key.slice(PREFIX.length)))fail();
  // No URL normalization, percent decoding, redirects, query, fragment,
  // userinfo, slash traversal, alternate bucket/origin or suffix.
  if(url!==expectedRoot+key)fail();
  return key;
}
function validateResource(r,now) {
  if(!r||r.provider!=='supabase'||r.account!==ACCOUNT||r.project!==PROJECT||
    r.endpoint!==ENDPOINT||r.bucket!==BUCKET||r.region!=='eu-west-1'||
    !int(r.expiresAt)||r.expiresAt<=now||!int(r.checkedAt)||r.checkedAt>now||
    r.expiresAt-r.checkedAt>15*60_000||!id(r.verificationRef)||
    r.hardNoCharge!==true||r.cardRequired!==false||r.paidAddons!==false||r.debtAllowed!==false||
    !['private','noPublicAccess','noClientCredentials','noPublicLinks','noCache','exclusiveWriteAccess'].every(k=>r[k]===true)||
    !int(r.maxBytes)||r.maxBytes>MAX)fail();
}
function normalize(input,now) {
  if(!ownKeys(input,['provider','operation','method','url','headers','body','redirect','signal','resource'])||
    input.provider!=='supabase'||input.redirect!=='error'||!(input.signal instanceof AbortSignal)||input.signal.aborted)fail();
  validateResource(input.resource,now);
  const r=input.resource,h=input.headers;
  if(!h||h['cache-control']!==CACHE||h['accept-encoding']!=='identity')fail();
  const base=['cache-control','accept-encoding'];
  let key,body,headers;
  if(input.operation==='put') {
    if(input.method!=='POST'||!ownKeys(h,[...base,'content-type','content-length','x-upsert'])||
      h['x-upsert']!=='false'||!MIME.has(h['content-type'])||!Buffer.isBuffer(input.body)||
      !int(input.body.length)||input.body.length>r.maxBytes||h['content-length']!==String(input.body.length))fail();
    key=keyFrom(input.url,ROOT+BUCKET+'/');
    body=Buffer.from(input.body);
    headers={...h};
  } else if(input.operation==='get'||input.operation==='head') {
    if(input.method!==(input.operation==='get'?'GET':'HEAD')||input.body!==undefined||
      !(ownKeys(h,base)||(ownKeys(h,[...base,'if-match'])&&typeof h['if-match']==='string'&&ETAG.test(h['if-match']))))fail();
    key=keyFrom(input.url,ROOT+'authenticated/'+BUCKET+'/');
    headers={...h};
  } else if(input.operation==='delete') {
    if(input.method!=='DELETE'||input.url!==ROOT+BUCKET||
      !ownKeys(h,[...base,'content-type','content-length'])||h['content-type']!=='application/json'||
      !Buffer.isBuffer(input.body)||input.body.length>256||h['content-length']!==String(input.body.length))fail();
    body=Buffer.from(input.body);
    let parsed;
    try{parsed=JSON.parse(body.toString('utf8'));}catch{fail();}
    if(!ownKeys(parsed,['prefixes'])||!Array.isArray(parsed.prefixes)||parsed.prefixes.length!==1||
      typeof parsed.prefixes[0]!=='string'||!parsed.prefixes[0].startsWith(PREFIX)||
      !UUID.test(parsed.prefixes[0].slice(PREFIX.length)))fail();
    key=parsed.prefixes[0];
    // Exactly one canonical key, no duplicate JSON keys or smuggled fields.
    if(!body.equals(Buffer.from(JSON.stringify({prefixes:[key]}))))fail();
    headers={...h};
  } else fail();
  const resource=Object.freeze({provider:'supabase',account:ACCOUNT,project:PROJECT,bucket:BUCKET,
    verificationRef:r.verificationRef,expiresAt:r.expiresAt});
  const sortedHeaders=Object.entries(headers).sort(([a],[b])=>a.localeCompare(b));
  const fingerprint=digest(JSON.stringify([input.operation,input.method,input.url,key,sortedHeaders,
    body===undefined?null:digest(body),resource.verificationRef]));
  return Object.freeze({operation:input.operation,method:input.method,url:input.url,objectKey:key,
    headers:Object.freeze(headers),body,resource,fingerprint,signal:input.signal});
}
function decodeJwt(token) {
  if(typeof token!=='string'||token.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))fail();
  try{
    const [head,payload]=token.split('.');
    return {header:JSON.parse(Buffer.from(head,'base64url').toString('utf8')),
      claims:JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))};
  }catch{fail();}
}
function verifyCredential(value,request,now) {
  const p=value?.proof;
  // Only a publishable API key plus a separate restricted service workload
  // JWT can be supplied. Never accept service_role/secret/API-key bearer,
  // a client Firebase/member JWT, or an unknown broad credential.
  if(!value||typeof value.apiKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{20,128}$/.test(value.apiKey)||
    !p||p.provider!=='supabase'||p.account!==ACCOUNT||p.project!==PROJECT||p.bucket!==BUCKET||
    p.objectKey!==request.objectKey||p.operation!==request.operation||p.fingerprint!==request.fingerprint||
    p.resourceVerificationRef!==request.resource.verificationRef||
    p.credentialKind!=='restricted-server-workload-jwt'||
    !['serverOnly','scopeVerified','signatureVerified','rlsEnforced','noBypassRls','noClientToken','noOtherGrants','providerPolicyVerified'].every(k=>p[k]===true)||
    !id(p.policyRef)||!id(p.credentialRef)||!id(p.evidenceRef)||!int(p.checkedAt)||
    p.checkedAt>now||now-p.checkedAt>30_000||!int(p.expiresAt)||p.expiresAt<=now||
    p.expiresAt-p.checkedAt>300_000||typeof p.principalId!=='string'||!SUBJECT.test(p.principalId))fail();
  // This is a structural/claims check, not a substitute for the resolver's
  // independently verified signature and provider-side RLS. Provider verifies
  // the JWT again. No signing key is supplied or generated here.
  const {header,claims}=decodeJwt(value.accessToken);
  const nowSeconds=Math.floor(now/1000);
  if(!header||!['ES256','RS256'].includes(header.alg)||!id(header.kid)||
    (header.typ!==undefined&&header.typ!=='JWT')||!claims||
    claims.iss!==ORIGIN+'/auth/v1'||claims.aud!=='authenticated'||
    claims.role!=='authenticated'||claims.sub!==p.principalId||claims.is_anonymous!==false||
    !int(claims.iat)||!int(claims.exp)||claims.iat>nowSeconds||claims.exp<=nowSeconds||
    claims.exp-claims.iat>300||p.expiresAt>claims.exp*1000||p.expiresAt>request.resource.expiresAt||
    (claims.nbf!==undefined&&(!int(claims.nbf)||claims.nbf>nowSeconds)))fail();
  assertScopedWorkloadClaims(claims,{provider:'supabase',account:ACCOUNT,project:PROJECT,bucket:BUCKET,
    objectKey:request.objectKey,operation:request.operation,fingerprint:request.fingerprint,
    resourceVerificationRef:request.resource.verificationRef},p,now);
  return Object.freeze({apikey:value.apiKey,authorization:'Bearer '+value.accessToken,expiresAt:p.expiresAt});
}
function waitAborted(promise,signal,onLate) {
  if(signal.aborted){
    Promise.resolve(promise).then(result=>{if(onLate)void onLate(result);},()=>{});
    return Promise.reject(new Error('aborted'));
  }
  return new Promise((resolve,reject)=>{
    let aborted=false;
    const stop=()=>{aborted=true;reject(new Error('aborted'));};
    signal.addEventListener('abort',stop,{once:true});
    Promise.resolve(promise).then(
      result=>{signal.removeEventListener('abort',stop);if(aborted){if(onLate)void onLate(result);return;}resolve(result);},
      error=>{signal.removeEventListener('abort',stop);reject(error);});
  });
}
async function discard(response){try{await response?.body?.cancel();}catch{}}
function explicitNoStore(response) {
  const cache=response.headers.get('cache-control');
  if(typeof cache!=='string')return false;
  const directives=cache.toLowerCase().split(',').map(x=>x.trim());
  return directives.includes('no-store')&&!directives.some(x=>/^public(?:=|$)/.test(x))&&
    !directives.some(x=>/^(?:s-maxage|stale-while-revalidate|stale-if-error|immutable)(?:\s*=|$)/.test(x))&&
    !directives.some(x=>/^max-age\s*=/.test(x)&&!/^max-age\s*=\s*0$/.test(x));
}
// A private trusted server injects BOTH its verified resolver and actual
// fetch implementation. Construction alone never discovers secrets or
// network capability. No default global fetch.
export function createSupabaseStorageTransport({resolveCredential,fetchImpl,now=Date.now,maxTimeoutMs=5000}) {
  if(typeof resolveCredential!=='function'||typeof fetchImpl!=='function'||
    typeof now!=='function'||!int(maxTimeoutMs)||maxTimeoutMs>5000)fail();
  return async function providerRequest(input) {
    let response;
    try{
      const started=now();if(!int(started))fail();
      const request=normalize(input,started);
      const timeout=Math.min(maxTimeoutMs,request.resource.expiresAt-started);
      const signal=AbortSignal.any([request.signal,AbortSignal.timeout(timeout)]);
      // No bytes, original request, arbitrary URL/mutable headers, or
      // provider secret are passed to the control-plane resolver.
      const credential=await waitAborted(resolveCredential(Object.freeze({
        provider:'supabase',account:ACCOUNT,project:PROJECT,bucket:BUCKET,
        objectKey:request.objectKey,operation:request.operation,
        fingerprint:request.fingerprint,resourceVerificationRef:request.resource.verificationRef,
        signal,
      })),signal);
      const checkedAt=now();
      if(signal.aborted||checkedAt<started||checkedAt>=request.resource.expiresAt)fail();
      const verified=verifyCredential(credential,request,checkedAt);
      const finalSignal=AbortSignal.any([signal,AbortSignal.timeout(verified.expiresAt-checkedAt)]);
      const headers=new Headers({...request.headers,apikey:verified.apikey,authorization:verified.authorization});
      response=await waitAborted(fetchImpl(request.url,{
        method:request.method,headers,body:request.body===undefined?undefined:Buffer.from(request.body),
        redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:finalSignal,
      }),finalSignal,discard);
      // Do not accept a network response through a different URL, redirect,
      // or cache treatment. In particular never manufacture Cache-Control.
      if(finalSignal.aborted||!(response instanceof Response)||response.url!==request.url||
        response.redirected||(response.status>=300&&response.status<400))fail();
      if((request.operation==='get'||request.operation==='head')&&response.ok&&!explicitNoStore(response))fail();
      return response;
    } catch {await discard(response);fail();}
  };
}
