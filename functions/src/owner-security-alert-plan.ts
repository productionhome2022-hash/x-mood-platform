// Pure source contract, not an alert sender or authentication provider.
// A trusted server adapter must attest a committed canonical owner transition.
const projectId = "mawda-app-2026";
const dig = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const sec = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const events = {
  new_login: "verified_auth_transition",
  explicit_logout: "committed_session_close",
  session_revoked: "committed_session_revocation",
  mfa_changed: "verified_provider_security_event",
  suspicious_login: "verified_provider_security_event",
  device_changed: "committed_device_change",
} as const;
type EventKind = keyof typeof events;
type Channel = "in_app" | "push" | "email" | "sms";
type Capability = { approved: boolean; verified: boolean; zeroCost: boolean; destinationBound: boolean; receiptDigest: string; };
type Input = {
  identity: { projectId: string; uid: string; personalId: "001"; registryReconciled: boolean; receiptDigest: string };
  event: { projectId: string; uid: string; kind: EventKind; source: string; committed: boolean; eventDigest: string; occurredAt: number; sourceReceiptDigest: string; };
  capabilities: Partial<Record<Channel, Capability>>;
  priorEventDigest?: string;
};
export function planOwnerSecurityAlert(input: Input, now: number) {
  const { identity: i, event: e } = input;
  if (!i || !e || i.projectId !== projectId || e.projectId !== projectId || !i.uid || e.uid !== i.uid || i.personalId !== "001" || i.registryReconciled !== true || !dig(i.receiptDigest) || typeof e.kind !== "string" || !Object.hasOwn(events,e.kind) || e.source !== events[e.kind] || e.committed !== true || !dig(e.eventDigest) || !dig(e.sourceReceiptDigest) || !sec(now) || !sec(e.occurredAt) || e.occurredAt>now || now-e.occurredAt>300) {
    throw new Error("OWNER_SECURITY_EVENT_UNVERIFIED");
  }
  if (input.priorEventDigest !== undefined) {
    if (input.priorEventDigest !== e.eventDigest) throw new Error("OWNER_SECURITY_EVENT_CONFLICT");
    return { status: "ALREADY_RECORDED", queue: [], releaseAuthorized: false } as const;
  }
  // The actual event and these channel readiness entries must be committed as
  // one immutable event + idempotent outbox transaction. Retain the protected
  // record even when all delivery channels are unavailable. No token, email,
  // phone, network address, OTP, secret or private data in a visible alert.
  const queue = (["in_app","push","email","sms"] as const).map(channel => {
    const c = input.capabilities[channel];
    return { channel, status: c?.approved === true && c.verified === true && c.zeroCost === true && c.destinationBound === true && dig(c.receiptDigest) ? "READY_TO_QUEUE" : "BLOCKED_UNVERIFIED", eventDigest: e.eventDigest, category: "owner_security", message: "Security activity on your X-MOOD PLATFORM account. Review it through the protected security center." };
  });
  return { status: "PLAN_ONLY", eventDigest: e.eventDigest, kind: e.kind, occurredAt: e.occurredAt, queue, releaseAuthorized: false } as const;
}
