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

export const ROOM_RENTAL_LIFECYCLE_PAGE_SIZE = 100;
export type RoomRentalLifecyclePhase = "active" | "frozen";
export type RoomRentalLifecycleTransition = "transitioned" | "blocked" | "stale";
export type RoomRentalLifecycleScanFailure = "query_failed" | "cursor_stalled" | "invalid_page" | "transition_failed" | "binding_blocked";
export type RoomRentalLifecycleScanCounts = {
  pages: number; candidates: number; transitioned: number; blocked: number; stale: number;
  failures: number; scanComplete: boolean;
};

/** Fixed cutoff, independent phases, snapshot cursor, and per-candidate
 * exception isolation. A blocked candidate remains due and is retried by
 * the next scheduled run; it never prevents later rows from being visited.
 * No page/transition is admitted from a repeated cursor or malformed adapter
 * response. Reads/transactions are supplied by the existing narrow wrapper. */
export async function scanDueRoomRentals<Candidate extends { id: string }>(args: {
  cutoffMs: number;
  listPage: (phase: RoomRentalLifecyclePhase, cutoffMs: number, after: Candidate | undefined, limit: number) => Promise<readonly Candidate[]>;
  transition: (candidate: Candidate, phase: RoomRentalLifecyclePhase) => Promise<RoomRentalLifecycleTransition>;
  report: (phase: RoomRentalLifecyclePhase, failure: RoomRentalLifecycleScanFailure, candidateId?: string, errorName?: string) => void;
}): Promise<Record<RoomRentalLifecyclePhase, RoomRentalLifecycleScanCounts>> {
  if (!Number.isSafeInteger(args.cutoffMs) || args.cutoffMs < ROOM_RENTAL_GRACE_MS)
    throw new Error("INVALID_ROOM_RENTAL_SCAN_CLOCK");
  const counts=():RoomRentalLifecycleScanCounts=>({pages:0,candidates:0,transitioned:0,blocked:0,stale:0,failures:0,scanComplete:false});
  const results={active:counts(),frozen:counts()};
  const safeErrorName=(error:unknown):string=>error instanceof Error && /^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(error.name)?error.name:"unknown";
  for(const phase of ["active","frozen"] as const){
    const result=results[phase], cutoff=phase==="active"?args.cutoffMs:args.cutoffMs-ROOM_RENTAL_GRACE_MS;
    let cursor:Candidate|undefined;
    const cursorIds=new Set<string>();
    const seenCandidates=new Set<string>();
    while(true){
      let page:readonly Candidate[];
      try{page=await args.listPage(phase,cutoff,cursor,ROOM_RENTAL_LIFECYCLE_PAGE_SIZE);}
      catch(error){result.failures++;args.report(phase,"query_failed",undefined,safeErrorName(error));break;}
      if(!Array.isArray(page)||page.length>ROOM_RENTAL_LIFECYCLE_PAGE_SIZE||
          page.some(candidate=>!candidate||typeof candidate.id!=="string"||!candidate.id)){
        result.failures++;args.report(phase,"invalid_page");break;
      }
      if(page.length===0){result.scanComplete=true;break;}
      const last=page[page.length-1];
      if(cursorIds.has(last.id)){
        result.failures++;args.report(phase,"cursor_stalled",last.id);break;
      }
      cursorIds.add(last.id);cursor=last;result.pages++;
      for(const candidate of page){
        // A row may be moved by a concurrent transaction. Do not process it
        // twice in the same phase; the next scheduled run starts from root.
        if(seenCandidates.has(candidate.id))continue;
        seenCandidates.add(candidate.id);result.candidates++;
        try{
          const outcome=await args.transition(candidate,phase);
          if(outcome==="transitioned")result.transitioned++;
          else if(outcome==="stale")result.stale++;
          else if(outcome==="blocked"){result.blocked++;args.report(phase,"binding_blocked",candidate.id);}
          else throw new Error("INVALID_ROOM_RENTAL_TRANSITION_OUTCOME");
        }catch(error){result.failures++;args.report(phase,"transition_failed",candidate.id,safeErrorName(error));}
      }
      if(page.length<ROOM_RENTAL_LIFECYCLE_PAGE_SIZE){result.scanComplete=true;break;}
    }
  }
  return results;
}
