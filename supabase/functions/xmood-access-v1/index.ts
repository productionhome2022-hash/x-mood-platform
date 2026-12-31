// Firebase authenticates identities; this function alone admits platform sessions.
// No Firebase service account key or client-visible Supabase service key is used.
const PROJECT = 'mawda-app-2026';
const ORIGIN = 'https://x-mood-platform.web.app';
const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const PURPOSES = new Set(['owner_pending','owner_state','factor_start','owner_session',
 'member_session','guest_session','session_check','member_factor_start','member_factor_confirm',
 'device_list','device_approve','device_revoke','logout','support_submit','support_mine','support_list','support_reply','owner_members','owner_member_status']);
const ERRORS = new Set(['RATE_LIMIT','CHALLENGE_INVALID','OWNER_NOT_AUTHORIZED','DEVICE_REJECTED',
 'FACTOR_EXISTS','FACTOR_REPLAY','FACTOR_REQUIRED','OWNER_PATH_REQUIRED','ACCOUNT_REJECTED',
 'NEW_DEVICE_REQUIRES_APPROVAL','DEVICE_IN_USE','GUEST_COOLDOWN','GUEST_EXPIRED','TRIAL_CAPACITY',
 'CONSENT_REQUIRED','SESSION_INVALID','OWNER_REQUIRED','CANNOT_REVOKE_CURRENT_DEVICE']);
const enc = new TextEncoder(), dec = new TextDecoder();
const fail = (code: string): never => { throw new Error(code); };
export const b64u = (b: Uint8Array) => btoa(Array.from(b, x=>String.fromCharCode(x)).join('')).split('+').join('-').split('/').join('_').replace(/=+$/,'');
export function unb64(s: string) {
 if (typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s)) return fail('BAD_ENCODING');
 const raw=atob(s.replace(/-/g,'+').replace(/_/g,'/'));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export async function hash(s: string) {
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
}
const random = (n=32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export async function deviceKey(j: any) {
 if (!j || j.kty!=='EC'||j.crv!=='P-256'||j.d!==undefined||typeof j.x!=='string'||typeof j.y!=='string'||
     !/^[A-Za-z0-9_-]{43}$/.test(j.x)||!/^[A-Za-z0-9_-]{43}$/.test(j.y)) return fail('DEVICE_KEY_INVALID');
 const x=unb64(j.x),y=unb64(j.y);
 if(x.length!==32||y.length!==32||b64u(x)!==j.x||b64u(y)!==j.y) return fail('DEVICE_KEY_INVALID');
 const publicKey={kty:'EC',crv:'P-256',x:j.x,y:j.y};
 const key=await crypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 const keyHash=await hash(JSON.stringify({crv:'P-256',kty:'EC',x:j.x,y:j.y}));
 return {key,keyHash,jwk:publicKey};
}
let keys: any[] = [], keysUntil = 0;
async function googleKeys(force=false) {
 if (!force && keys.length && Date.now()<keysUntil) return keys;
 const r=await fetch(JWKS,{signal:AbortSignal.timeout(10000)});
 if(!r.ok) return fail('IDENTITY_UNAVAILABLE');
 const data=await r.json(); if(!Array.isArray(data.keys)) return fail('IDENTITY_UNAVAILABLE');
 keys=data.keys; keysUntil=Date.now()+300000; return keys;
}
export async function verifyFirebase(token: string, getKeys=googleKeys, now=Math.floor(Date.now()/1000)) {
 if(typeof token!=='string'||token.length>8192) return fail('UNAUTHENTICATED');
 const parts=token.split('.');if(parts.length!==3) return fail('UNAUTHENTICATED');
 let h: any,p: any;
 try {h=JSON.parse(dec.decode(unb64(parts[0])));p=JSON.parse(dec.decode(unb64(parts[1])));} catch {return fail('UNAUTHENTICATED');}
 if(h.alg!=='RS256'||typeof h.kid!=='string'||p.aud!==PROJECT||
   p.iss!=='https://securetoken.google.com/'+PROJECT||typeof p.sub!=='string'||p.sub.length<1||p.sub.length>128||
   !Number.isSafeInteger(p.exp)||p.exp<=now||!Number.isSafeInteger(p.iat)||p.iat>now+30||
   !Number.isSafeInteger(p.auth_time)||p.auth_time>now+30||p.auth_time<0||
   !p.firebase||typeof p.firebase.sign_in_provider!=='string') return fail('UNAUTHENTICATED');
 let list=await getKeys(), jwk=list.find((k:any)=>k.kid===h.kid);
 if(!jwk){list=await getKeys(true);jwk=list.find((k:any)=>k.kid===h.kid);}
 if(!jwk||jwk.kty!=='RSA') return fail('UNAUTHENTICATED');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,unb64(parts[2]),enc.encode(parts[0]+'.'+parts[1]))) return fail('UNAUTHENTICATED');
 return p;
}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(b: Uint8Array) {
 let bits=0,v=0,out='';
 for(const x of b){v=(v<<8)|x;bits+=8;while(bits>=5){out+=alphabet[(v>>>(bits-5))&31];bits-=5;}}
 if(bits)out+=alphabet[(v<<(5-bits))&31];return out;
}
export function unbase32(s: string) {
 let bits=0,v=0,out:number[]=[];
 for(const c of s){const x=alphabet.indexOf(c);if(x<0)return fail('FACTOR_INVALID');v=(v<<5)|x;bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8;}}
 return Uint8Array.from(out);
}
export async function totp(secret: string, step: number) {
 const key=await crypto.subtle.importKey('raw',unbase32(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const b=new Uint8Array(8);new DataView(b.buffer).setBigUint64(0,BigInt(step));
 const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,b)), off=mac[mac.length-1]&15;
 const n=((mac[off]&127)<<24)|(mac[off+1]<<16)|(mac[off+2]<<8)|mac[off+3];
 return String(n%1000000).padStart(6,'0');
}
export async function verifyTotp(secret: string, code: string, now=Math.floor(Date.now()/1000)) {
 if(typeof code!=='string'||!/^\d{6}$/.test(code)) return fail('FACTOR_REQUIRED');
 const step=Math.floor(now/30);
 for(const t of [step,step-1,step+1]){
  const expected=await totp(secret,t);let diff=0;
  for(let i=0;i<6;i++)diff|=expected.charCodeAt(i)^code.charCodeAt(i);
  if(diff===0)return t;
 }
 return fail('FACTOR_REQUIRED');
}
async function cipherKey(secret: string) {
 const bytes=await crypto.subtle.digest('SHA-256',enc.encode('xmood-access-v1/totp/'+secret));
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
async function seal(secret: string, root: string) {
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await cipherKey(root),enc.encode(secret));
 return {iv:b64u(iv),ct:b64u(new Uint8Array(ct))};
}
async function unseal(c: any, root: string) {
 const b=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(c.iv)},await cipherKey(root),unb64(c.ct));
 return dec.decode(b);
}
function str(v:any,min:number,max:number) {
 if(typeof v!=='string'||v.trim().length<min||v.trim().length>max||
    Array.from(v).some((c:any)=>c==='<'||c==='>'||c.charCodeAt(0)<32)) return fail('PROFILE_INVALID');
 return v.trim();
}
function profile(v:any, guest=false) {
 if(!v||typeof v!=='object'||Array.isArray(v))return fail('PROFILE_INVALID');
 if(guest) {
  const username=str(v.username,3,24), country=str(v.country,2,60);
  if(!['male','female'].includes(v.gender))return fail('PROFILE_INVALID');
  return {username,country,gender:v.gender,privacyVersion:'2026-12-08.1'};
 }
 const username=str(v.username,3,20).toLowerCase(), age=v.age;
 if(!/^[a-z0-9_]+$/.test(username)||!Number.isSafeInteger(age)||age<16||age>120||
 !['male','female'].includes(v.gender)||!['single','married','divorced','widowed'].includes(v.maritalStatus)||
 !Array.isArray(v.interests)||v.interests.length<1||v.interests.length>20||
 !Array.isArray(v.goals)||v.goals.length<1||v.goals.length>4||
 v.goals.some((g:any)=>!['friendship','social_connection','romantic_dating','marriage'].includes(g))||
 (age<18&&v.goals.includes('marriage'))) return fail('PROFILE_INVALID');
 const interests=v.interests.map((x:any)=>str(x,1,40));
 if(new Set(interests.map((x:string)=>x.toLowerCase())).size!==interests.length||
 new Set(v.goals).size!==v.goals.length)return fail('PROFILE_INVALID');
 const bio=v.bio==null?'':str(v.bio,0,500);
 return {fullName:str(v.fullName,2,80),username,age,profession:str(v.profession,2,80),
 country:str(v.country,2,80),region:str(v.region,2,80),gender:v.gender,maritalStatus:v.maritalStatus,
 bio,interests,goals:v.goals,privacyVersion:'2026-12-08.1'};
}
function safeHash(x:any) {if(typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x))return fail('DEVICE_KEY_INVALID');return x;}
async function rpc(op:string,p:any,env:any,fn='xmood_access_v1_op') {
 const r=await fetch(env.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{
  'Content-Type':'application/json',apikey:env.key,Authorization:'Bearer '+env.key},
  body:JSON.stringify({op,p}),signal:AbortSignal.timeout(15000)});
 const data=await r.json();
 if(!r.ok){const c=typeof data?.message==='string'?data.message:'';return fail(ERRORS.has(c)?c:'AUTHORITY_UNAVAILABLE');}
 return data;
}
function freshOwner(p:any) {
 if(p.email_verified!==true||typeof p.email!=='string'||Math.floor(Date.now()/1000)-p.auth_time>900) return fail('RECENT_AUTH_REQUIRED');
}
export async function handle(req:Request,env:any) {
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,
  'Access-Control-Allow-Headers':'authorization, content-type, apikey','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 const reply=(x:any,status=200)=>new Response(JSON.stringify(x),{status,headers});
 if(req.headers.get('Origin')!==ORIGIN)return reply({error:'ORIGIN_DENIED'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'METHOD'},405);
 try {
  if(!env?.url||!env?.key)return fail('AUTHORITY_UNAVAILABLE');
  const length=Number(req.headers.get('Content-Length')||0);
  if(length>16384)return fail('REQUEST_TOO_LARGE');
  const raw=await req.text();if(enc.encode(raw).length>16384)return fail('REQUEST_TOO_LARGE');
  const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))return fail('BAD_REQUEST');
  const bearer=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.get('Authorization')||'');
  if(!bearer)return fail('UNAUTHENTICATED');
  const identity=await verifyFirebase(bearer[1]);
  const uid=identity.sub, email=typeof identity.email==='string'?identity.email.trim().toLowerCase():'';
  const anonymous=identity.firebase.sign_in_provider==='anonymous';
  if(!anonymous&&(!email||identity.email_verified!==true))return fail('EMAIL_VERIFICATION_REQUIRED');
  const action=body.action;
  if(action==='identify') {
   // A fixed dummy key is used only for this read-only identity classification.
   const result=await rpc('identify',{uid,keyHash:'0'.repeat(64),email},env);
   return reply(result);
  }
  if(action==='challenge') {
   if(!PURPOSES.has(body.purpose))return fail('BAD_REQUEST');
   if(body.purpose.startsWith('owner_')||body.purpose==='factor_start'||body.purpose.startsWith('device_'))freshOwner(identity);
   const d=await deviceKey(body.publicKey),id=crypto.randomUUID(),nonce=random();
   const payload=JSON.stringify([ORIGIN,uid,d.keyHash,body.purpose,id,nonce]);
   await rpc('issue',{uid,keyHash:d.keyHash,jwk:d.jwk,id,purpose:body.purpose,payload},env);
   return reply({id,keyHash:d.keyHash,payload});
  }
  if(!PURPOSES.has(action)||typeof body.challengeId!=='string'||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.challengeId))return fail('BAD_REQUEST');
  const d=await deviceKey(body.publicKey), base={uid,keyHash:d.keyHash,email};
  const c=await rpc('peek',{...base,id:body.challengeId},env);
  if(c.purpose!==action||typeof c.payload!=='string'||typeof body.signature!=='string')return fail('CHALLENGE_INVALID');
  const stored=await deviceKey(c.jwk);
  if(stored.keyHash!==d.keyHash||!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},stored.key,unb64(body.signature),enc.encode(c.payload)))
   return fail('CHALLENGE_INVALID');
  await rpc('consume',{...base,id:body.challengeId,purpose:action},env);
  if(action.startsWith('owner_')||action==='factor_start'||action.startsWith('device_'))freshOwner(identity);
  if(action==='owner_pending'||action==='owner_state') {
   if(anonymous)return fail('OWNER_NOT_AUTHORIZED');
   return reply(await rpc(action,action==='owner_pending'?{...base,jwk:d.jwk}:base,env));
  }
  if(action==='factor_start'||action==='member_factor_start') {
   if(anonymous)return fail('ACCOUNT_REJECTED');
   if(action==='member_factor_start') {
    const tokenHash=await hash(str(body.sessionToken,32,128));
    await rpc('session_check',{...base,tokenHash},env);
    const existing=await rpc('factor_get',base,env);
    if(existing.active)return fail('FACTOR_EXISTS');
    if(existing.cipher) return reply({secret:await unseal(existing.cipher,env.key)});
    const secret=base32(crypto.getRandomValues(new Uint8Array(20)));
    await rpc(action,{...base,tokenHash,cipher:await seal(secret,env.key)},env);
    return reply({secret});
   }
   const state=await rpc('owner_state',base,env);
   if(state.status!=='approved')return fail('DEVICE_REJECTED');
   const existing=await rpc('factor_get',base,env);
   if(existing.active)return fail('FACTOR_EXISTS');
   if(existing.cipher)return reply({secret:await unseal(existing.cipher,env.key)});
   const secret=base32(crypto.getRandomValues(new Uint8Array(20)));
   await rpc('factor_start',{...base,cipher:await seal(secret,env.key)},env);
   return reply({secret});
  }
  let step:number|undefined;
  if(action==='owner_session'||action==='device_approve'||(action==='member_session'&&body.code)) {
   await rpc('factor_attempt',base,env);
   const factor=await rpc(action==='owner_session'?'factor_get':'factor_login',base,env);
   if(!factor.cipher)return fail('FACTOR_REQUIRED');
   step=await verifyTotp(await unseal(factor.cipher,env.key),body.code);
  }
  if(action==='member_factor_confirm') {
   const tokenHash=await hash(str(body.sessionToken,32,128));
   await rpc('session_check',{...base,tokenHash},env);
   await rpc('factor_attempt',base,env);
   const factor=await rpc('factor_get',base,env);
   step=await verifyTotp(await unseal(factor.cipher,env.key),body.code);
  }
  if(action==='owner_members'||action==='owner_member_status') {
   freshOwner(identity);
   const tokenHash=await hash(str(body.sessionToken,32,128));
   const session=await rpc('session_check',{...base,tokenHash},env);
   if(session.kind!=='owner')return fail('OWNER_REQUIRED');
   const data:any={...base};
   if(action==='owner_member_status'){
    data.targetUid=str(body.targetUid,1,128);
    if(!['active','suspended'].includes(body.status))return fail('PROFILE_INVALID');
    data.status=body.status;
   }
   return reply(await rpc(action==='owner_members'?'members':'member_status',data,env,'xmood_owner_v1_op'));
  }
  if(action.startsWith('support_')) {
   const supportOp=action.slice('support_'.length);
   let data:any={...base};
   if(supportOp==='submit') {
    if(body.consent!==true||body.privacyVersion!=='2026-12-08.1'||
      body.privacyHash!=='cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df')return fail('CONSENT_REQUIRED');
    if(!['technical','complaint'].includes(body.category))return fail('PROFILE_INVALID');
    data.category=body.category;data.message=str(body.message,10,2000);
   }
   if(supportOp==='list'||supportOp==='reply') {
    freshOwner(identity);
    const tokenHash=await hash(str(body.sessionToken,32,128));
    const session=await rpc('session_check',{...base,tokenHash},env);
    if(session.kind!=='owner')return fail('OWNER_REQUIRED');
    if(supportOp==='reply'){
     if(typeof body.ticketId!=='string'||!/^[a-f0-9-]{36}$/i.test(body.ticketId))return fail('BAD_REQUEST');
     data.id=body.ticketId;data.message=str(body.message,2,2000);
    }
   }
   return reply(await rpc(supportOp,data,env,'xmood_support_v1_op'));
  }
  if(action==='member_session'||action==='guest_session'||action==='owner_session') {
   if(action==='guest_session'?!anonymous:anonymous)return fail('ACCOUNT_REJECTED');
   if(action==='owner_session') {
    const state=await rpc('owner_state',base,env);if(state.status!=='approved')return fail('DEVICE_REJECTED');
   }
   const token=random(),tokenHash=await hash(token);
   const consent=body.consent===true&&body.privacyVersion==='2026-12-08.1'&&
    body.privacyHash==='cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df';
   let data:any={...base,tokenHash,jwk:d.jwk,step,consent};
   if(consent)data.profile=profile(body.profile,action==='guest_session');
   const result=await rpc(action,data,env);
   return reply({...result,token});
  }
  const tokenHash=await hash(str(body.sessionToken,32,128));
  const p:any={...base,tokenHash,step};
  if(action==='device_approve'||action==='device_revoke')p.targetKeyHash=safeHash(body.targetKeyHash);
  if(action==='device_approve'&&body.replaceKeyHash)p.replaceKeyHash=safeHash(body.replaceKeyHash);
  return reply(await rpc(action,p,env));
 } catch(e) {
  const code=e instanceof Error?e.message:'';
  const safe=ERRORS.has(code)||['UNAUTHENTICATED','EMAIL_VERIFICATION_REQUIRED','RECENT_AUTH_REQUIRED',
   'DEVICE_KEY_INVALID','CHALLENGE_INVALID','PROFILE_INVALID','FACTOR_INVALID','BAD_REQUEST','REQUEST_TOO_LARGE'].includes(code)
   ?code:'AUTHORITY_UNAVAILABLE';
  return reply({error:safe},safe==='UNAUTHENTICATED'?401:safe==='AUTHORITY_UNAVAILABLE'?503:400);
 }
}
if(typeof Deno!=='undefined') {
 Deno.serve((req:Request)=>handle(req,{url:Deno.env.get('SUPABASE_URL'),key:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));
}
