import { providerEmulatorSessionAvailable } from "./production-resource-admission";
import {FieldValue,Timestamp,getFirestore,type DocumentReference,type DocumentSnapshot,type Transaction} from "firebase-admin/firestore";
import {calculateGroupCallFinalSettlement,validateGroupCallPricingPolicy,type GroupCallMode} from "./group-call-economy";
import {GROUP_AUDIO_CALL_DURATION_MS,GROUP_VIDEO_CALL_DURATION_MS} from "./call-usage-policy";
import {CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,CALL_MEDIA_PROVIDER_ID} from "./call-media-constants";
/** Hard-disabled until independently approved provider deployment and billing transition. */
export const GROUP_CALL_BILLING_COLLECTION_ENABLED=false as const;
export type GroupCallSettlementInput={callId:string;status:string;mode:GroupCallMode;initiatorUid:string;participantUids:readonly string[];acceptedUids:readonly string[];leftUids:readonly string[];rejectedUids:readonly string[];connectedAtMs:number;endedAtMs:number;maxDurationMs:number;pricingPolicy:unknown;billingConsents:Record<string,unknown>;mediaPlaneDeploymentId:unknown;providerIntervals:readonly unknown[]};
export type GroupCallSettlementPlan={callId:string;policyId:string;policyVersion:number;mode:GroupCallMode;billableMinutes:number;totalAmount:number;participants:Array<{uid:string;amount:number;connectedDurationMs:number}>;mediaPlaneDeploymentId:string;endedAtMs:number};
export type GroupCallSettlementDecision={eligible:true;plan:GroupCallSettlementPlan}|{eligible:false;reason:"collection_disabled"|"call_not_terminal"|"invalid_call_identity"|"invalid_pricing_policy"|"consent_missing_or_stale"|"provider_deployment_unbound"|"provider_interval_missing_or_invalid"};
const uidOk=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=128&&!v.includes("/");
const deploymentOk=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,100}$/.test(v);
/** Ignores client connectivity telemetry; accepts only policy-bound consent and closed signed-provider intervals. */
function evaluateGroupCallSettlementInternal(i:GroupCallSettlementInput,allowEmulatorSimulation:boolean):GroupCallSettlementDecision{
 if(!i||i.status!=="ended")return{eligible:false,reason:"call_not_terminal"};
 if(typeof i.callId!=="string"||!/^[A-Za-z0-9_-]{16,80}$/.test(i.callId)||!uidOk(i.initiatorUid)||!Array.isArray(i.participantUids)||!Array.isArray(i.acceptedUids)||!Array.isArray(i.leftUids)||!Array.isArray(i.rejectedUids)||(i.mode!=="audio"&&i.mode!=="video")||i.participantUids.length<2||i.participantUids.length>(i.mode==="audio"?5:4)||new Set(i.participantUids).size!==i.participantUids.length||!i.participantUids.every(uidOk)||!i.participantUids.includes(i.initiatorUid)||[i.acceptedUids,i.leftUids,i.rejectedUids].some(a=>new Set(a).size!==a.length||!a.every(uidOk)||a.some(uid=>!i.participantUids.includes(uid)))||i.acceptedUids.some(uid=>i.leftUids.includes(uid)||i.rejectedUids.includes(uid))||i.leftUids.some(uid=>i.rejectedUids.includes(uid))||!Number.isSafeInteger(i.connectedAtMs)||i.connectedAtMs<1||!Number.isSafeInteger(i.endedAtMs)||i.endedAtMs<=i.connectedAtMs||!Number.isSafeInteger(i.maxDurationMs)||i.maxDurationMs!==(i.mode==="audio"?GROUP_AUDIO_CALL_DURATION_MS:GROUP_VIDEO_CALL_DURATION_MS))return{eligible:false,reason:"invalid_call_identity"};
 let p;try{p=validateGroupCallPricingPolicy(i.pricingPolicy);}catch{return{eligible:false,reason:"invalid_pricing_policy"};}
 const accepted=new Set(i.acceptedUids),left=new Set(i.leftUids),rejected=new Set(i.rejectedUids),candidates=i.participantUids.filter(u=>u===i.initiatorUid||accepted.has(u)||left.has(u));
 if(candidates.length<2||candidates.some(u=>rejected.has(u)))return{eligible:false,reason:"provider_interval_missing_or_invalid"};
 if(!deploymentOk(i.mediaPlaneDeploymentId)||i.mediaPlaneDeploymentId!==CALL_MEDIA_EMULATOR_DEPLOYMENT_ID)return{eligible:false,reason:"provider_deployment_unbound"};
 const byUid=new Map<string,Array<{connectionId:string;startedAtMs:number;endedAtMs:number}>>();const connectionIds=new Set<string>();
 for(const raw of i.providerIntervals){if(!raw||typeof raw!=="object"||Array.isArray(raw))return{eligible:false,reason:"provider_interval_missing_or_invalid"};const x=raw as any;
 if(!uidOk(x.participantUid)||!candidates.includes(x.participantUid)||x.deploymentId!==i.mediaPlaneDeploymentId||typeof x.connectionId!=="string"||!/^[A-Za-z0-9_-]{8,128}$/.test(x.connectionId)||x.provider!==CALL_MEDIA_PROVIDER_ID||x.status!=="disconnected"||!Number.isSafeInteger(x.startedAtMs)||x.startedAtMs<1||!Number.isSafeInteger(x.endedAtMs)||x.endedAtMs<=Math.max(x.startedAtMs,i.connectedAtMs)||x.endedAtMs>i.endedAtMs)return{eligible:false,reason:"provider_interval_missing_or_invalid"};
 const a=byUid.get(x.participantUid)||[];if(connectionIds.has(x.connectionId)||a.some(v=>v.startedAtMs<x.endedAtMs&&x.startedAtMs<v.endedAtMs))return{eligible:false,reason:"provider_interval_missing_or_invalid"};connectionIds.add(x.connectionId);a.push({connectionId:x.connectionId,startedAtMs:x.startedAtMs,endedAtMs:x.endedAtMs});byUid.set(x.participantUid,a);}
 const members=candidates.filter(u=>byUid.has(u));
 if(members.length<2||!members.includes(i.initiatorUid))return{eligible:false,reason:"provider_interval_missing_or_invalid"};
 if(members.some(u=>!i.billingConsents?.[u]||(i.billingConsents[u] as any).consented!==true||(i.billingConsents[u] as any).policyId!==p.policyId||(i.billingConsents[u] as any).policyVersion!==p.version||!Number.isSafeInteger((i.billingConsents[u] as any).consentedAtMs)||(i.billingConsents[u] as any).consentedAtMs>i.connectedAtMs))return{eligible:false,reason:"consent_missing_or_stale"};
 let calc;try{calc=calculateGroupCallFinalSettlement(p,i.mode,members,i.initiatorUid,Math.min(i.endedAtMs-i.connectedAtMs,i.maxDurationMs),i.maxDurationMs);}catch{return{eligible:false,reason:"invalid_pricing_policy"};}
 const participants=calc.shares.map(s=>({uid:s.uid,amount:s.amount,connectedDurationMs:(byUid.get(s.uid)||[]).reduce((n,v)=>n+Math.max(0,Math.min(v.endedAtMs,i.endedAtMs,i.connectedAtMs+i.maxDurationMs)-Math.max(v.startedAtMs,i.connectedAtMs)),0)}));
 if(participants.some(x=>!Number.isSafeInteger(x.connectedDurationMs)||x.connectedDurationMs<1))return{eligible:false,reason:"provider_interval_missing_or_invalid"};
 if(!GROUP_CALL_BILLING_COLLECTION_ENABLED&&!allowEmulatorSimulation)return{eligible:false,reason:"collection_disabled"};
 return{eligible:true,plan:{callId:i.callId,policyId:calc.policyId,policyVersion:calc.policyVersion,mode:i.mode,billableMinutes:calc.billableMinutes,totalAmount:calc.totalAmount,participants,mediaPlaneDeploymentId:i.mediaPlaneDeploymentId,endedAtMs:i.endedAtMs}};
}
/** Production decision remains hard-disabled; this variant only computes a plan inside Firestore Emulator. */
export function evaluateGroupCallSettlement(i:GroupCallSettlementInput):GroupCallSettlementDecision{
 return evaluateGroupCallSettlementInternal(i,false);
}

/** Pure deterministic calculation for source-only testing; this returns a
 * candidate plan, not an authorized runtime/session or permission to write. */
export function calculateGroupCallSettlementCandidate(i:GroupCallSettlementInput):GroupCallSettlementDecision{
 return evaluateGroupCallSettlementInternal(i,true);
}
/** TEST-only runtime settlement planning; it requires verified isolation. */
export function evaluateGroupCallSettlementForEmulator(i:GroupCallSettlementInput):GroupCallSettlementDecision{
 if(!providerEmulatorSessionAvailable(process.env))throw new Error("GROUP_CALL_EMULATOR_ONLY");
 return calculateGroupCallSettlementCandidate(i);
}

export function groupCallSettlementLedgerDebitAmount(amount: number): number {
 if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("GROUP_CALL_LEDGER_AMOUNT_INVALID");
 return -amount;
}
export type GroupCallWalletEntry={uid:string;userRef:DocumentReference;userSnapshot:DocumentSnapshot;ledgerRef:DocumentReference;ledgerSnapshot:DocumentSnapshot};
export type GroupCallAtomicInput={transaction:Transaction;callRef:DocumentReference;callSnapshot:DocumentSnapshot;receiptRef:DocumentReference;receiptSnapshot:DocumentSnapshot;walletEntries:readonly GroupCallWalletEntry[];plan:GroupCallSettlementPlan;settledAt:Timestamp};
/** Atomic debit + member ledger + receipt + call state. All snapshots must be read in this same transaction. */
export function commitGroupCallSettlementInTransaction(i:GroupCallAtomicInput):{settled:true;idempotentReplay:false}|{settled:false;reason:"collection_disabled"|"receipt_conflict"}{
 if(!GROUP_CALL_BILLING_COLLECTION_ENABLED)return{settled:false,reason:"collection_disabled"};
 if(!i.callSnapshot.exists||i.receiptSnapshot.exists||i.callSnapshot.data()?.status!=="ended"||i.callSnapshot.data()?.callId!==i.plan.callId||i.walletEntries.length!==i.plan.participants.length)return{settled:false,reason:"receipt_conflict"};
 const map=new Map(i.walletEntries.map(e=>[e.uid,e]));if(map.size!==i.walletEntries.length||i.plan.participants.some(p=>!map.has(p.uid)))return{settled:false,reason:"receipt_conflict"};
 const writes:Array<{e:GroupCallWalletEntry;before:number;after:number;amount:number}>=[];
 for(const p of i.plan.participants){const e=map.get(p.uid)!,b=e.userSnapshot.data()?.coins;if(!e.userSnapshot.exists||e.ledgerSnapshot.exists||!Number.isSafeInteger(b)||(b as number)<p.amount||!Number.isSafeInteger(p.amount)||p.amount<0)return{settled:false,reason:"receipt_conflict"};writes.push({e,before:b as number,after:(b as number)-p.amount,amount:p.amount});}
 const total=i.plan.participants.reduce((n,p)=>n+p.amount,0);if(!Number.isSafeInteger(total)||total!==i.plan.totalAmount||total<1)return{settled:false,reason:"receipt_conflict"};
 for(const w of writes){const key="call_"+i.plan.callId+"_"+w.e.uid;i.transaction.update(w.e.userRef,{coins:w.after,walletUpdatedAt:FieldValue.serverTimestamp()});i.transaction.create(w.e.ledgerRef,{type:"group_call_usage",direction:"debit",amount:groupCallSettlementLedgerDebitAmount(w.amount),reason:"group_call_settlement",requestId:key,idempotencyKey:key,balanceBefore:w.before,balanceAfter:w.after,createdAt:i.settledAt,callId:i.plan.callId,policyId:i.plan.policyId,policyVersion:i.plan.policyVersion});}
 i.transaction.create(i.receiptRef,{callId:i.plan.callId,status:"settled",policyId:i.plan.policyId,policyVersion:i.plan.policyVersion,mode:i.plan.mode,billableMinutes:i.plan.billableMinutes,totalAmount:i.plan.totalAmount,participants:i.plan.participants,mediaPlaneDeploymentId:i.plan.mediaPlaneDeploymentId,settledAt:i.settledAt});
 i.transaction.update(i.callRef,{billingSettlementStatus:"settled",billingSettlementReceiptId:i.receiptRef.id,billingSettledAt:i.settledAt});return{settled:true,idempotentReplay:false};
}

/**
 * Simulated BetaCoins debit for TEST/Emulator only. It writes a separately
 * namespaced emulator receipt and ledger entry; production collection remains
 * permanently disabled by GROUP_CALL_BILLING_COLLECTION_ENABLED.
 */
export function commitGroupCallSettlementInEmulatorTransaction(i:GroupCallAtomicInput):{settled:true;idempotentReplay:false}|{settled:false;reason:"receipt_conflict"}{
 if(!providerEmulatorSessionAvailable(process.env))throw new Error("GROUP_CALL_EMULATOR_ONLY");
 if(!i.callSnapshot.exists||i.receiptSnapshot.exists||i.callSnapshot.data()?.status!=="ended"||i.callSnapshot.data()?.callId!==i.plan.callId||i.walletEntries.length!==i.plan.participants.length)return{settled:false,reason:"receipt_conflict"};
 const map=new Map(i.walletEntries.map(e=>[e.uid,e]));if(map.size!==i.walletEntries.length||i.plan.participants.some(p=>!map.has(p.uid)))return{settled:false,reason:"receipt_conflict"};
 const writes:Array<{e:GroupCallWalletEntry;before:number;after:number;amount:number}>=[];
 for(const p of i.plan.participants){const e=map.get(p.uid)!,b=e.userSnapshot.data()?.coins;if(!e.userSnapshot.exists||e.ledgerSnapshot.exists||!Number.isSafeInteger(b)||(b as number)<p.amount||!Number.isSafeInteger(p.amount)||p.amount<=0)return{settled:false,reason:"receipt_conflict"};writes.push({e,before:b as number,after:(b as number)-p.amount,amount:p.amount});}
 const total=i.plan.participants.reduce((n,p)=>n+p.amount,0);if(!Number.isSafeInteger(total)||total!==i.plan.totalAmount||total<1)return{settled:false,reason:"receipt_conflict"};
 for(const w of writes){const key="emulator_call_"+i.plan.callId+"_"+w.e.uid;i.transaction.update(w.e.userRef,{coins:w.after,walletUpdatedAt:FieldValue.serverTimestamp()});i.transaction.create(w.e.ledgerRef,{type:"group_call_usage_emulator",direction:"debit",amount:groupCallSettlementLedgerDebitAmount(w.amount),reason:"group_call_emulator_simulation",requestId:key,idempotencyKey:key,balanceBefore:w.before,balanceAfter:w.after,createdAt:i.settledAt,callId:i.plan.callId,policyId:i.plan.policyId,policyVersion:i.plan.policyVersion,environment:"emulator",provider:CALL_MEDIA_PROVIDER_ID,deploymentId:CALL_MEDIA_EMULATOR_DEPLOYMENT_ID});}
 i.transaction.create(i.receiptRef,{callId:i.plan.callId,status:"simulated_settled",environment:"emulator",provider:CALL_MEDIA_PROVIDER_ID,deploymentId:CALL_MEDIA_EMULATOR_DEPLOYMENT_ID,policyId:i.plan.policyId,policyVersion:i.plan.policyVersion,mode:i.plan.mode,billableMinutes:i.plan.billableMinutes,totalAmount:i.plan.totalAmount,participants:i.plan.participants,settledAt:i.settledAt});
 i.transaction.update(i.callRef,{billingSettlementStatus:"emulator_simulated",billingSettlementReceiptId:i.receiptRef.id,billingSettledAt:i.settledAt});return{settled:true,idempotentReplay:false};
}


function settlementTimestampMillis(value: unknown): number | null {
 if (value && typeof value === "object" &&
     typeof (value as {toMillis?:unknown}).toMillis === "function") {
  try { const n=(value as {toMillis:()=>number}).toMillis(); return Number.isSafeInteger(n)&&n>=0?n:null; }
  catch { return null; }
 }
 return Number.isSafeInteger(value) && (value as number)>=0 ? value as number : null;
}

/** Emulator-only orchestration for terminal rented-room group calls. */
export async function settleEndedGroupCallInEmulator(callId: string): Promise<
 {settled:true;idempotentReplay:boolean} | {settled:false;reason:string}
> {
 if (!providerEmulatorSessionAvailable(process.env)) throw new Error("GROUP_CALL_EMULATOR_ONLY");
 if (typeof callId !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(callId)) return {settled:false,reason:"invalid_call_identity"};
 const firestore=getFirestore();
 const callRef=firestore.collection("callSessions").doc(callId);
 const receiptRef=firestore.collection("groupCallSettlementReceipts").doc("emulator_call_"+callId);
 const settledAt=Timestamp.fromMillis(Date.now());
 return firestore.runTransaction(async transaction=>{
  const [callSnapshot,receiptSnapshot,intervalSnapshot]=await Promise.all([
   transaction.get(callRef),transaction.get(receiptRef),
   transaction.get(callRef.collection("providerMediaIntervals")),
  ]);
  if (receiptSnapshot.exists) {
   const receipt=receiptSnapshot.data()??{};
   if (receipt.callId===callId && receipt.status==="simulated_settled" &&
       receipt.environment==="emulator" && callSnapshot.data()?.billingSettlementStatus==="emulator_simulated") {
    return {settled:true as const,idempotentReplay:true};
   }
   return {settled:false as const,reason:"receipt_conflict"};
  }
  if (!callSnapshot.exists || callSnapshot.data()?.status!=="ended") return {settled:false as const,reason:"call_not_terminal"};
  const call=callSnapshot.data()??{};
  if (call.scope!=="room" || call.mediaPlaneEnvironment!=="emulator" ||
      call.mediaPlaneProvider!==CALL_MEDIA_PROVIDER_ID ||
      call.mediaPlaneDeploymentId!==CALL_MEDIA_EMULATOR_DEPLOYMENT_ID) {
   return {settled:false as const,reason:"not_emulator_group_call"};
  }
  const mode=call.mode;
  if (mode!=="audio" && mode!=="video") return {settled:false as const,reason:"invalid_call_identity"};
  const connectedAtMs=settlementTimestampMillis(call.connectedAt);
  const endedAtMs=settlementTimestampMillis(call.endedAt);
  if (connectedAtMs===null || endedAtMs===null) return {settled:false as const,reason:"invalid_call_identity"};
  const rawConsents=call.billingConsents && typeof call.billingConsents==="object" && !Array.isArray(call.billingConsents)
    ? call.billingConsents as Record<string,unknown> : {};
  const billingConsents:Record<string,unknown>={};
  for (const [uid,value] of Object.entries(rawConsents)) {
   if (!value || typeof value!=="object" || Array.isArray(value)) continue;
   const record=value as Record<string,unknown>;
   billingConsents[uid]={...record,consentedAtMs:settlementTimestampMillis(record.consentedAt)};
  }
  const participantUids=Array.isArray(call.participantUids)?call.participantUids as string[]:[];
  const acceptedUids=Array.isArray(call.acceptedUids)?call.acceptedUids as string[]:[];
  const leftUids=Array.isArray(call.leftUids)?call.leftUids as string[]:[];
  const billableUids=participantUids.filter(uid=>uid===call.callerUid||acceptedUids.includes(uid)||leftUids.includes(uid));
  const providerIntervals=intervalSnapshot.docs
   .map(doc=>doc.data())
   .filter(interval=>billableUids.includes(String(interval.participantUid)))
   .map(interval=>({
    participantUid:interval.participantUid,connectionId:interval.connectionId,
    deploymentId:interval.deploymentId,provider:interval.provider,status:interval.status,
    startedAtMs:interval.startedAtMs,endedAtMs:interval.endedAtMs,
   }));
  const decision=evaluateGroupCallSettlementForEmulator({
   callId,status:String(call.status),mode,initiatorUid:String(call.callerUid??""),
   participantUids,acceptedUids,
   leftUids,
   rejectedUids:Array.isArray(call.rejectedUids)?call.rejectedUids as string[]:[],
   connectedAtMs,endedAtMs,
   maxDurationMs:mode==="audio"?GROUP_AUDIO_CALL_DURATION_MS:GROUP_VIDEO_CALL_DURATION_MS,
   pricingPolicy:call.groupCallPricingSnapshot,billingConsents,
   mediaPlaneDeploymentId:call.mediaPlaneDeploymentId,providerIntervals,
  });
  if (!decision.eligible) return {settled:false as const,reason:decision.reason};
  const walletEntries:GroupCallWalletEntry[]=[];
  for (const participant of decision.plan.participants) {
   const userRef=firestore.collection("users").doc(participant.uid);
   const ledgerRef=userRef.collection("walletLedger").doc("emulator_call_"+callId+"_"+participant.uid);
   const [userSnapshot,ledgerSnapshot]=await Promise.all([transaction.get(userRef),transaction.get(ledgerRef)]);
   walletEntries.push({uid:participant.uid,userRef,userSnapshot,ledgerRef,ledgerSnapshot});
  }
  return commitGroupCallSettlementInEmulatorTransaction({
   transaction,callRef,callSnapshot,receiptRef,receiptSnapshot,walletEntries,
   plan:decision.plan,settledAt,
  });
 });
}
