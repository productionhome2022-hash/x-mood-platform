const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { requireVerifiedMediaBucketName, featuredAdEmulatorSessionAvailable, providerEmulatorSessionAvailable, providerEmulatorRouteIdentityMatches, requireVerifiedAuditArchiveBucketName, verifiedMediaTriggerBucket, requireVerifiedMediaEventBucket, requireExactAuditArchiveBucketMetadata } = require("../lib/production-resource-admission");
test("provider route identity requires exact local endpoint and at least one exact project",()=>{
  const local={FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080"}, project="mawda-app-2026";
  for(const name of ["GCLOUD_PROJECT","GCP_PROJECT","GOOGLE_CLOUD_PROJECT","FIREBASE_PROJECT","FIREBASE_PROJECT_ID"]){
    assert.equal(providerEmulatorRouteIdentityMatches({...local,[name]:project}),true);
    for(const value of [""," ","foreign"])assert.equal(providerEmulatorRouteIdentityMatches({...local,[name]:value}),false);
    if(name!=="GCLOUD_PROJECT") assert.equal(providerEmulatorRouteIdentityMatches({...local,GCLOUD_PROJECT:project,[name]:"foreign"}),false);
  }
  assert.equal(providerEmulatorRouteIdentityMatches({...local,FIREBASE_CONFIG:JSON.stringify({projectId:project})}),true);
  assert.equal(providerEmulatorRouteIdentityMatches({...local,FIREBASE_CONFIG:JSON.stringify({project_id:project})}),true);
  assert.equal(providerEmulatorRouteIdentityMatches({...local,GCLOUD_PROJECT:project,FIREBASE_CONFIG:JSON.stringify({projectId:project,project_id:project})}),true);
  for(const env of [{},local,{FIRESTORE_EMULATOR_HOST:"localhost:8080"},{FIRESTORE_EMULATOR_HOST:"127.0.0.1:0"},{FIRESTORE_EMULATOR_HOST:"127.0.0.1:65536"},{FIRESTORE_EMULATOR_HOST:" evil:8080"},
    {...local,FIREBASE_CONFIG:'{}'},{...local,FIREBASE_CONFIG:'{"storageBucket":"fixture-only"}'},{...local,FIREBASE_CONFIG:'{"projectId":""}'},
    {...local,FIREBASE_CONFIG:'{"project_id":"foreign"}'},{...local,FIREBASE_CONFIG:"[]"},
    {...local,FIREBASE_CONFIG:"bad-json"},{...local,FIREBASE_CONFIG:'{"projectId":1}'},
    {...local,GCLOUD_PROJECT:project,FIREBASE_CONFIG:JSON.stringify({projectId:project,project_id:"foreign"})}]){
    assert.equal(providerEmulatorRouteIdentityMatches(env),false);
  }
});
test("correct environment route, forged proof flags or another bounded lane cannot authorize provider runtime",()=>{
 const local={FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",GCLOUD_PROJECT:"mawda-app-2026",FUNCTIONS_EMULATOR:"true"};
 for(const env of [{},local,{...local,XMOOD_EMULATOR_ISOLATED:"true",XMOOD_OUTER_NETNS:"1"},{...local,XMOOD_FIRESTORE_PRIVATE_COMPOSITION_MODE:"same-process-local-only",XMOOD_PROOF_INNER_NET:"2",XMOOD_FIRESTORE_JAVA_PID:"123"}]){
  assert.equal(providerEmulatorSessionAvailable(env),false);
  assert.equal(featuredAdEmulatorSessionAvailable(env),false);
 }
});
test("actual provider callbacks and simulated settlement deny before any SDK operation",async()=>{
 const {applyCallMediaProviderEvent}=require("../lib/call-media-provider");
 const {applyFeaturedAdProviderEvent}=require("../lib/featured-ad-provider");
 const {settleEndedGroupCallInEmulator,commitGroupCallSettlementInEmulatorTransaction}=require("../lib/group-call-settlement");
 const values={FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",GCLOUD_PROJECT:"mawda-app-2026",FUNCTIONS_EMULATOR:"true",XMOOD_EMULATOR_ISOLATED:"true"};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 try {
  Object.assign(process.env,values);
  await assert.rejects(applyCallMediaProviderEvent({event:{},payloadHash:"a".repeat(64)}),/CALL_MEDIA_PROVIDER_EMULATOR_ONLY/);
  await assert.rejects(applyFeaturedAdProviderEvent({event:{},payloadHash:"a".repeat(64),nowMs:Date.now()}),/provider_emulator_only/);
  await assert.rejects(settleEndedGroupCallInEmulator("local_fixture_call_001"),/GROUP_CALL_EMULATOR_ONLY/);
  assert.throws(()=>commitGroupCallSettlementInEmulatorTransaction(undefined),/GROUP_CALL_EMULATOR_ONLY/);
 } finally {for(const key of Object.keys(values)){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});
const production = { GCLOUD_PROJECT: "mawda-app-2026" };
const fixture = "fixture-only-media-name"; // pure test string; never configured as a live resource
const record = (overrides={}) => JSON.stringify({
  provider:"firebase_storage", projectId:"mawda-app-2026", projectNumber:"697303475139",
  bucketName:fixture, verified:true, approved:true, verificationRef:"unit-test-verification",
  approvalRef:"unit-test-approval", ...overrides,
});
test("missing, blank or malformed binding never resolves",()=>{
  for(const [name,binding] of [["",""],["","{}"],[fixture,""],[fixture,"{}"],[fixture,"false"],[fixture,"[]"],[fixture,"invalid-json"]])
    assert.throws(()=>requireVerifiedMediaBucketName(name,binding,production),/MEDIA_BUCKET_UNVERIFIED/);
});
test("explicit exact provider, project, number, name, verification and approval required",()=>{
  for(const o of [{provider:"supabase"},{provider:"tigris"},{projectId:"other"},{projectNumber:"0"},
    {bucketName:"different"},{verified:false},{approved:false},{approvalRef:""},{verificationRef:""}])
    assert.throws(()=>requireVerifiedMediaBucketName(fixture,record(o),production),/MEDIA_BUCKET_UNVERIFIED/);
  assert.equal(requireVerifiedMediaBucketName(fixture,record(),production),fixture);
});
test("SDK metadata cannot substitute for binding and conflicting project fails",()=>{
  for(const env of [{},{GCLOUD_PROJECT:"wrong"},{GCLOUD_PROJECT:"mawda-app-2026",GCP_PROJECT:"other"},
    {GCLOUD_PROJECT:"mawda-app-2026",FIREBASE_CONFIG:'{"projectId":"other"}'}])
    assert.throws(()=>requireVerifiedMediaBucketName(fixture,record(),env),/MEDIA_BUCKET_UNVERIFIED/);
  assert.throws(()=>requireVerifiedMediaBucketName(fixture,record(),production,"wrong"),/MEDIA_BUCKET_UNVERIFIED/);
  assert.throws(()=>requireVerifiedMediaBucketName("mawda-app-2026.appspot.com","",production),/MEDIA_BUCKET_UNVERIFIED/);
});
test("unsafe bucket formats rejected",()=>{
  for(const name of ["gs://fixture-only","https://fixture-only","fixture/path","bad..name","127.0.0.1","BAD","ab"])
    assert.throws(()=>requireVerifiedMediaBucketName(name,record({bucketName:name}),production),/MEDIA_BUCKET_UNVERIFIED/);
});
test("featured session remains blocked even with both exact local emulator indicators",()=>{
  assert.equal(featuredAdEmulatorSessionAvailable({FUNCTIONS_EMULATOR:"true",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080",GCLOUD_PROJECT:"mawda-app-2026"}),false);
  for(const env of [{},{FUNCTIONS_EMULATOR:"true"},{FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080"},
    {FUNCTIONS_EMULATOR:"false",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080"},
    {FUNCTIONS_EMULATOR:"true",FIRESTORE_EMULATOR_HOST:"prod.example:8080"},
    {FUNCTIONS_EMULATOR:"true",FIRESTORE_EMULATOR_HOST:"127.0.0.1:99999"},
    {FUNCTIONS_EMULATOR:"true",FIRESTORE_EMULATOR_HOST:"http://127.0.0.1:8080"}])
    assert.equal(featuredAdEmulatorSessionAvailable(env),false);
});
test("source denies before Firestore and emulator identity, exposes capability, and has no implicit bucket",()=>{
  const index = fs.readFileSync(path.join(__dirname,"../src/index.ts"),"utf8");
  const media = fs.readFileSync(path.join(__dirname,"../src/media.ts"),"utf8");
  const start=index.slice(index.indexOf("export const startFeaturedAdViewingSession"),index.indexOf("export const heartbeatFeaturedAdViewingSession"));
  const guard=start.indexOf("if (!featuredAdEmulatorSessionAvailable(process.env))");
  assert.ok(guard >= 0 && guard < start.indexOf("await db.collection"));
  assert.ok(guard < start.indexOf("providerEnvironment: FEATURED_AD_PROVIDER_ENVIRONMENT"));
  assert.match(index,/viewingAvailable: featuredAdEmulatorSessionAvailable\(process.env\)/);
  assert.doesNotMatch(media,/getStorage\(\)\.bucket\(\)/);
  assert.match(media,/getStorage\(\)\.bucket\(verifiedName\)/);
});

test("absent GCS cannot register a Storage trigger or admit an arbitrary late event",()=>{
  const existingSupplementalBucket="x-mood-platform-media";
  const configOnly={...production,FIREBASE_CONFIG:JSON.stringify({projectId:"mawda-app-2026",storageBucket:existingSupplementalBucket})};
  assert.equal(verifiedMediaTriggerBucket(configOnly),null);
  assert.equal(verifiedMediaTriggerBucket({...production,x_mood_MEDIA_BUCKET_NAME:existingSupplementalBucket}),null);
  assert.throws(()=>requireVerifiedMediaEventBucket(existingSupplementalBucket,configOnly),/LATE_MEDIA_EVENT_BUCKET_UNVERIFIED/);
});
test("audit archive needs its independent verified purpose, provider and owning project",()=>{
  const existingSupplementalBucket="x-mood-platform-media";
  assert.throws(()=>requireVerifiedAuditArchiveBucketName(existingSupplementalBucket,"",production),/AUDIT_ARCHIVE_BUCKET_UNVERIFIED/);
  const supplementalBinding=JSON.stringify({provider:"supabase",projectId:"mawda-app-2026",projectNumber:"697303475139",bucketName:existingSupplementalBucket,verified:false,approved:false});
  assert.throws(()=>requireVerifiedAuditArchiveBucketName(existingSupplementalBucket,supplementalBinding,production),/AUDIT_ARCHIVE_BUCKET_UNVERIFIED/);
  assert.throws(()=>requireVerifiedAuditArchiveBucketName(fixture,record(),production),/AUDIT_ARCHIVE_BUCKET_UNVERIFIED/);
  assert.throws(()=>requireExactAuditArchiveBucketMetadata({name:existingSupplementalBucket},existingSupplementalBucket),/AUDIT_ARCHIVE_BUCKET_IDENTITY_UNVERIFIED/);
});
test("source routes cannot use SDK metadata or untrusted event bucket and archive verifies before mutation",()=>{
  const src=fs.readFileSync(path.join(__dirname,"../src/retention.ts"),"utf8");
  const idx=fs.readFileSync(path.join(__dirname,"../src/index.ts"),"utf8");
  assert.doesNotMatch(src,/getStorage\(\)\.bucket\(object\.bucket\)/);
  assert.doesNotMatch(src,/config\.storageBucket/);
  const trigger=src.slice(src.indexOf("async function handleLateExpiredChatMediaDerivative"),src.indexOf("// Storage trigger registration"));
  assert.ok(trigger.indexOf("requireVerifiedMediaEventBucket")<trigger.indexOf("getFirestore()"));
  assert.match(trigger,/if \(bucket.name !== verifiedBucketName\)/);
  for(const name of ["archiveOwnerReviewAuditLogs","archiveAdditionalAuditCollections"]){
    const part=idx.slice(idx.indexOf("export const "+name),idx.indexOf("export const "+name)+1800);
    assert.ok(part.indexOf("requireVerifiedAuditArchiveBucketName")>=0&&part.indexOf("requireVerifiedAuditArchiveBucketName")<part.indexOf("getStorage()"));
    assert.ok(part.indexOf("requireExactAuditArchiveBucketMetadata")>=0&&part.indexOf("requireExactAuditArchiveBucketMetadata")<part.indexOf("db.collection"));
  }
});
