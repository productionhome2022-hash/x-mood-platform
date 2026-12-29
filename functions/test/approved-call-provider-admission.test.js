const test = require("node:test");
const assert = require("node:assert/strict");
const {reserveApprovedCallProvider: reserve, APPROVED_CALL_RESOURCES: resources} = require("../lib/approved-call-provider-admission.js");
const now = 1760000000000;
const fixture = (provider="livekit") => {
  const limits = {participantSeconds:300000,downstreamBytes:50000000000,micros:0,hosts:100,viewers:0,hls:0};
  if(provider==="videosdk") Object.assign(limits,{micros:20000000,hosts:50,viewers:100,hls:1});
  return {
    session:{id:"call_0123456789abcdef",provider,scope:"room",mode:"audio",participantCount:5,viewers:0,useHls:false,expiresAtMs:now+300000,appCheckVerified:true,firebaseAuthVerified:true,memberEligible:true,membershipVerified:true,consentVerified:true,scopeAuthorized:true,privateAccessVerified:true,sovereignSessionAccepted:true,requestedFeatures:[]},
    evidence:{provider,resourceId:resources[provider].resourceId,observedAtMs:now,validUntilMs:now+300000,quotaPeriodId:"test-fixture",approvalRef:"fixture",resourceRef:"fixture",providerQuotaRef:"fixture",noCardNoDebtRef:"fixture",privacyRegionEncryptionRef:"fixture",enforcementRef:"fixture",freeRemaining:limits},
    ledger:{provider,quotaPeriodId:"test-fixture",reserved:{participantSeconds:0,downstreamBytes:0,micros:0,hosts:0,viewers:0,hls:0},reservationIds:[]},
    bounds:{participantSeconds:1500,downstreamBytes:100000,micros:provider==="videosdk"?10000:0,cutoffAtMs:now+300000,cutoffEnforcedRef:"fixture",tariffRef:"fixture"},
  };
};
const run = f => reserve(f.session,f.evidence,f.ledger,f.bounds,now);
const denied = f => assert.throws(()=>run(f), /CALL_PROVIDER_ADMISSION_DENIED/);
test("real unverified state fails closed",()=>{const f=fixture();f.evidence=null;denied(f);});
test("synthetic LiveKit worst-case reserved and replay rejected",()=>{const f=fixture(); const result=run(f);assert.equal(result.ledger.reserved.participantSeconds,1500); f.ledger=result.ledger;denied(f);});
test("quota seconds and bytes prevent cumulative overage",()=>{let f=fixture(); f.ledger.reserved.participantSeconds=299000;denied(f); f=fixture();f.ledger.reserved.downstreamBytes=49999990000;denied(f);});
test("no card/no debt, cutoff, region and privacy evidence required",()=>{for(const key of ["noCardNoDebtRef","enforcementRef","privacyRegionEncryptionRef"]){const f=fixture();f.evidence[key]="";denied(f);} const f=fixture();f.bounds.cutoffEnforcedRef="";denied(f);});
test("stale quota and mismatched resource or period denied",()=>{for(const [key,value] of [["observedAtMs",now-61000],["resourceId","wrong"],["quotaPeriodId","wrong"]]){const f=fixture();f.evidence[key]=value;denied(f);}});
test("all identity and consent gates deny without proof",()=>{for(const key of ["appCheckVerified","firebaseAuthVerified","memberEligible","membershipVerified","consentVerified","scopeAuthorized","privateAccessVerified","sovereignSessionAccepted"]){const f=fixture();f.session[key]=false;denied(f);}});
test("group caps and constitutional durations",()=>{let f=fixture();f.session.participantCount=6;denied(f);f=fixture();f.session.mode="video";denied(f);f.session.participantCount=4;denied(f);});
test("VideoSDK one-time promotional cap and nonzero maximum cost",()=>{let f=fixture("videosdk");assert.equal(run(f).ledger.reserved.micros,10000);f.ledger.reserved.micros=19995000;denied(f);f=fixture("videosdk");f.bounds.micros=0;denied(f);f=fixture("videosdk");f.evidence.freeRemaining.micros=20000001;denied(f);});
test("reject recording, transcription, PSTN, agents and automatic failover",()=>{for(const feature of ["recording","transcription","pstn","agents","fallback"]){const f=fixture();f.session.requestedFeatures=[feature];denied(f);}});
test("direct two only, public unauthorized rejected, HLS only within provider cap",()=>{let f=fixture();f.session.scope="direct";denied(f);f.session.participantCount=2;assert.equal(run(f).quota.hosts,2);f.session.scopeAuthorized=false;denied(f);f=fixture("videosdk");f.session.scope="broadcast";f.session.useHls=true;assert.equal(run(f).quota.hls,1);f.ledger.reserved.hls=1;denied(f);});
