"""Offline synthetic fixtures, never actual emulator or release evidence.
Run from a checkout: python3 -m unittest discover -s tool -p test_verify_isolated_lane_evidence.py
Optionally set TEST_SOURCE_SHA to a locally present exact commit (default HEAD).
"""
import os, re, subprocess, sys, tempfile, unittest, zipfile
from unittest.mock import patch
from pathlib import Path
REPO=Path(__file__).resolve().parents[1]
# Import the repository's scripts module, never from machine-specific paths.
sys.path.insert(0,str(REPO/"scripts"))
import verify_isolated_lane_evidence as v

def local_git(*args):
    return subprocess.check_output(["git","-C",str(REPO),*args],env={**os.environ,"GIT_NO_LAZY_FETCH":"1"},stderr=subprocess.DEVNULL,text=True).strip()

SOURCE=os.environ.get("TEST_SOURCE_SHA") or local_git("rev-parse","--verify","HEAD")
if re.fullmatch(r"[a-f0-9]{40}",SOURCE) is None or local_git("cat-file","-t",SOURCE)!="commit":
    raise ValueError("TEST_SOURCE_SHA must be a locally present exact 40-hex commit")
STALE_SOURCE=local_git("rev-parse","--verify",SOURCE+"^")
if STALE_SOURCE==SOURCE:
    raise ValueError("stale fixture must have distinct committed SHA")
def encode(d): return ("\n".join(f"{k}={x}" for k,x in d.items())+"\n").encode()
def manifest(d): return ("\n".join(f"{x}  {k}" for k,x in d.items())+"\n").encode()
def fixture(lane):
    details=v.lane_details(REPO,SOURCE,lane);prefix,child,job,excluded=(details[k] for k in ("prefix","child","job","excluded")); script=f"scripts/run-isolated-{lane}.sh"; workflow=f".github/workflows/isolated-{lane}.yml"
    source=[script,workflow,"scripts/verify-firestore-runtime-symlinks.py"]
    if lane=="firestore-notification-business":source.append("functions/src/index.ts")
    if lane in ("firestore-chat-text-retention","firestore-temporary-chat-retention"):source.append("functions/src/retention.ts")
    runtime={"/input/proof.sh":v.digest(v.git(REPO,SOURCE,script))}
    paths=re.findall(r"^for relative in (.+); do record_digest ",v.git(REPO,SOURCE,script).decode(),re.M)[0].split()
    for path in paths:
        if not path.startswith("functions/lib/"): runtime["/work/"+path]=v.digest(v.git(REPO,SOURCE,path))
    count=sum(len(re.findall(r'^test\("',v.git(REPO,SOURCE,name).decode(),re.M)) for name in details["names"])
    data={"status.txt":encode({"status":prefix+"_ONLY_PASS","source_sha":SOURCE,"actual_emulator":details["actual_emulator"],"release_authorized":"false",**excluded}),
          "runner.txt":encode({"runner":"Linux","run_id":"100","run_attempt":"2","observed_utc":"2026-12-29T12:00:00Z"}),
          "source-sha256.txt":manifest({"/home/runner/work/repo/"+p:v.digest(v.git(REPO,SOURCE,p)) for p in source}), "runtime-manifest.sha256":manifest(runtime),
          "runtime.txt":b"synthetic test fixture\n","negative-proof.txt":b"",
          "negative-proof.stderr":f"ISOLATED_{lane.upper().replace('-','_')}_BLOCKED:namespace-not-fresh\n".encode(),
          "proof.stderr":b"", "proof.txt":("\n".join(["CapInh=0000000000000000","CapPrm=0000000000000000","CapEff=0000000000000000","CapBnd=0000000000000000","CapAmb=0000000000000000","NoNewPrivs=1","source_sha="+SOURCE,"outer_net=10","inner_net=11","outer_mnt=20","inner_mnt=21","outer_pid=30","inner_pid=31","uid=1001","gid=1001",*[r+": OK" for r in runtime],*details["credential_markers"],*(["# "+child+"_PROVIDER_FIXTURE_ONLY"] if excluded.get("provider_fixture")=="EXPLICIT_SYNTHETIC_ONLY" else []),"loopback_ready=true","nonlocal_route_present=false","credential_paths_exposed=false","SAME_NAMESPACE_PRESTART_PROOF_PASS",*([f"# SAME_PROCESS_{child}_PREFLIGHT_PASS"]*details["preflight_count"]),*(["AUTH_FIRESTORE_LOCAL_DAEMONS_READY project=mawda-app-2026 database=(default) firestore=127.0.0.1:8080 auth=127.0.0.1:9099 firestore_auxiliary=127.0.0.1:9150,127.0.0.1:9151 internal_grpc_port=38901","# PINNED_FIRESTORE_INTERNAL_GRPC_SOCKET_PROVEN port=38901 owner=firestore_only family=ipv4 address_class=loopback"] if lane=="auth-firestore-business" else []),f"{prefix}_SAME_NAMESPACE_PASS_ONLY tests={count} release_authorized=false",f"# tests {count}",f"# pass {count}","# fail 0","# skipped 0","# cancelled 0","# todo 0"])+"\n").encode()}
    run={"id":100,"run_attempt":2,"head_sha":SOURCE,"head_branch":"main","path":workflow,"repository":{"full_name":v.REPO},"head_repository":{"full_name":v.REPO},"event":"workflow_dispatch","status":"completed","conclusion":"success"}
    jobs={"total_count":1,"jobs":[{"name":job,"run_id":100,"run_attempt":2,"head_sha":SOURCE,"status":"completed","conclusion":"success","steps":[{"name":details["execution_step"],"status":"completed","conclusion":"success"}] if details["execution_step"] else []}]}
    artifact={"id":200,"name":f"isolated-{lane}-{SOURCE}-2","expired":False,"workflow_run":{"id":100,"head_sha":SOURCE,"head_branch":"main"}}
    return data,run,jobs,artifact
class Tests(unittest.TestCase):
    def evaluate(self,lane,modify=None,after=None,expected=SOURCE):
        d,r,j,a=fixture(lane)
        if modify:modify(d,r,j,a)
        mf=manifest({n:v.digest(b) for n,b in d.items()})
        d["evidence.sha256"]=mf
        if after:after(d,r,j,a)
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"artifact.zip"
            with zipfile.ZipFile(p,"w") as z:
                for n,b in d.items():z.writestr(n,b)
            a.setdefault("digest","sha256:"+v.digest(p.read_bytes()))
            result=v.evaluate(REPO,expected,lane,p,r,j,a)
            self.assertFalse(result["releaseAuthorized"])
            self.assertFalse(result["externalRecordsAuthenticatedByThisTool"])
            self.assertFalse(result["globalReleaseGateSatisfied"])
            return result
    def test_synthetic_schema_all_supported_lanes(self):
        for lane in v.LANES:
            with self.subTest(lane=lane):self.assertEqual(self.evaluate(lane)["status"],"CONSISTENT_LANE_EVIDENCE_ONLY")
    def test_wrong_sha(self):self.assertEqual(self.evaluate("firestore-rules",lambda d,r,j,a:r.update(head_sha="1"*40))["status"],"BLOCKED")
    def test_wrong_attempt(self):self.assertEqual(self.evaluate("firestore-rules",lambda d,r,j,a:j["jobs"][0].update(run_attempt=1))["status"],"BLOCKED")
    def test_failed_job(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:j["jobs"][0].update(conclusion="failure"))["status"],"BLOCKED")
    def test_zip_digest(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:a.update(digest="sha256:"+"0"*64))["status"],"BLOCKED")
    def test_byte_tamper(self):self.assertEqual(self.evaluate("firebase-auth",after=lambda d,r,j,a:d.update({"proof.txt":b"bad"}))["reason"],"EVIDENCE_MANIFEST_HASH_MISMATCH")
    def test_manifest_extra(self):self.assertEqual(self.evaluate("firebase-auth",after=lambda d,r,j,a:d.update({"unknown.txt":b"bad"}))["status"],"BLOCKED")
    def test_source_hash(self):
        def modify(d,r,j,a):d["source-sha256.txt"]=re.sub(rb"[a-f0-9]{64}",b"0"*64,d["source-sha256.txt"],count=1)
        self.assertIn("COMMITTED_SOURCE_DIGEST_MISMATCH",self.evaluate("firebase-auth",modify)["reason"])
    def test_negative_missing(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"negative-proof.stderr":b""}))["reason"],"NEGATIVE_CONTROL_NOT_PROVEN")
    def test_blocked(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"status.txt":encode({"status":"BLOCKED","source_sha":SOURCE})}))["status"],"BLOCKED")
    def test_not_run(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"status.txt":encode({"status":"NOT_RUN","source_sha":SOURCE})}))["status"],"NOT_RUN")
    def test_forged_scope(self):
        self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"status.txt":d["status.txt"].replace(b"client_login_token_verification=NOT_RUN",b"client_login_token_verification=PASS")}))["reason"],"STATUS_SCOPE_MISMATCH")
    def test_invalid_expected_sha(self):self.assertEqual(self.evaluate("firebase-auth",expected="main")["reason"],"INVALID_EXPECTED_SOURCE_SHA")
    def test_stale_expected_sha(self):self.assertEqual(self.evaluate("firebase-auth",expected=STALE_SOURCE)["reason"],"EXTERNAL_RUN_IDENTITY_MISMATCH")
    def test_credential_marker_missing(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"proof.txt":d["proof.txt"].replace(b"# FIREBASE_AUTH_CREDENTIAL_ATTEMPTS_ZERO",b"missing")}))["reason"],"CREDENTIAL_ATTEMPTS_ZERO_NOT_PROVEN")
    def test_nonzero_capability(self):self.assertIn("NONZERO_OR_MISSING_CAPABILITY",self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"proof.txt":d["proof.txt"].replace(b"CapEff=0000000000000000",b"CapEff=0000000000000001")}))["reason"])
    def test_namespace_reused(self):self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"proof.txt":d["proof.txt"].replace(b"inner_net=11",b"inner_net=10")}))["reason"],"NAMESPACE_NOT_FRESH:net")
    def test_tap_skip(self):
        self.assertEqual(self.evaluate("firebase-auth",lambda d,r,j,a:d.update({"proof.txt":d["proof.txt"].replace(b"# skipped 0",b"# skipped 1")}))["status"],"BLOCKED")
    def test_quota_evidence_cannot_claim_live_provider(self):
        self.assertEqual(self.evaluate("firestore-storage-quota",lambda d,r,j,a:d.update({"status.txt":d["status.txt"].replace(b"provider_access=NOT_RUN",b"provider_access=PASS")}))["reason"],"STATUS_SCOPE_MISMATCH")
    def test_quota_requires_exact_ledger_source(self):
        def modify(d,r,j,a):
            d["runtime-manifest.sha256"]=b"".join(row for row in d["runtime-manifest.sha256"].splitlines(keepends=True) if b"/work/functions/storage/firestore-quota-ledger.mjs" not in row)
        self.assertIn("COMMITTED_RUNTIME_INPUT_MISMATCH",self.evaluate("firestore-storage-quota",modify)["reason"])
    def test_private_composition_cannot_claim_physical_provider_deletion(self):
        self.assertEqual(self.evaluate("firestore-private-composition",lambda d,r,j,a:d.update({"status.txt":d["status.txt"].replace(b"physical_provider_deletion=NOT_RUN",b"physical_provider_deletion=PASS")}))["reason"],"STATUS_SCOPE_MISMATCH")
    def test_private_composition_requires_explicit_synthetic_provider_boundary(self):
        self.assertEqual(self.evaluate("firestore-private-composition",lambda d,r,j,a:d.update({"proof.txt":d["proof.txt"].replace(b"# FIRESTORE_PRIVATE_COMPOSITION_PROVIDER_FIXTURE_ONLY\n",b"")}))["reason"],"PROVIDER_FIXTURE_BOUNDARY_NOT_PROVEN")
    def test_private_composition_requires_exact_worker_source(self):
        def modify(d,r,j,a):
            d["runtime-manifest.sha256"]=b"".join(row for row in d["runtime-manifest.sha256"].splitlines(keepends=True) if b"/work/functions/storage/private-retention-worker.mjs" not in row)
        self.assertIn("COMMITTED_RUNTIME_INPUT_MISMATCH",self.evaluate("firestore-private-composition",modify)["reason"])
    def test_text_sweep_evidence_cannot_claim_physical_media_cleanup(self):
        self.assertEqual(self.evaluate("firestore-chat-text-retention",lambda d,r,j,a:d.update({"status.txt":d["status.txt"].replace(b"physical_media_deletion=NOT_RUN",b"physical_media_deletion=PASS")}))["reason"],"STATUS_SCOPE_MISMATCH")
    def test_temporary_metadata_scope_cannot_claim_unbounded_or_physical_storage(self):
        self.assertEqual(self.evaluate("firestore-temporary-chat-retention",lambda d,r,j,a:d.update({"status.txt":d["status.txt"].replace(b"unbounded_conversations=BLOCKED",b"unbounded_conversations=PASS")}))["reason"],"STATUS_SCOPE_MISMATCH")
    def test_reviewed_push_token_variant_uses_exact_source_list_not_fixed_count(self):
        original=v.git(REPO,SOURCE,"scripts/run-isolated-firebase-admin-sdk-firestore.sh")
        old=b"/work/functions/test/integration/owner-control-negative.integration.test.js >"
        new=b"/work/functions/test/integration/owner-control-negative.integration.test.js /work/functions/test/integration/push-token.integration.test.js >"
        # Both currently reviewed source versions are valid. These are schema
        # fixtures only, not purported historic or future hosted artifacts.
        base_source=original.replace(b"/work/functions/test/integration/push-token.integration.test.js /work/functions/test/integration/room-events.integration.test.js >",b"/work/functions/test/integration/push-token.integration.test.js >").replace(new,old)
        next_source=base_source.replace(old,new)
        self.assertNotEqual(base_source,next_source)
        with patch.object(v,"git",return_value=base_source):
            base_details=v.lane_details(REPO,SOURCE,"firebase-admin-sdk-firestore")
            self.assertEqual(base_details["preflight_count"],6)
            self.assertNotIn("functions/test/integration/push-token.integration.test.js",base_details["names"])
        with patch.object(v,"git",return_value=next_source):
            details=v.lane_details(REPO,SOURCE,"firebase-admin-sdk-firestore")
            self.assertEqual(details["preflight_count"],7)
            self.assertIn("functions/test/integration/push-token.integration.test.js",details["names"])
            self.assertIn("# PUSH_TOKEN_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",details["credential_markers"])
        alien_source=next_source.replace(b"/work/functions/test/integration/push-token.integration.test.js >",b"/work/functions/test/integration/unreviewed.integration.test.js >")
        with patch.object(v,"git",return_value=alien_source),self.assertRaisesRegex(ValueError,"UNREVIEWED_ADMIN_BUSINESS_INVENTORY"):
            v.lane_details(REPO,SOURCE,"firebase-admin-sdk-firestore")
    def test_reviewed_room_events_variant_uses_exact_eight_entries(self):
        original=v.git(REPO,SOURCE,"scripts/run-isolated-firebase-admin-sdk-firestore.sh")
        old=b"/work/functions/test/integration/owner-control-negative.integration.test.js >"
        push=b"/work/functions/test/integration/owner-control-negative.integration.test.js /work/functions/test/integration/push-token.integration.test.js >"
        room=b"/work/functions/test/integration/owner-control-negative.integration.test.js /work/functions/test/integration/push-token.integration.test.js /work/functions/test/integration/room-events.integration.test.js >"
        source=original.replace(old,room).replace(push,room)
        with patch.object(v,"git",return_value=source):
            details=v.lane_details(REPO,SOURCE,"firebase-admin-sdk-firestore")
            self.assertEqual(details["preflight_count"],8)
            self.assertIn("functions/test/integration/room-events.integration.test.js",details["names"])
            self.assertIn("# ROOM_EVENTS_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",details["credential_markers"])
        with patch.object(v,"git",return_value=source.replace(b"/work/functions/test/integration/room-events.integration.test.js >",b"/work/functions/test/integration/unreviewed.integration.test.js >")),self.assertRaisesRegex(ValueError,"UNREVIEWED_ADMIN_BUSINESS_INVENTORY"):
            v.lane_details(REPO,SOURCE,"firebase-admin-sdk-firestore")
    def test_admin_requires_every_exact_entry_marker(self):
        def modify(d,r,j,a):d["proof.txt"]=d["proof.txt"].replace(b"# DIRECT_TEXT_READ_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",b"missing")
        self.assertEqual(self.evaluate("firebase-admin-sdk-firestore",modify)["reason"],"CREDENTIAL_ATTEMPTS_ZERO_NOT_PROVEN")
    def test_admin_requires_all_child_preflights(self):
        def modify(d,r,j,a):d["proof.txt"]=d["proof.txt"].replace(b"# SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS",b"missing",1)
        self.assertEqual(self.evaluate("firebase-admin-sdk-firestore",modify)["reason"],"CHILD_PREFLIGHT_NOT_PROVEN")
    def test_combined_requires_bound_internal_port(self):
        def modify(d,r,j,a):d["proof.txt"]=d["proof.txt"].replace(b"GRPC_SOCKET_PROVEN port=38901",b"GRPC_SOCKET_PROVEN port=38902")
        self.assertEqual(self.evaluate("auth-firestore-business",modify)["reason"],"COMBINED_INTERNAL_GRPC_PROOF_MISMATCH")
    def test_combined_cannot_claim_email_delivery(self):
        def modify(d,r,j,a):d["status.txt"]=d["status.txt"].replace(b"email_delivery_link_redemption=NOT_RUN",b"email_delivery_link_redemption=PASS")
        self.assertEqual(self.evaluate("auth-firestore-business",modify)["reason"],"STATUS_SCOPE_MISMATCH")
    def test_successful_job_missing_execution_step_fails(self):
        self.assertEqual(self.evaluate("auth-firestore-business",lambda d,r,j,a:j["jobs"][0].update(steps=[]))["reason"],"ACTUAL_LANE_EXECUTION_STEP_NOT_SUCCESS")
if __name__=="__main__":unittest.main()

