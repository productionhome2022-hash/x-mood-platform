// Pure server contract: no network, auth creation, provider calls, writes or secrets.
const projectId = "mawda-app-2026";
const appId = "1:697303475139:web:8869603bda6f1a3c3ed376";
const publicHost = "x-mood-platform.web.app";
const handlerHost = "mawda-app-2026.firebaseapp.com";
const opaque = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(v);
const digest = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const time = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v>0;
const deny = (): never => { throw new Error("MOBILE_PRIMARY_ADMISSION_DENIED"); };
const secure = (u: URL, host: string) => u.protocol === "https:" && u.hostname === host && !u.username && !u.password && !u.hash && (!u.port || u.port === "443");
export function mobileEmailLinkContinueUrl(intent: string): string {
  if (!opaque(intent)) deny();
  const url = new URL(`https://${publicHost}/`);url.searchParams.set("xmp_intent",intent);return url.href;
}
export function parseMobileEmailLinkIntent(raw: string, expectedApiKey: string): string | null {
  if (typeof raw !== "string" || raw.length>4096 || typeof expectedApiKey !== "string" || !expectedApiKey) return null;
  try {
    const u = new URL(raw), q = u.searchParams;
    const allowed = new Set(["mode","apiKey","oobCode","lang","continueUrl","xmp_intent"]);
    for (const key of q.keys()) if (!allowed.has(key) || q.getAll(key).length!==1) return null;
    if (q.get("mode") !== "signIn" || q.get("apiKey") !== expectedApiKey || !q.get("oobCode")) return null;
    let intent: string | null=null;
    if (secure(u,publicHost) && u.pathname==="/" && !q.has("continueUrl")) intent=q.get("xmp_intent");
    else if (secure(u,handlerHost) && u.pathname==="/__/auth/action" && !q.has("xmp_intent")) {
      const target = new URL(q.get("continueUrl") ?? "");
      if (!secure(target,publicHost) || target.pathname!=="/" || [...target.searchParams.keys()].length!==1 || target.searchParams.getAll("xmp_intent").length!==1) return null;
      intent=target.searchParams.get("xmp_intent");
    }
    return opaque(intent)?intent:null;
  } catch {return null;}
}
type Method="google"|"email_secure_link";
type Purpose="existing_account"|"explicit_new_account";
// A provider-issued technical UID is not membership. The trusted server must
// prove quarantine and protected-route interlocks before allowing the ceremony.
type Preflight={
 projectId:string; appId:string; origin:string; method:Method; purpose:Purpose; now:number;
 provider:{configurationVerified:boolean; actualAppBindingVerified:boolean; capabilityReceiptDigest:string; zeroCostVerified:boolean; technicalIdentityQuarantineVerified:boolean; protectedRouteInterlockVerified:boolean};
 intent:{nonce:string; method:Method; purpose:Purpose; issuedAt:number; expiresAt:number; oneUse:boolean; state:"prepared"|"provider_started"; receiptDigest:string; emailDigest?:string};
 device:{keyDigest:string; proofVerified:boolean; attestationVerified:boolean; eligible:boolean; noOtherMemberBinding:boolean};
 registration:{explicitIntentVerified:boolean; privacyCurrent:boolean; canonicalAccountEligibilityVerified:boolean; globalAllocatorReady:boolean; expectedUid?:string; noPriorMemberIdentity:boolean; owner001Reconciled:boolean};
 quota?:{reservationReceiptDigest:string; freeEmailLinkQuotaReserved:boolean};
};
export function planMobilePrimaryPermit(e:Preflight) {
 const {method,purpose,now,provider:p,intent:i,device:d,registration:r}=e;
 if(e.projectId!==projectId||e.appId!==appId||e.origin!==`https://${publicHost}`||!["google","email_secure_link"].includes(method)||!["existing_account","explicit_new_account"].includes(purpose)||!time(now)||!p||p.configurationVerified!==true||p.actualAppBindingVerified!==true||p.zeroCostVerified!==true||p.technicalIdentityQuarantineVerified!==true||p.protectedRouteInterlockVerified!==true||!digest(p.capabilityReceiptDigest))deny();
 if(!i||!opaque(i.nonce)||i.method!==method||i.purpose!==purpose||i.oneUse!==true||i.state!=="prepared"||!time(i.issuedAt)||!time(i.expiresAt)||i.issuedAt>now||now>=i.expiresAt||i.expiresAt-i.issuedAt>300||!digest(i.receiptDigest))deny();
 if(!d||!digest(d.keyDigest)||d.proofVerified!==true||d.attestationVerified!==true||d.eligible!==true||d.noOtherMemberBinding!==true)deny();
 if(!r||r.explicitIntentVerified!==true||r.privacyCurrent!==true||r.canonicalAccountEligibilityVerified!==true||r.owner001Reconciled!==true)deny();
 if(purpose==="existing_account"&&(!r.expectedUid||typeof r.expectedUid!=="string"||r.noPriorMemberIdentity!==false))deny();
 if(purpose==="explicit_new_account"&&(r.expectedUid!==undefined||r.noPriorMemberIdentity!==true||r.globalAllocatorReady!==true))deny();
 if(method==="email_secure_link"&&(!digest(i.emailDigest)||e.quota?.freeEmailLinkQuotaReserved!==true||!digest(e.quota.reservationReceiptDigest)))deny();
 return {method,purpose,intent:i.nonce,expiresAt:i.expiresAt,expectedUid:r.expectedUid,deviceKeyDigest:d.keyDigest,receiptDigest:i.receiptDigest,providerActionAllowedOnlyAfterAtomicReservation:true,memberAdmissionAuthorized:false,releaseAuthorized:false} as const;
}
type Reconcile={
 permit:ReturnType<typeof planMobilePrimaryPermit>; now:number; projectId:string; appId:string;
 consumedReservation:{intent:string; state:"provider_started"|"reconciled"; deviceKeyDigest:string; receiptDigest:string};
 identity:{uid:string; tokenSignatureVerified:boolean; projectId:string; emailVerified:boolean; disabled:boolean; revoked:boolean; guest:boolean; providerCreatedIdentity:boolean; method:Method; exactProviderCeremonyVerified:boolean; emailDigest?:string; providerMfaRequired:boolean; providerMfaVerified:boolean};
 expectedEmailDigest?:string;
};
export function planMobilePrimaryReconciliation(e:Reconcile) {
 const {permit:p,now,consumedReservation:c,identity:i}=e;
 if(e.projectId!==projectId||e.appId!==appId||!time(now)||!p||now>=p.expiresAt||!c||c.intent!==p.intent||c.state!=="provider_started"||c.deviceKeyDigest!==p.deviceKeyDigest||c.receiptDigest!==p.receiptDigest)deny();
 if(!i||!i.uid||i.projectId!==projectId||i.tokenSignatureVerified!==true||i.emailVerified!==true||i.disabled!==false||i.revoked!==false||i.guest!==false||i.method!==p.method||i.exactProviderCeremonyVerified!==true||typeof i.providerMfaRequired!=="boolean"||(i.providerMfaRequired&&i.providerMfaVerified!==true))deny();
 if(p.purpose==="existing_account"&&(i.providerCreatedIdentity!==false||i.uid!==p.expectedUid))deny();
 if(p.purpose==="explicit_new_account"&&i.providerCreatedIdentity!==true)deny();
 if(p.method==="email_secure_link"&&(!digest(e.expectedEmailDigest)||i.emailDigest!==e.expectedEmailDigest))deny();
 // The provider receipt and nonce reconciliation must commit together. This
 // is a technical identity only, never a new user profile, allocator, role,
 // wallet, trusted device, protected app session or navigation grant.
 return {intent:p.intent,technicalIdentityUid:i.uid,status:"TECHNICAL_IDENTITY_ONLY",memberAdmissionAuthorized:false,releaseAuthorized:false} as const;
}
