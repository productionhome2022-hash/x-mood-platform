"""Offline contract tests. All records constructed below are synthetic fixtures."""
import datetime as dt, json, pathlib, sys, tempfile, unittest, zipfile
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import verify_scoped_landing_release as v
NOW=dt.datetime(2026,12,29,22,40,tzinfo=dt.timezone.utc)
SOURCE="a"*40
RULE_SOURCE="b"*40
RULES=b"fixture rules bytes"
BLOB="c"*40
DIGEST=v.digest_bytes(RULES)
def provider_fixture():
 return {"schema":"xmood-landing-provider-state-v1","scopeDecisionEvidenceSha256":v.DECISION,
   "rulesCorrectionDecisionEvidenceSha256":v.RULE_DECISION,"projectId":v.PROJECT,"projectNumber":"697303475139","siteId":v.SITE,
   "firestoreRulesState":"LIVE_READBACK_VERIFIED","billingState":"SPARK_NO_BILLING_VERIFIED",
   "functionsState":"ABSENT_OR_DISABLED_VERIFIED","newSiteState":"RESERVED_NO_RELEASE_VERIFIED",
   "legacyAndOldClients":"EXCLUDED_NOT_ASSERTED_DISABLED","authProviderState":"NOT_ASSERTED_DISABLED_NO_ARTIFACT_CONSUMER",
   "protectedServicesScope":"NO_NEW_ACCESS_NO_PROVIDER_MUTATION","rulesSourceSha":RULE_SOURCE,
   "rulesBlob":BLOB,"rulesSha256":DIGEST,"liveRulesReadbackSha256":DIGEST,
   "rtdbInstanceId":"mawda-app-2026-default-rtdb","rtdbState":"LOCKED_READ_WRITE_FALSE_VERIFIED",
   "rtdbRules":{"rules":{".read":False,".write":False}},
   "storageState":"SPARK_BILLING_REQUIRED_NO_BUCKET_ACCESS_VERIFIED",
   "liveRulesRevisionLabel":"fixture console revision","liveRulesReadbackMethod":"DASHBOARD_RELOAD_EXACT_TEXT",
   "independentReadbackRef":"fixture-only","observedAtUtc":NOW.isoformat(),
   "rulesLaneRunId":"10","rulesLaneRunAttempt":"1","rulesLaneArtifactId":"12","rulesLaneArtifactSha256":"d"*64}
class Tests(unittest.TestCase):
 def provider(self,row,rules=RULES,baseline=DIGEST,blob=BLOB,now=NOW):
  def exact(_repo,_source,p):return json.dumps(row).encode() if p==v.PROVIDER_RECORD else rules
  def git(_repo,*args):return rules if args[0]=="show" else (blob+"\n").encode()
  with patch.object(v,"exact_file",side_effect=exact),patch.object(v,"git",side_effect=git),patch.object(v,"BASELINE_RULES_SHA",baseline):
   return v.provider_state(ROOT,SOURCE,now)
 def test_provider_record_actual_evidence_schema(self): self.assertEqual(self.provider(provider_fixture()),v.digest_bytes(json.dumps(provider_fixture()).encode()))
 def test_reject_stale_or_mismatched_rules(self):
  for key,val in [("observedAtUtc","2026-12-27T00:00:00Z"),("liveRulesReadbackSha256","0"*64),("firestoreRulesState","PASS"),("rulesBlob","0"*40)]:
   with self.subTest(key=key):
    row=provider_fixture();row[key]=val
    with self.assertRaises(ValueError):self.provider(row)
 def test_self_privacy_rule_decision_and_readback_are_bound_to_actual_approved_bytes(self):
  record=json.loads((ROOT/v.PROVIDER_RECORD).read_bytes());rules=(ROOT/'firestore.rules').read_bytes()
  blob=record['rulesBlob'];now=dt.datetime(2026,12,30,11,15,tzinfo=dt.timezone.utc)
  self.assertEqual(v.digest_bytes(rules),v.PRIVACY_SELF_READ_RULES_SHA)
  self.assertEqual(self.provider(record,rules,v.BASELINE_RULES_SHA,blob,now),v.digest_bytes(json.dumps(record).encode()))
  for key,val in [("privacySelfReadDecisionEvidenceSha256","0"*64),("privacySelfReadDecisionScope","GENERAL_DATABASE_READ"),("privacySelfReadApprovedSourceSha","0"*40),("rulesObservedAtUtc","2026-12-30T11:00:00Z"),("rulesVerificationRecordedAtUtc","2026-12-30T12:00:00Z"),("priorLiveRulesSha256","0"*64)]:
   with self.subTest(key=key):
    row=dict(record);row[key]=val
    with self.assertRaises(ValueError):self.provider(row,rules,v.BASELINE_RULES_SHA,blob,now)
  row=dict(record);del row['privacySelfReadDecisionEvidenceSha256']
  with self.assertRaises(ValueError):self.provider(row,rules,v.BASELINE_RULES_SHA,blob,now)
  other=b'other rules';row=dict(record);row.update({'rulesSha256':v.digest_bytes(other),'liveRulesReadbackSha256':v.digest_bytes(other)})
  with self.assertRaises(ValueError):self.provider(row,other,v.BASELINE_RULES_SHA,blob,now)
 def test_successor_provider_readback_is_exact_and_never_grants_full_release(self):
  row=provider_fixture();row["newSiteState"]="SCOPED_LANDING_LIVE_VERIFIED";row["siteStateObservedAtUtc"]=NOW.isoformat()
  with self.assertRaises(ValueError):self.provider(row)
  channel="projects/mawda-app-2026/sites/x-mood-platform/channels/live"
  row["scopedLiveReleaseEvidence"]={"sourceSha":"d"*40,"manifestSha256":"e"*64,"buildRunId":"13","releaseRunId":"14","liveEvidenceArtifactId":"15","liveEvidenceArtifactSha256":"f"*64,"hostingReleaseIdentity":{"channel":channel,"release":channel+"/releases/123","version":"projects/mawda-app-2026/sites/x-mood-platform/versions/abc"}}
  self.assertEqual(self.provider(row),v.digest_bytes(json.dumps(row).encode()))
  row["scopedLiveReleaseEvidence"]["hostingReleaseIdentity"]["version"]="projects/mawda-app-2026/sites/legacy/versions/abc"
  with self.assertRaises(ValueError):self.provider(row)
 def test_no_claim_global_legacy_auth_denial(self):
  for key,val in [("legacyAndOldClients","DISABLED"),("authProviderState","DISABLED"),("newSiteState","LIVE"),("functionsState","PASS"),("storageState","ACTIVE"),("rtdbRules",{"rules":{".read":True,".write":False}})]:
   with self.subTest(key=key):
    row=provider_fixture();row[key]=val
    with self.assertRaises(ValueError):self.provider(row)
 def run_fixture(self):
  run={"id":10,"run_attempt":2,"head_sha":SOURCE,"head_branch":"main","event":"workflow_dispatch","path":v.ARTIFACT_BUILD_WORKFLOW,"status":"completed","conclusion":"success","repository":{"full_name":"productionhome2022-hash/x-mood-platform"}}
  jobs={"total_count":2,"jobs":[{"name":name,"run_id":10,"run_attempt":2,"head_sha":SOURCE,"status":"completed","conclusion":"success"} for name in v.JOBS]}
  return run,jobs
 def test_exact_run(self):
  run,jobs=self.run_fixture();v.verify_run(run,jobs,SOURCE,"10","2")
 def test_wrong_attempt_or_sha_or_skipped_job(self):
  for field,val in [("run_attempt",1),("head_sha",RULE_SOURCE),("conclusion","skipped"),("name","Global gate")]:
   run,jobs=self.run_fixture();jobs["jobs"][0][field]=val
   with self.assertRaises(ValueError):v.verify_run(run,jobs,SOURCE,"10","2")
 def test_zip_original_digest_and_no_escape(self):
  with tempfile.TemporaryDirectory() as d:
   r=pathlib.Path(d);z=r/"x.zip"
   with zipfile.ZipFile(z,"w") as a:a.writestr("site/index.html","fixture")
   with self.assertRaises(ValueError):v.unpack_artifact(z,r/"bad","0"*64)
   v.unpack_artifact(z,r/"ok",v.digest_bytes(z.read_bytes()))
   self.assertEqual((r/"ok/site/index.html").read_text(),"fixture")
   z2=r/"escape.zip"
   with zipfile.ZipFile(z2,"w") as a:a.writestr("../escaped","fixture")
   with self.assertRaises(ValueError):v.unpack_artifact(z2,r/"no",v.digest_bytes(z2.read_bytes()))
   self.assertFalse((r/"escaped").exists())
 def visual_fixture(self,tmp):
  assets=[];store={}
  for i,(slot,(w,h)) in enumerate(v.VISUAL_SLOTS.items()):
   # Synthetic valid RGB PNG pixels only. No real visual approval is implied.
   import struct,zlib
   def chunk(kind,payload):return struct.pack(">I",len(payload))+kind+payload+struct.pack(">I",zlib.crc32(kind+payload)&0xffffffff)
   pixels=(b"\x00"+bytes([i,i,i])*w)*h
   image=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(pixels))+chunk(b"IEND",b"")
   source=f"assets/fixture-{i}.png";target=f"scenes/fixture-{i}.png"
   dest=tmp/"site"/target;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(image)
   store[source]=image
   assets.append({"slot":slot,"sourcePath":source,"sitePath":target,"width":w,"height":h,"sha256":v.digest_bytes(image),"originalIndependent":True,"notUpscaled":True})
  row={"schema":"xmood-landing-visual-acceptance-v1","scope":v.SCOPE,"status":"OWNER_APPROVED_ORIGINAL_FULLHD_4K","temporaryOmissionAuthorized":False,"ownerApprovalEvidenceSha256":"e"*64,"assets":assets}
  return row,store
 def test_no_temporary_visual_omission_or_reference_only(self):
  with tempfile.TemporaryDirectory() as d:
   tmp=pathlib.Path(d);row,store=self.visual_fixture(tmp)
   def exact(_r,_s,p):return json.dumps(row).encode() if p==v.VISUAL_RECORD else store[str(p)]
   with patch.object(v,"exact_file",side_effect=exact):
    self.assertEqual(v.visual_state(ROOT,SOURCE,tmp),v.digest_bytes(json.dumps(row).encode()))
    row["temporaryOmissionAuthorized"]=True
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
    row["temporaryOmissionAuthorized"]=False
    row["assets"][0]["sourcePath"]="assets/design_references/fixture.png"
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
 def test_wrong_native_dimensions_or_asset_bytes_block(self):
  with tempfile.TemporaryDirectory() as d:
   tmp=pathlib.Path(d);row,store=self.visual_fixture(tmp)
   def exact(_r,_s,p):return json.dumps(row).encode() if p==v.VISUAL_RECORD else store[str(p)]
   with patch.object(v,"exact_file",side_effect=exact):
    row["assets"][0]["width"]=1672
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
    row["assets"][0]["width"]=1920
    (tmp/"site"/row["assets"][0]["sitePath"]).write_bytes(b"tamper")
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
 def test_forged_png_header_has_no_real_pixels(self):
  import struct
  with self.assertRaises(ValueError):v.native_png_dimensions(b"\x89PNG\r\n\x1a\n"+b"\x00\x00\x00\x0dIHDR"+struct.pack(">II",1920,1080))
 def test_actual_temporary_scope_requires_exact_decision_and_images(self):
  row=json.loads((ROOT/v.VISUAL_RECORD).read_bytes())
  with tempfile.TemporaryDirectory() as d:
   tmp=pathlib.Path(d)
   for asset in row["assets"]:
    if asset["sitePath"] is not None:
     dest=tmp/"site"/asset["sitePath"];dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes((ROOT/asset["sourcePath"]).read_bytes())
   def exact(_r,_s,p):return json.dumps(row).encode() if p==v.VISUAL_RECORD else (ROOT/p).read_bytes()
   with patch.object(v,"exact_file",side_effect=exact):
    self.assertEqual(v.visual_state(ROOT,SOURCE,tmp),v.digest_bytes(json.dumps(row).encode()))
    forbidden=tmp/"site"/"scenes"/"mobile-dark.png";forbidden.write_bytes(b"not allowed")
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
    forbidden.unlink()
    row["ownerApprovalMessageId"]="fake"
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
    row["ownerApprovalMessageId"]=v.TEMPORARY_VISUAL_MESSAGE
    row["finalFullHd4kRequirementRemains"]=False
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
    row["finalFullHd4kRequirementRemains"]=True
    row["assets"][0]["notUpscaled"]=False
    with self.assertRaises(ValueError):v.visual_state(ROOT,SOURCE,tmp)
 def test_workflow_runner_context_is_step_scoped(self):
  for name in ('scoped-landing-build.yml','scoped-landing-hosting.yml'):
   data=(ROOT/'.github/workflows'/name).read_text()
   # GitHub does not expose runner context in jobs.<job_id>.env.
   job_env=False
   for line in data.splitlines():
    if line=='    env:':job_env=True;continue
    if job_env and line.strip() and len(line)-len(line.lstrip())<=4:job_env=False
    if job_env:self.assertNotIn('runner.',line)
   self.assertIn('OUT=$RUNNER_TEMP/scoped-landing-candidate',data)
   self.assertIn('>> "$GITHUB_ENV"',data)
 def test_receipt_never_authorizes_release(self):
  with patch.object(v,"exact_artifact",return_value="f"*64),patch.object(v,"provider_state",return_value="e"*64),patch.object(v,"visual_state",return_value="d"*64):
   r=v.receipt(ROOT,SOURCE,ROOT,"10","2")
   self.assertFalse(r["releaseAuthorized"]);self.assertFalse(r["fullReleaseGateSatisfied"])
   self.assertEqual(r["actualPostDeployAcceptance"],"NOT_RUN")
if __name__=="__main__":unittest.main()
