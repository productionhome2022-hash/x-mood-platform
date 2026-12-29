const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID,randomBytes}=require("node:crypto");
const {createIsolatedLiveKitCallAccessHandler:create}=require("../lib/livekit-call-provider-entrypoint");
const {APPROVED_CALL_RESOURCES}=require("../lib/approved-call-provider-admission");
const {LIVEKIT_JOIN_ENDPOINT}=require("../lib/livekit-join-token-adapter");
const resource=APPROVED_CALL_RESOURCES.livekit;
const now=1760000000000,callId="call_0123456789abcdef";
const app={appId:"1:697303475139:web:8869603bda6f1a3c3ed376"};
const path={call:"callSessions/"+callId,binding:"callProviderBindings/"+callId,
  evidence:"callProviderResourceEvidence/"+resource.resourceId,ledger:"callProviderQuotaLedgers/"+resource.resourceId,
  reservation:"callProviderReservations/"+callId};
function fixture(scope="room",mode="audio"){
  let time=now;const expiry=now+120000,participants=scope==="room"?["caller","accepted","pending"]:["caller","accepted"];
  const roomId=randomUUID();const docs=new Map();
  docs.set(path.call,{callId,scope,mode,callerUid:"caller",targetId:scope==="room"?"room":"chat",rentalId:scope==="room"?"rental":undefined,status:"accepted",lockCollectionVersion:2,participantUids:participants,acceptedUids:["accepted"],leftUids:[],rejectedUids:[]});
  docs.set(path.binding,{callId,scope,mode,provider:"livekit",providerResourceId:resource.resourceId,participantUids:participants,verificationRef:"fixture",expiresAtMs:expiry,
    room:{providerResourceId:resource.resourceId,endpoint:LIVEKIT_JOIN_ENDPOINT,opaqueId:roomId,precreated:true,autoCreateDisabled:true,maxParticipants:participants.length,readbackRef:"fixture",observedAtMs:now,cutoffEnforcedRef:"fixture-cutoff"},
    bounds:{participantSeconds:participants.length*120,downstreamBytes:100000,micros:0,cutoffAtMs:expiry,cutoffEnforcedRef:"fixture-cutoff",tariffRef:"fixture"},
    participantBindings:participants.map(uid=>({uid,opaqueId:randomUUID()}))});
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
