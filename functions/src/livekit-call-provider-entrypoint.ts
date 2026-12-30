import { createHash } from "node:crypto";
import { requireDirectCutoffPlan, cutoffPlanDigest, directAuthorityDigest } from "./livekit-direct-cutoff";
import { groupCutoffAuthorityDigest, groupCutoffPlanDigest, requireGroupCutoffPlan, stageGroupCutoffJoin } from "./livekit-group-cutoff";
import { APPROVED_CALL_RESOURCES, reserveApprovedCallProvider } from "./approved-call-provider-admission";
import { assertIsolatedLiveKitJoinAdmission, issueIsolatedLiveKitJoinToken, LIVEKIT_JOIN_ENDPOINT } from "./livekit-join-token-adapter";
import { areDirectCallParticipantsEligible, areRoomCallProfilesEligible, associatedRoomCallParticipants, hasExactRoomCallRentalBinding, roomCallRentalDeadline } from "./room-call-policy";
import { isMemberAccountInGoodStanding } from "./member-access";
import { evaluateCallParticipantEntitlements } from "./call-entitlements";
import { isCallMemberBusyInSession } from "./call-signaling";
import { GROUP_AUDIO_CALL_DURATION_MS, GROUP_VIDEO_CALL_DURATION_MS } from "./call-usage-policy";

/** APPROVED-009 §§12.6.9–.25: internal callable-shaped orchestration.
 * No public callable exported, no Firebase/LiveKit SDK imports or production
 * operation. Proposed server-only records are not asserted to exist. The
 * injected store must provide atomic serializable transactions (all reads
 * before writes). A production adapter requires independent acceptance.
 */
type Tx = {
  get(path: string): Promise<Record<string, unknown> | null>;
  create(path: string, value: Record<string, unknown>): void;
  set(path: string, value: Record<string, unknown>): void;
};
type Store = { runTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> };
type SignerArgs = NonNullable<Parameters<typeof issueIsolatedLiveKitJoinToken>[0]>;
type Committed = NonNullable<SignerArgs["record"]>;
type Evidence = Committed["evidence"];
type Bounds = Committed["bounds"];
type Ledger = Committed["priorLedger"];
type Reservation = Committed["reservation"];
type Room = Committed["room"];
type Request = { auth?: { uid?: string } | null; app?: { appId?: string } | null; data?: unknown };
const webApp = "1:697303475139:web:8869603bda6f1a3c3ed376";
const resource = APPROVED_CALL_RESOURCES.livekit;
const deny = (): never => { throw Error("CALL_PROVIDER_ENTRYPOINT_DENIED"); };
const uidOk = (v: unknown): v is string => typeof v==="string" && v.length>0 && v.length<=128 && !v.includes("/");
const callOk = (v: unknown): v is string => typeof v==="string" && /^[A-Za-z0-9_-]{16,80}$/.test(v);
const timeOk = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number)>=0;
const refOk = (v: unknown): v is string => typeof v==="string" && !!v.trim();
const exact = (a: unknown,b: unknown) => Array.isArray(a) && Array.isArray(b) && a.length===b.length && a.every((v,i)=>v===b[i]);
const opaque = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const lockPath = (scope:"direct"|"room",uid:string) =>
  (scope==="room"?"activeRoomGroupCallMemberLocks/":"activeDirectCallMemberLocks/")+uid;
const idsByMode={audio:["voice_call_24h","voice_call_7d","voice_call_30d"],video:["video_call_24h","video_call_7d","video_call_30d"]};
const object = (v: unknown): v is Record<string,unknown> => !!v && typeof v==="object" && !Array.isArray(v);

export function createIsolatedLiveKitCallAccessHandler(options?: {
  mode: string; store: Store; now:()=>number; fixtureSigningKey:Buffer;
}) {
  return async function handle(request: Request) {
    // Production is blocked BEFORE any credentials, Firestore access, or
    // dependency invocation. No caller field or env flag can open it.
    if (!options || options.mode!=="isolated_test" || !options.store || !Buffer.isBuffer(options.fixtureSigningKey) || options.fixtureSigningKey.length<32) return deny();
    const uid=request.auth?.uid;
    if (!uidOk(uid) || request.app?.appId!==webApp || !object(request.data) ||
        Object.keys(request.data).join(",")!=="callId" || !callOk(request.data.callId)) return deny();
    const callId=request.data.callId;
    const now=options.now();
    if (!timeOk(now)) return deny();
    const reservationPath="callProviderReservations/"+callId;
    const ledgerPath="callProviderQuotaLedgers/"+resource.resourceId;
    const admission=await options.store.runTransaction(async tx=>{
      const [call,binding,evidenceRaw,ledgerRaw,previous] = await Promise.all([
        tx.get("callSessions/"+callId),tx.get("callProviderBindings/"+callId),
        tx.get("callProviderResourceEvidence/"+resource.resourceId),tx.get(ledgerPath),tx.get(reservationPath),
      ]);
      if (!call || !binding || !evidenceRaw || !ledgerRaw ||
          call.callId!==callId || call.status!=="accepted" || call.lockCollectionVersion!==2 ||
          call.mediaPlaneEnvironment==="emulator" ||
          (call.scope!=="direct" && call.scope!=="room") ||
          (call.mode!=="audio" && call.mode!=="video") ||
          !uidOk(call.callerUid) || !uidOk(call.targetId) ||
          !Array.isArray(call.participantUids) || !call.participantUids.every(uidOk) ||
          new Set(call.participantUids).size!==call.participantUids.length ||
          ![call.acceptedUids,call.leftUids,call.rejectedUids].every(list=>Array.isArray(list) && list.every(x=>uidOk(x) && (call.participantUids as string[]).includes(x))) ||
          !binding || binding.callId!==callId || binding.provider!=="livekit" || binding.providerResourceId!==resource.resourceId ||
          binding.scope!==call.scope || binding.mode!==call.mode || !exact(binding.participantUids,call.participantUids) ||
          !refOk(binding.verificationRef) || !object(binding.room) || !object(binding.bounds) ||
          !Array.isArray(binding.participantBindings) || !timeOk(binding.expiresAtMs) || binding.expiresAtMs<=now) return deny();
      const scope=call.scope,mode=call.mode,callerUid=call.callerUid,participants=call.participantUids as string[];
      const accepted=call.acceptedUids as string[],left=call.leftUids as string[],rejected=call.rejectedUids as string[];
      const active=scope==="room"?associatedRoomCallParticipants(callerUid,participants,rejected,left,mode):
        (participants.length===2 && participants.includes(callerUid) && left.length===0 && rejected.length===0 ? participants:null);
      if (!active || !active.includes(uid) || (uid!==callerUid && !accepted.includes(uid)) ||
          !accepted.some(x=>x!==callerUid && active.includes(x))) return deny();
      const room=binding.room as unknown as Room, bounds=binding.bounds as unknown as Bounds;
      const evidence=evidenceRaw as unknown as Evidence,currentLedger=ledgerRaw as unknown as Ledger;
      const expiresAtMs=binding.expiresAtMs;
      // The separate verified provider cutoff can never extend a canonical deadline.
      const canonicalDeadline=call.maxDurationEndsAt;
      const serverMillis=(v:unknown):number|null=>{
        try{const t=object(v)&&typeof v.toMillis==="function"?(v.toMillis as ()=>number)():v;return timeOk(t)?t:null;}catch{return null;}
      };
      const d=serverMillis(canonicalDeadline);
      if (canonicalDeadline!==undefined && canonicalDeadline!==null && (d===null||expiresAtMs>d||d<=now)) return deny();
      // Once the trusted internal media provider starts the group duration,
      // require the exact signed clock and fixed constitution deadline. A
      // partially persisted, extended or untrusted duration cannot reset it.
      if(scope==="room"&&(call.connectedAt!==undefined&&call.connectedAt!==null ||
          canonicalDeadline!==undefined&&canonicalDeadline!==null || call.durationStartSource!==undefined&&call.durationStartSource!==null)){
        const start=serverMillis(call.connectedAt),duration=mode==="audio"?GROUP_AUDIO_CALL_DURATION_MS:GROUP_VIDEO_CALL_DURATION_MS;
        if(start===null||start>now||d===null||call.durationStartSource!=="signed_media_provider"||d!==start+duration||!timeOk(start+duration))return deny();
      }
      if (room.providerResourceId!==resource.resourceId || room.endpoint!==LIVEKIT_JOIN_ENDPOINT ||
          typeof room.opaqueId!=="string" || !opaque.test(room.opaqueId) || room.precreated!==true ||
          room.autoCreateDisabled!==true || room.maxParticipants!==participants.length ||
          !refOk(room.readbackRef) || !timeOk(room.observedAtMs) || room.observedAtMs>now || now-room.observedAtMs>30000 ||
          room.cutoffEnforcedRef!==bounds.cutoffEnforcedRef || bounds.cutoffAtMs!==expiresAtMs ||
          binding.participantBindings.length!==participants.length ||
          !binding.participantBindings.every(x=>object(x) && participants.includes(x.uid as string) &&
            typeof x.opaqueId==="string" && opaque.test(x.opaqueId) && x.opaqueId!==room.opaqueId) ||
          new Set(binding.participantBindings.map(x=>x.uid)).size!==participants.length ||
          new Set(binding.participantBindings.map(x=>x.opaqueId)).size!==participants.length) return deny();
      // Pending invitees reserve capacity and membership but are not yet media
      // participants. Their lack of consent cannot authorize them or be coerced.
      const consenting=active.filter(x=>x===callerUid || accepted.includes(x));
      const [profiles,locks,legacyLocks,consents,entitlements,chatOrRoom,rental,members] = await Promise.all([
        Promise.all(active.map(x=>tx.get("users/"+x))),
        Promise.all(active.map(x=>tx.get(lockPath(scope,x)))),
        Promise.all(active.map(x=>tx.get("activeCallMemberLocks/"+x))),
        Promise.all(consenting.map(x=>tx.get("callSessions/"+callId+"/providerConsents/"+x))),
        Promise.all(active.map(async x=>Promise.all(idsByMode[mode].map(async itemId=>({
          itemId,data:await tx.get("users/"+x+"/entitlements/"+itemId),
        }))))),
        tx.get((scope==="room"?"rooms/":"directChats/")+call.targetId),
        scope==="room" && uidOk(call.rentalId)?tx.get("roomRentals/"+call.rentalId):Promise.resolve(null),
        scope==="room"?Promise.all(active.map(x=>tx.get("rooms/"+call.targetId+"/members/"+x))):Promise.resolve([]),
      ]);
      if (locks.some(lock=>!lock || lock.callId!==callId || lock.status!=="active") ||
          consents.some((c,i)=>!c || c.uid!==consenting[i] || c.callId!==callId || c.provider!=="livekit" ||
            c.providerResourceId!==resource.resourceId || c.consented!==true || !timeOk(c.expiresAtMs) || c.expiresAtMs<expiresAtMs) ||
          !evaluateCallParticipantEntitlements(active,mode,new Map(active.map((x,i)=>[x,entitlements[i]])),now).allowed) return deny();
      const legacyCalls=await Promise.all(legacyLocks.map(lock=>lock && callOk(lock.callId) && lock.callId!==callId ? tx.get("callSessions/"+lock.callId):Promise.resolve(null)));
      if (legacyCalls.some((other,i)=>other && other.scope===scope && isCallMemberBusyInSession(active[i],other))) return deny();
      // Provider group binding must independently identify the canonical
      // room/rental/owner, not only a same-sized roster. The room remains
      // the internal CALLS authority; never infer authority from provider ID.
      let groupAuthority: {roomId:string;rentalId:string;ownerUid:string;callerUid:string}|null=null;
      if (scope==="room") {
        const rentalDeadline=roomCallRentalDeadline(call.targetId,call.rentalId,chatOrRoom,rental,now);
        const authority=binding.canonicalRoom;
        if (rentalDeadline===null||expiresAtMs>rentalDeadline||!object(authority)||authority.sourceVerified!==true||
            authority.roomId!==call.targetId||authority.rentalId!==call.rentalId||authority.callerUid!==callerUid||!uidOk(authority.ownerUid)||
            authority.ownerUid!==chatOrRoom?.ownerUid||authority.ownerUid!==rental?.ownerUid||
            !uidOk(call.rentalId)||!uidOk(call.targetId)||
            members.some((m,i)=>!m||m.uid!==active[i]||m.role==="guest") || !areRoomCallProfilesEligible(callerUid,active,profiles.map((p,i)=>({uid:active[i],exists:!!p,data:p})),now)) return deny();
        groupAuthority={roomId:call.targetId,rentalId:call.rentalId,ownerUid:authority.ownerUid,callerUid};
      } else {
        const peer=participants.find(x=>x!==callerUid);
        const callerIndex=active.indexOf(callerUid),peerIndex=active.indexOf(peer??"");
        if (!peer || !chatOrRoom || profiles.some(p=>!p || p.profileCompleted!==true || !isMemberAccountInGoodStanding(p,now)) ||
            !areDirectCallParticipantsEligible(callerUid,peer,chatOrRoom.participantUids,profiles[callerIndex],profiles[peerIndex])) return deny();
      }
      const session:Committed["session"]={id:callId,provider:"livekit",scope,mode,participantCount:participants.length,
        viewers:0,useHls:false,expiresAtMs,appCheckVerified:true,firebaseAuthVerified:true,memberEligible:true,
        membershipVerified:true,consentVerified:true,scopeAuthorized:true,privateAccessVerified:true,sovereignSessionAccepted:true,requestedFeatures:[]};
      // Reservation must not become a license to remap the provider identity
      // or alter the bound session/capacity/deadline after first issuance.
      const participantBindings=binding.participantBindings as unknown as Committed["call"]["participantBindings"];
      const bindingDigest=createHash("sha256").update(JSON.stringify({callId,scope,mode,participants,
        providerResourceId:resource.resourceId,providerRoomId:room.opaqueId,expiresAtMs,
        mappings:participants.map(x=>[x,participantBindings.find(b=>b.uid===x)?.opaqueId]),
        quotaBounds:[bounds.participantSeconds,bounds.downstreamBytes,bounds.micros,bounds.cutoffAtMs,bounds.cutoffEnforcedRef,bounds.tariffRef],
        ...(groupAuthority?{canonicalGroupAuthority:groupAuthority}:{}),
      })).digest("hex");
      const cutoffRaw=await tx.get("callProviderCutoffPlans/"+callId);
      const authorizedAtMs=options.now();
      if(!timeOk(authorizedAtMs)||authorizedAtMs<now||authorizedAtMs>=expiresAtMs)return deny();
      // Both direct and group calls require independently accepted exact
      // control capacity before reservation. Group state is participant-scoped
      // and serializes each issuance with the same cutoff transaction.
      let directCutoffPlan:ReturnType<typeof requireDirectCutoffPlan>|null=null;
      try{if(scope==="direct")directCutoffPlan=requireDirectCutoffPlan(cutoffRaw,{callId,roomId:room.opaqueId,
        participantIds:participants.map(x=>participantBindings.find(b=>b.uid===x)!.opaqueId),expiresAtMs,
        quotaPeriodId:evidence.quotaPeriodId,cutoffEnforcedRef:bounds.cutoffEnforcedRef},authorizedAtMs);}catch{return deny();}
      const directCutoffDigest=directCutoffPlan?cutoffPlanDigest(directCutoffPlan):null;
      const authorityDigest=scope==="direct"?directAuthorityDigest(call):null;
      if(scope==="direct"&&!authorityDigest)return deny();
      const groupAuthorityDigest=scope==="room"?groupCutoffAuthorityDigest(call,binding):null;
      if(scope==="room"&&!groupAuthorityDigest)return deny();
      let groupCutoffPlan:ReturnType<typeof requireGroupCutoffPlan>|null=null;
      let groupCutoffState:ReturnType<typeof stageGroupCutoffJoin>|null=null;
      try{if(scope==="room"){
        groupCutoffPlan=requireGroupCutoffPlan(cutoffRaw,{callId,roomId:room.opaqueId,mode,
          participantIds:participants.map(x=>participantBindings.find(b=>b.uid===x)!.opaqueId),authorityDigest:groupAuthorityDigest!,expiresAtMs,
          quotaPeriodId:evidence.quotaPeriodId,cutoffEnforcedRef:bounds.cutoffEnforcedRef},authorizedAtMs);
        if(previous&&(previous.groupCutoffDigest!==groupCutoffPlanDigest(groupCutoffPlan)||groupCutoffPlanDigest(previous.groupCutoffPlan as ReturnType<typeof requireGroupCutoffPlan>)!==groupCutoffPlanDigest(groupCutoffPlan)))return deny();
        groupCutoffState=stageGroupCutoffJoin(groupCutoffPlan,previous?.groupCutoffState,participantBindings.find(b=>b.uid===uid)!.opaqueId,authorizedAtMs,!previous);
      }}catch{return deny();}
      // Do not issue from a transaction whose authority expired while the
      // exact reads were in flight. All checked data is still in this txn.
      if(!evaluateCallParticipantEntitlements(active,mode,new Map(active.map((x,i)=>[x,entitlements[i]])),authorizedAtMs).allowed||
        profiles.some(p=>!p||!isMemberAccountInGoodStanding(p,authorizedAtMs))||
        authorizedAtMs-room.observedAtMs>30000||authorizedAtMs-evidence.observedAtMs>60000||
        (scope==="room"&&(!hasExactRoomCallRentalBinding(call.targetId,call.rentalId,chatOrRoom,rental,authorizedAtMs)||
         (roomCallRentalDeadline(call.targetId,call.rentalId,chatOrRoom,rental,authorizedAtMs)??0)<expiresAtMs)))return deny();
      let priorLedger:Ledger,reservation:Reservation,committedAtMs:number;
      if (previous) {
        if (previous.callId!==callId || previous.providerResourceId!==resource.resourceId ||
            previous.roomId!==room.opaqueId || previous.expiresAtMs!==expiresAtMs || previous.bindingDigest!==bindingDigest ||
            (previous.cutoff!==undefined&&previous.cutoff!==null)||
            (directCutoffPlan&&(previous.directCutoffDigest!==directCutoffDigest||previous.directAuthorityDigest!==authorityDigest))||
            !object(previous.priorLedger) || !object(previous.reservation) || !timeOk(previous.committedAtMs)) return deny();
        priorLedger=previous.priorLedger as unknown as Ledger;reservation=previous.reservation as unknown as Reservation;committedAtMs=previous.committedAtMs;
      } else {
        priorLedger=currentLedger;
        try { reservation=reserveApprovedCallProvider(session,evidence,priorLedger,bounds,now); } catch {return deny();}
        committedAtMs=now;
      }
      const record:Committed={session,evidence,priorLedger,bounds,reservation,
        currentLedger:previous?currentLedger:reservation.ledger,committedAtMs,committedTransactionRef:reservationPath,
        call:{callId,scope,mode,status:"accepted",callerUid,participantUids:participants,acceptedUids:accepted,leftUids:left,rejectedUids:rejected,
          provider:"livekit",providerResourceId:resource.resourceId,providerRoomId:room.opaqueId,participantBindings},room};
      assertIsolatedLiveKitJoinAdmission({mode:"isolated_test",record,
        principal:{uid,firebaseAuthVerified:true,appCheckVerified:true,currentEligibilityVerified:true,participantConsentVerified:true},nowMs:authorizedAtMs});
      if (!previous) {
        tx.create(reservationPath,{callId,providerResourceId:resource.resourceId,roomId:room.opaqueId,expiresAtMs,bindingDigest,priorLedger,reservation,committedAtMs,
          ...(directCutoffPlan?{directCutoffPlan,directCutoffDigest,directAuthorityDigest:authorityDigest,lastAuthorizedAtMs:authorizedAtMs}: {}),
          ...(groupCutoffPlan?{groupCutoffPlan,groupCutoffDigest:groupCutoffPlanDigest(groupCutoffPlan),groupCutoffState}: {})});
        tx.set(ledgerPath,reservation.ledger as unknown as Record<string,unknown>);
      } else if(directCutoffPlan){
        // Serialize every issuance with cutoff closure in same record. Token
        // nbf is based on this committed clock, not a later signer clock.
        tx.set(reservationPath,{...previous,lastAuthorizedAtMs:authorizedAtMs});
      } else if(groupCutoffPlan){
        tx.set(reservationPath,{...previous,groupCutoffState});
      }
      return {record,authorizedAtMs,directCutoffPlan,groupCutoffPlan};
    });
    // The transaction must actually commit before this line. Never sign/release
    // a token from inside a retryable transaction or from a failed commit.
    const issuedAtMs=options.now();
    if(!timeOk(issuedAtMs)||issuedAtMs<admission.authorizedAtMs||issuedAtMs-admission.authorizedAtMs>5000||issuedAtMs>=admission.record.session.expiresAtMs||
      (admission.directCutoffPlan&&issuedAtMs>=admission.directCutoffPlan.startByMs)||
      (admission.groupCutoffPlan&&issuedAtMs>=admission.groupCutoffPlan.startByMs))return deny();
    return issueIsolatedLiveKitJoinToken({mode:"isolated_test",record:admission.record,
      principal:{uid,firebaseAuthVerified:true,appCheckVerified:true,currentEligibilityVerified:true,participantConsentVerified:true},
      nowMs:admission.authorizedAtMs,fixtureSigningKey:options.fixtureSigningKey});
  };
}
