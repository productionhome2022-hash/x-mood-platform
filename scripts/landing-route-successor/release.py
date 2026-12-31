"""Owner-dispatched release of the exact verified successor artifact only."""
import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from lineage import BEFORE, encode, need, sha, verify

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("landing_release", ROOT / "scripts/landing-authority/release.py")
prior = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prior)
p = prior.p
REPO = "productionhome2022-hash/x-mood-platform"
WORKFLOW = REPO + "/.github/workflows/landing-route-successor-release.yml@refs/heads/main"

def fingerprint(source, scope, run, attempt, artifact, digest):
    need(bool(re.fullmatch(r"[a-f0-9]{40}", source)) and bool(re.fullmatch(r"[a-f0-9]{64}", scope))
         and bool(re.fullmatch(r"[a-f0-9]{64}", digest))
         and all(re.fullmatch(r"[1-9][0-9]*", x) for x in (run, attempt, artifact)), "INPUT")
    return sha(encode({"scope":"LANDING_ROUTE_GUARD_SUCCESSOR_V1", "source":source,
        "scopeSha256":scope, "buildRun":run, "buildAttempt":attempt, "artifactId":artifact,
        "artifactSha256":digest, "predecessor":BEFORE}))

def gh(path):
    return json.loads(subprocess.check_output(["gh","api",path], text=True))

def verify_gates(x):
    prefix = "repos/" + REPO + "/actions"
    run = gh(prefix + "/runs/" + x.run + "/attempts/" + x.attempt)
    need(run["head_sha"] == x.source and run["head_branch"] == "main" and
         run["path"] == ".github/workflows/landing-route-successor-build.yml" and
         run["event"] == "push" and run["status"] == "completed" and run["conclusion"] == "success", "BUILD_RUN")
    jobs = gh(prefix + "/runs/" + x.run + "/attempts/" + x.attempt + "/jobs?per_page=100")
    need(jobs["total_count"] == 2 and sorted(j["name"] for j in jobs["jobs"]
         if j["status"] == "completed" and j["conclusion"] == "success") == ["build","independent"], "BUILD_JOBS")
    art = gh(prefix + "/artifacts/" + x.artifact)
    need(not art["expired"] and art["digest"] == "sha256:" + x.digest and
         art["name"] == "landing-route-successor-" + x.source + "-" + x.run + "-" + x.attempt and
         art["workflow_run"]["head_sha"] == x.source and str(art["workflow_run"]["id"]) == x.run, "ARTIFACT")
    required = {
      ".github/workflows/constitution-governance.yml": ("push", ["Read-only constitutional preflight","Synchronize only authorized Issue","Verify supreme constitution and lifecycle alignment"]),
      ".github/workflows/dependency-security-audit.yml": ("workflow_run", ["Functions dependency audit (Node 22)"]),
      ".github/workflows/codeql-analysis.yml": ("workflow_run", ["CodeQL — actions","CodeQL — javascript-typescript"]),
    }
    runs = gh(prefix + "/runs?head_sha=" + x.source + "&per_page=100")["workflow_runs"]
    for path, (event, names) in required.items():
        matches = [r for r in runs if r["path"] == path and r["event"] == event and r["head_sha"] == x.source
                   and r["head_branch"] == "main" and r["repository"]["full_name"] == REPO
                   and r["head_repository"]["full_name"] == REPO]
        need(matches, "MISSING_GATE:" + path)
        r = max(matches, key=lambda a:(a["run_number"],a["run_attempt"]))
        need(r["status"] == "completed" and r["conclusion"] == "success", "GATE:" + path)
        j = gh(prefix + "/runs/" + str(r["id"]) + "/attempts/" + str(r["run_attempt"]) + "/jobs?per_page=100")
        need(j["total_count"] == len(names) and sorted(a["name"] for a in j["jobs"] if
             a["status"] == "completed" and a["conclusion"] == "success") == sorted(names), "GATE_JOBS:" + path)

def main():
    ap = argparse.ArgumentParser()
    for name in ("source","scope","run","attempt","artifact","digest","approval"): ap.add_argument("--"+name, required=True)
    ap.add_argument("--candidate", type=Path, required=True)
    ap.add_argument("--fingerprint-only", action="store_true")
    x = ap.parse_args()
    fp = fingerprint(x.source,x.scope,x.run,x.attempt,x.artifact,x.digest)
    if x.fingerprint_only: print(fp); return
    need(all(os.environ.get(k) == v for k,v in {
      "GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_REPOSITORY":REPO,
      "GITHUB_REF":"refs/heads/main","GITHUB_SHA":x.source,"GITHUB_ACTOR":"productionhome2022-hash",
      "GITHUB_TRIGGERING_ACTOR":"productionhome2022-hash","GITHUB_WORKFLOW_REF":WORKFLOW}.items()), "OWNER_DISPATCH")
    need(fp == x.approval, "EXACT_APPROVAL")
    need(sha((x.candidate/"scope.json").read_bytes()) == x.scope, "SCOPE_HASH")
    verify(x.candidate,x.source)
    verify_gates(x)
    need(gh("repos/"+REPO+"/commits/main")["sha"] == x.source, "STALE_MAIN")
    need(p.current_identity(ROOT/"firebase.json") == BEFORE, "LIVE_PREDECESSOR_CHANGED")
    with tempfile.TemporaryDirectory(prefix="xmood-landing-route-successor-") as tmp:
        target = Path(tmp)
        shutil.copyfile(x.candidate/"before-scope.json",target/"scope.json")
        shutil.copyfile(x.candidate/"hosting.json",target/"hosting.json")
        prior.verify_site(target)
        need(p.current_identity(ROOT/"firebase.json") == BEFORE, "LIVE_PREDECESSOR_CHANGED")
        shutil.copytree(x.candidate/"site",target/"site")
        alias = json.loads((ROOT/".firebaserc").read_bytes())
        need(alias["targets"][p.PROJECT]["hosting"]["branded"] == [p.SITE], "TARGET")
        (target/".firebaserc").write_bytes(encode(alias))
        need(gh("repos/"+REPO+"/commits/main")["sha"] == x.source, "STALE_MAIN")
        p.run_private(["firebase","deploy","--config","hosting.json","--only","hosting:branded","--project",p.PROJECT,"--non-interactive"],target)
    after = p.current_identity(ROOT/"firebase.json")
    need(after["channel"] == BEFORE["channel"] and after["release"] != BEFORE["release"]
         and after["version"] != BEFORE["version"], "RELEASE_ID")
    prior.verify_site(x.candidate)
    need(p.current_identity(ROOT/"firebase.json") == after, "LIVE_CHANGED")
    print(json.dumps({"source":x.source,"scope":x.scope,"before":BEFORE,"after":after,
      "liveBytesVerified":len(verify(x.candidate,x.source)["files"]),"realUserSignIn":"NOT_RUN"},sort_keys=True))
if __name__ == "__main__": main()
