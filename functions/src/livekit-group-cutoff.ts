import {createHash} from 'node:crypto';
import {APPROVED_CALL_RESOURCES} from './approved-call-provider-admission';
import {LIVEKIT_JOIN_ENDPOINT} from './livekit-join-token-adapter';
import {roomCallRentalDeadline,areRoomCallProfilesEligible} from './room-call-policy';
import {evaluateCallParticipantEntitlements} from './call-entitlements';
import {isMemberAccountInGoodStanding} from './member-access';
import {isCallMemberBusyInSession} from './call-signaling';
import {GROUP_AUDIO_CALL_DURATION_MS,GROUP_VIDEO_CALL_DURATION_MS} from './call-usage-policy';

// Isolated source candidate; external provider authority and runtime evidence
// are NOT implied by this implementation. All transaction paths are exact.
const provider=APPROVED_CALL_RESOURCES.livekit;
type Doc=Record<string,unknown>;
type Tx={get(path:string):Promise<Doc|null>;set(path:string,value:Doc):void};
type Store={runTransaction<T>(work:(tx:Tx)=>Promise<T>):Promise<T>};
const obj=(x:unknown):x is Doc=>!!x&&typeof x==='object'&&!Array.isArray(x);
const safe=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>0;
const ref=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const uid=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=128&&!x.includes('/');
const callIdOk=(x:unknown):x is string=>ref(x)&&x.length>=16&&x.length<=80;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a:unknown,b:unknown)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const deny=():never=>{throw Error('LIVEKIT_GROUP_CUTOFF_DENIED')};
const limit=(m:unknown)=>m==='audio'?5:m==='video'?4:0;
export type GroupCutoffPlan={callId:string;providerResourceId:string;endpoint:string;roomId:string;roomSid:string;mode:'audio'|'video';participantIds:string[];
 authorityDigest:string;expiresAtMs:number;startByMs:number;maxLatencyMs:number;providerClockSkewMs:number;quotaPeriodId:string;
 controlReservationRef:string;controlPolicyRef:string;accountReadbackRef:string;capacityEvidenceRef:string;capacityValidUntilMs:number};
const planKeys=['callId','providerResourceId','endpoint','roomId','roomSid','mode','participantIds','authorityDigest','expiresAtMs','startByMs','maxLatencyMs','providerClockSkewMs','quotaPeriodId','controlReservationRef','controlPolicyRef','accountReadbackRef','capacityEvidenceRef','capacityValidUntilMs'] as const;
const flags=['actualAccountReadbackVerified','noPaymentMethod','noDebt','noPaidAddons','noUpgrade','noOverage','roomIdentityVerified','autoCreateDisabled','roomNeverReused','noHiddenOrExternalParticipants','noOtherRoomIssuance','restrictedRoomBrokerVerified','explicitRevocationVerified','refreshCutoffVerified','providerClockBoundVerified','atomicCapacityReserved','independentReadbackReserved','runtimeDeadlineVerified','participantScopedRemovalVerified','otherAuthorizedParticipantsUnchangedVerified'] as const;
function planValid(p:unknown):p is GroupCutoffPlan&Doc{
 return obj(p)&&callIdOk(p.callId)&&p.providerResourceId===provider.resourceId&&p.endpoint===LIVEKIT_JOIN_ENDPOINT&&uuid(p.roomId)&&typeof p.roomSid==='string'&&/^RM_[A-Za-z0-9_-]{1,100}$/.test(p.roomSid)&&
  limit(p.mode)>0&&Array.isArray(p.participantIds)&&p.participantIds.length>=2&&p.participantIds.length<=limit(p.mode)&&p.participantIds.every(uuid)&&new Set(p.participantIds).size===p.participantIds.length&&!p.participantIds.includes(p.roomId)&&hash(p.authorityDigest)&&
  safe(p.expiresAtMs)&&safe(p.startByMs)&&safe(p.maxLatencyMs)&&p.maxLatencyMs<=10000&&p.startByMs===p.expiresAtMs-p.maxLatencyMs&&
  Number.isSafeInteger(p.providerClockSkewMs)&&Number(p.providerClockSkewMs)>=0&&Number(p.providerClockSkewMs)<=2000&&
  safe(p.capacityValidUntilMs)&&p.capacityValidUntilMs>=p.expiresAtMs+600000&&[p.quotaPeriodId,p.controlReservationRef,p.controlPolicyRef,p.accountReadbackRef,p.capacityEvidenceRef].every(ref);
}
export function groupCutoffPlanDigest(p:GroupCutoffPlan){if(!planValid(p))return deny();return digest(planKeys.map(k=>p[k]));}
/** Compute exact original authority from server-owned call and provider mapping
 * rows; no UID is persisted in the cutoff plan. Any remapping closes the old
 * provider room, never derives new target identity from untrusted fields. */
export function groupCutoffAuthorityDigest(call:Doc|null,binding:Doc|null):string|null{
 if(!call||!binding||!callIdOk(call.callId)||call.scope!=='room'||!limit(call.mode)||!uid(call.callerUid)||!uid(call.targetId)||!uid(call.rentalId)||
  !Array.isArray(call.participantUids)||call.participantUids.length<2||call.participantUids.length>limit(call.mode)||!call.participantUids.every(uid)||new Set(call.participantUids).size!==call.participantUids.length||!call.participantUids.includes(call.callerUid)||
  binding.callId!==call.callId||binding.scope!=='room'||binding.mode!==call.mode||binding.provider!=='livekit'||binding.providerResourceId!==provider.resourceId||!same(binding.participantUids,call.participantUids)||!safe(binding.expiresAtMs)||
  !obj(binding.canonicalRoom)||binding.canonicalRoom.sourceVerified!==true||binding.canonicalRoom.roomId!==call.targetId||binding.canonicalRoom.rentalId!==call.rentalId||binding.canonicalRoom.callerUid!==call.callerUid||!uid(binding.canonicalRoom.ownerUid)||
  !obj(binding.room)||!uuid(binding.room.opaqueId)||binding.room.providerResourceId!==provider.resourceId||binding.room.endpoint!==LIVEKIT_JOIN_ENDPOINT||binding.room.autoCreateDisabled!==true||binding.room.precreated!==true||binding.room.maxParticipants!==call.participantUids.length||
  !Array.isArray(binding.participantBindings)||binding.participantBindings.length!==call.participantUids.length)return null;
 const ids=call.participantUids.map(u=>{const b=(binding.participantBindings as unknown[]).find(x=>obj(x)&&x.uid===u);return obj(b)?b.opaqueId:null});
 if(!ids.every(uuid)||new Set(ids).size!==ids.length||ids.includes(binding.room.opaqueId))return null;
 return digest(['xmood-room-call-authority-cutoff-v1',call.callId,call.mode,call.callerUid,call.targetId,call.rentalId,binding.canonicalRoom.ownerUid,call.participantUids,ids,binding.room.opaqueId,binding.expiresAtMs]);
}
export function requireGroupCutoffPlan(raw:Doc|null,expected:{callId:string;roomId:string;mode:'audio'|'video';participantIds:string[];authorityDigest:string;expiresAtMs:number;quotaPeriodId:string;cutoffEnforcedRef:string},now:number):GroupCutoffPlan{
 if(!planValid(raw)||!safe(now)||raw.plan!=='Build'||!flags.every(k=>raw[k]===true)||raw.callId!==expected.callId||raw.roomId!==expected.roomId||raw.mode!==expected.mode||!same(raw.participantIds,expected.participantIds)||raw.authorityDigest!==expected.authorityDigest||raw.expiresAtMs!==expected.expiresAtMs||raw.quotaPeriodId!==expected.quotaPeriodId||raw.controlPolicyRef!==expected.cutoffEnforcedRef||
  !safe(raw.observedAtMs)||raw.observedAtMs>now||now-raw.observedAtMs>30000||!safe(raw.validUntilMs)||raw.validUntilMs<raw.expiresAtMs||now>=raw.startByMs||!safe(raw.removeOperationsReserved)||raw.removeOperationsReserved<raw.participantIds.length||!safe(raw.independentObservationsReserved)||raw.independentObservationsReserved<raw.participantIds.length)return deny();
 return Object.freeze(Object.fromEntries(planKeys.map(k=>[k,k==='participantIds'?[...raw.participantIds]:raw[k]]))) as GroupCutoffPlan;
}
type Entry={identity:string;operationId:string;status:'open'|'pending'|'attempted'|'verified';lastAuthorizedAtMs?:number;fencedAtMs?:number;attemptedAtMs?:number;revokeTokenTs?:number;effectReturnedAtMs?:number;observationAttemptedAtMs?:number;verified?:Doc};
type State={planDigest:string;allClosed:boolean;entries:Entry[]};
const operation=(p:GroupCutoffPlan,identity:string)=>digest(['xmood-livekit-group-cutoff-v1',p.providerResourceId,p.roomSid,p.roomId,identity]);
function stateValid(s:unknown,p:GroupCutoffPlan):s is State{
 if(!obj(s)||s.planDigest!==groupCutoffPlanDigest(p)||typeof s.allClosed!=='boolean'||!Array.isArray(s.entries)||s.entries.length!==p.participantIds.length)return false;
 return s.entries.every((e,i)=>{
  if(!obj(e)||e.identity!==p.participantIds[i]||e.operationId!==operation(p,p.participantIds[i])||!['open','pending','attempted','verified'].includes(String(e.status))||
   (e.lastAuthorizedAtMs!==undefined&&(!safe(e.lastAuthorizedAtMs)||e.lastAuthorizedAtMs>=p.startByMs)))return false;
  if(e.status==='open')return !s.allClosed&&['fencedAtMs','attemptedAtMs','revokeTokenTs','effectReturnedAtMs','observationAttemptedAtMs','verified'].every(k=>e[k]===undefined);
  if(!safe(e.fencedAtMs)||e.lastAuthorizedAtMs!==undefined&&Number(e.lastAuthorizedAtMs)>e.fencedAtMs)return false;
  if(e.status==='pending')return ['attemptedAtMs','revokeTokenTs','effectReturnedAtMs','observationAttemptedAtMs','verified'].every(k=>e[k]===undefined);
  if(!safe(e.attemptedAtMs)||e.attemptedAtMs<e.fencedAtMs||!safe(e.revokeTokenTs)||e.effectReturnedAtMs!==undefined&&(!safe(e.effectReturnedAtMs)||e.effectReturnedAtMs<e.attemptedAtMs)||
   e.observationAttemptedAtMs!==undefined&&(!safe(e.effectReturnedAtMs)||!safe(e.observationAttemptedAtMs)||e.observationAttemptedAtMs<e.effectReturnedAtMs))return false;
  if(e.status==='attempted')return e.verified===undefined;
  return obj(e.verified)&&safe(e.observationAttemptedAtMs)&&ref(e.verified.evidenceRef)&&safe(e.verified.observedAtMs)&&e.verified.observedAtMs>=e.observationAttemptedAtMs&&safe(e.verified.mediaCeasedAtMs)&&e.verified.mediaCeasedAtMs>=e.fencedAtMs&&e.verified.mediaCeasedAtMs<=e.verified.observedAtMs&&e.verified.deadlineMissed===(e.verified.mediaCeasedAtMs>p.expiresAtMs)&&e.verified.revocationLatencyMissed===(e.verified.mediaCeasedAtMs>e.fencedAtMs+p.maxLatencyMs);
 });
}
/** Join issuance must write this SAME reservation state before fixture signing;
 * neither a departed peer nor a globally closed room may issue again. */
export function stageGroupCutoffJoin(p:GroupCutoffPlan,previous:unknown,identity:string,now:number,first:boolean):State{
 if(!planValid(p)||!uuid(identity)||!safe(now)||now>=p.startByMs)return deny();
 const s:unknown=first?{planDigest:groupCutoffPlanDigest(p),allClosed:false,entries:p.participantIds.map(i=>({identity:i,operationId:operation(p,i),status:'open'}))}:previous;
 if(!stateValid(s,p)||s.allClosed)return deny();const e=s.entries.find(x=>x.identity===identity);
 if(!e||e.status!=='open'||e.lastAuthorizedAtMs!==undefined&&e.lastAuthorizedAtMs>now)return deny();
 return {...s,entries:s.entries.map(x=>x.identity===identity?{...x,lastAuthorizedAtMs:now}:x)};
}
function quotaHeld(r:Doc,ledger:Doc,p:GroupCutoffPlan){
 const q=r.reservation;
 if(!obj(q)||!obj(q.ledger)||!obj(q.quota)||!obj(q.ledger.reserved)||!obj(ledger.reserved)||ledger.provider!=='livekit'||ledger.quotaPeriodId!==p.quotaPeriodId||q.ledger.provider!=='livekit'||q.ledger.quotaPeriodId!==p.quotaPeriodId||!Array.isArray(ledger.reservationIds)||!ledger.reservationIds.includes(p.callId)||q.quota.hosts!==p.participantIds.length)return false;
 const current=ledger.reserved,committed=q.ledger.reserved,quota=q.quota;
 return ['participantSeconds','downstreamBytes','micros','hosts','viewers','hls'].every(k=>Number.isSafeInteger(current[k])&&Number.isSafeInteger(committed[k])&&Number.isSafeInteger(quota[k])&&Number(quota[k])>=0&&Number(committed[k])>=Number(quota[k])&&Number(current[k])>=Number(quota[k]));
}
const modeItems={audio:['voice_call_24h','voice_call_7d','voice_call_30d'],video:['video_call_24h','video_call_7d','video_call_30d']};
function millis(v:unknown){try{const n=obj(v)&&typeof v.toMillis==='function'?(v.toMillis as ()=>number)():v;return safe(n)?n:null}catch{return null}}
/** Determine selective revocation only from the original authenticated
 * canonical scope. A pending invite without consent does not close good peers.
 * If the room/rental/session/creator becomes invalid or no accepted eligible
 * peer remains, close all original identities. */
async function revocations(tx:Tx,p:GroupCutoffPlan,s:State,call:Doc|null,binding:Doc|null,now:()=>number,start:number):Promise<{all:boolean;ids:string[]}>{
 const all=()=>({all:true,ids:[...p.participantIds]});
 if(s.allClosed||start>=p.startByMs||!call||!binding||groupCutoffAuthorityDigest(call,binding)!==p.authorityDigest||call.status!=='accepted'||call.lockCollectionVersion!==2||call.mediaPlaneEnvironment==='emulator')return all();
 const members=call.participantUids as string[],caller=call.callerUid as string;
 if(![call.acceptedUids,call.leftUids,call.rejectedUids].every(x=>Array.isArray(x)&&x.every(y=>members.includes(y))))return all();
 const accepted=call.acceptedUids as string[],left=call.leftUids as string[],rejected=call.rejectedUids as string[];
 const roomId=call.targetId as string,rentalId=call.rentalId as string;
 const [room,rental,profiles,roomMembers,locks,legacy,consents,entitlements]=await Promise.all([
  tx.get('rooms/'+roomId),tx.get('roomRentals/'+rentalId),Promise.all(members.map(u=>tx.get('users/'+u))),
  Promise.all(members.map(u=>tx.get('rooms/'+roomId+'/members/'+u))),Promise.all(members.map(u=>tx.get('activeRoomGroupCallMemberLocks/'+u))),
  Promise.all(members.map(u=>tx.get('activeCallMemberLocks/'+u))),
  Promise.all(members.map(u=>tx.get('callSessions/'+p.callId+'/providerConsents/'+u))),
  Promise.all(members.map(async u=>Promise.all(modeItems[p.mode].map(async itemId=>({itemId,data:await tx.get('users/'+u+'/entitlements/'+itemId)})))))
 ]);
 const other=await Promise.all(legacy.map(l=>l&&callIdOk(l.callId)&&l.callId!==p.callId?tx.get('callSessions/'+l.callId):Promise.resolve(null)));
 const t=now(),deadline=roomCallRentalDeadline(roomId,rentalId,room,rental,t),owner=(binding.canonicalRoom as Doc).ownerUid;
 if(!safe(t)||t<start||t>=p.startByMs||deadline===null||p.expiresAtMs>deadline||room?.ownerUid!==owner||rental?.ownerUid!==owner)return all();
 const d=millis(call.maxDurationEndsAt),c=millis(call.connectedAt),duration=p.mode==='audio'?GROUP_AUDIO_CALL_DURATION_MS:GROUP_VIDEO_CALL_DURATION_MS;
 if(call.maxDurationEndsAt!=null||call.connectedAt!=null||call.durationStartSource!=null)if(c===null||c>t||d===null||d!==c+duration||p.expiresAtMs>d||call.durationStartSource!=='signed_media_provider')return all();
 const callerIndex=members.indexOf(caller),consentOk=(i:number)=>{const a=consents[i];return !!a&&a.uid===members[i]&&a.callId===p.callId&&a.provider==='livekit'&&a.providerResourceId===provider.resourceId&&a.consented===true&&safe(a.expiresAtMs)&&a.expiresAtMs>=p.expiresAtMs};
 const entMap=new Map(members.map((u,i)=>[u,entitlements[i]]));
 const individuallyOk=(i:number)=>{const u=members[i],profile=profiles[i],m=roomMembers[i],lock=locks[i];return !!profile&&profile.profileCompleted===true&&isMemberAccountInGoodStanding(profile,t)&&!!m&&m.uid===u&&m.role!=='guest'&&!!lock&&lock.callId===p.callId&&lock.status==='active'&&
  !(other[i]&&other[i]!.scope==='room'&&isCallMemberBusyInSession(u,other[i]!))&&!left.includes(u)&&!rejected.includes(u)};
 if(callerIndex<0||!individuallyOk(callerIndex)||!consentOk(callerIndex)||s.entries[callerIndex].status!=='open')return all();
 let peers=0;const bad:string[]=[];
 for(let i=0;i<members.length;i++){
  if(i===callerIndex)continue;
  const u=members[i],e=s.entries[i],isAccepted=accepted.includes(u),pending=!isAccepted&&e.lastAuthorizedAtMs===undefined;
  if(e.status!=='open')continue;
  // Pending invite may lack consent, but is never admitted through this cutoff.
  const eligible=individuallyOk(i)&&areRoomCallProfilesEligible(caller,[caller,u],[{uid:caller,exists:true,data:profiles[callerIndex]},{uid:u,exists:true,data:profiles[i]}],t)&&evaluateCallParticipantEntitlements([caller,u],p.mode,entMap,t).allowed;
  if(!eligible||(!pending&&(!isAccepted||!consentOk(i))))bad.push(e.identity);
  else if(isAccepted&&consentOk(i))peers++;
 }
 return peers===0?all():{all:false,ids:bad};
}
type Effect={callId:string;providerResourceId:string;roomId:string;roomSid:string;identity:string;operationId:string;revokeTokenTs:number;controlReservationRef:string;controlPolicyRef:string;capacityEvidenceRef:string;attemptedAtMs:number};
export function createIsolatedLiveKitGroupCutoff(options?:{mode:string;store:Store;now:()=>number;authorize:(callId:string,proof:unknown)=>Promise<boolean>;removeExact:(effect:Readonly<Effect>)=>Promise<void>;readIndependentClosure:(query:Readonly<{plan:GroupCutoffPlan;entry:Entry}>)=>Promise<Doc|null>;attention:(callId:string,status:string)=>Promise<void>}){
 return async function run(callId:string,proof:unknown){
  const result=(status:string)=>({status,liveAuthorized:false as const,quotaReleased:false as const});
  if(!options||options.mode!=='isolated_test'||!options.store||!callIdOk(callId)||!await options.authorize(callId,proof))return deny();
  const {store,now,removeExact,readIndependentClosure,attention}=options,path='callProviderReservations/'+callId,ledgerPath='callProviderQuotaLedgers/'+provider.resourceId;
  const initial=await store.runTransaction(async tx=>{
   const [r,ledger,call,binding]=await Promise.all([tx.get(path),tx.get(ledgerPath),tx.get('callSessions/'+callId),tx.get('callProviderBindings/'+callId)]),p=r?.groupCutoffPlan,t=now();
   if(!r||!ledger||!planValid(p)||!safe(t)||p.callId!==callId||r.callId!==callId||r.providerResourceId!==p.providerResourceId||r.roomId!==p.roomId||r.expiresAtMs!==p.expiresAtMs||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p)||!quotaHeld(r,ledger,p))return deny();
   const s=r.groupCutoffState,decision=await revocations(tx,p,s,call,binding,now,t),checked=now();if(!safe(checked)||checked<t)return deny();
   const all=decision.all||checked>=p.startByMs,ids=all?p.participantIds:decision.ids;
   const next={...s,allClosed:s.allClosed||all,entries:s.entries.map(e=>e.status==='open'&&ids.includes(e.identity)?{...e,status:'pending' as const,fencedAtMs:checked}:e)};
   if(!stateValid(next,p))return deny();if(next.allClosed!==s.allClosed||next.entries.some((e,i)=>e!==s.entries[i]))tx.set(path,{...r,groupCutoffState:next});return {p,s:next};
  });
  const p=initial.p;
  if(now()>=p.expiresAtMs&&initial.s.entries.some(e=>e.status!=='verified'))await attention(callId,'group-cutoff-deadline-open');
  if(initial.s.entries.every(e=>e.status==='open'))return result('not-due');
  for(let i=0;i<p.participantIds.length;i++){
   const effect=await store.runTransaction(async tx=>{
    const [r,l]=await Promise.all([tx.get(path),tx.get(ledgerPath)]),t=now();
    if(!r||!l||!safe(t)||t>=p.capacityValidUntilMs||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p)||!quotaHeld(r,l,p)||r.groupCutoffState.entries[i].status!=='pending')return null;
    const s=r.groupCutoffState,e=s.entries[i];if(t<e.fencedAtMs!)return null;
    const a:Entry={...e,status:'attempted',attemptedAtMs:t,revokeTokenTs:Math.floor(t/1000)+1+Math.ceil((p.providerClockSkewMs+5000+p.maxLatencyMs)/1000)};
    tx.set(path,{...r,groupCutoffState:{...s,entries:s.entries.map((x,j)=>i===j?a:x)}});
    return {callId,providerResourceId:p.providerResourceId,roomId:p.roomId,roomSid:p.roomSid,identity:e.identity,operationId:e.operationId,revokeTokenTs:a.revokeTokenTs!,controlReservationRef:p.controlReservationRef,controlPolicyRef:p.controlPolicyRef,capacityEvidenceRef:p.capacityEvidenceRef,attemptedAtMs:t};
   });
   if(effect){const t=now();if(!safe(t)||t<effect.attemptedAtMs||t-effect.attemptedAtMs>5000||t>=p.capacityValidUntilMs){await attention(callId,'group-effect-fenced-not-dispatched');continue;}
    try{await removeExact(Object.freeze(effect))}catch{await attention(callId,'group-effect-uncertain')}
    await store.runTransaction(async tx=>{const r=await tx.get(path),n=now();if(!r||!safe(n)||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p))return;
     const s=r.groupCutoffState,e=s.entries[i];if(e.operationId!==effect.operationId||e.attemptedAtMs!==effect.attemptedAtMs||e.effectReturnedAtMs!==undefined||n<effect.attemptedAtMs)return;
     tx.set(path,{...r,groupCutoffState:{...s,entries:s.entries.map((x,j)=>i===j?{...e,effectReturnedAtMs:n}:x)}});});
   }
   const entry=await store.runTransaction(async tx=>{const [r,l]=await Promise.all([tx.get(path),tx.get(ledgerPath)]),t=now();
    if(!r||!l||!safe(t)||t>=p.capacityValidUntilMs||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p)||!quotaHeld(r,l,p))return null;
    const s=r.groupCutoffState,e=s.entries[i];if(e.status!=='attempted'||!safe(e.effectReturnedAtMs)||e.effectReturnedAtMs>t||e.observationAttemptedAtMs!==undefined)return null;
    const a={...e,observationAttemptedAtMs:t};tx.set(path,{...r,groupCutoffState:{...s,entries:s.entries.map((x,j)=>i===j?a:x)}});return a;
   });
   if(!entry)continue;
   let evidence:Doc|null=null;try{evidence=await readIndependentClosure(Object.freeze({plan:p,entry}))}catch{}
   const t=now(),e=evidence;
   if(!e||!safe(t)||t>=p.capacityValidUntilMs||e.providerResourceId!==p.providerResourceId||e.roomId!==p.roomId||e.roomSid!==p.roomSid||e.identity!==entry.identity||e.operationId!==entry.operationId||e.revokeTokenTs!==entry.revokeTokenTs||e.controlReservationRef!==p.controlReservationRef||!ref(e.evidenceRef)||!safe(e.observedAtMs)||e.observedAtMs<entry.observationAttemptedAtMs!||e.observedAtMs>t||!safe(e.mediaCeasedAtMs)||e.mediaCeasedAtMs<entry.fencedAtMs!||e.mediaCeasedAtMs>e.observedAtMs||!['independentAuthorizedReadback','exactParticipantNoActiveMedia','allRefreshTokensRejected','noRejoin','otherAuthorizedParticipantsUnchanged','roomNeverReused','noOtherIssuance'].every(k=>e[k]===true)){await attention(callId,'group-cutoff-unconfirmed');continue;}
   await store.runTransaction(async tx=>{const [r,l]=await Promise.all([tx.get(path),tx.get(ledgerPath)]);if(!r||!l||!quotaHeld(r,l,p)||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p))return;
    const s=r.groupCutoffState,a=s.entries[i];if(a.status!=='attempted'||a.operationId!==entry.operationId||a.observationAttemptedAtMs!==entry.observationAttemptedAtMs||a.revokeTokenTs!==entry.revokeTokenTs)return;
    tx.set(path,{...r,groupCutoffState:{...s,entries:s.entries.map((x,j)=>i===j?{...a,status:'verified',verified:{evidenceRef:e.evidenceRef,observedAtMs:e.observedAtMs,mediaCeasedAtMs:e.mediaCeasedAtMs,deadlineMissed:Number(e.mediaCeasedAtMs)>p.expiresAtMs,revocationLatencyMissed:Number(e.mediaCeasedAtMs)>Number(a.fencedAtMs)+p.maxLatencyMs}}:x)}});});
   if(Number(e.mediaCeasedAtMs)>p.expiresAtMs)await attention(callId,'group-cutoff-deadline-missed');
   if(Number(e.mediaCeasedAtMs)>Number(entry.fencedAtMs)+p.maxLatencyMs)await attention(callId,'group-revocation-latency-missed');
  }
  const final=await store.runTransaction(async tx=>{const [r,l]=await Promise.all([tx.get(path),tx.get(ledgerPath)]);if(!r||!l||!quotaHeld(r,l,p)||(!planValid(r.groupCutoffPlan)||groupCutoffPlanDigest(r.groupCutoffPlan)!==groupCutoffPlanDigest(p)||r.groupCutoffDigest!==groupCutoffPlanDigest(p))||!stateValid(r.groupCutoffState,p))return null;return r.groupCutoffState});
  if(!final||final.entries.some(e=>e.status==='pending'||e.status==='attempted'))return result('group-cutoff-unconfirmed');
  return result(final.allClosed?'group-independent-closure-recorded':'participant-independent-closure-recorded');
 };
}
