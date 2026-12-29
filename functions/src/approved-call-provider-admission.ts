/** APPROVED-008 §12.6.15.1: complementary provider admission only.
 * Never call providers, mint tokens, write Firebase, or accept client evidence here.
 * Caller must read trusted owner/provider control records and atomically commit
 * the resulting reservation before minting credentials. Keep reservations until
 * trusted usage reconciliation; expiry alone never releases committed quota.
 */
export const APPROVED_CALL_RESOURCES = Object.freeze({
  livekit: { resourceId: "p_61phcsqiuog", endpoint: "project-x-mood-platform-q4m1tlxx.livekit.cloud", participantSeconds: 300000, downstreamBytes: 50000000000, participants: 100 },
  videosdk: { resourceId: "BKKHGTPP4DCV", promotionalMicros: 20000000, hosts: 50, viewers: 100, hls: 1 },
});
type Provider = keyof typeof APPROVED_CALL_RESOURCES;
type Counters = { participantSeconds: number; downstreamBytes: number; micros: number; hosts: number; viewers: number; hls: number };
type TrustedEvidence = {
  provider: Provider; resourceId: string; observedAtMs: number; validUntilMs: number;
  quotaPeriodId: string; approvalRef: string; resourceRef: string; providerQuotaRef: string;
  noCardNoDebtRef: string; privacyRegionEncryptionRef: string; enforcementRef: string;
  freeRemaining: Counters;
};
type Session = {
  id: string; provider: Provider; scope: "direct" | "room" | "broadcast"; mode: "audio" | "video";
  participantCount: number; viewers: number; useHls: boolean; expiresAtMs: number;
  // All are server-derived from authoritative membership/eligibility/consent records.
  appCheckVerified: boolean; firebaseAuthVerified: boolean; memberEligible: boolean;
  membershipVerified: boolean; consentVerified: boolean; scopeAuthorized: boolean;
  privateAccessVerified: boolean; sovereignSessionAccepted: boolean;
  requestedFeatures: readonly string[];
};
type Ledger = { provider: Provider; quotaPeriodId: string; reserved: Counters; reservationIds: readonly string[] };
type Bounds = {
  // Trusted independently demonstrated maximums, not client hints or nominal rates.
  participantSeconds: number; downstreamBytes: number; micros: number;
  cutoffAtMs: number; cutoffEnforcedRef: string; tariffRef: string;
};
const keys = ["participantSeconds","downstreamBytes","micros","hosts","viewers","hls"] as const;
const safe = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const ref = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0;
const deny = (): never => { throw new Error("CALL_PROVIDER_ADMISSION_DENIED"); };
export function reserveApprovedCallProvider(
  session: Session, evidence: TrustedEvidence | null, ledger: Ledger | null,
  bounds: Bounds | null, nowMs: number,
): { ledger: Ledger; expiresAtMs: number; quota: Counters } {
  if (!evidence || !ledger || !bounds || !safe(nowMs)) return deny();
  const provider = session.provider;
  if (provider !== "livekit" && provider !== "videosdk") return deny();
  const resource = APPROVED_CALL_RESOURCES[provider];
  if (evidence.provider !== provider || ledger.provider !== provider ||
      evidence.resourceId !== resource.resourceId || !ref(evidence.quotaPeriodId) ||
      ledger.quotaPeriodId !== evidence.quotaPeriodId ||
      ![evidence.approvalRef,evidence.resourceRef,evidence.providerQuotaRef,
        evidence.noCardNoDebtRef,evidence.privacyRegionEncryptionRef,evidence.enforcementRef,
        bounds.cutoffEnforcedRef,bounds.tariffRef].every(ref) ||
      !safe(evidence.observedAtMs) || !safe(evidence.validUntilMs) ||
      evidence.observedAtMs > nowMs || evidence.observedAtMs < nowMs - 60000 ||
      evidence.validUntilMs <= nowMs || !safe(session.expiresAtMs) ||
      session.expiresAtMs <= nowMs || session.expiresAtMs > evidence.validUntilMs ||
      session.expiresAtMs !== bounds.cutoffAtMs ||
      !/^[A-Za-z0-9_-]{16,80}$/.test(session.id) ||
      !Array.isArray(ledger.reservationIds) || ledger.reservationIds.includes(session.id) ||
      ![session.appCheckVerified,session.firebaseAuthVerified,session.memberEligible,
        session.membershipVerified,session.consentVerified,session.scopeAuthorized,
        session.privateAccessVerified,session.sovereignSessionAccepted].every(x => x === true) ||
      !Array.isArray(session.requestedFeatures) || session.requestedFeatures.length !== 0 ||
      !safe(session.participantCount) || session.participantCount < 1 ||
      !safe(session.viewers) || typeof session.useHls !== "boolean" ||
      !["audio","video"].includes(session.mode)) return deny();
  const duration = Math.ceil((session.expiresAtMs - nowMs) / 1000);
  if (session.scope === "direct") {
    if (session.participantCount !== 2 || session.viewers !== 0 || session.useHls) return deny();
  } else if (session.scope === "room") {
    if (session.participantCount < 2 || session.participantCount > (session.mode === "audio" ? 5 : 4) ||
        duration > (session.mode === "audio" ? 300 : 180) || session.viewers !== 0 || session.useHls) return deny();
  } else if (session.scope !== "broadcast") return deny();
  if (![bounds.participantSeconds,bounds.downstreamBytes,bounds.micros].every(safe) ||
      !safe((session.participantCount + session.viewers) * duration) ||
      bounds.participantSeconds < (session.participantCount + session.viewers) * duration ||
      bounds.downstreamBytes < 1) return deny();
  const quota: Counters = {
    participantSeconds: bounds.participantSeconds, downstreamBytes: bounds.downstreamBytes,
    micros: bounds.micros, hosts: session.participantCount, viewers: session.viewers,
    hls: session.useHls ? 1 : 0,
  };
  if (provider === "livekit") {
    if (session.useHls || quota.micros !== 0 ||
        evidence.freeRemaining.participantSeconds > APPROVED_CALL_RESOURCES.livekit.participantSeconds ||
        evidence.freeRemaining.downstreamBytes > APPROVED_CALL_RESOURCES.livekit.downstreamBytes ||
        evidence.freeRemaining.hosts + evidence.freeRemaining.viewers > APPROVED_CALL_RESOURCES.livekit.participants ||
        ledger.reserved.hosts + ledger.reserved.viewers + quota.hosts + quota.viewers > APPROVED_CALL_RESOURCES.livekit.participants) return deny();
  } else if (quota.micros < 1 || evidence.freeRemaining.micros > APPROVED_CALL_RESOURCES.videosdk.promotionalMicros ||
      evidence.freeRemaining.hosts > APPROVED_CALL_RESOURCES.videosdk.hosts ||
      evidence.freeRemaining.viewers > APPROVED_CALL_RESOURCES.videosdk.viewers ||
      evidence.freeRemaining.hls > APPROVED_CALL_RESOURCES.videosdk.hls) return deny();
  const reserved = {...ledger.reserved};
  for (const key of keys) {
    if (!safe(evidence.freeRemaining[key]) || !safe(ledger.reserved[key]) ||
        !safe(quota[key]) || !safe(ledger.reserved[key] + quota[key]) ||
        ledger.reserved[key] + quota[key] > evidence.freeRemaining[key]) return deny();
    reserved[key] += quota[key];
  }
  return {ledger: {...ledger, reserved, reservationIds:[...ledger.reservationIds, session.id]}, expiresAtMs:session.expiresAtMs, quota};
}
