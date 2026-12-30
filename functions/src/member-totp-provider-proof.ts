import {createHash} from "node:crypto";
const project="mawda-app-2026",number="697303475139",appId="1:697303475139:web:8869603bda6f1a3c3ed376";
const endpoint="https://identitytoolkit.googleapis.com/v1/accounts:lookup";
const fields="users(localId,email,emailVerified,disabled,validSince,mfaInfo(mfaEnrollmentId,enrolledAt,totpInfo))";
type Doc=Record<string,unknown>;
const obj=(v:unknown):v is Doc=>!!v&&typeof v==="object"&&!Array.isArray(v);
const time=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=0;
const uidOk=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const factorOk=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,256}$/.test(v);
const jwtOk=(v:unknown):v is string=>typeof v==="string"&&v.length<=8192&&/^[\w-]+\.[\w-]+\.[\w-]+$/.test(v);
const fail=():never=>{throw Error("MEMBER_TOTP_PROVIDER_PROOF_UNAVAILABLE");};
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
const factorDigest=(uid:string,id:string)=>digest(JSON.stringify(["xmood-member-totp-factor-v1",uid,id]));
export type MemberTotpVerifiedAccount={
 uid:string;authTime:number;tokenIssuedAt:number;expiresAt:number;readAtMs:number;
 primaryProvider:"password"|"google.com";tokenDigest:string;
 factors:readonly {digest:string;type:"totp"|"other";enrolledAtMs:number}[];
 signedTotpFactorDigest:string|null;
};
type Credentials={idToken:string;appCheckToken:string};
async function boundedJSON(r:Response):Promise<Doc>{
 if(!/^application\/json(?:;|$)/i.test(r.headers.get("content-type")??"")||!r.body)return fail();
 const reader=r.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;if(!(x.value instanceof Uint8Array))return fail();total+=x.value.length;if(total>16384)return fail();chunks.push(x.value);}}
 finally{try{await reader.cancel();}catch{}}
 const v:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks,total)));return obj(v)?v:fail();
}
/** Source-only own-account readback. Do not connect before independently
 * accepting actual provider factor projection and Firebase verifier binding.
 * The caller's ID token alone identifies account; no Admin OAuth, users.get,
 * user list, Firestore, secrets, OTP or provider writes. */
export function createIsolatedMemberTotpOwnAccountReader(o?:{
 mode:string;webApiKey:string;now:()=>number;fetchImpl:typeof fetch;
 verifyIdToken:(token:string,checkRevoked:false)=>Promise<Doc>;
 verifyAppCheckToken:(token:string)=>Promise<{appId:string;token:Doc}>;
}){
 return async function read(credentials:Credentials):Promise<MemberTotpVerifiedAccount>{
  if(!o||o.mode!=="isolated_test"||!/^AIza[A-Za-z0-9_-]{35}$/.test(o.webApiKey)||
    ![o.now,o.fetchImpl,o.verifyIdToken,o.verifyAppCheckToken].every(x=>typeof x==="function")||
    !credentials||!jwtOk(credentials.idToken)||!jwtOk(credentials.appCheckToken))return fail();
  try{
   const {idToken,appCheckToken}=credentials,start=o.now();if(!time(start))return fail();
   const c=structuredClone(await o.verifyIdToken(idToken,false));
   const app=structuredClone(await o.verifyAppCheckToken(appCheckToken)),n=o.now(),sec=Math.floor(n/1000),f=c.firebase,a=app.token;
   if(!time(n)||n<start||!uidOk(c.uid)||c.uid!==c.sub||c.aud!==project||c.iss!=="https://securetoken.google.com/"+project||
      c.email_verified!==true||typeof c.email!=="string"||!c.email.trim()||c.platformOwner===true||c.platformOwnerUid!==undefined||
      !obj(f)||f.tenant!==undefined||(f.sign_in_provider!=="password"&&f.sign_in_provider!=="google.com")||
      !time(c.auth_time)||!time(c.iat)||!time(c.exp)||c.auth_time>c.iat||c.iat>sec||c.exp<=sec||c.exp-c.iat>3600||
      app.appId!==appId||!obj(a)||a.sub!==appId||a.iss!=="https://firebaseappcheck.googleapis.com/"+number||
      !Array.isArray(a.aud)||!a.aud.includes("projects/"+number)||!time(a.iat)||!time(a.exp)||a.iat>sec||a.exp<=sec||
      (f.sign_in_second_factor!==undefined&&f.sign_in_second_factor!=="totp")||
      (f.sign_in_second_factor==="totp"?!factorOk(f.second_factor_identifier):f.second_factor_identifier!==undefined))return fail();
   const expiry=Math.min(c.exp,a.exp),fresh=()=>{const t=o.now();if(!time(t)||t<n||t>=expiry*1000-500)return fail();return t;};
   const url=endpoint+"?"+new URLSearchParams({key:o.webApiKey,fields});
   const r=await o.fetchImpl(url,{method:"POST",redirect:"error",cache:"no-store",credentials:"omit",
     signal:AbortSignal.timeout(Math.min(3000,expiry*1000-fresh()-500)),
     headers:{Accept:"application/json","Content-Type":"application/json","X-Firebase-AppCheck":appCheckToken},body:JSON.stringify({idToken})});
   if(!r||r.url!==url||r.redirected||r.status!==200)return fail();
   const body=await boundedJSON(r),readAtMs=fresh();
   if(!Array.isArray(body.users)||body.users.length!==1)return fail();
   const user=body.users[0];
   if(!obj(user)||user.localId!==c.uid||user.emailVerified!==true||typeof user.email!=="string"||
     user.email.trim().toLowerCase()!==c.email.trim().toLowerCase()||user.disabled===true||
     (user.disabled!==undefined&&typeof user.disabled!=="boolean")||typeof user.validSince!=="string"||
     !/^\d{1,12}$/.test(user.validSince)||!time(Number(user.validSince))||
     c.auth_time<Number(user.validSince)||c.iat<Number(user.validSince))return fail();
   const raw=user.mfaInfo===undefined?[]:user.mfaInfo;
   if(!Array.isArray(raw)||raw.length>10)return fail();
   const factors=raw.map(x=>{
    if(!obj(x)||!factorOk(x.mfaEnrollmentId)||typeof x.enrolledAt!=="string"||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(x.enrolledAt)||
      (x.totpInfo!==undefined&&(!obj(x.totpInfo)||Object.keys(x.totpInfo).length!==0)))return fail();
    const enrolledAtMs=Date.parse(x.enrolledAt);
    if(!time(enrolledAtMs)||enrolledAtMs>readAtMs)return fail();
    return Object.freeze({digest:factorDigest(c.uid as string,x.mfaEnrollmentId),type:x.totpInfo===undefined?"other" as const:"totp" as const,enrolledAtMs});
   });
   if(new Set(factors.map(x=>x.digest)).size!==factors.length)return fail();
   const signedTotpFactorDigest=f.sign_in_second_factor==="totp"?factorDigest(c.uid,f.second_factor_identifier as string):null;
   if(signedTotpFactorDigest&&!factors.some(x=>x.type==="totp"&&x.digest===signedTotpFactorDigest))return fail();
   return Object.freeze({uid:c.uid,authTime:c.auth_time,tokenIssuedAt:c.iat,expiresAt:expiry,readAtMs,
     primaryProvider:f.sign_in_provider,tokenDigest:digest(idToken),factors:Object.freeze(factors),signedTotpFactorDigest});
  }catch{return fail();}
 };
}
