const test=require("node:test"),assert=require("node:assert/strict");const{GROUP_CALL_BILLING_COLLECTION_ENABLED,evaluateGroupCallSettlement,evaluateGroupCallSettlementForEmulator,groupCallSettlementLedgerDebitAmount}=require("../lib/group-call-settlement");
const p={policyId:"group_call_policy_1",version:3,active:true,audioCoinsPerMinute:60,videoCoinsPerMinute:120,updatedAtMs:1800000000000};
const b={callId:"call_20261212_00000001",status:"ended",mode:"audio",initiatorUid:"owner",participantUids:["owner","member"],acceptedUids:["member"],leftUids:[],rejectedUids:[],connectedAtMs:1800000000000,endedAtMs:1800000120000,maxDurationMs:300000,pricingPolicy:p,billingConsents:{owner:{consented:true,policyId:p.policyId,policyVersion:3,consentedAtMs:1799999999000},member:{consented:true,policyId:p.policyId,policyVersion:3,consentedAtMs:1799999999000}},mediaPlaneDeploymentId:"x_mood_sfu_emulator_2026",providerIntervals:[{participantUid:"owner",connectionId:"owner_conn_001",deploymentId:"x_mood_sfu_emulator_2026",provider:"x_mood_platform_sfu_v1",status:"disconnected",startedAtMs:1800000000000,endedAtMs:1800000120000},{participantUid:"member",connectionId:"member_conn_001",deploymentId:"x_mood_sfu_emulator_2026",provider:"x_mood_platform_sfu_v1",status:"disconnected",startedAtMs:1800000000000,endedAtMs:1800000120000}]};
test("hard-disabled collection remains blocked even with synthetic complete evidence",()=>{assert.equal(GROUP_CALL_BILLING_COLLECTION_ENABLED,false);assert.deepEqual(evaluateGroupCallSettlement(b),{eligible:false,reason:"collection_disabled"});});
test("rejects group-call duration overrides instead of accepting owner-configured values",()=>{
 assert.equal(evaluateGroupCallSettlement({...b,mode:"video",maxDurationMs:300000}).reason,"invalid_call_identity");
 assert.equal(evaluateGroupCallSettlement({...b,maxDurationMs:180000}).reason,"invalid_call_identity");
});
test("group-call debit ledger amount uses the same signed convention as wallet reconciliation",()=>{
 assert.equal(groupCallSettlementLedgerDebitAmount(1),-1);
 assert.equal(groupCallSettlementLedgerDebitAmount(100000),-100000);
 assert.throws(()=>groupCallSettlementLedgerDebitAmount(0),/GROUP_CALL_LEDGER_AMOUNT_INVALID/);
 assert.throws(()=>groupCallSettlementLedgerDebitAmount(-1),/GROUP_CALL_LEDGER_AMOUNT_INVALID/);
 assert.throws(()=>groupCallSettlementLedgerDebitAmount(Number.MAX_SAFE_INTEGER+1),/GROUP_CALL_LEDGER_AMOUNT_INVALID/);
});
test("requires terminal state and matching policy-version consent",()=>{assert.equal(evaluateGroupCallSettlement({...b,status:"accepted"}).reason,"call_not_terminal");assert.equal(evaluateGroupCallSettlement({...b,billingConsents:{...b.billingConsents,member:undefined}}).reason,"consent_missing_or_stale");assert.equal(evaluateGroupCallSettlement({...b,billingConsents:{...b.billingConsents,member:{...b.billingConsents.member,policyVersion:2}}}).reason,"consent_missing_or_stale");});
test("rejects missing or mismatched provider deployment and intervals",()=>{assert.equal(evaluateGroupCallSettlement({...b,mediaPlaneDeploymentId:null}).reason,"provider_deployment_unbound");assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:[]}).reason,"provider_interval_missing_or_invalid");assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:b.providerIntervals.map(x=>({...x,deploymentId:"different_sfu_2026"}))}).reason,"provider_interval_missing_or_invalid");assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:b.providerIntervals.map(x=>({...x,status:"connected"}))}).reason,"provider_interval_missing_or_invalid");});
test("requires every accepted member to have a closed provider interval",()=>{assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:[b.providerIntervals[0]]}).reason,"provider_interval_missing_or_invalid");assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:b.providerIntervals.map(x=>({...x,endedAtMs:x.startedAtMs}))}).reason,"provider_interval_missing_or_invalid");});
test("consent must predate media connection",()=>{assert.equal(evaluateGroupCallSettlement({...b,billingConsents:{...b.billingConsents,member:{...b.billingConsents.member,consentedAtMs:b.connectedAtMs+1}}}).reason,"consent_missing_or_stale");});
test("rejects provider intervals for non-billable members and overlapping/reused connection IDs",()=>{const intruder={...b.providerIntervals[0],participantUid:"outsider",connectionId:"outsider_conn_01"};assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:[...b.providerIntervals,intruder]}).reason,"provider_interval_missing_or_invalid");const overlap={...b.providerIntervals[0],connectionId:"owner_conn_002",startedAtMs:b.connectedAtMs+30000,endedAtMs:b.endedAtMs};assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:[...b.providerIntervals,overlap]}).reason,"provider_interval_missing_or_invalid");const reused={...b.providerIntervals[1],participantUid:"owner",connectionId:b.providerIntervals[0].connectionId};assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:[b.providerIntervals[0],reused]}).reason,"provider_interval_missing_or_invalid");});

test("rejects group settlements beyond fixed audio/video limits and inconsistent member state",()=>{assert.equal(evaluateGroupCallSettlement({...b,participantUids:["owner","a","b","c","d","e"],acceptedUids:["a","b","c","d","e"]}).reason,"invalid_call_identity");assert.equal(evaluateGroupCallSettlement({...b,mode:"video",participantUids:["owner","a","b","c","d"],acceptedUids:["a","b","c","d"]}).reason,"invalid_call_identity");assert.equal(evaluateGroupCallSettlement({...b,acceptedUids:["member","outsider"]}).reason,"invalid_call_identity");assert.equal(evaluateGroupCallSettlement({...b,acceptedUids:["member","member"]}).reason,"invalid_call_identity");assert.equal(evaluateGroupCallSettlement({...b,acceptedUids:["member"],leftUids:["member"]}).reason,"invalid_call_identity");assert.equal(evaluateGroupCallSettlement({...b,rejectedUids:["outsider"]}).reason,"invalid_call_identity");});

test("rejects non-canonical internal provider and emulator deployment identifiers",()=>{
 assert.equal(evaluateGroupCallSettlement({...b,mediaPlaneDeploymentId:"x_mood_sfu_emulator_01"}).reason,"provider_deployment_unbound");
 assert.equal(evaluateGroupCallSettlement({...b,providerIntervals:b.providerIntervals.map(x=>({...x,provider:"third_party_sfu"}))}).reason,"provider_interval_missing_or_invalid");
});


test("emulator settlement planning is explicitly isolated and does not change the production collection gate",()=>{
 const prior=process.env.FIRESTORE_EMULATOR_HOST;
 try {
  delete process.env.FIRESTORE_EMULATOR_HOST;
  assert.throws(()=>evaluateGroupCallSettlementForEmulator(b),/GROUP_CALL_EMULATOR_ONLY/);
  process.env.FIRESTORE_EMULATOR_HOST="127.0.0.1:8080";
  assert.equal(GROUP_CALL_BILLING_COLLECTION_ENABLED,false);
  const result=evaluateGroupCallSettlementForEmulator(b);
  assert.equal(result.eligible,true);
  if(result.eligible){assert.equal(result.plan.mediaPlaneDeploymentId,"x_mood_sfu_emulator_2026");assert.equal(result.plan.totalAmount,120);}
 } finally { if(prior===undefined)delete process.env.FIRESTORE_EMULATOR_HOST;else process.env.FIRESTORE_EMULATOR_HOST=prior; }
});

test("provider intervals may start before group media start but billable duration is clamped to that start", () => {
 const preJoin = {
  ...b,
  providerIntervals: [
   { ...b.providerIntervals[0], startedAtMs: b.connectedAtMs - 10_000 },
   { ...b.providerIntervals[1] },
  ],
 };
 assert.equal(evaluateGroupCallSettlement(preJoin).reason, "collection_disabled");
 const prior = process.env.FIRESTORE_EMULATOR_HOST;
 try {
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  const result = evaluateGroupCallSettlementForEmulator(preJoin);
  assert.equal(result.eligible, true);
  if (result.eligible) {
   assert.equal(result.plan.participants.find(x => x.uid === "owner").connectedDurationMs, b.endedAtMs - b.connectedAtMs);
   assert.equal(result.plan.participants.find(x => x.uid === "member").connectedDurationMs, b.endedAtMs - b.connectedAtMs);
  }
 } finally {
  if (prior === undefined) delete process.env.FIRESTORE_EMULATOR_HOST;
  else process.env.FIRESTORE_EMULATOR_HOST = prior;
 }
});
