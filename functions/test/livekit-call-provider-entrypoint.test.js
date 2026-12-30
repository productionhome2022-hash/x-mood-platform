const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID,randomBytes}=require("node:crypto");
const {createIsolatedLiveKitCallAccessHandler:create}=require("../lib/livekit-call-provider-entrypoint");
const {groupCutoffAuthorityDigest,createIsolatedLiveKitGroupCutoff}=require("../lib/livekit-group-cutoff");
const {APPROVED_CALL_RESOURCES}=require("../lib/approved-call-provider-admission");
const {LIVEKIT_JOIN_ENDPOINT}=require("../lib/livekit-join-token-adapter");
const resource=APPROVED_CALL_RESOURCES.livekit;
const now=1760000000000,callId="call_0123456789abcdef";
const app={appId:"1:697303475139:web:8869603bda6f1a3c3ed376"};
const path={call:"callSessions/"+callId,binding:"callProviderBindings/"+callId,
  evidence:"callProviderResourceEvidence/"+resource.resourceId,ledger:"callProviderQuotaLedgers/"+resource.resourceId,
  reservation:"callProviderReservations/"+callId,cutoffPlan:"callProviderCutoffPlans/"+callId};
function fixture(scope="room",mode="audio"){
  let time=now;const expiry=now+120000,participants=scope==="room"?["caller","accepted","pending"]:["caller","accepted"];
  const roomId=randomUUID();const docs=new Map();
  docs.set(path.call,{callId,scope,mode,callerUid:"caller",targetId:scope==="room"?"room":"chat",rentalId:scope==="room"?"rental":undefined,status:"accepted",lockCollectionVersion:2,participantUids:participants,acceptedUids:["accepted"],leftUids:[],rejectedUids:[]});
  docs.set(path.binding,{callId,scope,mode,provider:"livekit",providerResourceId:resource.resourceId,participantUids:participants,verificationRef:"fixture",expiresAtMs:expiry,
    room:{providerResourceId:resource.resourceId,endpoint:LIVEKIT_JOIN_ENDPOINT,opaqueId:roomId,precreated:true,autoCreateDisabled:true,maxParticipants:participants.length,readbackRef:"fixture",observedAtMs:now,cutoffEnforcedRef:"fixture-cutoff"},
    bounds:{participantSeconds:participants.length*120,downstreamBytes:100000,micros:0,cutoffAtMs:expiry,cutoffEnforcedRef:"fixture-cutoff",tariffRef:"fixture"},
    participantBindings:participants.map(uid=>({uid,opaqueId:randomUUID()})),
    ...(scope==="room"?{canonicalRoom:{roomId:"room",rentalId:"rental",ownerUid:"caller",callerUid:"caller",sourceVerified:true}}:{})});
  docs.set(path.cutoffPlan,{callId,providerResourceId:resource.resourceId,endpoint:LIVEKIT_JOIN_ENDPOINT,
    roomId,roomSid:"RM_fixture",participantIds:docs.get(path.binding).participantBindings.map(x=>x.opaqueId),
    expiresAtMs:expiry,startByMs:expiry-5000,maxLatencyMs:5000,providerClockSkewMs:1000,quotaPeriodId:"fixture-period",
    controlReservationRef:"fixture-control-reservation",controlPolicyRef:"fixture-cutoff",accountReadbackRef:"fixture-account",
    capacityEvidenceRef:"fixture-control-capacity",capacityValidUntilMs:expiry+600000,plan:"Build",observedAtMs:now,validUntilMs:expiry,
    removeOperationsReserved:participants.length,independentObservationsReserved:participants.length,
    ...(scope==='room'?{mode,authorityDigest:groupCutoffAuthorityDigest(docs.get(path.call),docs.get(path.binding)),participantScopedRemovalVerified:true,otherAuthorizedParticipantsUnchangedVerified:true}:{}),
    ...Object.fromEntries(["actualAccountReadbackVerified","noPaymentMethod","noDebt","noPaidAddons","noUpgrade","noOverage",
    "roomIdentityVerified","autoCreateDisabled","roomNeverReused","noHiddenOrExternalParticipants","noOtherRoomIssuance",
    "restrictedRoomBrokerVerified","explicitRevocationVerified","refreshCutoffVerified","providerClockBoundVerified",
    "atomicCapacityReserved","independentReadbackReserved","runtimeDeadlineVerified"].map(k=>[k,true]))});
  docs.set(path.evidence,{provider:"livekit",resourceId:resource.resourceId,observedAtMs:now,validUntilMs:expiry,quotaPeriodId:"fixture-period",approvalRef:"fixture",resourceRef:"fixture",providerQuotaRef:"fixture",noCardNoDebtRef:"fixture",privacyRegionEncryptionRef:"fixture",enforcementRef:"fixture",freeRemaining:{participantSeconds:300000,downstreamBytes:50000000000,micros:0,hosts:100,viewers:0,hls:0}});
  docs.set(path.ledger,{provider:"livekit",quotaPeriodId:"fixture-period",reserved:{participantSeconds:0,downstreamBytes:0,micros:0,hosts:0,viewers:0,hls:0},reservationIds:[]});
  if(scope==="room"){
    const stamp={toMillis:()=>expiry}; // test store recreates prototypes only via direct object cloning below
    docs.set("rooms/room",{roomId:"room",rentalId:"rental",ownerUid:"caller",kind:"private",status:"active",isRented:true,expiresAt:stamp});
    docs.set("roomRentals/rental",{roomId:"room",rentalId:"rental",ownerUid:"caller",status:"active",expiresAt:stamp});
  }else docs.set("directChats/chat",{participantUids:participants});
  for(const uid of participants){
    docs.set("users/"+uid,{profileCompleted:true,accountStatus:"active",age:30,blockedUids:[]});
    const itemId=mode==="audio"?"voice_call_24h":"video_call_24h";
    docs.set("users/"+uid+"/entitlements/"+itemId,{itemId,category:mode==="audio"?"voice_call":"video_call",status:"active",expiresAt:expiry});
    docs.set((scope==="room"?"activeRoomGroupCallMemberLocks/":"activeDirectCallMemberLocks/")+uid,{callId,status:"active"});
    if(scope==="room") docs.set("rooms/room/members/"+uid,{uid});
    if(uid!=="pending")docs.set(path.call+"/providerConsents/"+uid,{uid,callId,provider:"livekit",providerResourceId:resource.resourceId,consented:true,expiresAtMs:expiry});
  }
  let transactions=0,commits=0,failCommit=false,tail=Promise.resolve();
  const copy=v=>v===null||typeof v!=="object"?v:Array.isArray(v)?v.map(copy):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)]));
  const store={runTransaction(work){
    const op=tail.then(async()=>{transactions++;const staged=new Map();let writes=false;
      const result=await work({get:async p=>{assert.equal(writes,false,"all reads precede writes");return docs.has(p)?copy(docs.get(p)):null;},
        create:(p,v)=>{writes=true;assert.ok(!docs.has(p));staged.set(p,copy(v));},set:(p,v)=>{writes=true;staged.set(p,copy(v));}});
      if(failCommit)throw Error("FIXTURE_COMMIT_FAILED");
      for(const [p,v] of staged)docs.set(p,v);
      commits++;return result;
    });tail=op.catch(()=>{});return op;
  }};
  const options={mode:"isolated_test",store,now:()=>time,fixtureSigningKey:randomBytes(32)};
  return {docs,options,call:uid=>({auth:{uid},app,data:{callId}}),handler:create(options),counts:()=>({transactions,commits}),failCommit:()=>{failCommit=true},setTime:x=>{time=x}};
}
const deny=async(f,request=f.call("accepted"))=>{
  await assert.rejects(()=>f.handler(request),/CALL_PROVIDER_ENTRYPOINT_DENIED|LIVEKIT_JOIN_ADMISSION_DENIED/);
  assert.equal(f.docs.has(path.reservation),false);
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[]);
};
test("isolated canonical room entrypoint commits one quota reservation before token, pending member need not consent",async()=>{
  const f=fixture();const result=await f.handler(f.call("accepted"));assert.equal(result.liveAuthorized,false);
  assert.equal(result.endpoint,LIVEKIT_JOIN_ENDPOINT);assert.deepEqual(f.counts(),{transactions:1,commits:1});
  assert.equal(f.docs.get(path.reservation).callId,callId);
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);
  const claims=JSON.parse(Buffer.from(result.accessToken.split(".")[1],"base64url"));
  assert.equal(claims.sub,f.docs.get(path.binding).participantBindings[1].opaqueId);
  const concurrent=await Promise.all([f.handler(f.call("accepted")),f.handler(f.call("caller"))]);
  assert.ok(concurrent.every(x=>x.liveAuthorized===false));
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);assert.equal(f.docs.get(path.ledger).reserved.hosts,3);
});
test("isolated direct path uses direct-chat authority and independent direct locks",async()=>{
  const f=fixture("direct","video");f.docs.set("activeRoomGroupCallMemberLocks/accepted",{callId:"different_active_group_call",status:"active"});
  const result=await f.handler(f.call("accepted"));assert.equal(result.liveAuthorized,false);
  assert.equal(f.docs.get(path.ledger).reserved.hosts,2);
});
test("production fails before store access even with complete fixture",async()=>{
  const f=fixture();const handler=create({...f.options,mode:"production"});
  await assert.rejects(()=>handler(f.call("accepted")),/CALL_PROVIDER_ENTRYPOINT_DENIED/);
  assert.equal(f.counts().transactions,0);assert.equal(f.docs.has(path.reservation),false);
});
test("caller only supplies callId; wrong AppCheck or unverified caller rejected before transaction",async()=>{
  for(const request of [{auth:null,app,data:{callId}},{auth:{uid:"accepted"},app:null,data:{callId}},{auth:{uid:"accepted"},app,data:{callId,provider:"videosdk"}},{auth:{uid:"accepted"},app:{appId:""},data:{callId}}]){
    const f=fixture();await deny(f,request);assert.equal(f.counts().transactions,0);
  }
});
test("pending invite, outsider, invalid call lifecycle or emulator cannot use complementary provider",async()=>{
  for(const uid of ["pending","out"]){const f=fixture();await deny(f,f.call(uid));}
  for(const attrs of [{status:"ended"},{mediaPlaneEnvironment:"emulator"},{lockCollectionVersion:1}]){
    const f=fixture();Object.assign(f.docs.get(path.call),attrs);await deny(f);
  }
});
test("absent or wrong provider evidence, room binding, consent, entitlement or account deny without quota writes",async()=>{
  for(const missing of [path.binding,path.evidence,path.call+"/providerConsents/accepted","users/pending/entitlements/voice_call_24h","users/pending","rooms/room/members/pending","activeRoomGroupCallMemberLocks/pending"]){const f=fixture();f.docs.delete(missing);await deny(f);}
  for(const [p,attr,value] of [[path.binding,"provider","videosdk"],[path.evidence,"noCardNoDebtRef",""],["users/pending","accountStatus","suspended"],["roomRentals/rental","status","closed"],["rooms/room","kind","public"],[path.call+"/providerConsents/accepted","consented",false]]){const f=fixture();f.docs.get(p)[attr]=value;await deny(f);}
});
test("conflicting same-scope legacy lock denied, no overwrite of group/direct locks",async()=>{
  const f=fixture();const other="different_active_group_call";
  f.docs.set("activeCallMemberLocks/accepted",{callId:other,status:"active"});
  f.docs.set("callSessions/"+other,{scope:"room",status:"ringing",callerUid:"other",participantUids:["other","accepted"],acceptedUids:[]});
  await deny(f);
});
test("quota depletion and failed commit cannot issue token or reserve",async()=>{
  const f=fixture();f.docs.get(path.ledger).reserved.participantSeconds=299900;await deny(f);
  const trial=fixture();trial.failCommit();await assert.rejects(()=>trial.handler(trial.call("accepted")),/FIXTURE_COMMIT_FAILED/);
  assert.equal(trial.docs.has(path.reservation),false);assert.equal(trial.counts().commits,0);
});
test("after committed access, revocation prevents new token without erasing reservation",async()=>{
  const f=fixture();await f.handler(f.call("accepted"));
  f.docs.get(path.call+"/providerConsents/accepted").consented=false;
  await assert.rejects(()=>f.handler(f.call("accepted")),/CALL_PROVIDER_ENTRYPOINT_DENIED/);
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);
});



test("committed quota reservation cannot be reused for a remapped opaque participant or changed binding",async()=>{
  const f=fixture();await f.handler(f.call("accepted"));
  f.docs.get(path.binding).participantBindings[1].opaqueId=randomUUID();
  await assert.rejects(()=>f.handler(f.call("accepted")),/CALL_PROVIDER_ENTRYPOINT_DENIED/);
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);
});

const {createIsolatedLiveKitDirectCutoff}=require("../lib/livekit-direct-cutoff");
function lifecycle(f,override={}){
 const effects=[],observations=[],events=[];
 const run=createIsolatedLiveKitDirectCutoff({mode:"isolated_test",store:f.options.store,now:f.options.now,
  authorize:async()=>true,removeExact:async e=>{effects.push(e);if(override.effect)await override.effect(e);},
  readIndependentClosure:async ({plan:p,closure:c})=>{observations.push({p,c});return {
   providerResourceId:p.providerResourceId,roomId:p.roomId,roomSid:p.roomSid,participantIds:p.participantIds,
   operationIds:c.attempts.map(a=>a.operationId),revocationCutoffs:c.attempts.map(a=>a.revokeTokenTs),controlReservationRef:p.controlReservationRef,
   evidenceRef:"fixture-independent",observedAtMs:f.options.now(),mediaCeasedAtMs:f.options.now(),
   independentAuthorizedReadback:true,noActiveMedia:true,noHiddenParticipants:true,allRefreshTokensRejected:true,
   noRejoin:true,autoCreateDisabled:true,roomNeverReused:true,noOtherIssuance:true,...override.evidence};},
  attention:async (id,reason)=>events.push({id,reason}),...override.options});
 return {run,effects,observations,events};
}
test("direct token admission requires actual Free exact cutoff/observation capacity and rejects stale or altered plan",async()=>{
 for(const field of ["noPaymentMethod","noDebt","noUpgrade","refreshCutoffVerified","explicitRevocationVerified","atomicCapacityReserved","restrictedRoomBrokerVerified","runtimeDeadlineVerified","independentReadbackReserved"]){
  const f=fixture("direct");f.docs.get(path.cutoffPlan)[field]=false;await deny(f);
 }
 const missing=fixture("direct");missing.docs.delete(path.cutoffPlan);await deny(missing);
 const f=fixture("direct");await f.handler(f.call("accepted"));f.docs.get(path.cutoffPlan).roomSid="RM_changed";
 await assert.rejects(()=>f.handler(f.call("accepted")),/DENIED/);
 assert.equal(f.docs.get(path.ledger).reservationIds.length,1);
});
test("direct deadline closure fences new issuance and removes exactly both opaque participants once; quota retained",async()=>{
 const f=fixture("direct");await f.handler(f.call("accepted"));
 const l=lifecycle(f);
 assert.equal((await l.run(callId,"trusted")).status,"not-due");assert.equal(l.effects.length,0);
 f.setTime(f.docs.get(path.cutoffPlan).startByMs);
 const outcomes=await Promise.all([l.run(callId,"trusted"),l.run(callId,"trusted")]);
 assert.ok(outcomes.some(x=>x.status==="independent-closure-recorded"));
 assert.equal(l.effects.length,2);assert.equal(l.observations.length,1);
 assert.deepEqual(l.effects.map(e=>e.identity).sort(),[...f.docs.get(path.cutoffPlan).participantIds].sort());
 assert.ok(l.effects.every(e=>e.roomSid==="RM_fixture"&&e.revokeTokenTs>Math.floor(e.attemptedAtMs/1000)));
 assert.equal((await l.run(callId,"trusted")).status,"independent-closure-recorded");
 await assert.rejects(()=>f.handler(f.call("accepted")),/DENIED/);
 assert.equal(f.docs.get(path.call).status,"accepted"); // canonical CALLS worker owns status
 assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);assert.equal(f.docs.get(path.ledger).reserved.hosts,2);
});
test("revoked consent closes before deadline; failed provider effect not replayed; partial refresh evidence cannot confirm",async()=>{
 const f=fixture("direct");await f.handler(f.call("accepted"));f.docs.get(path.call+"/providerConsents/accepted").consented=false;
 const l=lifecycle(f,{effect:async()=>{throw Error("uncertain");},evidence:{allRefreshTokensRejected:false}});
 assert.equal((await l.run(callId,"trusted")).status,"cutoff-unconfirmed");
 assert.equal((await l.run(callId,"trusted")).status,"cutoff-unconfirmed");
 assert.equal(l.effects.length,2);assert.equal(l.observations.length,1);assert.ok(l.events.some(e=>e.reason==="cutoff-effect-uncertain"));
 assert.equal(f.docs.get(path.reservation).cutoff.verified,undefined);
 assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);
});
test("untrusted cutoff and invalid room/capacity do not call provider; late confirmed closure records actual deadline miss",async()=>{
 const f=fixture("direct");await f.handler(f.call("accepted"));
 let l=lifecycle(f,{options:{authorize:async()=>false}});
 await assert.rejects(()=>l.run(callId,"wrong"),/DENIED/);assert.equal(l.effects.length,0);
 f.docs.get(path.reservation).directCutoffPlan.roomSid="RM_wrong";
 l=lifecycle(f);await assert.rejects(()=>l.run(callId,"trusted"),/DENIED/);assert.equal(l.effects.length,0);
 const g=fixture("direct");await g.handler(g.call("accepted"));g.setTime(g.docs.get(path.cutoffPlan).expiresAtMs+1000);
 l=lifecycle(g);assert.equal((await l.run(callId,"trusted")).status,"independent-closure-recorded");
 assert.ok(g.docs.get(path.reservation).cutoff.verified.deadlineMissed);
 assert.ok(l.events.some(e=>e.reason==="cutoff-deadline-open"));assert.ok(l.events.some(e=>e.reason==="cutoff-deadline-missed"));
});
test("missing held media quota or expired control reservation cannot dispatch cutoff effects",async()=>{
 const f=fixture("direct");await f.handler(f.call("accepted"));f.setTime(f.docs.get(path.cutoffPlan).startByMs);
 f.docs.get(path.ledger).reserved.hosts=0;
 const l=lifecycle(f);await assert.rejects(()=>l.run(callId,"trusted"),/DENIED/);assert.equal(l.effects.length,0);
 const g=fixture("direct");await g.handler(g.call("accepted"));g.setTime(g.docs.get(path.cutoffPlan).capacityValidUntilMs);
 const z=lifecycle(g);assert.equal((await z.run(callId,"trusted")).status,"cutoff-unconfirmed");
 assert.equal(z.effects.length,0);assert.equal(z.observations.length,0);assert.ok(z.events.some(e=>e.reason==="cutoff-deadline-open"));
});
test("an unrelated reconciled reservation does not strand direct-call cutoff",async()=>{
 const f=fixture("direct"),ledger=f.docs.get(path.ledger);
 ledger.reserved.hosts=3;ledger.reserved.participantSeconds=60;ledger.reserved.downstreamBytes=1000;ledger.reservationIds=["other-call"];
 await f.handler(f.call("accepted"));
 const own=f.docs.get(path.reservation).reservation.quota;
 f.docs.get(path.ledger).reserved={...own};f.docs.get(path.ledger).reservationIds=[callId];
 f.setTime(f.docs.get(path.cutoffPlan).startByMs);
 const l=lifecycle(f);
 assert.equal((await l.run(callId,"trusted")).status,"independent-closure-recorded");
 assert.equal(l.effects.length,2);
});

test('established direct CALLS room revokes on exact current canonical authority loss, not merely terminal status',async()=>{
 const mutations=[
  f=>f.docs.get(path.call).leftUids=['accepted'],f=>f.docs.get(path.call).rejectedUids=['accepted'],
  f=>f.docs.get(path.call).acceptedUids=[],f=>f.docs.get(path.call).participantUids=['caller','other'],
  f=>f.docs.get(path.call).targetId='new-chat',f=>f.docs.get(path.call).mode='video',
  f=>f.docs.get(path.call).maxDurationEndsAt=now+30000,f=>f.docs.delete(path.call),
  f=>f.docs.get('users/accepted').accountStatus='suspended',f=>f.docs.get('users/caller').blockedUids=['accepted'],
  f=>f.docs.get('directChats/chat').participantUids=['caller','other'],f=>f.docs.delete('activeDirectCallMemberLocks/accepted'),
  f=>f.docs.delete('users/accepted/entitlements/voice_call_24h'),f=>f.docs.get('users/accepted/entitlements/voice_call_24h').expiresAt=now+1,
  f=>f.docs.get(path.call+'/providerConsents/accepted').uid='other',f=>f.docs.get(path.call+'/providerConsents/accepted').callId='other_call',
  f=>f.docs.get(path.call+'/providerConsents/accepted').provider='videosdk',f=>f.docs.get(path.call+'/providerConsents/accepted').providerResourceId='other_account',
  f=>f.docs.get(path.call+'/providerConsents/accepted').expiresAtMs=now+50000,
  f=>{f.docs.set('activeCallMemberLocks/accepted',{callId:'different_active_direct_call'});f.docs.set('callSessions/different_active_direct_call',{scope:'direct',status:'ringing',callerUid:'accepted',participantUids:['accepted','other'],acceptedUids:[]})},
 ];
 for(const mutate of mutations){
  const f=fixture('direct');await f.handler(f.call('accepted'));const opaqueIds=[...f.docs.get(path.cutoffPlan).participantIds];
  mutate(f);f.setTime(now+2);const l=lifecycle(f);
  assert.equal((await l.run(callId,'trusted')).status,'independent-closure-recorded');
  assert.deepEqual(l.effects.map(e=>e.identity),opaqueIds);assert.equal(l.observations.length,1);
  assert.equal((await l.run(callId,'trusted')).status,'independent-closure-recorded');assert.equal(l.effects.length,2);
  await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
  assert.equal(f.docs.get(path.ledger).reserved.hosts,2);
 }
});
test('old unbound direct reservations cannot issue anew; their already-bound provider room is closed, never remapped',async()=>{
 const f=fixture('direct');await f.handler(f.call('accepted'));delete f.docs.get(path.reservation).directAuthorityDigest;
 await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
 const l=lifecycle(f);assert.equal((await l.run(callId,'trusted')).status,'independent-closure-recorded');
 assert.equal(l.effects.length,2);assert.equal(f.docs.get(path.ledger).reserved.hosts,2);
});
test('a deadline crossing during exact authority reads closes the reserved room before release',async()=>{
 const f=fixture('direct');await f.handler(f.call('accepted'));
 const base=f.options.store;const l=lifecycle(f,{options:{store:{runTransaction:(work)=>base.runTransaction(tx=>work({...tx,get:async p=>{
  const v=await tx.get(p);if(p==='directChats/chat')f.setTime(f.docs.get(path.cutoffPlan).startByMs);return v;
 }}))}}});
 assert.equal((await l.run(callId,'trusted')).status,'independent-closure-recorded');assert.equal(l.effects.length,2);
 assert.equal(f.docs.get(path.reservation).cutoff.closedAtMs,f.docs.get(path.cutoffPlan).startByMs);
});
test('join refuses slow transaction whose canonical entitlement expires during reads',async()=>{
 const f=fixture('direct');f.docs.get('users/accepted/entitlements/voice_call_24h').expiresAt=now+1;
 const base=f.options.store;const handler=create({...f.options,store:{runTransaction:work=>base.runTransaction(tx=>work({...tx,get:async p=>{
  const v=await tx.get(p);if(p==='directChats/chat')f.setTime(now+2);return v;
 }}))}});
 await assert.rejects(()=>handler(f.call('accepted')),/DENIED/);assert.equal(f.docs.has(path.reservation),false);
});

test('isolated group CALLS never admits complementary media beyond the earliest exact room or rental expiry',async()=>{
 for(const field of ['rooms/room','roomRentals/rental']){
  const f=fixture();f.docs.get(field).expiresAt={toMillis:()=>now+119999};await deny(f);
 }
 const equal=fixture();assert.equal((await equal.handler(equal.call('accepted'))).liveAuthorized,false);
});
test('isolated group binding rejects absent or foreign canonical room, rental, owner and member identity',async()=>{
 for(const mutate of [f=>delete f.docs.get(path.binding).canonicalRoom,
  f=>f.docs.get(path.binding).canonicalRoom.sourceVerified=false,
  f=>f.docs.get(path.binding).canonicalRoom.roomId='other',f=>f.docs.get(path.binding).canonicalRoom.rentalId='other',
  f=>f.docs.get(path.binding).canonicalRoom.ownerUid='other',f=>f.docs.get(path.binding).canonicalRoom.callerUid='accepted',f=>f.docs.get('rooms/room/members/accepted').uid='other',
  f=>f.docs.get('rooms/room/members/accepted').role='guest']){const f=fixture();mutate(f);await deny(f);}
});
test('group reservation cannot be repurposed for another otherwise valid room/rental or new owner; original held quota stays',async()=>{
 for(const type of ['room','owner']){
  const f=fixture();await f.handler(f.call('accepted'));
  const binding=f.docs.get(path.binding),call=f.docs.get(path.call),room=f.docs.get('rooms/room'),rental=f.docs.get('roomRentals/rental');
  if(type==='room'){
   call.targetId='other-room';call.rentalId='other-rental';binding.canonicalRoom={roomId:call.targetId,rentalId:call.rentalId,ownerUid:'caller',callerUid:'caller',sourceVerified:true};
   f.docs.set('rooms/other-room',{...room,roomId:call.targetId,rentalId:call.rentalId});
   f.docs.set('roomRentals/other-rental',{...rental,roomId:call.targetId,rentalId:call.rentalId});
   for(const uid of call.participantUids)f.docs.set('rooms/other-room/members/'+uid,{uid});
  }else{room.ownerUid='new-owner';rental.ownerUid='new-owner';binding.canonicalRoom.ownerUid='new-owner';}
  await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
  assert.deepEqual(f.docs.get(path.ledger).reservationIds,[callId]);assert.equal(f.docs.get(path.ledger).reserved.hosts,3);
 }
});
test('rental shortening after group reservation prevents a new token, while same-rental renewal cannot extend original provider reservation',async()=>{
 const f=fixture();await f.handler(f.call('accepted'));
 f.docs.get('roomRentals/rental').expiresAt={toMillis:()=>now+119999};await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
 f.docs.get('rooms/room').expiresAt={toMillis:()=>now+200000};f.docs.get('roomRentals/rental').expiresAt={toMillis:()=>now+200000};
 assert.equal((await f.handler(f.call('accepted'))).liveAuthorized,false);
 f.docs.get(path.binding).expiresAtMs=now+180000;f.docs.get(path.binding).bounds.cutoffAtMs=now+180000;
 await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);assert.equal(f.docs.get(path.ledger).reserved.hosts,3);
});

test('current group media start must have exact signed internal canonical duration and may not reset to a new deadline',async()=>{
 for(const mode of ['audio','video']){
  const max=mode==='audio'?300000:180000;
  const valid=fixture('room',mode);const call=valid.docs.get(path.call);call.connectedAt={toMillis:()=>now-1000};call.maxDurationEndsAt={toMillis:()=>now-1000+max};call.durationStartSource='signed_media_provider';
  assert.equal((await valid.handler(valid.call('accepted'))).liveAuthorized,false);
  for(const mutate of [c=>delete c.maxDurationEndsAt,c=>delete c.connectedAt,c=>c.durationStartSource='client',
   c=>c.maxDurationEndsAt={toMillis:()=>now-1000+max+1},c=>c.connectedAt={toMillis:()=>now+1}]){
   const f=fixture('room',mode);Object.assign(f.docs.get(path.call),{connectedAt:call.connectedAt,maxDurationEndsAt:call.maxDurationEndsAt,durationStartSource:call.durationStartSource});
   mutate(f.docs.get(path.call));await deny(f);
  }
 }
});

function groupLifecycle(f,override={}){
 const effects=[],observations=[],events=[];
 const run=createIsolatedLiveKitGroupCutoff({mode:'isolated_test',store:f.options.store,now:f.options.now,authorize:async()=>true,
  removeExact:async e=>{effects.push(e);if(override.effect)await override.effect(e)},
  readIndependentClosure:async ({plan:p,entry:e})=>{observations.push({p,e});return {providerResourceId:p.providerResourceId,roomId:p.roomId,roomSid:p.roomSid,identity:e.identity,operationId:e.operationId,revokeTokenTs:e.revokeTokenTs,
   controlReservationRef:p.controlReservationRef,evidenceRef:'fixture-independent',observedAtMs:f.options.now(),mediaCeasedAtMs:f.options.now(),
   independentAuthorizedReadback:true,exactParticipantNoActiveMedia:true,allRefreshTokensRejected:true,noRejoin:true,otherAuthorizedParticipantsUnchanged:true,roomNeverReused:true,noOtherIssuance:true,...override.evidence}},
  attention:async(id,status)=>events.push({id,status}),...override.options});
 return {run,effects,observations,events};
}
function acceptThird(f){f.docs.get(path.call).acceptedUids=['accepted','pending'];f.docs.set(path.call+'/providerConsents/pending',{...f.docs.get(path.call+'/providerConsents/accepted'),uid:'pending'})}
test('group access requires exact participant-scoped cutoff capacity before any quota/token; cannot rebind stored plan',async()=>{
 for(const field of ['participantScopedRemovalVerified','otherAuthorizedParticipantsUnchangedVerified','explicitRevocationVerified','atomicCapacityReserved','noPaymentMethod']){
  const f=fixture();f.docs.get(path.cutoffPlan)[field]=false;await deny(f);
 }
 for(const mutate of [f=>f.docs.delete(path.cutoffPlan),f=>f.docs.get(path.cutoffPlan).removeOperationsReserved=2,f=>f.docs.get(path.cutoffPlan).independentObservationsReserved=2,f=>f.docs.get(path.cutoffPlan).authorityDigest='a'.repeat(64)]){const f=fixture();mutate(f);await deny(f);}
 const f=fixture();await f.handler(f.call('accepted'));f.docs.get(path.reservation).groupCutoffPlan.roomSid='RM_foreign';
 await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);assert.equal(f.docs.get(path.ledger).reserved.hosts,3);
});
test('departed accepted participant is independently revoked once while remaining authorized participants retain join and quota',async()=>{
 const f=fixture();acceptThird(f);await f.handler(f.call('accepted'));await f.handler(f.call('pending'));
 const p=f.docs.get(path.cutoffPlan),l=groupLifecycle(f);assert.equal((await l.run(callId,'trusted')).status,'not-due');
 f.docs.get(path.call).leftUids=['accepted'];f.docs.delete('activeRoomGroupCallMemberLocks/accepted');f.setTime(now+100);
 const outcomes=await Promise.all([l.run(callId,'trusted'),l.run(callId,'trusted')]);assert.ok(outcomes.some(x=>x.status==='participant-independent-closure-recorded'));
 assert.equal(l.effects.length,1);assert.equal(l.effects[0].identity,p.participantIds[1]);assert.equal(l.observations.length,1);
 assert.equal((await f.handler(f.call('pending'))).liveAuthorized,false);await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
 // Readding a departed identity cannot erase its committed cutoff even if a
 // canonical update otherwise makes the call/membership valid again.
 f.docs.get(path.call).leftUids=[];f.docs.set('activeRoomGroupCallMemberLocks/accepted',{callId,status:'active'});
 await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);
 assert.equal(f.docs.get(path.ledger).reserved.hosts,3);assert.equal(f.docs.get(path.call).status,'accepted');
 assert.equal((await l.run(callId,'trusted')).status,'participant-independent-closure-recorded');assert.equal(l.effects.length,1);
});
test('pending invite without consent is not removed or evidence of installed media; added legitimate consent can join',async()=>{
 const f=fixture();await f.handler(f.call('accepted'));const l=groupLifecycle(f);
 assert.equal((await l.run(callId,'trusted')).status,'not-due');assert.equal(l.effects.length,0);
 await assert.rejects(()=>f.handler(f.call('pending')),/DENIED/);acceptThird(f);assert.equal((await f.handler(f.call('pending'))).liveAuthorized,false);
});
test('whole group closes exact original opaque identities on due, invalid rental, changed authority, lost caller or no eligible peer',async()=>{
 for(const mutate of [f=>f.setTime(f.docs.get(path.cutoffPlan).startByMs),f=>f.docs.get('roomRentals/rental').status='closed',f=>f.docs.get(path.call).targetId='other',f=>f.docs.delete(path.call),f=>f.docs.get('users/caller').accountStatus='suspended',f=>f.docs.get(path.call+'/providerConsents/accepted').providerResourceId='other']){
  const f=fixture();await f.handler(f.call('accepted'));const ids=[...f.docs.get(path.cutoffPlan).participantIds];mutate(f);const l=groupLifecycle(f);
  assert.equal((await l.run(callId,'trusted')).status,'group-independent-closure-recorded');assert.deepEqual(l.effects.map(e=>e.identity),ids);assert.equal(l.observations.length,3);
  await assert.rejects(()=>f.handler(f.call('accepted')),/DENIED/);assert.equal(f.docs.get(path.ledger).reserved.hosts,3);
  assert.equal((await l.run(callId,'trusted')).status,'group-independent-closure-recorded');assert.equal(l.effects.length,3);
 }
});
test('ambiguous group effect cannot auto-retry or claim closure when independent proof is incomplete',async()=>{
 const f=fixture();acceptThird(f);await f.handler(f.call('accepted'));await f.handler(f.call('pending'));f.docs.get(path.call).leftUids=['accepted'];
 const l=groupLifecycle(f,{effect:async()=>{throw Error('uncertain')},evidence:{allRefreshTokensRejected:false}});
 assert.equal((await l.run(callId,'trusted')).status,'group-cutoff-unconfirmed');assert.equal(l.effects.length,1);assert.equal(l.observations.length,1);
 assert.equal((await l.run(callId,'trusted')).status,'group-cutoff-unconfirmed');assert.equal(l.effects.length,1);assert.equal(l.observations.length,1);
 assert.equal(f.docs.get(path.ledger).reserved.hosts,3);assert.equal((await f.handler(f.call('pending'))).liveAuthorized,false);
});
test('group cutoff requires exact held quota and refuses any real-mode mutation',async()=>{
 const f=fixture();await f.handler(f.call('accepted'));f.setTime(f.docs.get(path.cutoffPlan).startByMs);f.docs.get(path.ledger).reserved.hosts=0;
 const l=groupLifecycle(f);await assert.rejects(()=>l.run(callId,'trusted'),/DENIED/);assert.equal(l.effects.length,0);
 const g=fixture();await g.handler(g.call('accepted'));const real=groupLifecycle(g,{options:{mode:'production'}});await assert.rejects(()=>real.run(callId,'trusted'),/DENIED/);assert.equal(real.effects.length,0);
});

test('group independent proof records an actual early revocation latency miss rather than declaring timely cutoff',async()=>{
 const f=fixture();acceptThird(f);await f.handler(f.call('accepted'));await f.handler(f.call('pending'));f.docs.get(path.call).leftUids=['accepted'];
 const l=groupLifecycle(f,{effect:async()=>f.setTime(f.options.now()+6000)});
 assert.equal((await l.run(callId,'trusted')).status,'participant-independent-closure-recorded');
 const e=f.docs.get(path.reservation).groupCutoffState.entries[1];assert.equal(e.verified.revocationLatencyMissed,true);assert.equal(e.verified.deadlineMissed,false);
 assert.ok(l.events.some(x=>x.status==='group-revocation-latency-missed'));assert.equal(l.effects.length,1);
});
