"""Validate immutable source runs and artifact identities before downloading."""
import json
import subprocess
from lineage import OLD_SOURCE, need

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
         and a["name"] == "profile-successor-" + source + "-" + run_id + "-1", "ARTIFACT:" + artifact_id)

run("52983137755",OLD_SOURCE,".github/workflows/profile-successor-build.yml","push",["build","independent"])
run("52984832325",OLD_SOURCE,".github/workflows/profile-successor-release.yml","workflow_dispatch",["release"])
artifact("18337188640","52983137755",OLD_SOURCE,"01d198fd409508c5f0f78a6fd8992145ff081c782d6fb807eb8c77b4cac3fde7")
print("PINNED_LIVE_PROFILE_LINEAGE_VERIFIED")
