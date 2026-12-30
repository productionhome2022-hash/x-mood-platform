import { isMemberAccountInGoodStanding } from "./member-access";

type TimestampLike = { toMillis?: unknown };

function timestampMillis(value: unknown): number | null {
  if (value === null || typeof value !== "object" ||
      typeof (value as TimestampLike).toMillis !== "function") return null;
  try {
    const result = (value as { toMillis: () => number }).toMillis();
    return Number.isSafeInteger(result) && result >= 0 ? result : null;
  } catch {
    return null;
  }
}

/**
 * Group-call eligibility follows the approved product boundary: active private
 * rented rooms only, backed by the exact active rental record. Both expiries
 * are checked because room and rental lifecycle transitions can diverge.
 */
export function isActiveRentedPrivateRoom(
  roomInput: unknown,
  rentalInput: unknown,
  nowMs = Date.now(),
): boolean {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 ||
      roomInput === null || typeof roomInput !== "object" || Array.isArray(roomInput) ||
      rentalInput === null || typeof rentalInput !== "object" || Array.isArray(rentalInput)) {
    return false;
  }
  const room = roomInput as Record<string, unknown>;
  const rental = rentalInput as Record<string, unknown>;
  const roomExpiry = timestampMillis(room.expiresAt);
  const rentalExpiry = timestampMillis(rental.expiresAt);
  const operativeOwner = rental.currentRoomOwnerUid === undefined ? rental.ownerUid : rental.currentRoomOwnerUid;
  return room.status === "active" &&
    room.kind === "private" &&
    room.isRented === true &&
    typeof room.roomId === "string" && room.roomId.length > 0 &&
    typeof room.rentalId === "string" && room.rentalId.length > 0 &&
    typeof room.ownerUid === "string" && room.ownerUid.length > 0 &&
    rental.status === "active" &&
    rental.roomId === room.roomId &&
    typeof rental.ownerUid === "string" && rental.ownerUid.length > 0 && operativeOwner === room.ownerUid &&
    (rental.currentRoomOwnerUid === undefined || timestampMillis(rental.currentRoomOwnerTransferredAt) !== null) &&
    rental.rentalId === room.rentalId &&
    roomExpiry !== null && roomExpiry > nowMs &&
    rentalExpiry !== null && rentalExpiry > nowMs;
}


/**
 * Room membership must be re-read in the call-creation transaction. A preflight
 * membership snapshot can become stale while the call is being created.
 */
export function areRoomCallParticipantsMembers(memberSnapshots: unknown): boolean {
  return Array.isArray(memberSnapshots) && memberSnapshots.length >= 2 &&
    memberSnapshots.every((snapshot) => snapshot !== null &&
      typeof snapshot === "object" && !Array.isArray(snapshot) &&
      (snapshot as Record<string, unknown>).exists === true);
}

 
/**
 * Direct-call relationship checks are repeated inside the call-creation
 * transaction so a changed chat membership, age class, or block cannot race
 * the preflight reads.
 */
export function areDirectCallParticipantsEligible(
  callerUid: unknown,
  peerUid: unknown,
  participantUids: unknown,
  callerInput: unknown,
  peerInput: unknown,
): boolean {
  if (typeof callerUid !== "string" || callerUid.length < 1 ||
      typeof peerUid !== "string" || peerUid.length < 1 || callerUid === peerUid ||
      !Array.isArray(participantUids) || participantUids.length !== 2 ||
      new Set(participantUids).size !== 2 ||
      !participantUids.includes(callerUid) || !participantUids.includes(peerUid) ||
      callerInput === null || typeof callerInput !== "object" || Array.isArray(callerInput) ||
      peerInput === null || typeof peerInput !== "object" || Array.isArray(peerInput)) {
    return false;
  }
  const caller = callerInput as Record<string, unknown>;
  const peer = peerInput as Record<string, unknown>;
  if (!Number.isSafeInteger(caller.age) || !Number.isSafeInteger(peer.age) ||
      (((caller.age as number) < 18) !== ((peer.age as number) < 18))) {
    return false;
  }
  const callerBlocks = caller.blockedUids;
  const peerBlocks = peer.blockedUids;
  if ((Array.isArray(callerBlocks) && callerBlocks.includes(peerUid)) ||
      (Array.isArray(peerBlocks) && peerBlocks.includes(callerUid))) {
    return false;
  }
  return true;
}


/**
 * Fixed owner-approved group-call maxima are independent of rented-room capacity:
 * five audio and four video participants total, including the initiator.
 * Room capacity governs room membership only and never reduces these call maxima.
 */
export function roomCallParticipantLimit(mode: unknown): number | null {
  if (mode !== "audio" && mode !== "video") return null;
  return mode === "video" ? 4 : 5;
}

/** The stored session must bind to the exact room and rental document read by
 * the transaction. Matching fields from another document cannot establish it. */
export function hasExactRoomCallRentalBinding(
  roomId: unknown, rentalId: unknown, roomInput: unknown, rentalInput: unknown, nowMs: number,
): boolean {
  if (typeof roomId !== "string" || !roomId || roomId.includes("/") ||
      typeof rentalId !== "string" || !rentalId || rentalId.includes("/") ||
      !isActiveRentedPrivateRoom(roomInput, rentalInput, nowMs)) return false;
  const room = roomInput as Record<string, unknown>;
  const rental = rentalInput as Record<string, unknown>;
  return room.roomId === roomId && room.rentalId === rentalId && rental.rentalId === rentalId;
}

/** Earliest server-authoritative room/rental deadline for complementary
 * transport. A still-open room at join time does not authorize media after
 * either retained expiry. Malformed or foreign records fail closed. */
export function roomCallRentalDeadline(
  roomId: unknown, rentalId: unknown, roomInput: unknown, rentalInput: unknown, nowMs: number,
): number | null {
  if (!hasExactRoomCallRentalBinding(roomId, rentalId, roomInput, rentalInput, nowMs)) return null;
  const roomExpiry=timestampMillis((roomInput as Record<string,unknown>).expiresAt);
  const rentalExpiry=timestampMillis((rentalInput as Record<string,unknown>).expiresAt);
  if (roomExpiry===null||rentalExpiry===null||roomExpiry<=nowMs||rentalExpiry<=nowMs) return null;
  return Math.min(roomExpiry,rentalExpiry);
}

/** Retain invited and accepted members; ignore only those who rejected/left.
 * The original participant list still obeys the fixed group maximum. */
export function associatedRoomCallParticipants(
  callerUid: unknown, participantUids: unknown, rejectedUids: unknown, leftUids: unknown, mode: unknown,
): string[] | null {
  const limit = roomCallParticipantLimit(mode);
  const validUid = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 128 && !value.includes("/");
  if (limit === null || !validUid(callerUid) || !Array.isArray(participantUids) ||
      participantUids.length < 2 || participantUids.length > limit ||
      !participantUids.every(validUid) || new Set(participantUids).size !== participantUids.length ||
      !participantUids.includes(callerUid)) return null;
  const rejected = rejectedUids === undefined ? [] : rejectedUids;
  const left = leftUids === undefined ? [] : leftUids;
  if (!Array.isArray(rejected) || !Array.isArray(left) ||
      ![...rejected, ...left].every(uid => validUid(uid) && participantUids.includes(uid)) ||
      rejected.includes(callerUid) || left.includes(callerUid)) return null;
  const active = participantUids.filter(uid => !rejected.includes(uid) && !left.includes(uid));
  return active.length >= 2 ? active : null;
}

/** Preserve the existing creator/peer age-class and mutual blocking policy,
 * and recheck all currently associated accounts from transaction snapshots. */
export function areRoomCallProfilesEligible(
  callerUid: string, associatedUids: readonly string[], profileRows: readonly {uid: string; exists: boolean; data: unknown}[], nowMs: number,
): boolean {
  if (!Array.isArray(associatedUids) || associatedUids.length < 2 ||
      !associatedUids.includes(callerUid) || new Set(associatedUids).size !== associatedUids.length ||
      profileRows.length !== associatedUids.length || !Number.isSafeInteger(nowMs) || nowMs < 0) return false;
  const rows = new Map(profileRows.map(row => [row.uid, row]));
  if (rows.size !== associatedUids.length) return false;
  const caller = rows.get(callerUid)?.data as Record<string, unknown> | undefined;
  if (!caller || !Number.isSafeInteger(caller.age)) return false;
  return associatedUids.every(uid => {
    const row = rows.get(uid);
    if (!row?.exists || !row.data || typeof row.data !== "object" || Array.isArray(row.data)) return false;
    const peer = row.data as Record<string, unknown>;
    return peer.profileCompleted === true && isMemberAccountInGoodStanding(peer, nowMs) &&
      Number.isSafeInteger(peer.age) && ((peer.age as number) < 18) === ((caller.age as number) < 18) &&
      (uid === callerUid || (!(Array.isArray(caller.blockedUids) && caller.blockedUids.includes(uid)) &&
        !(Array.isArray(peer.blockedUids) && peer.blockedUids.includes(callerUid))));
  });
}
