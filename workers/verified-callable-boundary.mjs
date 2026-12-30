/* Source-only, isolated Firebase callable boundary. Not a deployed runtime. */
export const IDENTITY=Object.freeze({
 projectId:'mawda-app-2026',projectNumber:'697303475139',
 webAppId:'1:697303475139:web:8869603bda6f1a3c3ed376',
 brandedOrigin:'https://x-mood-platform.web.app',
});
const authKeys='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const appKeys='https://firebaseappcheck.googleapis.com/v1/jwks';
const fail=()=>{throw Error('VERIFIED_CALLABLE_UNAVAILABLE')};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const uid=/^[A-Za-z0-9_-]{1,128}$/;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
function decode(x){
 if(typeof x!=='string'||! /^[A-Za-z0-9_-]+$/.test(x)||x.length%4===1)fail();
 const s=atob(x.replaceAll('-','+').replaceAll('_','/'));
 if(btoa(s).replace(/=+$/,'').replaceAll('+','-').replaceAll('/','_')!==x)fail();
 return Uint8Array.from(s,c=>c.charCodeAt(0));
}
function jsonPart(x){const value=JSON.parse(dec.decode(decode(x)));if(!obj(value))fail();return value}
async function jwt(token,kind,resolver,now){
 if(typeof token!=='string'||token.length>8192)fail();
 const p=token.split('.');if(p.length!==3)fail();
 const h=jsonPart(p[0]),c=jsonPart(p[1]);
 if(h.alg!=='RS256'||typeof h.kid!=='string'||! /^[A-Za-z0-9_.-]{1,128}$/.test(h.kid)||
  (h.typ!==undefined&&h.typ!=='JWT')||Object.keys(h).some(k=>!['alg','kid','typ'].includes(k)))fail();
 const key=await resolver(Object.freeze({source:kind==='auth'?authKeys:appKeys,kid:h.kid,kind}));
 if(!key||key.type!=='public'||key.algorithm?.name!=='RSASSA-PKCS1-v1_5'||
  key.algorithm?.hash?.name!=='SHA-256'||key.algorithm?.modulusLength<2048||!key.usages.includes('verify')||
  !await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(p[2]),enc.encode(p.slice(0,2).join('.'))))fail();
 if(!stamp(c.exp)||!stamp(c.iat)||c.exp<=now||c.iat>now||c.iat>=c.exp||
 (c.nbf!==undefined&&(!stamp(c.nbf)||c.nbf>now)))fail();
 if(kind==='auth'){
  if(c.iss!=='https://securetoken.google.com/'+IDENTITY.projectId||c.aud!==IDENTITY.projectId||
    typeof c.sub!=='string'||!uid.test(c.sub)||(c.user_id!==undefined&&c.user_id!==c.sub)||
    !stamp(c.auth_time)||c.auth_time>c.iat||c.exp-c.iat>3600||!obj(c.firebase)||c.firebase.tenant!==undefined||
    !['anonymous','google.com','password'].includes(c.firebase.sign_in_provider)||
    (c.firebase.sign_in_provider!=='anonymous'&&c.email_verified!==true))fail();
 }else if(h.typ!=='JWT'||c.iss!=='https://firebaseappcheck.googleapis.com/'+IDENTITY.projectNumber||
  !Array.isArray(c.aud)||!c.aud.includes('projects/'+IDENTITY.projectNumber)||c.sub!==IDENTITY.webAppId||
  (c.app_id!==undefined&&c.app_id!==IDENTITY.webAppId))fail();
 return c;
}
/** App authenticity only. Never claims Firebase account or membership identity. */
export async function verifyFirebaseAppCheckToken({appCheckToken,resolveTrustedPublicKey,now=Date.now}={}){
 try{
  if(typeof resolveTrustedPublicKey!=='function'||typeof now!=='function')fail();
  const t=now();if(!stamp(t))fail();
  const claims=await jwt(appCheckToken,'appcheck',resolveTrustedPublicKey,Math.floor(t/1000));
  const end=now(),expiresAtMs=claims.exp*1000;
  if(!stamp(end)||end<t||!Number.isSafeInteger(expiresAtMs)||end>=expiresAtMs)fail();
  return Object.freeze({appAuthenticityVerified:true,appId:IDENTITY.webAppId,expiresAtMs});
 }catch{fail()}
}
/** Shared credential verification; not membership or service authorization. */
export async function verifyFirebaseCallerTokens({idToken,appCheckToken,resolveTrustedPublicKey,now=Date.now}={}){
 try{
  if(typeof resolveTrustedPublicKey!=='function'||typeof now!=='function')fail();
  const t=now();if(!stamp(t))fail();
  const [claims,app]=await Promise.all([
   jwt(idToken,'auth',resolveTrustedPublicKey,Math.floor(t/1000)),
   jwt(appCheckToken,'appcheck',resolveTrustedPublicKey,Math.floor(t/1000)),
  ]);
  const end=now(),expiresAtMs=Math.min(claims.exp,app.exp)*1000;
  if(!stamp(end)||end<t||!Number.isSafeInteger(expiresAtMs)||end>=expiresAtMs)fail();
  return Object.freeze({uid:claims.sub,actorType:claims.firebase.sign_in_provider==='anonymous'?'guest':'member',
   authTimeSeconds:claims.auth_time,expiresAtMs,emailVerified:claims.email_verified===true});
 }catch{fail()}
}
function reply(body,status,cors=false){
 return new Response(JSON.stringify(body),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 ...(cors?{'Access-Control-Allow-Origin':IDENTITY.brandedOrigin,Vary:'Origin'}:{}),
 }});
}
const unavailable=()=>reply({error:{status:'NOT_FOUND',message:'Not available'}},404);
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)fail();
 const chunks=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;total+=x.value.byteLength;if(total>2048)fail();chunks.push(x.value)}}
 finally{await reader.cancel().catch(()=>undefined)}
 const bytes=new Uint8Array(total);let at=0;for(const x of chunks){bytes.set(x,at);at+=x.byteLength}
 const data=JSON.parse(dec.decode(bytes));if(!obj(data)||Object.keys(data).join(',')!=='data'||
 !(data.data===null||(obj(data.data)&&Object.keys(data.data).length===0)))fail();
}
export function createIsolatedVerifiedCallable({mode,endpointOrigin,resolveTrustedPublicKey,readVerifiedAccount,readCanonicalPrivacyStatus,now=Date.now}={}){
 const enabled=mode==='isolated_test'&&typeof endpointOrigin==='string'&&
 [resolveTrustedPublicKey,readVerifiedAccount,readCanonicalPrivacyStatus,now].every(x=>typeof x==='function');
 return Object.freeze({async fetch(request){
  if(!enabled)return unavailable();
  const url=new URL(request.url);
  if(url.origin!==endpointOrigin||url.protocol!=='https:'||url.pathname!=='/getPrivacyAcknowledgementStatus'||
   url.search||url.hash||request.headers.get('Origin')!==IDENTITY.brandedOrigin)return unavailable();
  if(request.method==='OPTIONS'){
   const allow=['authorization','content-type','x-firebase-appcheck','firebase-instance-id-token'];
   const req=request.headers.get('Access-Control-Request-Headers')?.toLowerCase().split(',').map(x=>x.trim())??[];
   if(request.headers.get('Access-Control-Request-Method')!=='POST'||req.some(x=>!allow.includes(x)))return unavailable();
   return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':IDENTITY.brandedOrigin,
    'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':allow.join(','),'Cache-Control':'no-store',Vary:'Origin'}});
  }
  try{
   if(request.method!=='POST'||request.headers.has('cookie')||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')??''))fail();
   await readBody(request);
   const bearer=/^Bearer ([^\s]+)$/.exec(request.headers.get('authorization')??''),app=request.headers.get('x-firebase-appcheck');
   if(!bearer||!app)fail();
   const time=now();if(!stamp(time))fail();
   const [claims]=await Promise.all([jwt(bearer[1],'auth',resolveTrustedPublicKey,Math.floor(time/1000)),jwt(app,'appcheck',resolveTrustedPublicKey,Math.floor(time/1000))]);
   const account=await readVerifiedAccount(claims.sub);
   if(!account||account.projectId!==IDENTITY.projectId||account.uid!==claims.sub||account.disabled!==false||
    !stamp(account.tokensValidAfterSeconds)||claims.auth_time<account.tokensValidAfterSeconds||
    (claims.firebase.sign_in_provider!=='anonymous'&&account.emailVerified!==true))fail();
   const actorType=claims.firebase.sign_in_provider==='anonymous'?'guest':'member';
   const result=await readCanonicalPrivacyStatus(Object.freeze({uid:claims.sub,actorType}));
   if(!obj(result)||typeof result.acknowledged!=='boolean'||typeof result.policyVersion!=='string'||!result.policyVersion||
    typeof result.policyHash!=='string'||! /^[a-f0-9]{64}$/.test(result.policyHash))fail();
   return reply({result:{acknowledged:result.acknowledged,policyVersion:result.policyVersion,policyHash:result.policyHash}},200,true);
  }catch{return reply({error:{status:'FAILED_PRECONDITION',message:'Verified service unavailable'}},400,true)}
 }});
}
export default Object.freeze({fetch:unavailable});
