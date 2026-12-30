#!/usr/bin/env python3
"""Read-only exact workflow_run correlation; never authorizes release."""
import datetime as dt
import json
from pathlib import Path
import sys
import re

REPO = "productionhome2022-hash/x-mood-platform"
OWNER = "productionhome2022-hash"
OWNER_ID = 348720557
REPO_ID = 1446343181
GOVERNANCE = ".github/workflows/constitution-governance.yml"
BUILD = ".github/workflows/scoped-landing-build.yml"
GOV_JOBS = {
    "Read-only constitutional preflight",
    # The unquoted YAML #102 is a comment: actual GitHub job name, verified
    # on run 52734456948, is the exact truncated string below.
    "Synchronize only authorized Issue",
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
    return all(run.get(key, {}).get("login") == OWNER and
               run.get(key, {}).get("id") == OWNER_ID for key in ("actor", "triggering_actor"))

def repository(value):
    return isinstance(value, dict) and value.get("full_name") == REPO and value.get("id") == REPO_ID

def identity(run, sha, event, path, prefix):
    # Safe field-specific diagnostics do not print raw event contents or
    # credentials. The caller must pass actual event/API objects.
    fields = {
        "HEAD_SHA": run.get("head_sha") == sha,
        "HEAD_BRANCH": run.get("head_branch") == "main",
        "EVENT": run.get("event") == event,
        "PATH": run.get("path") == path,
        "REPOSITORY": repository(run.get("repository")),
        "HEAD_REPOSITORY": repository(run.get("head_repository")),
        "OWNER": actor(run),
    }
    for field, valid in fields.items():
        require(valid, prefix + "_" + field + "_MISMATCH")

def completed(run):
    return run.get("status") == "completed" and run.get("conclusion") == "success"

def jobs_exact(run, jobs, names):
    rows = jobs.get("jobs", [])
    require(jobs.get("total_count") == len(names) and len(rows) == len(names)
            and {j.get("name") for j in rows} == names, "EXACT_EXECUTED_JOB_NAMES_MISMATCH")
    require(len({number(j.get("id")) for j in rows}) == len(names), "JOB_IDS_NOT_UNIQUE")
    require(all(j.get("head_sha") == run["head_sha"] and j.get("run_id") == run["id"] and
                j.get("run_attempt") == run["run_attempt"] and completed(j) for j in rows),
            "EXACT_EXECUTED_JOBS_NOT_SUCCESS")
    timings = {}
    started = utc(run["run_started_at"])
    for j in rows:
        first, last = utc(j.get("started_at")), utc(j.get("completed_at"))
        require(started <= first <= last, "INVALID_JOB_CHRONOLOGY")
        timings[j["name"]] = (first, last)
    return timings

def origin_from_event(event, sha, build_id, build_attempt):
    require(event.get("action") == "completed" and repository(event.get("repository")),
            "NOT_COMPLETED_REPOSITORY_EVENT")
    run = event.get("workflow_run", {})
    identity(run, sha, "push", GOVERNANCE, "ORIGIN_EVENT")
    require(completed(run) and run.get("name") == "Constitution Governance Gate", "WRONG_GOVERNANCE_EVENT")
    require(utc(run.get("created_at")) <= utc(run.get("run_started_at")) <= utc(run.get("updated_at")),
            "ORIGIN_EVENT_TIME_INVALID")
    return {"schema": "xmood-scoped-landing-governance-origin-v2",
            "sourceSha": source(sha), "buildRunId": number(build_id), "buildAttempt": number(build_attempt),
            "governanceRunId": number(run.get("id")), "governanceAttempt": number(run.get("run_attempt")),
            "governanceWorkflowId": number(run.get("workflow_id")),
            "governanceCreatedAtUtc": run.get("created_at"),
            "governanceStartedAtUtc": run.get("run_started_at"),
            "governanceEventUpdatedAtUtc": run.get("updated_at"),
            "releaseAuthorized": False}

def verify_origin(proof, governance_run, governance_jobs, build_run, sha, build_id, build_attempt,
                  build_jobs=None, require_completed_build=False):
    require(set(proof) == {"schema", "sourceSha", "buildRunId", "buildAttempt", "governanceRunId",
                           "governanceAttempt", "governanceWorkflowId", "governanceCreatedAtUtc",
                           "governanceStartedAtUtc", "governanceEventUpdatedAtUtc",
                           "releaseAuthorized"}
            and proof.get("schema") == "xmood-scoped-landing-governance-origin-v2"
            and proof.get("sourceSha") == source(sha) and proof.get("buildRunId") == number(build_id)
            and proof.get("buildAttempt") == number(build_attempt) and proof.get("releaseAuthorized") is False,
            "WRONG_ORIGIN_PROOF")
    identity(governance_run, sha, "push", GOVERNANCE, "ORIGIN_API")
    require(completed(governance_run), "ORIGIN_API_NOT_COMPLETED_SUCCESS")
    require(governance_run.get("name") == "Constitution Governance Gate", "ORIGIN_API_WORKFLOW_NAME_MISMATCH")
    for api_field, proof_field in (("id", "governanceRunId"), ("run_attempt", "governanceAttempt"),
                                   ("workflow_id", "governanceWorkflowId")):
        require(governance_run.get(api_field) == number(proof.get(proof_field)),
                "ORIGIN_API_" + api_field.upper() + "_MISMATCH")
    created, started = utc(governance_run.get("created_at")), utc(governance_run.get("run_started_at"))
    event_created = utc(proof.get("governanceCreatedAtUtc"))
    event_started = utc(proof.get("governanceStartedAtUtc"))
    event_updated = utc(proof.get("governanceEventUpdatedAtUtc"))
    api_updated = utc(governance_run.get("updated_at"))
    # updated_at is workflow metadata, not an immutable job completion instant.
    # Actual attempt-specific completed_at values supply the causal boundary.
    timings = jobs_exact(governance_run, governance_jobs, GOV_JOBS)
    job_order = ["Read-only constitutional preflight", "Synchronize only authorized Issue",
                 "Verify supreme constitution and lifecycle alignment"]
    require(all(timings[a][1] <= timings[b][0] for a, b in zip(job_order, job_order[1:])),
            "GOVERNANCE_JOB_ORDER_INVALID")
    first_actual_job = min(t[0] for t in timings.values())
    finished = max(t[1] for t in timings.values())
    # Actual run 52744854869 attempt 1 (685132f9) exposed API creation
    # 11:56:11Z and run start 11:56:10Z, before first job 11:56:18Z.
    # The completed webhook already passed the event's ordered timestamp
    # contract; requiring cross-snapshot equality made that real run impossible.
    # Permit ONLY a bounded one-second reversal/deviation, with both event
    # timestamps inside the exact observed pre-job window. IDs and actual
    # ordered job completion remain the authoritative causal proof.
    second = dt.timedelta(seconds=1)
    lower = min(created, started)
    metadata_ok = (created <= started + second and
                   max(created, started) <= first_actual_job and
                   lower <= event_created <= event_started <= first_actual_job and
                   abs(created - event_created) <= second and
                   abs(started - event_started) <= second)
    if not metadata_ok or created != event_created or started != event_started:
        # Safe diagnostic: normalized timestamps only, never raw event/env.
        print("ORIGIN_TIME_METADATA_DIAGNOSTIC " + json.dumps({
            "apiCreatedUtc": created.isoformat(),
            "apiStartedUtc": started.isoformat(),
            "eventCreatedUtc": event_created.isoformat(),
            "eventStartedUtc": event_started.isoformat(),
            "eventUpdatedUtc": event_updated.isoformat(),
            "apiUpdatedUtc": api_updated.isoformat(),
            "firstActualJobUtc": first_actual_job.isoformat(),
            "lastActualJobUtc": finished.isoformat(),
            "createdDeltaSeconds": (event_created - created).total_seconds(),
            "startedDeltaSeconds": (event_started - started).total_seconds(),
            "withinReviewedOneSecondBound": metadata_ok,
            "releaseAuthorized": False,
        }, sort_keys=True))
    require(metadata_ok, "ORIGIN_API_TIME_METADATA_OUTSIDE_REVIEWED_BOUND")
    identity(build_run, sha, "workflow_run", BUILD, "BUILD_API")
    require(build_run.get("id") == build_id and build_run.get("run_attempt") == build_attempt
            and build_id != governance_run["id"], "BUILD_API_ID_OR_ATTEMPT_MISMATCH")
    child_created, child_started = utc(build_run.get("created_at")), utc(build_run.get("run_started_at"))
    require(event_created <= event_started <= event_updated <= child_created <= child_started,
            "ORIGIN_EVENT_CHRONOLOGY_INVALID")
    require(started <= finished <= child_created and finished <= api_updated,
            "GOVERNANCE_COMPLETION_NOT_BEFORE_BUILD")
    if require_completed_build:
        require(completed(build_run) and build_jobs is not None, "BUILD_NOT_SUCCESS")
        build_timings = jobs_exact(build_run, build_jobs, BUILD_JOBS)
        require(build_timings["Build scoped landing artifact"][1] <=
                build_timings["Independent scoped landing verification"][0] and
                max(t[1] for t in build_timings.values()) <= utc(build_run.get("updated_at")),
                "BUILD_JOB_ORDER_INVALID")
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
