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
const disabled=()=>Object.freeze({fetch:unavailable});
function admission(raw,now){try{if(typeof raw!=='string'||raw.length>4096)throw Error();const v=JSON.parse(raw);if(!v||Array.isArray(v)||Object.keys(v).sort().join(',')!=='approvalEvidenceSha256,enabled,endpoint,expiresAtMs,gatewayVerifyJwt,notBeforeMs,ownerUidSalt,ownerUidSha256,projectId,scope,sourceSha,webApiKeySha256,webAppId'||v.scope!==scope||v.enabled!==true||v.gatewayVerifyJwt!==true||v.projectId!==IDENTITY.projectId||v.webAppId!==IDENTITY.webAppId||v.endpoint!==IDENTITY_PROOF_ENDPOINT||!sha(v.sourceSha)||!hex(v.approvalEvidenceSha256)||!hex(v.webApiKeySha256)||!salt(v.ownerUidSalt)||!hex(v.ownerUidSha256)||!stamp(v.notBeforeMs)||!stamp(v.expiresAtMs)||v.expiresAtMs<=v.notBeforeMs||v.expiresAtMs-v.notBeforeMs>maxDuration||!stamp(now)||now<v.notBeforeMs||now>=v.expiresAtMs)return null;return Object.freeze(v);}catch{return null;}}
/** Startup injection only; values cannot come from an HTTP request. The
 * independently checked provider Verify JWT setting is mandatory outside code;
 * this handler independently checks the exact Firebase tokens and owner binding.
 * A valid proof is deliberately incapable of making an authorization claim. */
export function createOwnerIdentityProofRuntime({configJson,webApiKey,expectedSourceSha,now=Date.now,fetchImpl=globalThis.fetch}={}){
 if(typeof now!=='function'||typeof fetchImpl!=='function'||typeof webApiKey!=='string'||! /^AIza[A-Za-z0-9_-]{35}$/.test(webApiKey))return disabled();
 const config=admission(configJson,now());if(!config||!sha(expectedSourceSha)||config.sourceSha!==expectedSourceSha)return disabled();
 const live=()=>{const t=now();return stamp(t)&&t>=config.notBeforeMs&&t<config.expiresAtMs;};
 const keyHash=digest(webApiKey);
 const handler=createPreparedFirebaseIdentityProof({webApiKey,now,fetchImpl,verifyProofAdmission:async i=>live()&&i.endpoint===config.endpoint&&i.verifyJwt===true&&i.projectId===config.projectId&&i.scope==='NO_DATA_IDENTITY_PROOF_ONLY'&&await keyHash===config.webApiKeySha256,verifyOwnerBinding:async p=>live()&&await identityProofUidDigest(config.ownerUidSalt,p.uid)===config.ownerUidSha256});
 return Object.freeze({async fetch(request){return live()?handler.fetch(request):unavailable();}});
}
export const OWNER_IDENTITY_PROOF_SCOPE=scope;
export default disabled();
