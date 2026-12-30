/* Public Google rotating-key resolver; source-only until verified runtime release. */
const X509='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const JWKS='https://firebaseappcheck.googleapis.com/v1/jwks';
const fail=()=>{throw Error('GOOGLE_FIREBASE_KEYS_UNAVAILABLE')};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const kidOk=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(x);
const dec=new TextDecoder('utf-8',{fatal:true});
function ms(now){const t=now();if(!stamp(t))fail();return t}
function b64url(bytes){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=+$/,'').replaceAll('+','-').replaceAll('/','_')}
function decodeB64url(s){
 if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)fail();
 const a=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 if(b64url(a)!==s)fail();return a;
}
async function requestJson(fetchImpl,url,options,{maxBytes=16384,statuses=[200],timeout=3000}={}){
 let response;
 try {
  response=await fetchImpl(url,{...options,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(timeout)});
  if(!response||response.url!==url||response.redirected!==false||!statuses.includes(response.status)||
   !/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??''))fail();
  const length=response.headers.get('content-length');if(length!==null&&(! /^\d+$/.test(length)||Number(length)>maxBytes))fail();
  const reader=response.body?.getReader();if(!reader)fail();
  const chunks=[];let total=0;
  try {while(true){const x=await reader.read();if(x.done)break;if(!(x.value instanceof Uint8Array))fail();total+=x.value.byteLength;if(total>maxBytes)fail();chunks.push(x.value)}}
  finally {await reader.cancel().catch(()=>undefined)}
  const out=new Uint8Array(total);let at=0;for(const x of chunks){out.set(x,at);at+=x.length}
  const data=JSON.parse(dec.decode(out));if(!obj(data))fail();
  return {data,status:response.status,headers:response.headers};
 }catch{fail()}
}
function readDer(bytes,at,limit){
 if(at<0||at+2>limit||limit>bytes.length)fail();const start=at,tag=bytes[at++],len1=bytes[at++];
 if((tag&31)===31)fail();let length=len1;
 if(len1&128){const n=len1&127;if(n===0||n>4||at+n>limit||bytes[at]===0)fail();length=0;for(let i=0;i<n;i++)length=length*256+bytes[at++];if(length<128)fail()}
 const end=at+length;if(end>limit||end<at)fail();return{tag,start,value:at,end};
}
function derChildren(bytes,parent){
 let at=parent.value;const list=[];while(at<parent.end){if(list.length>=32)fail();const cell=readDer(bytes,at,parent.end);list.push(cell);at=cell.end}if(at!==parent.end)fail();return list;
}
function certificateTime(bytes,cell){
 const s=dec.decode(bytes.subarray(cell.value,cell.end));let full;
 if(cell.tag===23&&/^\d{12}Z$/.test(s)){const yy=Number(s.slice(0,2));full=(yy>=50?'19':'20')+s}
 else if(cell.tag===24&&/^\d{14}Z$/.test(s))full=s;else fail();
 const iso=full.slice(0,4)+'-'+full.slice(4,6)+'-'+full.slice(6,8)+'T'+full.slice(8,10)+':'+full.slice(10,12)+':'+full.slice(12,14)+'Z';
 const t=Date.parse(iso);if(!stamp(t)||new Date(t).toISOString()!==iso.replace('Z','.000Z'))fail();return t;
}
function certificateSpki(pem,now){
 if(typeof pem!=='string'||pem.length>16000)fail();
 const match=/^-----BEGIN CERTIFICATE-----\r?\n([A-Za-z0-9+/=\r\n]+)\r?\n-----END CERTIFICATE-----\r?\n?$/.exec(pem);if(!match)fail();
 const body=match[1].replace(/[\r\n]/g,'');const raw=atob(body);if(btoa(raw)!==body)fail();
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const root=readDer(bytes,0,bytes.length);if(root.tag!==48||root.end!==bytes.length)fail();
 const cert=derChildren(bytes,root);if(cert.length!==3||cert[0].tag!==48||cert[1].tag!==48||cert[2].tag!==3)fail();
 const tbs=derChildren(bytes,cert[0]);const shift=tbs[0]?.tag===160?1:0;
 if(tbs.length<6+shift||tbs[shift].tag!==2||tbs.slice(shift+1,shift+6).some(c=>c.tag!==48))fail();
 const dates=derChildren(bytes,tbs[shift+3]);if(dates.length!==2)fail();
 const start=certificateTime(bytes,dates[0]),end=certificateTime(bytes,dates[1]);if(start>now||end<=now||start>=end)fail();
 const spki=tbs[shift+5];return {spki:bytes.slice(spki.start,spki.end),expiresAt:end};
}
function publicKeyShape(key){return key&&key.type==='public'&&key.algorithm?.name==='RSASSA-PKCS1-v1_5'&&key.algorithm?.hash?.name==='SHA-256'&&key.algorithm?.modulusLength>=2048&&key.algorithm?.modulusLength<=4096&&key.usages.length===1&&key.usages[0]==='verify'}
function cacheTtl(headers){
 const directives=(headers.get('cache-control')??'').toLowerCase().split(',').map(x=>x.trim());
 if(directives.some(x=>x==='no-store'||x==='no-cache'))fail();
 const found=directives.filter(x=>x.startsWith('max-age='));if(found.length!==1||! /^max-age=\d{1,8}$/.test(found[0]))fail();
 const age=headers.get('age')??'0';if(! /^\d{1,8}$/.test(age))fail();const seconds=Number(found[0].slice(8))-Number(age);
 if(seconds<=0)fail();return Math.min(seconds,21600)*1000;
}
/** Fixed HTTPS public-key resolver. Never uses keys or URLs supplied by a JWT. */
export function createGoogleFirebaseKeyResolver({fetchImpl=globalThis.fetch,now=Date.now}={}){
 if(typeof fetchImpl!=='function'||typeof now!=='function')fail();
 const states=new Map();
 async function refresh(kind,state){
  const at=ms(now),url=kind==='auth'?X509:JWKS;
  const {data,headers}=await requestJson(fetchImpl,url,{method:'GET',headers:{Accept:'application/json'}},{maxBytes:131072});
  const ttl=cacheTtl(headers),keys=new Map();
  if(kind==='auth'){
   const entries=Object.entries(data);if(entries.length<1||entries.length>32)fail();
   for(const [kid,pem] of entries){if(!kidOk(kid))fail();const {spki,expiresAt}=certificateSpki(pem,at);
    const key=await crypto.subtle.importKey('spki',spki,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);if(!publicKeyShape(key))fail();
    keys.set(kid,{key,observedAt:at,expiresAt:Math.min(at+ttl,expiresAt)});
   }
  }else{
   if(!Array.isArray(data.keys)||data.keys.length<1||data.keys.length>32)fail();
   for(const j of data.keys){
    if(!obj(j)||!kidOk(j.kid)||keys.has(j.kid)||j.kty!=='RSA'||(j.alg!==undefined&&j.alg!=='RS256')||(j.use!==undefined&&j.use!=='sig')||
     (j.key_ops!==undefined&&(!Array.isArray(j.key_ops)||j.key_ops.join(',')!=='verify'))||
     ['d','p','q','dp','dq','qi','oth','jku','x5u'].some(k=>Object.hasOwn(j,k)))fail();
    const n=decodeB64url(j.n),e=decodeB64url(j.e);if(n.length<256||n.length>512||n[0]===0||e.length!==3||e[0]!==1||e[1]!==0||e[2]!==1)fail();
    const key=await crypto.subtle.importKey('jwk',{kty:'RSA',n:j.n,e:j.e,alg:'RS256',ext:true,key_ops:['verify']},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);if(!publicKeyShape(key))fail();
    keys.set(j.kid,{key,observedAt:at,expiresAt:at+ttl});
   }
  }
  if(ms(now)<at||ms(now)>=at+ttl)fail();state.keys=keys;
 }
 return async ({kind,kid,source}={})=>{
  try{
   if(!['auth','appcheck'].includes(kind)||source!==(kind==='auth'?X509:JWKS)||!kidOk(kid))fail();
   let state=states.get(kind);if(!state){state={keys:new Map(),lastAttempt:-Infinity,inflight:null};states.set(kind,state)}
   const at=ms(now),cached=state.keys.get(kid);if(cached&&cached.observedAt<=at&&cached.expiresAt>at)return cached.key;
   // Unknown kid or network failure can refresh at most once per minute,
   // except that already-running refreshes are shared. Never use stale keys.
   if(!state.inflight){if(at-state.lastAttempt<60000)fail();state.lastAttempt=at;
    state.inflight=refresh(kind,state).finally(()=>{state.inflight=null});}
   await state.inflight;
   const hit=state.keys.get(kid);const time=ms(now);if(!hit||hit.observedAt>time||hit.expiresAt<=time)fail();return hit.key;
  }catch{fail()}
 };
}
