const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { requireVerifiedMediaBucketName, featuredAdEmulatorSessionAvailable } = require("../lib/production-resource-admission");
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
