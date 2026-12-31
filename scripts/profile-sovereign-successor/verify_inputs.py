"""Validate immutable source runs and artifact identities before downloading."""
import json
import subprocess
from lineage import OLD_SOURCE, NEW_SOURCE, need

REPO = "productionhome2022-hash/x-mood-platform"
PREFIX = "repos/" + REPO + "/actions/"
def gh(path):
    return json.loads(subprocess.check_output(["gh","api",path],text=True))
def run(run_id, source, path, event, jobs):
    r = gh(PREFIX + "runs/" + run_id + "/attempts/1")
    need(r["head_sha"] == source and r["head_branch"] == "main" and r["path"] == path
         and r["event"] == event and r["status"] == "completed" and r["conclusion"] == "success", "RUN:" + run_id)
    j = gh(PREFIX + "runs/" + run_id + "/attempts/1/jobs?per_page=100")
    need(j["total_count"] == len(jobs) and sorted(x["name"] for x in j["jobs"]
         if x["status"] == "completed" and x["conclusion"] == "success") == sorted(jobs), "JOBS:" + run_id)
def artifact(artifact_id, run_id, source, digest):
    a = gh(PREFIX + "artifacts/" + artifact_id)
    need(not a["expired"] and a["digest"] == "sha256:" + digest
         and str(a["workflow_run"]["id"]) == run_id and a["workflow_run"]["head_sha"] == source
         and a["name"] == "profile-sovereign-" + source + "-" + run_id + "-1", "ARTIFACT:" + artifact_id)

run("52971459613",OLD_SOURCE,".github/workflows/profile-sovereign-build.yml","push",["build","independent"])
run("52979688415",NEW_SOURCE,".github/workflows/profile-sovereign-build.yml","push",["build","independent"])
run("52972382927",OLD_SOURCE,".github/workflows/profile-sovereign-release.yml","workflow_dispatch",["release"])
artifact("18333255457","52971459613",OLD_SOURCE,"1fb7081672312eb9d331ff802a63f5c0c251c53091fa83c8a7019206f4244b97")
artifact("18336525258","52979688415",NEW_SOURCE,"1d92c4f8769f140da906067eb86805b970cdf284008bfda66845b58bb50bd5cc")
print("PINNED_PROFILE_LINEAGE_VERIFIED")
