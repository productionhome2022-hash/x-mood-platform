import { exactDirectChatPeer, directChatMembersEligible, isDirectMemberIdentity } from "./direct-chat-access";
import { hasExactRoomCallRentalBinding, associatedRoomCallParticipants, areRoomCallProfilesEligible } from "./room-call-policy";

type RecordValue=Record<string,unknown>;
type Intent={callId:string;scope:"direct"|"room";targetId:string};
type Reader=(path:string)=>Promise<RecordValue|null>;
const record=(v:unknown):v is RecordValue=>!!v&&typeof v==="object"&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=128&&v.trim()===v&&v!=="."&&v!==".."&&!/[\/\u0000-\u001f]/.test(v);
function millis(v:unknown):number|null{
  if(!record(v)||typeof v.toMillis!=="function")return null;
  try{const n=(v.toMillis as ()=>unknown).call(v);return typeof n==="number"&&Number.isSafeInteger(n)&&n>=0?n:null;}catch{return null;}
}
function parseIntent(value:unknown):Intent|null{
  if(!record(value)||Object.keys(value).length!==3||
      typeof value.callId!=="string"||!/^[A-Za-z0-9_-]{16,80}$/.test(value.callId)||
      (value.scope!=="direct"&&value.scope!=="room")||
      typeof value.targetId!=="string"||!/^[A-Za-z0-9_-]{3,128}$/.test(value.targetId)||
      (value.scope==="direct"&&!/^[a-f0-9]{64}$/.test(value.targetId)))return null;
  return {callId:value.callId,scope:value.scope,targetId:value.targetId};
}
const denied=()=>({navigationAllowed:false as const});
/** The push is an untrusted hint only. The caller integrates this read-only
 * projection within one canonical server transaction. Never accept role,
 * member UID, room type, timestamps or participant lists from the client.
 * This only permits navigation; respondToCall retains all call admission,
 * charging/entitlement, transport and signaling authority. */
export async function resolveIncomingCallNavigation(input:unknown, auth:{uid:unknown;token:unknown;appVerified:boolean},
  read:Reader, now:()=>number, directExpired:(chat:RecordValue,nowMs:number)=>boolean){
  const intent=parseIntent(input);
  if(!intent||!auth.appVerified||!id(auth.uid)||!isDirectMemberIdentity(auth.token))return denied();
  const uid=auth.uid;
  const call=await read("callSessions/"+intent.callId);
  if(!call||call.callId!==intent.callId||call.scope!==intent.scope||call.targetId!==intent.targetId||
      (call.mode!=="audio"&&call.mode!=="video")||call.lockCollectionVersion!==2||
      !id(call.callerUid)||call.callerUid===uid)return denied();
  const caller=call.callerUid;
  const participants=call.participantUids;
  const accepted=call.acceptedUids,rejected=call.rejectedUids,left=call.leftUids;
  if(!Array.isArray(participants)||!participants.every(id)||new Set(participants).size!==participants.length||
      !participants.includes(uid)||!participants.includes(caller)||
      !Array.isArray(accepted)||!Array.isArray(rejected)||!Array.isArray(left)||
      ![...accepted,...rejected,...left].every(x=>id(x)&&participants.includes(x))||
      accepted.includes(uid)||rejected.includes(uid)||left.includes(uid))return denied();
  const deadline=millis(call.expiresAt);
  const maxDeadline=millis(call.maxDurationEndsAt);
  const live=()=>{
    const t=now();
    return Number.isSafeInteger(t)&&t>=0&&deadline!==null&&t<deadline&&
      (call.status==="ringing"||(intent.scope==="room"&&call.status==="accepted"&&
      (call.maxDurationEndsAt===undefined||call.maxDurationEndsAt===null||(maxDeadline!==null&&t<maxDeadline))));
  };
  if(!live())return denied();
  const lockPath=intent.scope==="direct"?"activeDirectCallMemberLocks/":"activeRoomGroupCallMemberLocks/";
  const lock=await read(lockPath+uid);
  if(!lock||lock.callId!==intent.callId||lock.status!=="active"||!live())return denied();
  if(intent.scope==="direct"){
    if(participants.length!==2||call.status!=="ringing")return denied();
    const [chat,current,peer,callerLock]=await Promise.all([
      read("directChats/"+intent.targetId),read("users/"+uid),read("users/"+caller),read(lockPath+caller),
    ]);
    if(!callerLock||callerLock.callId!==intent.callId||callerLock.status!=="active"||!chat||exactDirectChatPeer(intent.targetId,chat.participantUids,uid)!==caller||
        directExpired(chat,now())||!directChatMembersEligible(uid,caller,current,peer)||!live())return denied();
    return {navigationAllowed:true as const,callId:intent.callId,scope:"direct" as const,targetId:intent.targetId,
      peerUid:caller,expiresAtMs:deadline};
  }
  if(!id(call.rentalId))return denied();
  const associated=associatedRoomCallParticipants(caller,participants,rejected,left,call.mode);
  if(!associated||!associated.includes(uid)||!associated.every(id))return denied();
  const [room,rental,...memberAndProfiles]=await Promise.all([
    read("rooms/"+intent.targetId),read("roomRentals/"+call.rentalId),
    ...associated.flatMap(member=>[read("rooms/"+intent.targetId+"/members/"+member),read("users/"+member),read(lockPath+member)]),
  ]);
  if(!hasExactRoomCallRentalBinding(intent.targetId,call.rentalId,room,rental,now())||
      !associated.every((member,i)=>{
        const membership=memberAndProfiles[3*i],binding=memberAndProfiles[3*i+2];
        return membership?.uid===member&&membership.accountType!=="guest"&&binding?.callId===intent.callId&&binding.status==="active";
      })||!areRoomCallProfilesEligible(caller,associated,associated.map((member,i)=>({
        uid:member,exists:memberAndProfiles[3*i+1]!==null,data:memberAndProfiles[3*i+1],
      })),now())||!live())return denied();
  const roomDeadline=millis(room?.expiresAt),rentalDeadline=millis(rental?.expiresAt);
  if(deadline===null||roomDeadline===null||rentalDeadline===null)return denied();
  const expiresAtMs=Math.min(deadline,roomDeadline,rentalDeadline,maxDeadline??deadline);
  if(expiresAtMs<=now())return denied();
  return {navigationAllowed:true as const,callId:intent.callId,scope:"room" as const,targetId:intent.targetId,
    roomKind:"private" as const,expiresAtMs};
}
