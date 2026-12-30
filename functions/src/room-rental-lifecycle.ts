/** Canonical room/rental lifecycle, independent of wallet payer identity. */
export const ROOM_RENTAL_GRACE_MS = 24 * 60 * 60 * 1000;
export function isRoomRentalLifecycleId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 256 &&
    value === value.trim() && value !== "." && value !== ".." && !/[\/\\\p{C}]/u.test(value);
}
function ownerId(value: unknown): value is string {return isRoomRentalLifecycleId(value)&&value.length<=128;}
function millis(value: unknown): number | null {
  if (!value || typeof value !== "object" || typeof (value as {toMillis?:unknown}).toMillis !== "function") return null;
  try {const n=(value as {toMillis():number}).toMillis();return Number.isSafeInteger(n)&&n>=0?n:null;}
  catch {return null;}
}
export type VerifiedRoomRentalLifecycleBinding={ownerUid:string;expiresAtMs:number;graceEndsAtMs:number};
export function verifiedRoomRentalLifecycleBinding(input: {
  roomId: unknown; rentalId: unknown; room: Record<string,unknown> | undefined;
  rental: Record<string,unknown> | undefined; state: "active" | "frozen";
}): VerifiedRoomRentalLifecycleBinding | null {
  const {roomId,rentalId,room,rental,state}=input;
  if(!room||!rental||!isRoomRentalLifecycleId(roomId)||!isRoomRentalLifecycleId(rentalId)||
      room.roomId!==roomId||room.rentalId!==rentalId||room.kind!=="private"||room.isRented!==true||room.status!==state||
      !ownerId(room.ownerUid)||!ownerId(rental.ownerUid)||
      rental.roomId!==roomId||rental.rentalId!==rentalId||rental.status!==(state==="active"?"active":"grace_period")) return null;
  // ownerUid on an immutable rental receipt is the original payer, never
  // rewritten. Only the exact ownership-transfer transaction may record the
  // current operative owner. Ambiguous historic transfers fail closed.
  const operativeOwner=rental.currentRoomOwnerUid===undefined?rental.ownerUid:rental.currentRoomOwnerUid;
  if(!ownerId(operativeOwner)||operativeOwner!==room.ownerUid||
      (rental.currentRoomOwnerUid!==undefined&&millis(rental.currentRoomOwnerTransferredAt)===null)) return null;
  const expiresAtMs=millis(room.expiresAt),receiptExpiry=millis(rental.expiresAt);
  if(expiresAtMs===null||receiptExpiry!==expiresAtMs||!Number.isSafeInteger(expiresAtMs+ROOM_RENTAL_GRACE_MS)) return null;
  const graceEndsAtMs=expiresAtMs+ROOM_RENTAL_GRACE_MS;
  if(state==="frozen"){
    const oldFreezeClock=millis(room.freezeExpiresAt);
    // Legacy freeze clocks can be later than the immutable expiration+24h
    // (the old scheduler used its scan time), but never authorize extended
    // access or premature closure. Missing/incoherent clocks remain blocked.
    if(oldFreezeClock===null||oldFreezeClock<expiresAtMs||
        (rental.graceExpiresAt!==undefined&&millis(rental.graceExpiresAt)!==graceEndsAtMs))return null;
  }
  return {ownerUid:room.ownerUid,expiresAtMs,graceEndsAtMs};
}

/** Authorizes a new charge only; historical exact receipt replays are separate. */
export function canRenewVerifiedRoomRental(binding:VerifiedRoomRentalLifecycleBinding|null,uid:unknown,expectedPriorExpiry:unknown,nowMs:number):binding is VerifiedRoomRentalLifecycleBinding {
  return binding!==null&&ownerId(uid)&&binding.ownerUid===uid&&
    Number.isSafeInteger(expectedPriorExpiry)&&binding.expiresAtMs===expectedPriorExpiry&&
    Number.isSafeInteger(nowMs)&&nowMs>=0&&nowMs<binding.graceEndsAtMs;
}
