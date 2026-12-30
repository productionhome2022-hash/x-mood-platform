import {createHash,createPublicKey,verify} from 'node:crypto';

// Local candidate. Neither signer nor IAM, public endpoint, actual provider
// policy, account readback or network is supplied by this module.
const account='egrtunjiqjleliskeulp',project='wlhgbskmmrqlhcksomwm',bucket='x-mood-platform-media';
const issuer='https://'+project+'.supabase.co/auth/v1';
const keyPattern=/^xmood\/private\/v1\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const subject=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const fail=()=>{throw Error('SUPABASE_SCOPED_WORKLOAD_UNAVAILABLE');};
const opNames=Object.freeze({put:'storage.object.upload',get:'storage.object.get_authenticated',
  head:'storage.object.get_authenticated_info',delete:'storage.object.delete_many'});
const scopeFields=['provider','account','project','bucket','objectKey','operation','fingerprint','resourceVerificationRef'];
const own=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
const same=(a,b,fields)=>a&&b&&fields.every(k=>a[k]===b[k]);
const fields=[...scopeFields,'version','providerOperation','policyRef','authorizationRef','reservationRef'];
const pass=(s,now)=>s&&int(s.checkedAt)&&s.checkedAt<=now&&now-s.checkedAt<=30_000&&int(s.expiresAt)&&s.expiresAt>now&&s.expiresAt-s.checkedAt<=300_000;
function validScope(q){return q&&q.provider==='supabase'&&q.account===account&&q.project===project&&q.bucket===bucket&&
  typeof q.objectKey==='string'&&keyPattern.test(q.objectKey)&&Object.hasOwn(opNames,q.operation)&&hash(q.fingerprint)&&id(q.resourceVerificationRef);}
export function assertScopedWorkloadClaims(claims,request,proof,now){
 const s=claims?.xmood_storage;
 if(!int(now)||!validScope(request)||!own(s,fields)||!same(s,request,scopeFields)||s.version!==1||
   s.providerOperation!==opNames[request.operation]||!same(s,proof,['policyRef','authorizationRef','reservationRef'])||
   ![s.policyRef,s.authorizationRef,s.reservationRef].every(id)||typeof claims.jti!=='string'||!uuid.test(claims.jti)||
   claims.jti!==proof.tokenId||claims.iss!==issuer||claims.aud!=='authenticated'||claims.role!=='authenticated'||
   typeof claims.sub!=='string'||!subject.test(claims.sub)||claims.sub!==proof.principalId||claims.is_anonymous!==false||
   !int(claims.iat)||!int(claims.exp)||claims.iat>Math.floor(now/1000)||claims.exp<=Math.floor(now/1000)||
   claims.exp-claims.iat>30||!int(proof.expiresAt)||proof.expiresAt>claims.exp*1000||proof.expiresAt<=now||
   (claims.nbf!==undefined&&(!int(claims.nbf)||claims.nbf>Math.floor(now/1000))))fail();
 return s;
}
// Pure model of the required RLS predicate. NOT an installed policy. The
// operation is server supplied by storage.allow_only_operation, not header,
// caller input or a user-controlled request metadata value.
export function scopedStoragePolicyAllows(claims,{bucketId,name,providerOperation,sqlAction,now,expectedPrincipalId,expectedPolicyRef}){
 const s=claims?.xmood_storage;
 if(!int(now)||!own(s,fields)||!validScope(s)||s.version!==1||claims?.iss!==issuer||claims.aud!=='authenticated'||
   claims.role!=='authenticated'||claims.is_anonymous!==false||typeof claims.sub!=='string'||!subject.test(claims.sub)||claims.sub!==expectedPrincipalId||s.policyRef!==expectedPolicyRef||
   typeof claims.jti!=='string'||!uuid.test(claims.jti)||!int(claims.iat)||!int(claims.exp)||
   claims.iat>Math.floor(now/1000)||claims.exp<=Math.floor(now/1000)||claims.exp-claims.iat>30||
   (claims.nbf!==undefined&&(!int(claims.nbf)||claims.nbf>Math.floor(now/1000)))||
   ![s.policyRef,s.authorizationRef,s.reservationRef].every(id)||bucketId!==s.bucket||name!==s.objectKey||
   providerOperation!==s.providerOperation||providerOperation!==opNames[s.operation])return false;
 return s.operation==='put'?sqlAction==='INSERT':s.operation==='delete'?['SELECT','DELETE'].includes(sqlAction):sqlAction==='SELECT';
}
function parse(token){
 if(typeof token!=='string'||token.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))fail();
 const [h,p,s]=token.split('.');
 const decode=x=>{
  const raw=Buffer.from(x,'base64url');
  if(raw.toString('base64url')!==x)fail();
  const text=raw.toString('utf8'),value=JSON.parse(text);
  // Accept canonical compact JSON only: reject duplicate claims, whitespace
  // ambiguity, non-round-tripping Unicode/number encodings.
  if(JSON.stringify(value)!==text)fail();
  return value;
 };
 const header=decode(h),claims=decode(p);
 if(!own(header,['alg','kid','typ'])||!['ES256','RS256'].includes(header.alg)||header.typ!=='JWT'||!id(header.kid))fail();
 const signature=Buffer.from(s,'base64url');if(signature.toString('base64url')!==s)fail();
 return {header,claims,input:Buffer.from(h+'.'+p),signature};
}
function verifiedPublicKey(pin){
 if(!pin||!id(pin.kid)||!hash(pin.spkiSha256)||!['ES256','RS256'].includes(pin.alg)||
   typeof pin.publicKeyPem!=='string'||!pin.publicKeyPem.startsWith('-----BEGIN PUBLIC KEY-----\n')||
   !pin.publicKeyPem.trimEnd().endsWith('-----END PUBLIC KEY-----'))fail();
 const key=createPublicKey(pin.publicKeyPem);
 if(pin.alg==='ES256'&&(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'))fail();
 if(pin.alg==='RS256'&&(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails?.modulusLength<2048))fail();
 if(createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex')!==pin.spkiSha256)fail();
 return Object.freeze({kid:pin.kid,alg:pin.alg,spkiSha256:pin.spkiSha256,key});
}
const policyFlags=['actualAccountReadbackVerified','providerPolicyVerified','rlsEnforced','exactObjectPolicyVerified',
 'exactOperationPolicyVerified','headRouteIndependentlyVerified','privateBucketVerified','noPublicLinks','noSignedUrlGrant',
 'noListGrant','noUpdateGrant','noOtherGrants','noBypassRls','noMemberOrAnonymousAccess','serverOnly',
 'immutableClaimsVerified','issuerRestrictedToWorkload','issuerCannotMintOtherRoles','providerKeyTrustVerified',
 'financialReadbackVerified','freeOnly','noPaymentMethod','noDebt','noOverage','noUpgrade'];
const authFlags=['currentAuthorizationVerified','scopeVerified','quotaReserved','atomicOneShotIssuanceFence','durable','serverOnly','freeOnly'];
/** Build the actual resolver callback accepted by the existing REST adapter.
 * readPolicy is an independent current, account-specific control-plane proof.
 * claimAuthorization is a restricted canonical, atomic authority contract:
 * validates exact object/operation/fingerprint/revision, reserves quota and
 * durably consumes issuance authority before broker exchange. No automatic
 * retry/refund after uncertain effect. exchange may never accept role/issuer
 * override or return arbitrary signing credentials; it returns only JWT.
 * The pinned key is public verification material, not signing authority.
 */
export function createScopedSupabaseWorkloadResolver({readPolicy,claimAuthorization,exchange,pinnedKeys,now=Date.now}){
 if([readPolicy,claimAuthorization,exchange,now].some(x=>typeof x!=='function')||!Array.isArray(pinnedKeys)||pinnedKeys.length<1||pinnedKeys.length>4)fail();
 const pins=pinnedKeys.map(verifiedPublicKey);
 if(new Set(pins.map(p=>p.kid)).size!==pins.length)fail();
 return async function resolveCredential(input){
  try{
   if(!own(input,[...scopeFields,'signal'])||!validScope(input)||!(input.signal instanceof AbortSignal)||input.signal.aborted)fail();
   const q=Object.freeze(Object.fromEntries(scopeFields.map(k=>[k,input[k]]))),signal=input.signal,start=now();
   if(!int(start))fail();
   const policy=Object.freeze({...await readPolicy(Object.freeze({...q,signal}))}),pClock=now();
   if(signal.aborted||pClock<start||!pass(policy,pClock)||!same(policy,q,['provider','account','project','bucket','resourceVerificationRef'])||
     policy.issuer!==issuer||policy.plan!=='Free'||!policyFlags.every(k=>policy[k]===true)||
     !id(policy.policyRef)||!id(policy.evidenceRef)||!id(policy.billingReadbackRef)||!id(policy.credentialRef)||
     typeof policy.principalId!=='string'||!subject.test(policy.principalId)||typeof policy.apiKey!=='string'||
     !/^sb_publishable_[A-Za-z0-9_-]{20,128}$/.test(policy.apiKey)||
     policy.providerOperation!==opNames[q.operation])fail();
   const pin=pins.find(k=>k.kid===policy.kid&&k.alg===policy.alg&&k.spkiSha256===policy.spkiSha256);if(!pin)fail();
   const a=Object.freeze({...await claimAuthorization(Object.freeze({...q,policyRef:policy.policyRef,principalId:policy.principalId,signal}))}),aClock=now();
   if(signal.aborted||aClock<pClock||aClock>=policy.expiresAt||!pass(a,aClock)||!same(a,q,scopeFields)||
     !same(a,policy,['policyRef','principalId'])||!authFlags.every(k=>a[k]===true)||
     !id(a.authorizationRef)||!id(a.reservationRef)||!id(a.evidenceRef)||typeof a.tokenId!=='string'||!uuid.test(a.tokenId))fail();
   const expiry=Math.min(policy.expiresAt,a.expiresAt,aClock+30_000);
   if(expiry-aClock<1000)fail();
   const scope=Object.freeze({...q,version:1,providerOperation:opNames[q.operation],policyRef:a.policyRef,
     authorizationRef:a.authorizationRef,reservationRef:a.reservationRef});
   const token=await exchange(Object.freeze({scope,principalId:a.principalId,tokenId:a.tokenId,expiresAt:expiry,signal}));
   const clock=now();
   if(signal.aborted||clock<aClock||clock>=expiry)fail();
   const parsed=parse(token);
   if(parsed.header.kid!==pin.kid||parsed.header.alg!==pin.alg)fail();
   const keyOpt=pin.alg==='ES256'?{key:pin.key,dsaEncoding:'ieee-p1363'}:pin.key;
   if(!verify('sha256',parsed.input,keyOpt,parsed.signature)||parsed.claims.exp*1000>expiry||
     parsed.claims.iat<Math.floor(aClock/1000))fail();
   const proof=Object.freeze({...q,credentialKind:'restricted-server-workload-jwt',serverOnly:true,scopeVerified:true,
     signatureVerified:true,rlsEnforced:true,noBypassRls:true,noClientToken:true,noOtherGrants:true,providerPolicyVerified:true,
     policyRef:a.policyRef,authorizationRef:a.authorizationRef,reservationRef:a.reservationRef,tokenId:a.tokenId,
     credentialRef:policy.credentialRef,evidenceRef:a.evidenceRef,checkedAt:clock,expiresAt:parsed.claims.exp*1000,principalId:a.principalId});
   assertScopedWorkloadClaims(parsed.claims,q,proof,clock);
   return Object.freeze({apiKey:policy.apiKey,accessToken:token,proof});
  }catch{fail();}
 };
}
