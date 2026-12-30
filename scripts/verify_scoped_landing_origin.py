#!/usr/bin/env python3
"""Read-only exact workflow_run correlation; never authorizes release."""
import datetime as dt
import json
from pathlib import Path
import sys
import re

REPO = "productionhome2022-hash/x-mood-platform"
OWNER = "productionhome2022-hash"
GOVERNANCE = ".github/workflows/constitution-governance.yml"
BUILD = ".github/workflows/scoped-landing-build.yml"
GOV_JOBS = {
    "Read-only constitutional preflight",
    "Synchronize only authorized Issue #102 current-control fields",
    "Verify supreme constitution and lifecycle alignment",
}
BUILD_JOBS = {"Build scoped landing artifact", "Independent scoped landing verification"}

def require(condition, reason):
    if not condition:
        raise ValueError(reason)

def number(value):
    require(type(value) is int and value > 0, "INVALID_RUN_ID_OR_ATTEMPT")
    return value

def source(value):
    require(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{40}", value), "INVALID_SOURCE")
    return value

def utc(value):
    require(isinstance(value, str), "MISSING_RUN_TIME")
    time = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(time.tzinfo is not None, "MISSING_RUN_TIME_ZONE")
    return time

def actor(run):
    return run.get("actor", {}).get("login") == OWNER and run.get("triggering_actor", {}).get("login") == OWNER

def identity(run, sha, event, path):
    return (run.get("head_sha") == sha and run.get("head_branch") == "main" and
            run.get("event") == event and run.get("path") == path and
            run.get("repository", {}).get("full_name") == REPO and
            run.get("head_repository", {}).get("full_name") == REPO and actor(run))

def completed(run):
    return run.get("status") == "completed" and run.get("conclusion") == "success"

def jobs_exact(run, jobs, names):
    rows = jobs.get("jobs", [])
    require(jobs.get("total_count") == len(names) and len(rows) == len(names)
            and {j.get("name") for j in rows} == names and
            all(j.get("head_sha") == run["head_sha"] and j.get("run_id") == run["id"] and
                j.get("run_attempt") == run["run_attempt"] and completed(j) for j in rows),
            "EXACT_EXECUTED_JOBS_NOT_SUCCESS")

def origin_from_event(event, sha, build_id, build_attempt):
    require(event.get("action") == "completed" and event.get("repository", {}).get("full_name") == REPO,
            "NOT_COMPLETED_REPOSITORY_EVENT")
    run = event.get("workflow_run", {})
    require(identity(run, sha, "push", GOVERNANCE) and completed(run)
            and run.get("name") == "Constitution Governance Gate", "WRONG_GOVERNANCE_EVENT")
    return {"schema": "xmood-scoped-landing-governance-origin-v1",
            "sourceSha": source(sha), "buildRunId": number(build_id), "buildAttempt": number(build_attempt),
            "governanceRunId": number(run.get("id")), "governanceAttempt": number(run.get("run_attempt")),
            "governanceWorkflowId": number(run.get("workflow_id")), "governanceCompletedAtUtc": run.get("updated_at"),
            "releaseAuthorized": False}

def verify_origin(proof, governance_run, governance_jobs, build_run, sha, build_id, build_attempt,
                  build_jobs=None, require_completed_build=False):
    require(set(proof) == {"schema", "sourceSha", "buildRunId", "buildAttempt", "governanceRunId",
                           "governanceAttempt", "governanceWorkflowId", "governanceCompletedAtUtc",
                           "releaseAuthorized"}
            and proof.get("schema") == "xmood-scoped-landing-governance-origin-v1"
            and proof.get("sourceSha") == source(sha) and proof.get("buildRunId") == number(build_id)
            and proof.get("buildAttempt") == number(build_attempt) and proof.get("releaseAuthorized") is False,
            "WRONG_ORIGIN_PROOF")
    require(identity(governance_run, sha, "push", GOVERNANCE) and completed(governance_run)
            and governance_run.get("name") == "Constitution Governance Gate"
            and governance_run.get("id") == number(proof.get("governanceRunId"))
            and governance_run.get("run_attempt") == number(proof.get("governanceAttempt"))
            and governance_run.get("workflow_id") == number(proof.get("governanceWorkflowId"))
            and governance_run.get("updated_at") == proof.get("governanceCompletedAtUtc"),
            "ORIGIN_API_MISMATCH")
    jobs_exact(governance_run, governance_jobs, GOV_JOBS)
    require(identity(build_run, sha, "workflow_run", BUILD)
            and build_run.get("id") == build_id and build_run.get("run_attempt") == build_attempt
            and build_id != governance_run["id"]
            and utc(governance_run["updated_at"]) <= utc(build_run["created_at"])
            <= utc(build_run["run_started_at"]), "BUILD_NOT_CORRELATED_TO_ORIGIN")
    if require_completed_build:
        require(completed(build_run) and build_jobs is not None, "BUILD_NOT_SUCCESS")
        jobs_exact(build_run, build_jobs, BUILD_JOBS)
        required = {
            "Build scoped landing artifact": {
                "Require exact current main and executed constitutional preflight",
                "Compare exact deployable bytes with actually verified live predecessor",
                "Build immutable exact-source static landing artifact; no SDK or backend",
            },
            "Independent scoped landing verification": {
                "Independent artifact integrity and applicable static security and functional tests",
                "Render and exercise desktop and mobile in actual isolated Chromium",
                "Independently corroborate the actual isolated Firestore rules lane on exact rule bytes",
                "Independent final constitutional and provider-state review; no release authority",
                "Preserve exact automatic governance origin evidence",
            },
        }
        for job in build_jobs["jobs"]:
            steps = job.get("steps", [])
            for name in required[job["name"]]:
                matching = [step for step in steps if step.get("name") == name]
                require(len(matching) == 1 and matching[0].get("status") == "completed"
                        and matching[0].get("conclusion") == "success", "REQUIRED_AUTO_BUILD_STEP_NOT_SUCCESS")
    else:
        require(build_run.get("status") == "in_progress", "BUILD_NOT_CURRENTLY_EXECUTING")
    return True

def read(path):
    return json.loads(Path(path).read_bytes())

if __name__ == "__main__":
    command, *args = sys.argv[1:]
    if command == "event":
        event, sha, run, attempt, out = args
        proof = origin_from_event(read(event), sha, int(run), int(attempt))
        Path(out).write_text(json.dumps(proof, sort_keys=True) + "\n")
    elif command == "verify":
        proof, gov, jobs, build, sha, run, attempt, *completed_jobs = args
        require(len(completed_jobs) <= 1, "INVALID_ORIGIN_ARGUMENTS")
        verify_origin(read(proof), read(gov), read(jobs), read(build), sha, int(run), int(attempt),
                      read(completed_jobs[0]) if completed_jobs else None, bool(completed_jobs))
        print("EXACT_GOVERNANCE_ORIGIN_CORROBORATED_NO_RELEASE_AUTHORITY")
    else:
        raise ValueError("UNKNOWN_COMMAND")
