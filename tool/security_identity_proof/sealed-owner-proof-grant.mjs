/* Offline signed release grant verifier. No signer, owner identity,
 * API key, account hash or public verification key is embedded here.
 * Signer must be privately controlled and verify actual provider readback.
 * Signed data is only a bounded proof authorization, not Firebase admission.
 */
import {APP_ID,PROJECT_ID,PROOF_PAGE} from './owner-email-link-flow.mjs';
const SCOPE='EXISTING_OWNER_EMAIL_LINK_NO_DATA_PROOF';
const fields=['scope','projectId','appId','callback','phase','flowId','verifiedAtMs','expiresAtMs','expectedExistingAccountVerified','ownerDecisionVerified','signupDisabledVerified','signupInterlockHeld','emailLinkProviderEnabledVerified','brandedCallbackVerified','platformAdmission','ownerDecisionSha256','providerReadbackSha256','existingAccountReadbackSha256','emailSalt','emailSha256','uidSalt','uidSha256'];
const fail=()=>{throw Error('PROOF_GRANT_UNAVAILABLE')};
const str=(x,n,m)=>typeof x==='string'&&x.length>=n&&x.length<=m;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const nonce=x=>str(x,22,128)&&/^[A-Za-z0-9_-]+$/.test(x);
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
function decode(x){
 if(typeof x!=='string'||! /^[A-Za-z0-9_-]+$/.test(x)||x.length%4===1)fail();
 const a=Uint8Array.from(atob(x.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 let s='';for(const b of a)s+=String.fromCharCode(b);
 if(btoa(s).replace(/=+$/,'').replaceAll('+','-').replaceAll('/','_')!==x)fail();return a;
}
async function hash(kind,salt,value){
 const d=await crypto.subtle.digest('SHA-256',enc.encode('X-MOOD-OWNER-PROOF-v1\0'+kind+'\0'+salt+'\0'+value));
 return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('');
}
function keyOk(jwk){
 return jwk&&jwk.kty==='EC'&&jwk.crv==='P-256'&&str(jwk.x,43,43)&&str(jwk.y,43,43)&&
 !Object.hasOwn(jwk,'d')&&(!jwk.alg||jwk.alg==='ES256')&&
 Object.keys(jwk).every(k=>['kty','crv','x','y','alg','ext','key_ops','use'].includes(k));
}
export function createSealedOwnerProofAdmission({verificationPublicJwk,now=Date.now}={}){
 if(!keyOk(verificationPublicJwk)||typeof now!=='function')return async()=>{fail()};
 // Only the pinned source public key, not any key included in the packet.
 const keyPromise=crypto.subtle.importKey('jwk',verificationPublicJwk,{name:'ECDSA',namedCurve:'P-256'},false,['verify']).catch(()=>null);
 return async function verify({phase,email,authorizationCode,flowId,userUid}={}){
 if(!['start','redeem','confirm'].includes(phase)||!str(authorizationCode,128,8192)||!str(email,3,254))fail();
 const [payload,signature,...extra]=authorizationCode.split('.');if(extra.length||!payload||!signature)fail();
 const sig=decode(signature),key=await keyPromise;if(!key||sig.length!==64||
 !await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,sig,enc.encode(payload)))fail();
 const p=JSON.parse(dec.decode(decode(payload)));
 // Require exact shape and canonical key order; duplicates or hidden fields
 // are rejected even if a signer creates a malformed packet.
 if(!p||Object.keys(p).join(',')!==fields.join(',')||JSON.stringify(p)!==dec.decode(decode(payload)))fail();
 const t=now();if(!stamp(t)||p.scope!==SCOPE||p.projectId!==PROJECT_ID||p.appId!==APP_ID||p.callback!==PROOF_PAGE||
 p.phase!==(phase==='confirm'?'redeem':phase)||!nonce(p.flowId)||(flowId!==undefined&&p.flowId!==flowId)||
 !stamp(p.verifiedAtMs)||p.verifiedAtMs>t||t-p.verifiedAtMs>120000||!stamp(p.expiresAtMs)||
 p.expiresAtMs<=t+1000||p.expiresAtMs-p.verifiedAtMs>300000||
 p.expectedExistingAccountVerified!==true||p.ownerDecisionVerified!==true||p.signupDisabledVerified!==true||
 p.signupInterlockHeld!==true||p.emailLinkProviderEnabledVerified!==true||p.brandedCallbackVerified!==true||
 p.platformAdmission!==false||!digest(p.ownerDecisionSha256)||!digest(p.providerReadbackSha256)||
 !digest(p.existingAccountReadbackSha256)||!nonce(p.emailSalt)||!nonce(p.uidSalt)||
 !digest(p.emailSha256)||!digest(p.uidSha256)||await hash('email',p.emailSalt,email.toLowerCase())!==p.emailSha256)fail();
 if(phase==='confirm'&&(!str(userUid,1,128)||await hash('uid',p.uidSalt,userUid)!==p.uidSha256))fail();
 return Object.freeze({...p,phase,...(phase==='confirm'?{exactExpectedUidVerified:true}:{})});
 };
}
export const SIGNED_OWNER_PROOF_GRANT_FIELDS=Object.freeze([...fields]);
