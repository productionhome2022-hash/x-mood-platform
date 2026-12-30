const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { requireVerifiedMediaBucketName, featuredAdEmulatorSessionAvailable, providerEmulatorSessionAvailable, requireVerifiedAuditArchiveBucketName, verifiedMediaTriggerBucket, requireVerifiedMediaEventBucket, requireExactAuditArchiveBucketMetadata } = require("../lib/production-resource-admission");
test("provider emulator rejects foreign hosts, malformed endpoints and conflicting project identity",()=>{
  const local={FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080"};
  assert.equal(providerEmulatorSessionAvailable(local),true);
  assert.equal(providerEmulatorSessionAvailable({...local,GCLOUD_PROJECT:"mawda-app-2026",FIREBASE_CONFIG:'{"projectId":"mawda-app-2026"}'}),true);
  for(const env of [{},{FIRESTORE_EMULATOR_HOST:"localhost:8080"},{FIRESTORE_EMULATOR_HOST:"127.0.0.1:0"},{FIRESTORE_EMULATOR_HOST:"127.0.0.1:65536"},{FIRESTORE_EMULATOR_HOST:" evil:8080"},
    {...local,GCLOUD_PROJECT:"foreign"},{...local,GCP_PROJECT:"foreign"},{...local,GOOGLE_CLOUD_PROJECT:"foreign"},
    {...local,FIREBASE_CONFIG:'{"project_id":"foreign"}'},{...local,FIREBASE_CONFIG:"[]"},
    {...local,FIREBASE_CONFIG:"bad-json"},{...local,FIREBASE_CONFIG:'{"projectId":1}'},
    {...local,GCLOUD_PROJECT:"mawda-app-2026",GCP_PROJECT:"foreign"}]){
    assert.equal(providerEmulatorSessionAvailable(env),false);
    assert.equal(featuredAdEmulatorSessionAvailable({...env,FUNCTIONS_EMULATOR:"true"}),false);
  }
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
test("featured session requires both exact existing local emulator indicators",()=>{
  assert.equal(featuredAdEmulatorSessionAvailable({FUNCTIONS_EMULATOR:"true",FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080"}),true);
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
