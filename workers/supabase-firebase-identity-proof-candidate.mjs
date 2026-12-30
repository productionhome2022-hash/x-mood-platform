/* Source-only no-data authentication proof. No registration, DB, claims,
 * user profile, role, owner permission, runtime admission or deployment.
 * Keep Supabase gateway verify_jwt=true. Deploy only after separate approval.
 * Startup may inject the approved Firebase public Web API key via
 * Deno.env.get('XMOOD_FIREBASE_WEB_API_KEY'); never expose bearer tokens/logs.
 */
import {IDENTITY,verifyFirebaseCallerTokens} from './verified-callable-boundary.mjs';
import {createGoogleFirebaseKeyResolver} from './google-firebase-public-keys.mjs';
export const IDENTITY_PROOF_ENDPOINT='https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/firebase-identity-proof';
export const GATEWAY_CONFIGURATION=Object.freeze({verify_jwt:true});
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const proof=Object.freeze({status:'VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY',appAuthenticityVerified:true,accountTokenVerified:true,accountRevocationChecked:true,platformAdmission:false});
const fail=()=>{throw Error('IDENTITY_PROOF_UNAVAILABLE')};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const dec=new TextDecoder('utf-8',{fatal:true});
const denied=['apikey','x-supabase-auth','x-forwarded-authorization','proxy-authorization','x-original-url','x-rewrite-url','x-http-method-override','cookie'];
const cors={'Access-Control-Allow-Origin':IDENTITY.brandedOrigin,Vary:'Origin'};
function reply(status,body,allow=false,extra={}){
 return new Response(body===null?null:JSON.stringify(body),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(allow?cors:{}),...extra}});
}
const unavailable=()=>reply(404,{error:'NOT_AVAILABLE'});
const blocked=()=>reply(400,{error:'IDENTITY_PROOF_UNAVAILABLE'},true);
async function readJson(body,max){
 const reader=body?.getReader();if(!reader)fail();
 const parts=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;if(!(x.value instanceof Uint8Array))fail();
  total+=x.value.length;if(total>max)fail();parts.push(x.value)}}
 finally{await reader.cancel().catch(()=>undefined)}
 const bytes=new Uint8Array(total);let at=0;for(const x of parts){bytes.set(x,at);at+=x.length}
 const value=JSON.parse(dec.decode(bytes));if(!obj(value))fail();return value;
}
export function createPreparedFirebaseIdentityProof({webApiKey,verifyProofAdmission,verifyOwnerBinding,fetchImpl=globalThis.fetch,now=Date.now}={}){
 if(typeof webApiKey!=='string'||! /^AIza[A-Za-z0-9_-]{35}$/.test(webApiKey)||
  ![verifyProofAdmission,verifyOwnerBinding,fetchImpl,now].every(x=>typeof x==='function'))return Object.freeze({fetch:unavailable});
 const keys=createGoogleFirebaseKeyResolver({fetchImpl,now});
 return Object.freeze({async fetch(request){
  if(!(request instanceof Request)||request.url!==IDENTITY_PROOF_ENDPOINT||!['POST','OPTIONS'].includes(request.method)||
    request.headers.get('Origin')!==IDENTITY.brandedOrigin||denied.some(k=>request.headers.has(k)))return unavailable();
  try{
   // Private server startup authorization only; never inferred from caller data.
   if(await verifyProofAdmission(Object.freeze({endpoint:IDENTITY_PROOF_ENDPOINT,verifyJwt:true,scope:'NO_DATA_IDENTITY_PROOF_ONLY',projectId:IDENTITY.projectId}))!==true)fail();
   if(request.method==='OPTIONS'){
    const allowed=['authorization','content-type','x-firebase-appcheck'];
    const headers=request.headers.get('Access-Control-Request-Headers')?.toLowerCase().split(',').map(x=>x.trim())??[];
    if(request.headers.get('Access-Control-Request-Method')!=='POST'||headers.some(x=>!allowed.includes(x)))return unavailable();
    return reply(204,null,true,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':allowed.join(',')});
   }
   if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')??''))fail();
   const body=await readJson(request.body,128);if(Object.keys(body).length!==0)fail();
   const bearer=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(request.headers.get('authorization')??'');
   const appCheckToken=request.headers.get('x-firebase-appcheck');if(!bearer||!appCheckToken)fail();
   const idToken=bearer[1],started=now();if(!stamp(started))fail();
   const principal=await verifyFirebaseCallerTokens({idToken,appCheckToken,resolveTrustedPublicKey:keys,now});
   if(principal.actorType!=='member'||principal.emailVerified!==true||await verifyOwnerBinding(principal)!==true)fail();
   const freshness=()=>{const t=now();if(!stamp(t)||t<started||t>=principal.expiresAtMs-500)fail();return t};
   // Read only the caller's own account, solely to check token revocation.
   // No Admin OAuth, Firestore, Supabase database, role claims, writes or UID from request.
   const url=AUTH+'?'+new URLSearchParams({key:webApiKey,fields:'users(localId,validSince,disabled,emailVerified)'});
   const response=await fetchImpl(url,{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
    signal:AbortSignal.timeout(Math.min(3000,principal.expiresAtMs-freshness()-500)),
    headers:{Accept:'application/json','Content-Type':'application/json','X-Firebase-AppCheck':appCheckToken},
    body:JSON.stringify({idToken})});
   if(!response||response.url!==url||response.redirected!==false||response.status!==200||
      !/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??''))fail();
   const account=await readJson(response.body,16384);
   if(!Array.isArray(account.users)||account.users.length!==1)fail();
   const user=account.users[0];
   if(!obj(user)||user.localId!==principal.uid||user.emailVerified!==true||user.disabled===true||
      (user.disabled!==undefined&&typeof user.disabled!=='boolean')||typeof user.validSince!=='string'||
      !/^\d{1,12}$/.test(user.validSince)||!stamp(Number(user.validSince))||
      principal.authTimeSeconds<Number(user.validSince))fail();
   freshness();
   return reply(200,proof,true);
  }catch{return blocked()}
 }});
}
export default Object.freeze({fetch:unavailable});
