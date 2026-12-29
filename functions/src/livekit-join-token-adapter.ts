import { createHmac } from "node:crypto";
import { APPROVED_CALL_RESOURCES, reserveApprovedCallProvider } from "./approved-call-provider-admission";

/** APPROVED-009 §§12.6.15.1, 16.1.152.108. This is a server-side, local-only
 * protocol adapter, NOT a callable or deployed credential issuer. No Firebase,
 * provider SDK, network, key store, environment lookup or provider operation.
 * LiveKit: https://docs.livekit.io/frontends/reference/tokens-grants/
 * Token expiration does not terminate an established media session. Do not
 * enable service until verified room lifecycle, revocation/cutoff, quota meter,
 * provider key binding, and authoritative Firebase transaction exist.
 */
const resource = APPROVED_CALL_RESOURCES.livekit;
export const LIVEKIT_JOIN_ENDPOINT = "wss://" + resource.endpoint;
const MAX_JOIN_TOKEN_SECONDS = 30;
const LOCAL_ISSUER = "x_mood_local_signature_fixture"; // Non-provider test label, never an actual API key.
const opaque = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
type AdmissionArgs = Parameters<typeof reserveApprovedCallProvider>;
type Ledger = NonNullable<AdmissionArgs[2]>;
type Reservation = ReturnType<typeof reserveApprovedCallProvider>;
type CommittedAdmission = {
  session: AdmissionArgs[0];
  evidence: NonNullable<AdmissionArgs[1]>;
  priorLedger: Ledger;
  bounds: NonNullable<AdmissionArgs[3]>;
  reservation: Reservation;
  currentLedger: Ledger;
  committedAtMs: number;
  committedTransactionRef: string;
  // Authoritative canonical callSessions record; never map a client argument
  // to a role, provider, call room, or participant identity.
  call: {
    callId: string; scope: "direct" | "room"; mode: "audio" | "video";
    status: "accepted"; callerUid: string; participantUids: readonly string[];
    acceptedUids: readonly string[]; leftUids: readonly string[]; rejectedUids: readonly string[];
    provider: "livekit"; providerResourceId: string;
    providerRoomId: string; participantBindings: readonly {uid: string; opaqueId: string}[];
  };
  room: {
    providerResourceId: string; endpoint: string; opaqueId: string;
    precreated: true; autoCreateDisabled: true; maxParticipants: number;
    readbackRef: string; observedAtMs: number; cutoffEnforcedRef: string;
  };
};
type VerifiedPrincipal = {
  uid: string;
  firebaseAuthVerified: true;
  appCheckVerified: true;
  currentEligibilityVerified: true;
  participantConsentVerified: true;
};
type JoinClaims = {
  exp: number; nbf: number; sub: string;
  video: {
    room: string; roomJoin: true; roomCreate: false; roomList: false; roomAdmin: false;
    roomRecord: false; ingressAdmin: false; canPublish: true; canSubscribe: true;
    canPublishData: false; canPublishSources: ("microphone"|"camera")[];
    canUpdateOwnMetadata: false; hidden: false;
  };
};
const deny = (): never => { throw new Error("LIVEKIT_JOIN_ADMISSION_DENIED"); };
const isSafeTime = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const hasRef = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isUid = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 128 && !v.includes("/");
const quotaKeys = ["participantSeconds","downstreamBytes","micros","hosts","viewers","hls"] as const;
const exactArray = (a: readonly string[], b: readonly string[]) => Array.isArray(a) && Array.isArray(b) &&
  a.length === b.length && a.every((v,i) => v === b[i]);

/** Validate the exact committed reservation and current authoritative call
 * snapshot. This computation is not proof that such a transaction occurred:
 * real consumers must load it through a verified server-only repository.
 * No grants are exposed to clients by this module. */
function prepareJoinClaims(
  record: CommittedAdmission | null, principal: VerifiedPrincipal | null, nowMs: number,
): JoinClaims {
  if (!record || !principal || !isSafeTime(nowMs) ||
      !isUid(principal.uid) || principal.firebaseAuthVerified !== true || principal.appCheckVerified !== true ||
      principal.currentEligibilityVerified !== true || principal.participantConsentVerified !== true) return deny();
  const {session,evidence,priorLedger,bounds,reservation,currentLedger,call,room} = record;
  if (!session || !evidence || !priorLedger || !bounds || !reservation || !currentLedger || !call || !room ||
      session.provider !== "livekit" || (session.scope !== "direct" && session.scope !== "room") ||
      call.provider !== "livekit" || call.providerResourceId !== resource.resourceId ||
      call.callId !== session.id || call.scope !== session.scope || call.mode !== session.mode ||
      call.status !== "accepted" || !hasRef(record.committedTransactionRef) ||
      !isSafeTime(record.committedAtMs) || record.committedAtMs < evidence.observedAtMs ||
      record.committedAtMs > nowMs || nowMs - record.committedAtMs > 30_000 ||
      room.providerResourceId !== resource.resourceId || room.endpoint !== LIVEKIT_JOIN_ENDPOINT ||
      room.opaqueId !== call.providerRoomId || !opaque.test(room.opaqueId) ||
      !hasRef(room.readbackRef) || room.precreated !== true || room.autoCreateDisabled !== true ||
      room.maxParticipants !== session.participantCount || !isSafeTime(room.observedAtMs) ||
      room.observedAtMs > nowMs || nowMs - room.observedAtMs > 30_000 ||
      !hasRef(room.cutoffEnforcedRef) || room.cutoffEnforcedRef !== bounds.cutoffEnforcedRef) return deny();
  // Re-run the existing provider admission, never substitute a new quota model.
  let checked: Reservation;
  try { checked = reserveApprovedCallProvider(session,evidence,priorLedger,bounds,record.committedAtMs); }
  catch { return deny(); }
  if (checked.expiresAtMs !== reservation.expiresAtMs || nowMs >= reservation.expiresAtMs ||
      evidence.validUntilMs <= nowMs || evidence.observedAtMs < nowMs - 60_000 ||
      !reservation.ledger || !reservation.quota ||
      checked.ledger.provider !== reservation.ledger.provider ||
      checked.ledger.quotaPeriodId !== reservation.ledger.quotaPeriodId ||
      !exactArray(checked.ledger.reservationIds,reservation.ledger.reservationIds) ||
      currentLedger.provider !== "livekit" || currentLedger.quotaPeriodId !== reservation.ledger.quotaPeriodId ||
      !Array.isArray(currentLedger.reservationIds) || new Set(currentLedger.reservationIds).size !== currentLedger.reservationIds.length ||
      !reservation.ledger.reservationIds.every(id=>currentLedger.reservationIds.includes(id)) ||
      quotaKeys.some(k=>!isSafeTime(currentLedger.reserved?.[k]) ||
        checked.quota[k]!==reservation.quota[k] || checked.ledger.reserved[k]!==reservation.ledger.reserved?.[k] ||
        currentLedger.reserved[k]<reservation.ledger.reserved[k] || currentLedger.reserved[k]>evidence.freeRemaining[k])) return deny();
  const participants = call.participantUids;
  if (!Array.isArray(participants) || participants.length!==session.participantCount ||
      participants.length<2 || !participants.every(isUid) || new Set(participants).size!==participants.length ||
      !participants.includes(call.callerUid) || !participants.includes(principal.uid) ||
      ![call.acceptedUids,call.leftUids,call.rejectedUids].every(list=>Array.isArray(list) && list.every(isUid) && list.every(uid=>participants.includes(uid))) ||
      call.leftUids.includes(principal.uid) || call.rejectedUids.includes(principal.uid) ||
      call.leftUids.includes(call.callerUid) || call.rejectedUids.includes(call.callerUid) ||
      !call.acceptedUids.some(uid=>uid!==call.callerUid && !call.leftUids.includes(uid) && !call.rejectedUids.includes(uid)) ||
      (principal.uid!==call.callerUid && !call.acceptedUids.includes(principal.uid)) ||
      !Array.isArray(call.participantBindings) || call.participantBindings.length!==participants.length ||
      !call.participantBindings.every(binding=>binding && participants.includes(binding.uid) &&
        typeof binding.opaqueId==="string" && opaque.test(binding.opaqueId) && binding.opaqueId!==room.opaqueId) ||
      new Set(call.participantBindings.map(b=>b.uid)).size!==participants.length ||
      new Set(call.participantBindings.map(b=>b.opaqueId)).size!==participants.length) return deny();
  const participant = call.participantBindings.find(binding=>binding.uid===principal.uid);
  if (!participant) return deny();
  const nbf = Math.floor(nowMs/1000);
  const exp = Math.min(nbf+MAX_JOIN_TOKEN_SECONDS, Math.floor(reservation.expiresAtMs/1000), Math.floor(evidence.validUntilMs/1000));
  if (exp<=nbf) return deny();
  return {
    exp,nbf,sub:participant.opaqueId,
    video:{ room: room.opaqueId,roomJoin:true,roomCreate:false,roomList:false,roomAdmin:false,
      roomRecord:false,ingressAdmin:false,canPublish:true,canSubscribe:true,canPublishData:false,
      canPublishSources: session.mode==="audio"?["microphone"]:["microphone","camera"],
      canUpdateOwnMetadata:false,hidden:false },
  };
}

/** Validate an isolated transaction candidate before staging reservation writes.
 * This does not sign, publish, or verify an actual provider transaction. */
export function assertIsolatedLiveKitJoinAdmission(args: {
  mode: string; record: CommittedAdmission | null; principal: VerifiedPrincipal | null; nowMs: number;
}): void {
  if (!args || args.mode !== "isolated_test") return deny();
  prepareJoinClaims(args.record, args.principal, args.nowMs);
}

/** Actual protocol/signature path in an isolated unit test; deliberately no
 * live issuer or API credential support, no public route, and no ambient env.
 * The issuer label is non-provider, so even these signed test JWTs cannot
 * authenticate with the registered production LiveKit project. */
export function issueIsolatedLiveKitJoinToken(args?: {
  mode: string; record: CommittedAdmission | null; principal: VerifiedPrincipal | null;
  nowMs: number; fixtureSigningKey: Buffer;
}): { endpoint: string; accessToken: string; expiresAtMs: number; liveAuthorized: false } {
  if (!args || args.mode!=="isolated_test" || !Buffer.isBuffer(args.fixtureSigningKey) || args.fixtureSigningKey.length<32) return deny();
  const claims=prepareJoinClaims(args.record,args.principal,args.nowMs);
  const encode=(v:object)=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned=encode({alg:"HS256",typ:"JWT"})+"."+encode({...claims,iss:LOCAL_ISSUER});
  const signature=createHmac("sha256",args.fixtureSigningKey).update(unsigned,"ascii").digest("base64url");
  return {endpoint:LIVEKIT_JOIN_ENDPOINT,accessToken:unsigned+"."+signature,expiresAtMs:claims.exp*1000,liveAuthorized:false};
}
