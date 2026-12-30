// Pure server contract: no client-generated IDs, credentials, actual provider calls,
// or positive live capability. A trusted verified adapter must populate evidence.
const projectId = "mawda-app-2026";
const h = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const t = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const deny = (): never => { throw new Error("MEMBER_TOTP_CEREMONY_DENIED"); };
type Action = "enroll" | "step_up_new_device" | "step_up_sensitive";
type Primary = "desktop_password" | "mobile_google" | "mobile_email_secure_link";
type Evidence = {
  now: number; projectId: string; uid: string; action: Action;
  provider: { identityPlatformVerified: boolean; totpEnabledVerified: boolean; officialAppBindingVerified: boolean; receiptDigest: string; freeCapabilityVerified: boolean };
  identity: { uid: string; accountVerified: boolean; tokenVerified: boolean; revoked: boolean; emailVerified: boolean; guest: boolean; owner: boolean; primary: Primary; primaryCeremonyVerified: boolean; authTime: number; reauthTime: number; sessionDigest: string; privacyCurrent: boolean; };
  membership: { uid: string; state: "active" | "pending_registration"; registrationIntentVerified: boolean; canonicalIdentityVerified: boolean; eligibilityVerified: boolean; allocatorReservationVerified: boolean; };
  device: { uid: string; publicKeyDigest: string; proofVerified: boolean; attestationVerified: boolean; noOtherMemberBinding: boolean; status: "trusted" | "new_candidate"; };
  challenge: { uid: string; action: Action; sessionDigest: string; devicePublicKeyDigest: string; digest: string; issuedAt: number; expiresAt: number; unconsumed: boolean; };
  factor?: { uid: string; kind: "totp"; providerAssertionVerified: boolean; enrolledFactorMatched: boolean; sessionDigest: string; challengeDigest: string; verifiedAt: number };
};
/** Read-only validation with explicit nonce phase; consumed is accepted
 * only for enrollment reconciliation, not issuance. */
export function validateMemberTotpCeremonyEvidence(e: Evidence, expectedUnconsumed: boolean): void {
  const { now, uid, action, provider: p, identity: i, membership: m, device: d, challenge: c, factor: f } = e;
  if (typeof expectedUnconsumed !== "boolean" || (!expectedUnconsumed && action !== "enroll")) deny();
  if (e.projectId !== projectId || !uid || !t(now) || !["enroll","step_up_new_device","step_up_sensitive"].includes(action) || !p || p.identityPlatformVerified !== true || p.totpEnabledVerified !== true || p.officialAppBindingVerified !== true || p.freeCapabilityVerified !== true || !h(p.receiptDigest)) deny();
  if (!i || i.uid !== uid || i.accountVerified !== true || i.tokenVerified !== true || i.revoked !== false || i.emailVerified !== true || i.guest !== false || i.owner !== false || !["desktop_password","mobile_google","mobile_email_secure_link"].includes(i.primary) || i.primaryCeremonyVerified !== true || i.privacyCurrent !== true || !h(i.sessionDigest) || !t(i.authTime) || !t(i.reauthTime) || i.authTime > i.reauthTime || i.reauthTime > now || now-i.reauthTime > 120) deny();
  if (!m || m.uid !== uid || m.eligibilityVerified !== true || !(m.state === "active" && m.canonicalIdentityVerified === true || m.state === "pending_registration" && action === "enroll" && m.registrationIntentVerified === true && m.allocatorReservationVerified === true)) deny();
  if (!d || d.uid !== uid || !h(d.publicKeyDigest) || d.proofVerified !== true || d.attestationVerified !== true || d.noOtherMemberBinding !== true || (action === "step_up_new_device" ? d.status !== "new_candidate" : d.status !== "trusted")) deny();
  if (!c || c.uid !== uid || c.action !== action || c.sessionDigest !== i.sessionDigest || c.devicePublicKeyDigest !== d.publicKeyDigest || !h(c.digest) || c.unconsumed !== expectedUnconsumed || !t(c.issuedAt) || !t(c.expiresAt) || c.issuedAt>now || now>=c.expiresAt || c.expiresAt-c.issuedAt>120) deny();
  if (action !== "enroll") {
    // Do not accept client factor lists or the fact that an account has enrolled
    // TOTP. A provider assertion must prove the exact ceremony/session/device.
    const assertion = f ?? deny();
    if (assertion.uid !== uid || assertion.kind !== "totp" || assertion.providerAssertionVerified !== true || assertion.enrolledFactorMatched !== true || assertion.sessionDigest !== i.sessionDigest || assertion.challengeDigest !== c.digest || !t(assertion.verifiedAt) || assertion.verifiedAt<c.issuedAt || assertion.verifiedAt>now || now-assertion.verifiedAt>30) deny();
  }
}
export function planMemberTotpCeremony(e: Evidence) {
  validateMemberTotpCeremonyEvidence(e,true);
  const {action,challenge:c}=e;
  // Even an accepted plan is not a session grant or new membership. A future
  // adapter must consume the exact nonce atomically with the operation or
  // enrollment receipt reconciliation, after live provider verification.
  return { action, challengeDigest:c.digest, expiresAt:c.expiresAt, providerSdkAction: action === "enroll" ? "verified_reauth_then_getSession_then_TotpMultiFactorGenerator" : "verify_existing_factor_assertion_then_atomic_step_up", releaseAuthorized:false, membershipCreated:false } as const;
}
