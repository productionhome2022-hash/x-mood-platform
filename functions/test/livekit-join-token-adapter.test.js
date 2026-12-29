const test=require("node:test");
const assert=require("node:assert/strict");
const {createHmac,randomBytes,randomUUID}=require("node:crypto");
const {reserveApprovedCallProvider,APPROVED_CALL_RESOURCES}=require("../lib/approved-call-provider-admission");
const {issueIsolatedLiveKitJoinToken:issue,LIVEKIT_JOIN_ENDPOINT}=require("../lib/livekit-join-token-adapter");
const resource=APPROVED_CALL_RESOURCES.livekit;
const now=1760000000000;
function fixture(scope="room",mode="audio"){
  const participantUids=scope==="direct"?["member-caller","member-peer"]:["member-caller","member-peer","member-pending"];
  const count=participantUids.length,expiresAtMs=now+120000;
  const session={id:"call_0123456789abcdef",provider:"livekit",scope,mode,participantCount:count,viewers:0,useHls:false,expiresAtMs,appCheckVerified:true,firebaseAuthVerified:true,memberEligible:true,membershipVerified:true,consentVerified:true,scopeAuthorized:true,privateAccessVerified:true,sovereignSessionAccepted:true,requestedFeatures:[]};
  const evidence={provider:"livekit",resourceId:resource.resourceId,observedAtMs:now,validUntilMs:expiresAtMs,quotaPeriodId:"fixture-period",approvalRef:"fixture",resourceRef:"fixture",providerQuotaRef:"fixture",noCardNoDebtRef:"fixture",privacyRegionEncryptionRef:"fixture",enforcementRef:"fixture",freeRemaining:{participantSeconds:300000,downstreamBytes:50000000000,micros:0,hosts:100,viewers:0,hls:0}};
  const priorLedger={provider:"livekit",quotaPeriodId:evidence.quotaPeriodId,reserved:{participantSeconds:0,downstreamBytes:0,micros:0,hosts:0,viewers:0,hls:0},reservationIds:[]};
  const bounds={participantSeconds:count*120,downstreamBytes:100000,micros:0,cutoffAtMs:expiresAtMs,cutoffEnforcedRef:"fixture-cutoff",tariffRef:"fixture"};
  const reservation=reserveApprovedCallProvider(session,evidence,priorLedger,bounds,now);
  const providerRoomId=randomUUID();
  const call={callId:session.id,scope,mode,status:"accepted",callerUid:participantUids[0],participantUids,acceptedUids:[participantUids[1]],leftUids:[],rejectedUids:[],provider:"livekit",providerResourceId:resource.resourceId,providerRoomId,participantBindings:participantUids.map(uid=>({uid,opaqueId:randomUUID()}))};
  const room={providerResourceId:resource.resourceId,endpoint:LIVEKIT_JOIN_ENDPOINT,opaqueId:providerRoomId,precreated:true,autoCreateDisabled:true,maxParticipants:count,readbackRef:"fixture",observedAtMs:now,cutoffEnforcedRef:bounds.cutoffEnforcedRef};
  return {mode:"isolated_test",record:{session,evidence,priorLedger,bounds,reservation,currentLedger:structuredClone(reservation.ledger),committedAtMs:now,committedTransactionRef:"fixture",call,room},principal:{uid:participantUids[1],firebaseAuthVerified:true,appCheckVerified:true,currentEligibilityVerified:true,participantConsentVerified:true},nowMs:now,fixtureSigningKey:randomBytes(32)};
}
function decode(result,key){
  const [header,body,signature]=result.accessToken.split(".");
  assert.equal(signature,createHmac("sha256",key).update(header+"."+body,"ascii").digest("base64url"));
  assert.deepEqual(JSON.parse(Buffer.from(header,"base64url")),{alg:"HS256",typ:"JWT"});
  return JSON.parse(Buffer.from(body,"base64url"));
}
const denied=f=>assert.throws(()=>issue(f),/LIVEKIT_JOIN_ADMISSION_DENIED/);
test("actual HS256 scoped token test fixture uses verified existing provider endpoint; no live authorization",()=>{
  const f=fixture();const result=issue(f),jwt=decode(result,f.fixtureSigningKey);
  assert.equal(result.endpoint,"wss://project-x-mood-platform-q4m1tlxx.livekit.cloud");assert.equal(result.liveAuthorized,false);
  assert.equal(jwt.sub,f.record.call.participantBindings[1].opaqueId);
  assert.equal(jwt.video.room,f.record.call.providerRoomId);assert.equal(jwt.exp-jwt.nbf,30);
  assert.equal(jwt.iss,"x_mood_local_signature_fixture");assert.equal(jwt.video.roomJoin,true);
  assert.equal(jwt.video.canPublish,true);assert.equal(jwt.video.canSubscribe,true);
  for(const key of ["roomCreate","roomList","roomAdmin","roomRecord","ingressAdmin","canPublishData","canUpdateOwnMetadata","hidden"]) assert.equal(jwt.video[key],false);
  assert.deepEqual(jwt.video.canPublishSources,["microphone"]);
  assert.deepEqual(Object.keys(jwt).sort(),["exp","iss","nbf","sub","video"]);
  assert.doesNotMatch(JSON.stringify(jwt),/member-caller|member-peer|member-pending|call_0123456789abcdef/);
});
test("video direct scoped token restricts publish sources to camera and microphone",()=>{
  const f=fixture("direct","video");const jwt=decode(issue(f),f.fixtureSigningKey);assert.deepEqual(jwt.video.canPublishSources,["microphone","camera"]);
});
test("production and missing mode cannot issue regardless of supplied proofs",()=>{
  denied();const f=fixture();f.mode="production";denied(f);
});
test("no pending invite, outsider, rejected or departed participant can join",()=>{
  for(const uid of ["member-pending","outsider"]){const f=fixture();f.principal.uid=uid;denied(f);}
  for(const key of ["leftUids","rejectedUids"]){const f=fixture();f.record.call[key]=[f.principal.uid];denied(f);}
});
test("wrong provider, room, endpoint, account or room auto-creation denied",()=>{
  for(const [key,value] of [["providerResourceId","wrong"],["endpoint","https://wrong.invalid"],["autoCreateDisabled",false],["precreated",false],["maxParticipants",4],["opaqueId",randomUUID()]]){const f=fixture();f.record.room[key]=value;denied(f);}
  const f=fixture();f.record.call.provider="videosdk";denied(f);
});
test("no identity, App Check, current eligibility or consent proof no join",()=>{
  for(const key of ["firebaseAuthVerified","appCheckVerified","currentEligibilityVerified","participantConsentVerified"]){const f=fixture();f.principal[key]=false;denied(f);}
});
test("recompute original admission bounds, exact reservation and still committed ledger",()=>{
  for(const mutate of [f=>f.record.reservation.quota.downstreamBytes++,f=>f.record.currentLedger.reservationIds=[],f=>f.record.currentLedger.reserved.hosts=0,f=>f.record.evidence.noCardNoDebtRef="",f=>f.record.bounds.cutoffEnforcedRef="",f=>f.record.room.cutoffEnforcedRef="different",f=>f.record.session.requestedFeatures=["recording"]]){const f=fixture();mutate(f);denied(f);}
});
test("stale, expired or uncommitted room and reservation evidence denied",()=>{
  for(const mutate of [f=>f.record.committedAtMs=now-31000,f=>f.record.room.observedAtMs=now-31000,f=>f.record.committedTransactionRef="",f=>f.nowMs=now+120000,f=>f.record.call.status="ended"]){const f=fixture();mutate(f);denied(f);}
});
test("participant mapping is opaque and unique, never accepts direct raw UID or duplicate",()=>{
  for(const value of ["member-peer","name@example.com"]){const f=fixture();f.record.call.participantBindings[1].opaqueId=value;denied(f);}
  const f=fixture();f.record.call.participantBindings[1].opaqueId=f.record.call.participantBindings[0].opaqueId;denied(f);
});
