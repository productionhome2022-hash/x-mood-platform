"""Synthetic origin metadata only; no GitHub credentials or provider requests."""
import copy,json,pathlib,sys,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import verify_scoped_landing_origin as o
import verify_scoped_landing_release as existing
SHA="a"*40

def run(id,event,path,attempt,created,updated):
    return {"id":id,"run_attempt":attempt,"head_sha":SHA,"head_branch":"main",
            "event":event,"path":path,"repository":{"full_name":o.REPO},
            "head_repository":{"full_name":o.REPO},"actor":{"login":o.OWNER},
            "triggering_actor":{"login":o.OWNER},"status":"completed","conclusion":"success",
            "workflow_id":55,"created_at":created,"run_started_at":created,"updated_at":updated}

def fixtures():
    gov=run(10,"push",o.GOVERNANCE,2,"2026-12-30T08:00:00Z","2026-12-30T08:04:00Z")
    gov["name"]="Constitution Governance Gate"
    build=run(11,"workflow_run",o.BUILD,1,"2026-12-30T08:05:00Z","2026-12-30T08:10:00Z")
    event={"action":"completed","repository":{"full_name":o.REPO},"workflow_run":gov}
    proof=o.origin_from_event(event,SHA,11,1)
    def jobs(row,names):
        return {"total_count":len(names),"jobs":[{"name":n,"head_sha":SHA,"run_id":row["id"],"run_attempt":row["run_attempt"],"status":"completed","conclusion":"success"} for n in names]}
    gj=jobs(gov,o.GOV_JOBS); bj=jobs(build,o.BUILD_JOBS)
    workflow=(ROOT/".github/workflows/scoped-landing-build.yml").read_text()
    for j in bj["jobs"]:
        text=workflow.split("    name: "+j["name"],1)[1]
        if j["name"]=="Build scoped landing artifact": text=text.split("  verify:",1)[0]
        j["steps"]=[{"name":line.strip()[len("- name: "):],"status":"completed","conclusion":"success"} for line in text.splitlines() if line.strip().startswith("- name: ")]
    return event,proof,gov,gj,build,bj

class OriginTests(unittest.TestCase):
    def test_exact_origin_and_build(self):
        _,p,g,gj,b,bj=fixtures()
        self.assertTrue(o.verify_origin(p,g,gj,b,SHA,11,1,bj,True))
        self.assertFalse(p["releaseAuthorized"])
        b["status"]="in_progress"
        self.assertTrue(o.verify_origin(p,g,gj,b,SHA,11,1))
    def test_event_unauthorized_or_wrong_branch_rejected(self):
        for key,value in [("actor",{"login":"someone"}),("triggering_actor",{"login":"someone"}),("head_repository",{"full_name":"fork/repo"}),("head_sha","b"*40),("event","workflow_dispatch"),("head_branch","other"),("conclusion","failure"),("path",o.BUILD)]:
            event,*_=fixtures()
            event["workflow_run"][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):
                o.origin_from_event(event,SHA,11,1)
    def test_api_correlation_and_chronology(self):
        for target,key,value in [("g","id",9),("g","run_attempt",1),("g","workflow_id",56),("g","updated_at","2026-12-30T08:05:01Z"),("b","actor",{"login":"wrong"}),("b","triggering_actor",{"login":"wrong"}),("b","event","workflow_dispatch"),("b","created_at","2026-12-30T08:03:00Z"),("b","run_attempt",2),("p","releaseAuthorized",True),("p","sourceSha","b"*40)]:
            _,p,g,gj,b,bj=fixtures()
            {"p":p,"g":g,"b":b}[target][key]=value
            with self.subTest(target=target,key=key),self.assertRaises(ValueError):
                o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
    def test_missing_skipped_mismatched_jobs_and_steps(self):
        for target,key,value in [("g","name","arbitrary"),("g","conclusion","skipped"),("g","run_attempt",1),("b","head_sha","b"*40),("b","conclusion","failure")]:
            _,p,g,gj,b,bj=fixtures()
            {"g":gj,"b":bj}[target]["jobs"][0][key]=value
            with self.subTest(target=target,key=key),self.assertRaises(ValueError):
                o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        for job in bj["jobs"]:
            for step in job["steps"]:
                if step["name"]=="Compare exact deployable bytes with actually verified live predecessor": step["conclusion"]="skipped"
        with self.assertRaises(ValueError):o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
    def test_legacy_verifier_still_rejects_automatic_run_without_origin(self):
        _,_,_,_,b,bj=fixtures()
        with self.assertRaises(ValueError):existing.verify_run(b,bj,SHA,"11","1")
    def test_workflow_read_only_change_and_manual_authority(self):
        build=(ROOT/".github/workflows/scoped-landing-build.yml").read_text()
        hosting=(ROOT/".github/workflows/scoped-landing-hosting.yml").read_text()
        self.assertIn('workflows: ["Constitution Governance Gate"]',build)
        self.assertIn('candidate_required == \'true\'',build)
        self.assertIn('NO_DEPLOYABLE_BYTE_CHANGE; NO_ARTIFACT_OR_RELEASE_CANDIDATE',build)
        self.assertNotIn("secrets.",build)
        self.assertNotIn("firebase deploy",build)
        self.assertNotIn("workflow_run:",hosting)
        self.assertIn('test "$SCOPE_ACCEPTANCE" = ACCEPT_EXACT_LANDING_ONLY',hosting)
        self.assertIn('OWNER_ACCEPTANCE_EVIDENCE_SHA256',hosting)
        self.assertIn('python3 scripts/verify_scoped_landing_release.py verify',hosting)
        self.assertIn('Verify the exact previously accepted live artifact for an update',hosting)
        self.assertIn('scoped-landing-verify-build-run.sh',hosting)
