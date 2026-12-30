import {planMemberTotpCeremony,validateMemberTotpCeremonyEvidence} from "./member-totp-ceremony-plan";
import type {MemberTotpVerifiedAccount} from "./member-totp-provider-proof";
type Evidence=Parameters<typeof planMemberTotpCeremony>[0];
type Credentials={idToken:string;appCheckToken:string};
const project="mawda-app-2026",appId="1:697303475139:web:8869603bda6f1a3c3ed376";
const hash=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const stamp=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>0;
const fail=():never=>{throw Error("MEMBER_TOTP_ENROLLMENT_UNAVAILABLE");};
const equal=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
type Stage="prepare"|"reconcile"|"verify";
type RecordState={
 uid:string;challengeDigest:string;sessionDigest:string;deviceDigest:string;providerReceiptDigest:string;
 expiresAt:number;preparedAtMs:number;baselineAuthTime:number;baselineTokenDigest:string;
 baselineFactors:string[];state:"sdk-permit-consumed"|"enrolled-awaiting-mfa"|"factor-proof-recorded";
 factorDigest?:string;enrolledAtMs?:number;proofAtMs?:number;proofTokenDigest?:string;
};
type Authority={evidence:Evidence;canonicalOwnerExclusionVerified:true;deviceChallengeVerified:true;
 sessionContinuityVerified:true;accountFactorProjectionVerified:true;actualProviderReadbackVerified:true;
 freeQuotaReserved:true;protectedRouteInterlockVerified:true};
type Tx={
 getCeremony(digest:string):Promise<RecordState|null>;
 consumePrepareNonce(uid:string,digest:string):void;
 createCeremony(digest:string,state:RecordState):void;
 setCeremony(digest:string,state:RecordState):void;
};
type Store={runTransaction<T>(work:(tx:Tx)=>Promise<T>):Promise<T>};
type Result={status:string;releaseAuthorized:false;membershipCreated:false;deviceTrusted:false;ownerAuthorized:false;challengeDigest?:string;expiresAt?:number};
const result=(status:string):Result=>({status,releaseAuthorized:false,membershipCreated:false,deviceTrusted:false,ownerAuthorized:false});
function evidenceForStage(a:Authority|null,account:MemberTotpVerifiedAccount,d:string,n:number,stage:Stage):Evidence{
 if(!a||![a.canonicalOwnerExclusionVerified,a.deviceChallengeVerified,a.sessionContinuityVerified,a.accountFactorProjectionVerified,
   a.actualProviderReadbackVerified,a.freeQuotaReserved,a.protectedRouteInterlockVerified].every(v=>v===true))return fail();
 const e=a.evidence;
 if(!e||e.projectId!==project||e.uid!==account.uid||e.action!=="enroll"||e.challenge?.digest!==d||
   e.now!==Math.floor(n/1000)||e.identity?.authTime!==account.authTime||e.identity.reauthTime!==account.authTime||
   (account.primaryProvider==="google.com"?e.identity.primary!=="mobile_google":
      !["desktop_password","mobile_email_secure_link"].includes(e.identity.primary))||
   account.expiresAt<=Math.floor(n/1000)||account.readAtMs>n||n-account.readAtMs>5000)return fail();
 if(stage==="prepare")planMemberTotpCeremony(e);
 else validateMemberTotpCeremonyEvidence(e,false);
 return e;
}
function exactRecord(r:RecordState|null,e:Evidence,d:string,n:number):r is RecordState{
 return !!r&&r.uid===e.uid&&r.challengeDigest===d&&r.sessionDigest===e.identity.sessionDigest&&
  r.deviceDigest===e.device.publicKeyDigest&&r.providerReceiptDigest===e.provider.receiptDigest&&
  r.expiresAt===e.challenge.expiresAt&&stamp(r.preparedAtMs)&&r.preparedAtMs>=e.challenge.issuedAt*1000&&r.preparedAtMs<=n&&n<r.expiresAt*1000&&
  stamp(r.baselineAuthTime)&&r.baselineAuthTime<=Math.floor(r.preparedAtMs/1000)&&hash(r.baselineTokenDigest)&&Array.isArray(r.baselineFactors)&&r.baselineFactors.length===0&&
  r.baselineFactors.every(hash)&&new Set(r.baselineFactors).size===r.baselineFactors.length&&
  ["sdk-permit-consumed","enrolled-awaiting-mfa","factor-proof-recorded"].includes(r.state);
}
/** Local member enrollment state machine only. Actual SDK enrollment remains
 * on authenticated user device. Authority must verify canonical owner
 * exclusion even without custom claims, unique device challenge signature,
 * current session continuity across provider reauth and real quota; atomic
 * transaction consumes one-use nonce before returning permit. No public
 * endpoint, general DB reads, secret/OTP receipt or owner access. */
export function createIsolatedMemberTotpEnrollmentProtocol(o?:{
 mode:string;now:()=>number;store:Store;
 readOwnAccount:(credentials:Credentials)=>Promise<MemberTotpVerifiedAccount>;
 readAuthority:(tx:Tx,request:Readonly<{stage:Stage;uid:string;challengeDigest:string;tokenDigest:string;appId:string;deviceProof:unknown}>)=>Promise<Authority|null>;
}){
 return async function run(stage:Stage,d:string,credentials:Credentials,deviceProof:unknown):Promise<Result>{
  if(!o||o.mode!=="isolated_test"||!["prepare","reconcile","verify"].includes(stage)||!hash(d)||
    !o.store||![o.now,o.readOwnAccount,o.readAuthority].every(v=>typeof v==="function"))return fail();
  try{
   const account=await o.readOwnAccount(credentials);
   return await o.store.runTransaction(async tx=>{
    const existing=await tx.getCeremony(d);
    const authority=await o.readAuthority(tx,Object.freeze({stage,uid:account.uid,challengeDigest:d,tokenDigest:account.tokenDigest,appId,deviceProof}));
    const n=o.now();if(!stamp(n))return fail();
    const e=evidenceForStage(authority,account,d,n,stage),factors=account.factors.map(f=>f.digest).sort();
    if(stage==="prepare"){
     if(existing||!e.challenge.unconsumed||account.factors.length!==0||account.signedTotpFactorDigest!==null)return fail();
     const r:RecordState={uid:account.uid,challengeDigest:d,sessionDigest:e.identity.sessionDigest,deviceDigest:e.device.publicKeyDigest,
       providerReceiptDigest:e.provider.receiptDigest,expiresAt:e.challenge.expiresAt,preparedAtMs:n,baselineAuthTime:account.authTime,
       baselineTokenDigest:account.tokenDigest,baselineFactors:factors,state:"sdk-permit-consumed"};
     tx.consumePrepareNonce(account.uid,d);tx.createCeremony(d,r);
     return {...result("SDK_ENROLLMENT_PERMIT"),challengeDigest:d,expiresAt:r.expiresAt};
    }
    if(!exactRecord(existing,e,d,n))return fail();
    const r=existing;
    if(stage==="reconcile"){
     if(r.state!=="sdk-permit-consumed")return fail();
     const added=account.factors.filter(f=>!r.baselineFactors.includes(f.digest));
     if(!r.baselineFactors.every(f=>factors.includes(f))||added.length!==1||added[0].type!=="totp"||
       added[0].enrolledAtMs<r.preparedAtMs||added[0].enrolledAtMs>n||
       account.tokenDigest===r.baselineTokenDigest||account.authTime<r.baselineAuthTime)return fail();
     tx.setCeremony(d,{...r,state:"enrolled-awaiting-mfa",factorDigest:added[0].digest,enrolledAtMs:added[0].enrolledAtMs});
     return result("PROVIDER_ENROLLED_AWAITING_FRESH_TOTP");
    }
    if(r.state!=="enrolled-awaiting-mfa"||!hash(r.factorDigest)||!stamp(r.enrolledAtMs)||
      account.signedTotpFactorDigest!==r.factorDigest||account.authTime<=r.baselineAuthTime||
      account.authTime<Math.ceil(r.enrolledAtMs/1000)||account.authTime<e.challenge.issuedAt||
      account.tokenIssuedAt<account.authTime||account.tokenDigest===r.baselineTokenDigest||
      !equal(factors,[...r.baselineFactors,r.factorDigest].sort())||
      !account.factors.some(f=>f.digest===r.factorDigest&&f.type==="totp"&&f.enrolledAtMs===r.enrolledAtMs))return fail();
    tx.setCeremony(d,{...r,state:"factor-proof-recorded",proofAtMs:n,proofTokenDigest:account.tokenDigest});
    return result("MEMBER_TOTP_FACTOR_PROOF_RECORDED");
   });
  }catch{return fail();}
 };
}
