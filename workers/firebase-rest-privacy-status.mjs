/* Retired historical nonproduction fixture. No credential loading, provider transport, or writes.
 * Do not provision its illustrative IAM permissions or connect it to runtime.
 * User-scoped production candidate: supabase-user-privacy-runtime-candidate.mjs.
 */
import {IDENTITY} from './verified-callable-boundary.mjs';
import {PRIVACY_POLICY_VERSION,PRIVACY_POLICY_HASH,hasCurrentPrivacyAcknowledgement} from '../functions/src/privacy-acknowledgement.ts';
const AUTH='https://identitytoolkit.googleapis.com/v1/projects/'+IDENTITY.projectId+'/accounts:lookup';
const FIRESTORE='projects/'+IDENTITY.projectId+'/databases/(default)/documents/privacyAcknowledgements/';
const fail=()=>{throw Error('FIREBASE_REST_PRIVACY_STATUS_UNAVAILABLE')};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const policy=acknowledged=>({acknowledged,policyVersion:PRIVACY_POLICY_VERSION,policyHash:PRIVACY_POLICY_HASH});
const permitted=Object.freeze({account:'firebaseauth.users.get',privacy:'datastore.entities.get'});
function validUid(uid){if(typeof uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(uid))fail()}
export function createIsolatedFirebaseRestPrivacyStatus({mode,resolveVerifiedCredential,fetchImpl,now=Date.now}={}){
 if(mode!=='isolated_test'||![resolveVerifiedCredential,fetchImpl,now].every(x=>typeof x==='function'))fail();
 async function send(operation,url,method,uid,body,missing=false){
  validUid(uid);const at=now();if(!stamp(at))fail();
  const request=Object.freeze({projectId:IDENTITY.projectId,projectNumber:IDENTITY.projectNumber,operation,requiredPermission:permitted[operation],uid,url,method});
  const c=await resolveVerifiedCredential(request);
  if(!obj(c)||Object.entries(request).some(([k,v])=>c[k]!==v)||
    c.verified!==true||c.leastPrivilegeVerified!==true||c.serverOnly!==true||
    typeof c.evidenceRef!=='string'||! /^[A-Za-z0-9_.-]{1,128}$/.test(c.evidenceRef)||
    typeof c.accessToken!=='string'||c.accessToken.length<16||c.accessToken.length>4096||! /^[A-Za-z0-9._~+\/-]+={0,2}$/.test(c.accessToken)||
    !stamp(c.issuedAtMs)||c.issuedAtMs>at||!stamp(c.expiresAtMs)||c.expiresAtMs<=at+1000||
    c.expiresAtMs-c.issuedAtMs>3600000)fail();
  const current=now();if(!stamp(current)||current<at||current>=c.expiresAtMs-1000)fail();
  const res=await fetchImpl(url,{method,redirect:'error',cache:'no-store',credentials:'omit',
   headers:{Authorization:'Bearer '+c.accessToken,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(Math.min(3000,c.expiresAtMs-current-500))});
  if(!res||res.redirected!==false||res.url!==url||!/^application\/json(?:;|$)/i.test(res.headers.get('content-type')??'')||
    ![200,...(missing?[404]:[])].includes(res.status))fail();
  const reader=res.body?.getReader();if(!reader)fail();
  const chunks=[];let n=0;try{while(true){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>16384)fail();chunks.push(x.value)}}
  finally{await reader.cancel().catch(()=>undefined)}
  const bytes=new Uint8Array(n);let i=0;for(const x of chunks){bytes.set(x,i);i+=x.byteLength}
  const end=now();if(!stamp(end)||end<current||end>=c.expiresAtMs)fail();
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!obj(data))fail();
  if(res.status===404){if(data.error?.status!=='NOT_FOUND')fail();return null}
  return data;
 }
 return Object.freeze({
  async readVerifiedAccount(uid){
   const data=await send('account',AUTH+'?fields=users(localId,validSince,disabled,emailVerified)','POST',uid,{localId:[uid]});
   if(!Array.isArray(data?.users)||data.users.length!==1)fail();
   const a=data.users[0];
   if(!obj(a)||a.localId!==uid||typeof a.disabled!=='boolean'||typeof a.validSince!=='string'||! /^\d{1,12}$/.test(a.validSince)||
     !stamp(Number(a.validSince))||(a.emailVerified!==undefined&&typeof a.emailVerified!=='boolean'))fail();
   return {projectId:IDENTITY.projectId,uid,disabled:a.disabled,emailVerified:a.emailVerified===true,tokensValidAfterSeconds:Number(a.validSince)};
  },
  async readCanonicalPrivacyStatus({uid,actorType}={}){
   validUid(uid);if(!['member','guest'].includes(actorType))fail();
   const name=FIRESTORE+uid+'_'+PRIVACY_POLICY_VERSION;
   const keys=['uid','actorType','policyVersion','policyHash'],mask=new URLSearchParams();
   for(const k of keys)mask.append('mask.fieldPaths',k);
   const record=await send('privacy','https://firestore.googleapis.com/v1/'+name+'?'+mask,'GET',uid,undefined,true);
   if(record===null)return policy(false);
   if(record.name!==name||!obj(record.fields))fail();
   const values={};for(const k of keys){const v=record.fields[k]?.stringValue;if(typeof v!=='string')fail();values[k]=v}
   return policy(hasCurrentPrivacyAcknowledgement(values,uid,actorType));
  },
 });
}
