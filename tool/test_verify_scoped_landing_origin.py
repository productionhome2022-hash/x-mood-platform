"""Synthetic origin metadata only; no GitHub credentials or provider requests."""
import copy,datetime as dt,json,pathlib,sys,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import verify_scoped_landing_origin as o
import verify_scoped_landing_release as existing
SHA="a"*40

def run(id,event,path,attempt,created,updated):
    return {"id":id,"run_attempt":attempt,"head_sha":SHA,"head_branch":"main",
            "event":event,"path":path,"repository":{"full_name":o.REPO,"id":o.REPO_ID},
            "head_repository":{"full_name":o.REPO,"id":o.REPO_ID},"actor":{"login":o.OWNER,"id":o.OWNER_ID},
            "triggering_actor":{"login":o.OWNER,"id":o.OWNER_ID},"status":"completed","conclusion":"success",
            "workflow_id":55,"created_at":created,"run_started_at":created,"updated_at":updated}

def fixtures():
    gov=run(10,"push",o.GOVERNANCE,2,"2026-12-30T08:00:00Z","2026-12-30T08:04:00Z")
    gov["name"]="Constitution Governance Gate"
    build=run(11,"workflow_run",o.BUILD,1,"2026-12-30T08:05:00Z","2026-12-30T08:10:00Z")
    event={"action":"completed","repository":{"full_name":o.REPO,"id":o.REPO_ID},"workflow_run":gov}
    proof=o.origin_from_event(event,SHA,11,1)
    def jobs(row,names):
        start=dt.datetime.fromisoformat(row["run_started_at"].replace("Z","+00:00"))
        return {"total_count":len(names),"jobs":[{"name":n,"id":row["id"]*10+i,"head_sha":SHA,"run_id":row["id"],"run_attempt":row["run_attempt"],"status":"completed","conclusion":"success",
            "started_at":(start+dt.timedelta(seconds=60*i)).isoformat(),
            "completed_at":(start+dt.timedelta(seconds=60*i+30)).isoformat()} for i,n in enumerate(names)]}
    gj=jobs(gov,["Read-only constitutional preflight","Synchronize only authorized Issue","Verify supreme constitution and lifecycle alignment"])
    bj=jobs(build,["Build scoped landing artifact","Independent scoped landing verification"])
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
        for target,key,value in [("g","id",9),("g","run_attempt",1),("g","workflow_id",56),("g","updated_at","2026-12-30T08:00:01Z"),("b","actor",{"login":"wrong"}),("b","triggering_actor",{"login":"wrong"}),("b","event","workflow_dispatch"),("b","created_at","2026-12-30T08:03:00Z"),("b","run_attempt",2),("p","releaseAuthorized",True),("p","sourceSha","b"*40)]:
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
    def test_completed_event_metadata_can_differ_from_later_api_metadata(self):
        _,p,g,gj,b,bj=fixtures()
        g["updated_at"]="2026-12-30T08:05:01Z"
        self.assertTrue(o.verify_origin(p,g,gj,b,SHA,11,1,bj,True))
        self.assertFalse(p["releaseAuthorized"])
        p["governanceEventUpdatedAtUtc"]="2026-12-30T08:06:00Z"
        with self.assertRaisesRegex(ValueError,"ORIGIN_EVENT_CHRONOLOGY_INVALID"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)

    def test_actual_job_completion_is_causal_boundary(self):
        _,p,g,gj,b,bj=fixtures()
        gj["jobs"][-1]["completed_at"]="2026-12-30T08:05:01Z"
        g["updated_at"]="2026-12-30T08:06:00Z"
        with self.assertRaisesRegex(ValueError,"GOVERNANCE_COMPLETION_NOT_BEFORE_BUILD"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        gj["jobs"][1]["started_at"]="2026-12-30T08:00:10Z"
        with self.assertRaisesRegex(ValueError,"GOVERNANCE_JOB_ORDER_INVALID"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        gj["jobs"][0]["id"]=gj["jobs"][1]["id"]
        with self.assertRaisesRegex(ValueError,"JOB_IDS_NOT_UNIQUE"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)

    def test_exact_repository_and_owner_numeric_ids_and_diagnostics(self):
        _,p,g,gj,b,bj=fixtures()
        g["head_repository"]["id"]=1
        with self.assertRaisesRegex(ValueError,"ORIGIN_API_HEAD_REPOSITORY_MISMATCH"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        b["actor"]["id"]=1
        with self.assertRaisesRegex(ValueError,"BUILD_API_OWNER_MISMATCH"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        p["governanceCreatedAtUtc"]="2026-12-30T07:59:00Z"
        with self.assertRaisesRegex(ValueError,"ORIGIN_API_TIME_METADATA_OUTSIDE_REVIEWED_BOUND"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)

    def test_observed_one_second_canonical_api_reversal_with_synthetic_event_snapshot(self):
        # Actual official REST timestamps and job intervals from run
        # 52744854869, attempt 1; event snapshot itself was unavailable, so
        # reconstruct only permissible synthetic event variants, not acceptance.
        _,p,g,gj,b,bj=fixtures()
        g.update(created_at="2026-12-30T11:56:11Z",run_started_at="2026-12-30T11:56:10Z",
                 updated_at="2026-12-30T11:58:45Z")
        intervals=[("11:56:18","11:56:56"),("11:57:17","11:57:51"),("11:57:59","11:58:44")]
        for job,(start,end) in zip(gj["jobs"],intervals):
            job["started_at"]="2026-12-30T"+start+"Z"
            job["completed_at"]="2026-12-30T"+end+"Z"
        b.update(created_at="2026-12-30T11:58:46Z",run_started_at="2026-12-30T11:58:46Z",status="in_progress")
        for t in ("11:56:10","11:56:11"):
            p.update(governanceCreatedAtUtc="2026-12-30T"+t+"Z",
                     governanceStartedAtUtc="2026-12-30T"+t+"Z",
                     governanceEventUpdatedAtUtc="2026-12-30T11:58:45Z")
            with self.subTest(t=t):
                self.assertTrue(o.verify_origin(p,g,gj,b,SHA,11,1))
                self.assertFalse(p["releaseAuthorized"])
        p.update(governanceCreatedAtUtc="2026-12-30T11:56:12Z",
                 governanceStartedAtUtc="2026-12-30T11:56:12Z")
        with self.assertRaisesRegex(ValueError,"ORIGIN_API_TIME_METADATA_OUTSIDE_REVIEWED_BOUND"):
            o.verify_origin(p,g,gj,b,SHA,11,1)

    def test_timestamp_bounds_do_not_accept_forged_old_event_or_wrong_attempt(self):
        for target,key,value in [("g","created_at","2026-12-30T08:00:02Z"),
                                 ("p","governanceCreatedAtUtc","2026-12-30T07:59:59Z"),
                                 ("p","governanceStartedAtUtc","2026-12-30T08:00:02Z"),
                                 ("p","governanceStartedAtUtc","2026-12-30T08:00:01.001Z"),
                                 ("p","governanceCreatedAtUtc","2026-12-30T08:00:01Z")]:
            _,p,g,gj,b,bj=fixtures()
            {"g":g,"p":p}[target][key]=value
            with self.subTest(target=target,key=key),self.assertRaisesRegex(ValueError,"ORIGIN_API_TIME_METADATA_OUTSIDE_REVIEWED_BOUND"):
                o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        p["governanceAttempt"]=1
        with self.assertRaisesRegex(ValueError,"ORIGIN_API_RUN_ATTEMPT_MISMATCH"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)
        _,p,g,gj,b,bj=fixtures()
        p["buildAttempt"]=2
        with self.assertRaisesRegex(ValueError,"WRONG_ORIGIN_PROOF"):
            o.verify_origin(p,g,gj,b,SHA,11,1,bj,True)

    def test_actual_governance_job_name_matches_unquoted_yaml(self):
        yaml=(ROOT/".github/workflows/constitution-governance.yml").read_text()
        names={line.strip()[len("name: "):].split(" #",1)[0] for line in yaml.splitlines()
               if line.startswith("    name: ")}
        self.assertEqual(names,o.GOV_JOBS)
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
