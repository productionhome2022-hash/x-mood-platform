"""Verify immutable GitHub run metadata and exact archived no-release receipts."""
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile
import stat

REPO = "productionhome2022-hash/x-mood-platform"
OWNER = "productionhome2022-hash"
BASE = "81667ff692b516143e5bbcc479301f26b35e57e0"
LANDING = "322a2502654cdb27708609ec826e39d62c45004b"
RUNS = {
    52673648068: (BASE, ".github/workflows/scoped-owner-identity-proof-web-build.yml", "workflow_dispatch", {
        163010636524: ("build", ("Require authorized actor, current exact source, and governance/security gates", "Build exact artifact with public verification key; no sign-in or publication")),
        163011063498: ("independent", ("Independently reverify full immutable candidate and source", "Actual Chromium with official Firebase SDK and fully synthetic network only", "Preserve final source and no-release evidence"))}),
    52674219911: (BASE, ".github/workflows/scoped-owner-identity-proof-web-hosting.yml", "workflow_dispatch", {
        163012504820: ("Verify accepted proof artifact and publish only branded static Hosting", ("Require authorized owner, exact source, actual executed independent successful build and decision fingerprint", "Download exact immutable artifact and verify GitHub archive hash", "Independently reverify source, exact artifact, prior public landing and no-data scope", "Verify prior live site and publish only the exact accepted static proof artifact", "Verify actual live bytes and scoped security headers; no real App Check acceptance claim"))}),
    52746595073: (LANDING, ".github/workflows/scoped-landing-build.yml", None, {
        163252753559: ("Build scoped landing artifact", ("Require exact current main and executed constitutional preflight", "Build immutable exact-source static landing artifact; no SDK or backend")),
        163253308911: ("Independent scoped landing verification", ("Independent artifact integrity and applicable static security and functional tests", "Render and exercise desktop and mobile in actual isolated Chromium", "Independently corroborate the actual isolated Firestore rules lane on exact rule bytes", "Independent final constitutional and provider-state review; no release authority"))}),
}
ARTIFACTS = {
    "base": (18208289292, 52673648068, BASE, "xmood-owner-web-proof", "edb3c7c11c55fc6fcb88621218397581229374d50442603d34e908499500ffc0"),
    "live": (18209056627, 52674219911, BASE, "xmood-owner-web-proof-live", "9ee102f0d408a0804c2c2eb41c2a02e1cf11d0ed6003d8f0ae3659a9439a394d"),
    "candidate": (18239116374, 52746595073, LANDING, "scoped-landing-candidate", "667fe81c7dbd14bf6220600c944a02ab8248a4008c27b353d3a7984b5891b6e7"),
    "attestation": (18239052244, 52746595073, LANDING, "scoped-landing-attestation", "383a7e069874c231a9b94337c6a3e4e89b427f3cc4ed848a540a40f50d66b2af"),
}
CHANNEL="projects/mawda-app-2026/sites/x-mood-platform/channels/live"
RELEASE=CHANNEL+"/releases/1798602732218000"
VERSION="projects/mawda-app-2026/sites/x-mood-platform/versions/72553d07d1e6bda4"
LANDING_MANIFEST="4872ce5cb36407d17093334f7c70c0d6dfbccbb9bc94ec13c1da2d1befced783"

def need(ok, code):
    if not ok:
        raise ValueError(code)

def sha(b): return hashlib.sha256(b).hexdigest()

def verify_run(run_id, run, jobs):
    source,path,event,expected=RUNS[run_id]
    need(run.get("id")==run_id and run.get("run_attempt")==1 and run.get("head_sha")==source and run.get("head_branch")=="main"
         and run.get("path")==path and run.get("status")=="completed" and run.get("conclusion")=="success"
         and run.get("repository",{}).get("full_name")==REPO and run.get("actor",{}).get("login")==OWNER
         and run.get("triggering_actor",{}).get("login")==OWNER and (run.get("event")==event if event else run.get("event") in ("workflow_dispatch","workflow_run")), "WRONG_EXACT_RUN")
    rows=jobs.get("jobs",[])
    need(jobs.get("total_count")==len(expected)==len(rows) and {j.get("id") for j in rows}==set(expected),"WRONG_EXACT_JOB_INVENTORY")
    for j in rows:
        name,steps=expected[j["id"]]
        need(j.get("name")==name and j.get("run_id")==run_id and j.get("run_attempt")==1 and j.get("head_sha")==source and
             j.get("status")=="completed" and j.get("conclusion")=="success","WRONG_EXACT_JOB")
        for step in steps:
            need(sum(1 for s in j.get("steps",[]) if s.get("name")==step and s.get("status")=="completed" and s.get("conclusion")=="success")==1,"ACTUAL_REQUIRED_STEP_NOT_SUCCESS")

def verify_artifact(role, row, archive):
    aid,run,source,prefix,digest=ARTIFACTS[role]
    name=f"{prefix}-{source}-{run}-1"
    need(row.get("id")==aid and row.get("name")==name and row.get("expired") is False and row.get("digest")=="sha256:"+digest
         and row.get("workflow_run",{}).get("id")==run and row.get("workflow_run",{}).get("head_sha")==source,"WRONG_EXACT_ARCHIVED_ARTIFACT")
    need(archive.is_file() and not archive.is_symlink() and archive.stat().st_size<30*1024*1024 and sha(archive.read_bytes())==digest,"ARCHIVE_DIGEST_MISMATCH")

def exact_json_zip(archive, names):
    with zipfile.ZipFile(archive) as z:
        rows=z.infolist()
        need(len(rows)==len(names) and set(x.filename for x in rows)==set(names),"BAD_RECEIPT_ARCHIVE_INVENTORY")
        need(all(not x.is_dir() and x.file_size<=2*1024*1024 and stat.S_IFMT(x.external_attr>>16) in (0,stat.S_IFREG) for x in rows),"BAD_RECEIPT_ARCHIVE_NODE")
        return {name:json.loads(z.read(name)) for name in names}

def verify_receipts(directory, provider_hash, visual_hash):
    live=exact_json_zip(directory/"live.zip",["channels-before.json","channels-after.json","proof-live-check.json"])
    after=live["channels-after.json"]
    channels=after.get("result",{}).get("channels",[])
    need(after.get("status")=="success" and len(channels)==1 and channels[0].get("name")==CHANNEL and channels[0].get("release",{}).get("name")==RELEASE and
         channels[0].get("release",{}).get("version",{}).get("name")==VERSION,"PRIOR_HOSTING_IDENTITY_MISMATCH")
    need(live["proof-live-check.json"]=={"mode":"after","actualLiveIdenticalFiles":32,"protectedRoutes":"404","accountAuthentication":"NOT_RUN","databaseAccess":"NONE","realAppCheck":"NOT_RUN","gatewayAcceptance":"NOT_RUN"},"PRIOR_LIVE_RECEIPT_MISMATCH")
    att=exact_json_zip(directory/"attestation.zip",["scoped-landing-attestation.json"])["scoped-landing-attestation.json"]
    expected={"schema":"xmood-landing-exact-evidence-v1","scope":"PUBLIC_LANDING_PWA_INSTALL_ONLY","sourceSha":LANDING,
       "buildRunId":"52746595073","buildAttempt":"1","manifestSha256":LANDING_MANIFEST,"providerStateSha256":provider_hash,
       "visualAcceptanceSha256":visual_hash,"scopeDecisionEvidenceSha256":"344669b6c2dc99e0319cf98ef80d78bd4e96cc510bdf6aa375046cef01f4e843",
       "scopeDecisionUtc":"2026-12-29T22:36:25Z","projectId":"mawda-app-2026","siteId":"x-mood-platform","hostingTarget":"branded",
       "fullReleaseGateSatisfied":False,"releaseAuthorized":False,"actualDeviceAcceptance":"REQUIRES_OWNER_EXACT_ARTIFACT_DISPATCH",
       "oldClientDirectBackendGlobalDenial":"NOT_ASSERTED_OUT_OF_SCOPE","actualPostDeployAcceptance":"NOT_RUN"}
    need(att==expected,"CURRENT_COMPONENT_ATTESTATION_MISMATCH")

def read(p): return json.loads(p.read_bytes())

def main():
    directory=Path(sys.argv[1])
    for run_id in RUNS:
        verify_run(run_id,read(directory/f"{run_id}-run.json"),read(directory/f"{run_id}-jobs.json"))
    for role in ARTIFACTS:
        verify_artifact(role,read(directory/(role+".json")),directory/(role+".zip"))
    verify_receipts(directory,sys.argv[2],sys.argv[3])
    print("EXACT_ARCHIVED_COMPOSITE_LINEAGE_VERIFIED_ONLY; CURRENT_LIVE_STATE_NOT_CHECKED; RELEASE_AUTHORIZED_FALSE")

if __name__=="__main__":
    main()
