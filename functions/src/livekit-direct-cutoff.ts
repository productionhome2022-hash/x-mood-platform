import {createHash} from "node:crypto";
import {APPROVED_CALL_RESOURCES} from "./approved-call-provider-admission";
import {LIVEKIT_JOIN_ENDPOINT} from "./livekit-join-token-adapter";
import {areDirectCallParticipantsEligible} from "./room-call-policy";
import {isMemberAccountInGoodStanding} from "./member-access";
import {evaluateCallParticipantEntitlements} from "./call-entitlements";
import {isCallMemberBusyInSession} from "./call-signaling";

const resource=APPROVED_CALL_RESOURCES.livekit;
type Doc=Record<string,unknown>;
type Tx={get(path:string):Promise<Doc|null>;set(path:string,value:Doc):void};
type Store={runTransaction<T>(work:(tx:Tx)=>Promise<T>):Promise<T>};
const obj=(x:unknown):x is Doc=>!!x&&typeof x==="object"&&!Array.isArray(x);
const safe=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>0;
const ref=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const callIdOk=(x:unknown):x is string=>ref(x)&&x.length>=16&&x.length<=80;
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const sid=(x:unknown):x is string=>typeof x==="string"&&/^RM_[A-Za-z0-9_-]{1,100}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const equal=(a:unknown,b:unknown)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const deny=():never=>{throw Error("LIVEKIT_DIRECT_CUTOFF_DENIED");};
export type DirectCutoffPlan={
  callId:string;providerResourceId:string;endpoint:string;roomId:string;roomSid:string;
  participantIds:string[];expiresAtMs:number;startByMs:number;maxLatencyMs:number;
  providerClockSkewMs:number;quotaPeriodId:string;controlReservationRef:string;
  controlPolicyRef:string;accountReadbackRef:string;capacityEvidenceRef:string;capacityValidUntilMs:number;
};
const planFields=["callId","providerResourceId","endpoint","roomId","roomSid","participantIds","expiresAtMs","startByMs",
  "maxLatencyMs","providerClockSkewMs","quotaPeriodId","controlReservationRef","controlPolicyRef","accountReadbackRef","capacityEvidenceRef","capacityValidUntilMs"] as const;
const flags=["actualAccountReadbackVerified","noPaymentMethod","noDebt","noPaidAddons","noUpgrade","noOverage",
  "roomIdentityVerified","autoCreateDisabled","roomNeverReused","noHiddenOrExternalParticipants",
  "noOtherRoomIssuance","restrictedRoomBrokerVerified","explicitRevocationVerified","refreshCutoffVerified",
  "providerClockBoundVerified","atomicCapacityReserved","independentReadbackReserved","runtimeDeadlineVerified"] as const;
function validPlan(p:unknown):p is DirectCutoffPlan & Doc {
 if(!obj(p)||!callIdOk(p.callId)||p.providerResourceId!==resource.resourceId||p.endpoint!==LIVEKIT_JOIN_ENDPOINT||
   !uuid(p.roomId)||!sid(p.roomSid)||!Array.isArray(p.participantIds)||p.participantIds.length!==2||
   !p.participantIds.every(uuid)||new Set(p.participantIds).size!==2||p.participantIds.includes(p.roomId)||
   !safe(p.expiresAtMs)||!safe(p.capacityValidUntilMs)||p.capacityValidUntilMs<p.expiresAtMs+600000||!safe(p.startByMs)||!safe(p.maxLatencyMs)||p.maxLatencyMs>10000||
   p.startByMs!==p.expiresAtMs-p.maxLatencyMs||!Number.isSafeInteger(p.providerClockSkewMs)||(p.providerClockSkewMs as number)<0||
   (p.providerClockSkewMs as number)>2000||
   ![p.quotaPeriodId,p.controlReservationRef,p.controlPolicyRef,p.accountReadbackRef,p.capacityEvidenceRef].every(ref))return false;
 return true;
}
export function cutoffPlanDigest(p:DirectCutoffPlan):string{
 if(!validPlan(p))return deny();
 return createHash("sha256").update(JSON.stringify(planFields.map(k=>p[k]))).digest("hex");
}
/** Validate a separate genuine control-capacity reservation before reserving
 * participant/byte quota. This is a contract, not actual provider proof.
 * Must originate from the server-only account and atomic capacity authority.
 */
export function requireDirectCutoffPlan(raw:Doc|null,expected:{callId:string;roomId:string;participantIds:string[];
  expiresAtMs:number;quotaPeriodId:string;cutoffEnforcedRef:string},now:number):DirectCutoffPlan{
 if(!obj(raw)||!validPlan(raw)||!safe(now)||raw.plan!=="Build"||!flags.every(k=>raw[k]===true)||
   raw.callId!==expected.callId||raw.roomId!==expected.roomId||!equal(raw.participantIds,expected.participantIds)||
   raw.expiresAtMs!==expected.expiresAtMs||raw.quotaPeriodId!==expected.quotaPeriodId||raw.controlPolicyRef!==expected.cutoffEnforcedRef||
   !safe(raw.observedAtMs)||raw.observedAtMs>now||now-raw.observedAtMs>30000||
   !safe(raw.validUntilMs)||raw.validUntilMs<raw.expiresAtMs||now>=raw.startByMs||
   !safe(raw.capacityValidUntilMs)||raw.capacityValidUntilMs<raw.expiresAtMs+600000||
   !safe(raw.removeOperationsReserved)||raw.removeOperationsReserved<2||
   !safe(raw.independentObservationsReserved)||raw.independentObservationsReserved<2)return deny();
 // Store only opaque immutable identifiers/bounds, not credentials or PII.
 return Object.freeze(Object.fromEntries(planFields.map(k=>[k,k==="participantIds"?[...raw.participantIds]:raw[k]]))) as DirectCutoffPlan;
}
// Only a digest of the canonical pair/chat/mode is retained alongside the
// existing opaque provider plan. A changed canonical call may never silently
// redirect cutoff to other participants or strand an established old room.
const uid=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=128&&!v.includes("/");
export function directAuthorityDigest(call:Doc|null):string|null{
 if(!call||!callIdOk(call.callId)||call.scope!=="direct"||(call.mode!=="audio"&&call.mode!=="video")||
   !uid(call.callerUid)||!uid(call.targetId)||!Array.isArray(call.participantUids)||call.participantUids.length!==2||
   !call.participantUids.every(uid)||new Set(call.participantUids).size!==2||!call.participantUids.includes(call.callerUid))return null;
 return createHash("sha256").update(JSON.stringify(["xmood-direct-authority-v1",call.callId,call.scope,call.mode,call.callerUid,call.targetId,call.participantUids])).digest("hex");
}
const modeItems={audio:["voice_call_24h","voice_call_7d","voice_call_30d"],video:["video_call_24h","video_call_7d","video_call_30d"]};
function canonicalDeadline(call:Doc):number|null{
 const raw=call.maxDurationEndsAt;
 if(raw===undefined||raw===null)return Number.MAX_SAFE_INTEGER;
 try{const t=obj(raw)&&typeof raw.toMillis==="function"?(raw.toMillis as ()=>number)():raw;return safe(t)?t:null;}catch{return null;}
}
/** Active provider media must remain authorized, not merely have had a valid
 * initial token. Exact same canonical checks as direct join, within the
 * reservation-closing transaction. Authority absence or mismatch closes the
 * old immutable provider plan, never remaps it. No collection scan. */
async function directAuthorityStillValid(tx:Tx,r:Doc,call:Doc|null,p:DirectCutoffPlan,now:()=>number,started:number):Promise<boolean>{
 const digest=directAuthorityDigest(call);
 if(!call||!digest||r.directAuthorityDigest!==digest||call.callId!==p.callId||call.status!=="accepted"||
  call.lockCollectionVersion!==2||call.mediaPlaneEnvironment==="emulator")return false;
 const members=call.participantUids as string[],caller=call.callerUid as string,peer=members.find(x=>x!==caller)!;
 if(!Array.isArray(call.acceptedUids)||!call.acceptedUids.every(x=>members.includes(x))||!call.acceptedUids.includes(peer)||
  !Array.isArray(call.leftUids)||call.leftUids.length!==0||!Array.isArray(call.rejectedUids)||call.rejectedUids.length!==0)return false;
 const mode=call.mode as "audio"|"video";
 const [profiles,locks,legacy,consents,entitlements,chat]=await Promise.all([
  Promise.all(members.map(x=>tx.get("users/"+x))),
  Promise.all(members.map(x=>tx.get("activeDirectCallMemberLocks/"+x))),
  Promise.all(members.map(x=>tx.get("activeCallMemberLocks/"+x))),
  Promise.all(members.map(x=>tx.get("callSessions/"+p.callId+"/providerConsents/"+x))),
  Promise.all(members.map(async x=>Promise.all(modeItems[mode].map(async itemId=>({itemId,data:await tx.get("users/"+x+"/entitlements/"+itemId)}))))),
  tx.get("directChats/"+String(call.targetId)),
 ]);
 const other=await Promise.all(legacy.map(l=>l&&callIdOk(l.callId)&&l.callId!==p.callId?tx.get("callSessions/"+l.callId):Promise.resolve(null)));
 const checked=now(),deadline=canonicalDeadline(call);
 if(!safe(checked)||checked<started||deadline===null||p.expiresAtMs>deadline||checked>=deadline||
  !chat||!areDirectCallParticipantsEligible(caller,peer,chat.participantUids,profiles[members.indexOf(caller)],profiles[members.indexOf(peer)])||
  profiles.some(x=>!x||x.profileCompleted!==true||!isMemberAccountInGoodStanding(x,checked))||
  locks.some(x=>!x||x.callId!==p.callId||x.status!=="active")||
  other.some((x,i)=>x&&x.scope==="direct"&&isCallMemberBusyInSession(members[i],x))||
  consents.some((x,i)=>!x||x.uid!==members[i]||x.callId!==p.callId||x.provider!=="livekit"||x.providerResourceId!==resource.resourceId||
   x.consented!==true||!safe(x.expiresAtMs)||x.expiresAtMs<p.expiresAtMs||x.expiresAtMs<=checked)||
  !evaluateCallParticipantEntitlements(members,mode,new Map(members.map((x,i)=>[x,entitlements[i]])),checked).allowed)return false;
 return true;
}
type Attempt={identity:string;operationId:string;state:"pending"|"attempted";attemptedAtMs?:number;revokeTokenTs?:number;effectReturnedAtMs?:number};
type Closure={planDigest:string;closedAtMs:number;attempts:Attempt[];observationAttemptedAtMs?:number;verified?:Doc};
type Effect={providerResourceId:string;roomId:string;roomSid:string;identity:string;operationId:string;revokeTokenTs:number;
  controlReservationRef:string;controlPolicyRef:string;capacityEvidenceRef:string;attemptedAtMs:number};
function operation(p:DirectCutoffPlan,identity:string){return createHash("sha256").update(JSON.stringify(["xmood-livekit-cutoff-v1",p.providerResourceId,p.roomSid,p.roomId,identity])).digest("hex");}
function quotaHeld(r:Doc,ledger:Doc,p:DirectCutoffPlan){
 const reservation=r.reservation;
 if(!obj(reservation)||!obj(reservation.ledger)||!obj(reservation.quota)||!obj(reservation.ledger.reserved)||!obj(ledger.reserved)||
   ledger.provider!=="livekit"||ledger.quotaPeriodId!==p.quotaPeriodId||reservation.ledger.provider!=="livekit"||
   reservation.ledger.quotaPeriodId!==p.quotaPeriodId||!Array.isArray(ledger.reservationIds)||!ledger.reservationIds.includes(p.callId))return false;
 // Other reservations may have reconciled since this one was committed.
 // Do not require the old account aggregate to remain unchanged; require
 // the exact ID plus its own quota under the trusted atomic ledger invariant.
 const current=ledger.reserved,committed=reservation.ledger.reserved,quota=reservation.quota;
 return ["participantSeconds","downstreamBytes","micros","hosts","viewers","hls"].every(k=>
   Number.isSafeInteger(current[k])&&Number.isSafeInteger(committed[k])&&Number.isSafeInteger(quota[k])&&
   Number(quota[k])>=0&&Number(committed[k])>=Number(quota[k])&&Number(current[k])>=Number(quota[k]));
}
function validClosure(c:unknown,p:DirectCutoffPlan):c is Closure{
 if(!obj(c)||c.planDigest!==cutoffPlanDigest(p)||!safe(c.closedAtMs)||!Array.isArray(c.attempts)||c.attempts.length!==2)return false;
 if(c.observationAttemptedAtMs!==undefined&&(!safe(c.observationAttemptedAtMs)||c.observationAttemptedAtMs<c.closedAtMs))return false;
 if(c.verified!==undefined&&(!obj(c.verified)||!safe(c.observationAttemptedAtMs)||!ref(c.verified.evidenceRef)||
   !safe(c.verified.observedAtMs)||c.verified.observedAtMs<c.observationAttemptedAtMs||
   !safe(c.verified.mediaCeasedAtMs)||c.verified.mediaCeasedAtMs>c.verified.observedAtMs||
   c.verified.mediaCeasedAtMs<c.closedAtMs||c.attempts.some(a=>!obj(a)||a.state!=="attempted"||!safe(a.effectReturnedAtMs)||a.effectReturnedAtMs>Number(c.observationAttemptedAtMs))||c.verified.deadlineMissed!==(c.verified.mediaCeasedAtMs>p.expiresAtMs)))return false;
 return c.attempts.every((a,i)=>obj(a)&&a.identity===p.participantIds[i]&&a.operationId===operation(p,p.participantIds[i])&&
   (a.state==="pending"?(a.attemptedAtMs===undefined&&a.revokeTokenTs===undefined&&a.effectReturnedAtMs===undefined):
     a.state==="attempted"&&safe(a.attemptedAtMs)&&a.attemptedAtMs>=Number(c.closedAtMs)&&safe(a.revokeTokenTs)&&
     (a.effectReturnedAtMs===undefined||safe(a.effectReturnedAtMs)&&a.effectReturnedAtMs>=a.attemptedAtMs)));
}
type Result={status:string;liveAuthorized:false;quotaReleased:false};
const result=(status:string):Result=>({status,liveAuthorized:false,quotaReleased:false});
/** Local direct-call cutoff controller. Never signs a token, opens/deletes a
 * room, changes canonical CALLS state or contacts providers. A trusted
 * constrained backend broker must re-read exact room SID before removal,
 * validate durable attempt/operation, and release no broad credentials.
 */
export function createIsolatedLiveKitDirectCutoff(options?:{
 mode:string;store:Store;now:()=>number;
 authorize:(callId:string,proof:unknown)=>Promise<boolean>;
 removeExact:(effect:Readonly<Effect>)=>Promise<void>;
 readIndependentClosure:(query:Readonly<{plan:DirectCutoffPlan;closure:Closure}>)=>Promise<Doc|null>;
 attention:(callId:string,reason:string)=>Promise<void>;
}){
 return async function run(callId:string,proof:unknown):Promise<Result>{
  if(!options||options.mode!=="isolated_test"||!options.store||!callIdOk(callId)||
    !await options.authorize(callId,proof))return deny();
  const {store,now,removeExact,readIndependentClosure,attention}=options;
  const path="callProviderReservations/"+callId;
  // Same reservation read by every join: close issuance atomically BEFORE
  // any revocation. No caller-supplied identity, room or revocation cutoff.
  const closed=await store.runTransaction(async tx=>{
   const [r,call,ledger]=await Promise.all([tx.get(path),tx.get("callSessions/"+callId),tx.get("callProviderQuotaLedgers/"+resource.resourceId)]);
   const clock=now(),p=r?.directCutoffPlan;
   if(!r||!ledger||!validPlan(p)||!safe(clock)||p.callId!==callId||r.callId!==callId||
     r.providerResourceId!==p.providerResourceId||r.roomId!==p.roomId||r.expiresAtMs!==p.expiresAtMs||
     r.directCutoffDigest!==cutoffPlanDigest(p)||!safe(r.lastAuthorizedAtMs)||r.lastAuthorizedAtMs>clock||
     !quotaHeld(r,ledger,p))return deny();
   if(r.cutoff!==undefined&&r.cutoff!==null){
    if(!validClosure(r.cutoff,p))return deny();
    return {p,c:r.cutoff};
   }
   // When due, cutoff must not depend on continued availability of user
   // records. For early revocation, check exact committed authority, not a
   // generic consent flag. Old reservations lacking the authority digest
   // conservatively close the already-reserved opaque room; never rebind it.
   const stillAuthorized=clock<p.startByMs&&await directAuthorityStillValid(tx,r,call,p,now,clock);
   const closedAtMs=now();
   if(!safe(closedAtMs)||closedAtMs<clock)return deny();
   if(stillAuthorized&&closedAtMs<p.startByMs)return null;
   // The existing reservation remains held even if a call's UI closed.
   const c:Closure={planDigest:cutoffPlanDigest(p),closedAtMs,
     attempts:p.participantIds.map(identity=>({identity,operationId:operation(p,identity),state:"pending"}))};
   tx.set(path,{...r,cutoff:c});return {p,c};
  });
  if(!closed)return result("not-due");
  if(closed.c.verified)return result("independent-closure-recorded");
  if(now()>=closed.p.expiresAtMs)await attention(callId,"cutoff-deadline-open");
  for(let i=0;i<2;i++){
   const effect=await store.runTransaction(async tx=>{
    const [r,ledger]=await Promise.all([tx.get(path),tx.get("callProviderQuotaLedgers/"+resource.resourceId)]),clock=now();
    if(!ledger||!r||!quotaHeld(r,ledger,closed.p)||!safe(clock)||clock>=closed.p.capacityValidUntilMs||!validPlan(r.directCutoffPlan)||cutoffPlanDigest(r.directCutoffPlan)!==cutoffPlanDigest(closed.p)||
      !validClosure(r.cutoff,closed.p)||r.cutoff.verified||r.cutoff.attempts[i].state!=="pending")return null;
    const c=r.cutoff,p=closed.p;
    // Explicit provider cutoff avoids default minute-long grace. Bound
    // observed max provider clock skew and choose next second strictly past
    // latest possible token nbf before effect. Provider requires +/-60s.
    // Include the maximum claim-to-dispatch delay and accepted total
    // provider cutoff latency so a refresh between fence and removal cannot
    // fall beyond the revocation cutoff. Broker must verify this at effect.
    const revokeTokenTs=Math.floor(clock/1000)+1+Math.ceil((p.providerClockSkewMs+5000+p.maxLatencyMs)/1000);
    const a:Attempt={...c.attempts[i],state:"attempted",attemptedAtMs:clock,revokeTokenTs};
    const attempts=c.attempts.map((v,j)=>j===i?a:v);
    tx.set(path,{...r,cutoff:{...c,attempts}});
    return {providerResourceId:p.providerResourceId,roomId:p.roomId,roomSid:p.roomSid,identity:a.identity,
      operationId:a.operationId,revokeTokenTs,controlReservationRef:p.controlReservationRef,controlPolicyRef:p.controlPolicyRef,
      capacityEvidenceRef:p.capacityEvidenceRef,attemptedAtMs:clock};
   });
   if(!effect)continue;
   // Broker MUST independently verify exact SID and current durable effect
   // fence; no blanket roomCreate/roomList/roomAdmin token escapes.
   const n=now();
   if(!safe(n)||n<effect.attemptedAtMs||n-effect.attemptedAtMs>5000){
    await attention(callId,"cutoff-effect-fenced-but-not-dispatched");continue;
   }
   try{await removeExact(Object.freeze(effect));}catch{await attention(callId,"cutoff-effect-uncertain");}
   // A method returning does not establish success. Record only the fact it
   // returned/threw, to avoid racing independent readback with in-flight IO.
   await store.runTransaction(async tx=>{
    const r=await tx.get(path),clock=now();
    if(!r||!safe(clock)||!validClosure(r.cutoff,closed.p))return;
    const c=r.cutoff,a=c.attempts[i];
    if(a.operationId!==effect.operationId||a.attemptedAtMs!==effect.attemptedAtMs||a.effectReturnedAtMs!==undefined||clock<a.attemptedAtMs!)return;
    tx.set(path,{...r,cutoff:{...c,attempts:c.attempts.map((v,j)=>j===i?{...a,effectReturnedAtMs:clock}:v)}});
   });
  }
  const current=await store.runTransaction(async tx=>{
   const [r,ledger]=await Promise.all([tx.get(path),tx.get("callProviderQuotaLedgers/"+resource.resourceId)]),clock=now();
   if(!r||!ledger||!quotaHeld(r,ledger,closed.p)||!safe(clock)||clock>=closed.p.capacityValidUntilMs||r.directCutoffDigest!==cutoffPlanDigest(closed.p)||!validPlan(r.directCutoffPlan)||
      cutoffPlanDigest(r.directCutoffPlan)!==cutoffPlanDigest(closed.p)||!validClosure(r.cutoff,closed.p)||r.cutoff.verified||
      r.cutoff.observationAttemptedAtMs!==undefined||r.cutoff.attempts.some(a=>a.state!=="attempted"||!safe(a.effectReturnedAtMs)))return null;
   const c={...r.cutoff,observationAttemptedAtMs:clock};
   tx.set(path,{...r,cutoff:c});return c;
  });
  if(!current||current.attempts.some(a=>a.state!=="attempted"))return result("cutoff-unconfirmed");
  // No transport success or token expiry establishes media ceased/rejoin
  // impossible. Independent exact readback is mandatory, including refreshed
  // token revocation and no external room creation/identity reuse.
  let e:Doc|null;
  try{
   // Do not share mutable authoritative snapshots with an injected adapter.
   const observed=await readIndependentClosure(Object.freeze(structuredClone({plan:closed.p,closure:current})));
   e=observed?structuredClone(observed):null;
  }
  catch{e=null;}
  const n=now(),latest=current.observationAttemptedAtMs;
  const p=closed.p;
  if(!e||!safe(n)||!safe(e.observedAtMs)||e.observedAtMs<latest||e.observedAtMs>n||n-e.observedAtMs>30000||
    !safe(e.mediaCeasedAtMs)||e.mediaCeasedAtMs>e.observedAtMs||e.mediaCeasedAtMs<current.closedAtMs||
    e.providerResourceId!==p.providerResourceId||e.roomId!==p.roomId||e.roomSid!==p.roomSid||
    !equal(e.participantIds,p.participantIds)||!equal(e.operationIds,current.attempts.map(a=>a.operationId))||
    !equal(e.revocationCutoffs,current.attempts.map(a=>a.revokeTokenTs))||
    e.controlReservationRef!==p.controlReservationRef||!ref(e.evidenceRef)||
    !["independentAuthorizedReadback","noActiveMedia","noHiddenParticipants","allRefreshTokensRejected","noRejoin",
       "autoCreateDisabled","roomNeverReused","noOtherIssuance"].every(k=>e![k]===true)){
   await attention(callId,"cutoff-unconfirmed");return result("cutoff-unconfirmed");
  }
  const verified=await store.runTransaction(async tx=>{
   const r=await tx.get(path);
   if(!r||r.directCutoffDigest!==cutoffPlanDigest(p)||!validPlan(r.directCutoffPlan)||cutoffPlanDigest(r.directCutoffPlan)!==cutoffPlanDigest(p)||!validClosure(r.cutoff,p)||r.cutoff.planDigest!==current.planDigest||r.cutoff.observationAttemptedAtMs!==current.observationAttemptedAtMs||
     !r.cutoff.attempts.every((a,i)=>a.operationId===current.attempts[i].operationId&&a.attemptedAtMs===current.attempts[i].attemptedAtMs&&a.revokeTokenTs===current.attempts[i].revokeTokenTs))return false;
   if(r.cutoff.verified)return true;
   // Content-free evidence; no bearer tokens, participant PII or provider raw payload.
   tx.set(path,{...r,cutoff:{...r.cutoff,verified:{evidenceRef:e!.evidenceRef,observedAtMs:e!.observedAtMs,mediaCeasedAtMs:e!.mediaCeasedAtMs,
     deadlineMissed:Number(e!.mediaCeasedAtMs)>p.expiresAtMs}}});return true;
  });
  if(!verified)return result("cutoff-unconfirmed");
  if(Number(e.mediaCeasedAtMs)>p.expiresAtMs)await attention(callId,"cutoff-deadline-missed");
  // Occupancy and financial reconciliation remain separate; never release
  // reserved capacity, settle wallet or modify user call status here.
  return result("independent-closure-recorded");
 };
}
