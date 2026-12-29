#!/usr/bin/env python3
"""Offline evidence consistency only; never authorizes or invokes a release.

Inputs run/jobs/artifact are independently retrieved GitHub REST records, NOT
claims from a receipt. This offline tool cannot authenticate their provenance.
Use raw single-attempt jobs API output and the original artifact zip, not an
extracted directory or normalized JSON. No API/network calls occur here.
"""
import hashlib, json, os, re, stat, subprocess, sys, zipfile
from pathlib import Path

REPO = "productionhome2022-hash/x-mood-platform"
# lane: status prefix, child proof tag, exact test filename, job name, exclusions.
LANES = {
 "firestore-rules": ("FIRESTORE_RULES","FIRESTORE_RULES","firestore.rules.test.js","firestore-rules-only", {"admin_auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-admin-transport": ("FIRESTORE_SERVER_TRANSPORT","FIRESTORE_ADMIN","firestore-admin-transport.test.js","firestore-server-transport-only", {"business_handler_injection":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firebase-admin-sdk-firestore": ("FIREBASE_ADMIN_SDK_FIRESTORE","FIREBASE_ADMIN_SDK","firebase-admin-sdk-firestore.test.js","firebase-admin-sdk-firestore-only", {"credential_attempts":"0","business_handler_injection":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firebase-auth": ("FIREBASE_AUTH","FIREBASE_AUTH","firebase-auth.test.js","firebase-auth-only", {"credential_attempts":"0","business_handler_injection":"NOT_RUN","client_login_token_verification":"NOT_RUN","google_email_mfa_owner_business":"NOT_RUN","storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-notification-business": ("FIRESTORE_NOTIFICATION_BUSINESS","FIRESTORE_NOTIFICATION_BUSINESS","firestore-notification-business.test.js","firestore-notification-business-only", {"business_handler_injection":"NOTIFICATION_HANDLERS_ONLY_PASS","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-storage-quota": ("FIRESTORE_STORAGE_QUOTA","FIRESTORE_STORAGE_QUOTA","firestore-storage-quota.test.js","firestore-storage-quota-only", {"credential_attempts":"0","business_handler_injection":"STORAGE_QUOTA_LEDGER_ONLY_PASS","provider_access":"NOT_RUN","fixture_evidence":"LOCAL_SYNTHETIC_ONLY","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-private-composition": ("FIRESTORE_PRIVATE_COMPOSITION","FIRESTORE_PRIVATE_COMPOSITION","firestore-private-composition.test.js","firestore-private-composition-only", {"credential_attempts":"0","business_handler_injection":"PRIVATE_COMPOSITION_FIRESTORE_AND_SYNTHETIC_PROVIDER_ONLY_PASS","provider_access":"NOT_RUN","physical_provider_deletion":"NOT_RUN","provider_fixture":"EXPLICIT_SYNTHETIC_ONLY","fixture_evidence":"LOCAL_SYNTHETIC_ONLY","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-chat-text-retention": ("FIRESTORE_CHAT_TEXT_RETENTION","FIRESTORE_CHAT_TEXT_RETENTION","firestore-chat-text-retention.test.js","firestore-chat-text-retention-only", {"business_handler_injection":"CHAT_TEXT_SWEEP_ONLY_PASS","physical_media_deletion":"NOT_RUN","temporary_full_conversation_sweep":"NOT_RUN","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-temporary-chat-retention": ("FIRESTORE_TEMPORARY_CHAT_RETENTION","FIRESTORE_TEMPORARY_CHAT_RETENTION","firestore-temporary-chat-retention.test.js","firestore-temporary-chat-retention-only", {"business_handler_injection":"TEMPORARY_CHAT_METADATA_ONLY_PASS","physical_media_deletion":"NOT_RUN","unbounded_conversations":"BLOCKED","physical_storage":"NOT_RUN","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "rtdb-rules": ("RTDB_RULES","RTDB_RULES","rtdb-locked.rules.test.js","rtdb-rules-only", {"auth_firestore_storage_functions":"BLOCKED_OR_NOT_RUN"}),
}
FILES=set("status.txt source-sha256.txt runner.txt runtime.txt runtime-manifest.sha256 dependency-cache.log java-version.txt runtime-symlink-diagnostics.json negative-proof.txt negative-proof.stderr proof.txt proof.stderr".split())
REQUIRED=set("status.txt source-sha256.txt runner.txt runtime.txt runtime-manifest.sha256 negative-proof.txt negative-proof.stderr proof.txt proof.stderr".split())
def need(ok,why):
    if not ok: raise ValueError(why)
def digest(b): return hashlib.sha256(b).hexdigest()
def git(repo, source_sha, path):
    return subprocess.check_output(["git","-C",str(repo),"show",source_sha+":"+path],env={**os.environ,"GIT_NO_LAZY_FETCH":"1"},stderr=subprocess.DEVNULL)
def pairs(data):
    out={}
    for line in data.decode().splitlines():
        need("=" in line,"INVALID_KEY_VALUE")
        k,v=line.split("=",1)
        need(k not in out and bool(k),"DUPLICATE_KEY")
        out[k]=v
    return out
def manifest(data):
    out={}
    for line in data.decode().splitlines():
        m=re.fullmatch(r"([a-f0-9]{64})  (.+)",line)
        need(m is not None,"INVALID_MANIFEST")
        d,n=m.groups()
        need(n not in out and not any(p in (".","..") for p in n.split("/")),"DUPLICATE_OR_UNSAFE_MANIFEST")
        out[n]=d
    return out
def positive(n): return type(n) is int and n>0
def read_zip(z):
    out={}
    with zipfile.ZipFile(z) as archive:
        need(len(archive.infolist())<=len(FILES)+1,"ZIP_EXTRA_ENTRY")
        for entry in archive.infolist():
            n=entry.filename
            need(n in FILES|{"evidence.sha256"} and n not in out and not entry.is_dir() and not stat.S_ISLNK(entry.external_attr>>16),"ZIP_UNSAFE_OR_EXTRA_ENTRY")
            need(entry.file_size<=16*1024*1024,"ZIP_ENTRY_TOO_LARGE")
            out[n]=archive.read(entry)
    need("evidence.sha256" in out and "status.txt" in out,"ZIP_EVIDENCE_MISSING")
    mf=manifest(out["evidence.sha256"])
    need(set(mf)==set(out)-{"evidence.sha256"},"EVIDENCE_MANIFEST_FILE_SET_MISMATCH")
    need(all(digest(out[n])==h for n,h in mf.items()),"EVIDENCE_MANIFEST_HASH_MISMATCH")
    return out
def evaluate(repo,source_sha,lane,zip_path,run,jobs,artifact):
    result={"lane":lane,"sourceSha":source_sha,"releaseAuthorized":False,"actualNetworkAccess":False,
            "externalRecordsAuthenticatedByThisTool":False,"globalReleaseGateSatisfied":False,"status":"BLOCKED"}
    try:
        need(isinstance(source_sha,str) and re.fullmatch(r"[a-f0-9]{40}",source_sha) is not None,"INVALID_EXPECTED_SOURCE_SHA")
        kind=subprocess.check_output(["git","-C",str(repo),"cat-file","-t",source_sha],env={**os.environ,"GIT_NO_LAZY_FETCH":"1"},stderr=subprocess.DEVNULL).decode().strip()
        need(kind=="commit","EXPECTED_SOURCE_NOT_COMMIT")
        need(lane in LANES,"UNSUPPORTED_LANE")
        prefix,child,test,job,excluded=LANES[lane]
        workflow=".github/workflows/isolated-"+lane+".yml"
        script="scripts/run-isolated-"+lane+".sh"
        run_id,attempt=run.get("id"),run.get("run_attempt")
        need(run.get("head_sha")==source_sha and run.get("head_branch")=="main" and run.get("path")==workflow and run.get("repository",{}).get("full_name")==REPO and run.get("head_repository",{}).get("full_name")==REPO and run.get("event") in ("push","workflow_dispatch") and positive(run_id) and positive(attempt),"EXTERNAL_RUN_IDENTITY_MISMATCH")
        need(artifact.get("name")==f"isolated-{lane}-{source_sha}-{attempt}" and artifact.get("expired") is False and positive(artifact.get("id")),"WRONG_OR_STALE_ARTIFACT")
        ar=artifact.get("workflow_run") or {}
        need(ar.get("id")==run_id and ar.get("head_sha")==source_sha and ar.get("head_branch")=="main","ARTIFACT_RUN_MISMATCH")
        # No digest, no proof; do not silently accept the extracted directory.
        need(artifact.get("digest")=="sha256:"+digest(Path(zip_path).read_bytes()),"EXTERNAL_ARCHIVE_DIGEST_MISMATCH")
        data=read_zip(zip_path)
        status=pairs(data["status.txt"])
        need(status.get("source_sha")==source_sha,"STATUS_SOURCE_MISMATCH")
        if status.get("status") in ("BLOCKED","NOT_RUN"):
            result["status"]=status["status"];result["reason"]="LANE_DID_NOT_PASS"
            return result
        expected={"status":prefix+"_ONLY_PASS","source_sha":source_sha,"actual_emulator":prefix+"_ONLY","release_authorized":"false",**excluded}
        need(status==expected,"STATUS_SCOPE_MISMATCH")
        need(run.get("status")=="completed" and run.get("conclusion")=="success","EXTERNAL_RUN_NOT_SUCCESS")
        rows=jobs.get("jobs")
        need(jobs.get("total_count")==1 and isinstance(rows,list) and len(rows)==1,"EXTERNAL_JOB_SET_MISMATCH")
        j=rows[0]
        need(j.get("name")==job and j.get("run_id")==run_id and j.get("run_attempt")==attempt and j.get("head_sha")==source_sha and j.get("status")=="completed" and j.get("conclusion")=="success","EXTERNAL_JOB_NOT_EXACT_SUCCESS")
        need(REQUIRED<=set(data),"SUCCESS_ARTIFACT_INCOMPLETE")
        runner=pairs(data["runner.txt"])
        need(set(runner)=={"runner","run_id","run_attempt","observed_utc"} and runner["run_id"]==str(run_id) and runner["run_attempt"]==str(attempt) and runner["runner"]=="Linux" and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ",runner["observed_utc"]),"RUNNER_ATTEMPT_MISMATCH")
        files=[script,workflow,"scripts/verify-firestore-runtime-symlinks.py"]
        if lane=="firestore-notification-business": files.append("functions/src/index.ts")
        if lane in ("firestore-chat-text-retention","firestore-temporary-chat-retention"): files.append("functions/src/retention.ts")
        source=manifest(data["source-sha256.txt"])
        need(len(source)==len(files),"SOURCE_MANIFEST_COUNT_MISMATCH")
        for rel in files:
            matches=[h for n,h in source.items() if n.startswith("/") and n.endswith("/"+rel)]
            need(matches==[digest(git(repo,source_sha,rel))],"COMMITTED_SOURCE_DIGEST_MISMATCH:"+rel)
        runtime=manifest(data["runtime-manifest.sha256"])
        need(runtime.get("/input/proof.sh")==digest(git(repo,source_sha,script)),"RUNTIME_SCRIPT_MISMATCH")
        # Derive exact staged committed inputs from the pinned script, not a
        # caller-selected allowlist. Derived JS/runtime dependencies remain
        # attested hashes; no executable bytes are shipped in this artifact.
        content=git(repo,source_sha,script).decode()
        match=re.findall(r"^for relative in (.+); do record_digest ",content,re.M)
        need(len(match)==1,"UNSUPPORTED_RUNTIME_SCHEMA")
        for rel in match[0].split():
            if rel.startswith("functions/lib/"): continue # compiled derivatives
            need(runtime.get("/work/"+rel)==digest(git(repo,source_sha,rel)),"COMMITTED_RUNTIME_INPUT_MISMATCH:"+rel)
        t=git(repo,source_sha,"functions/test/rules/"+test).decode()
        count=len(re.findall(r'^test\("',t,re.M))
        need(count>0,"EMPTY_TEST_INVENTORY")
        proof=data["proof.txt"].decode().splitlines()
        for line in ("loopback_ready=true","nonlocal_route_present=false","credential_paths_exposed=false","SAME_NAMESPACE_PRESTART_PROOF_PASS",f"{prefix}_SAME_NAMESPACE_PASS_ONLY tests={count} release_authorized=false",f"# tests {count}",f"# pass {count}","# fail 0","# skipped 0","# cancelled 0","# todo 0"):
            need(proof.count(line)==1,"MISSING_OR_DUPLICATED_POSITIVE_MARKER:"+line)
        need(proof.count("# SAME_PROCESS_"+child+"_PREFLIGHT_PASS")==1,"CHILD_PREFLIGHT_NOT_PROVEN")
        for cap in ("CapInh","CapPrm","CapEff","CapBnd","CapAmb"):
            need(proof.count(cap+"=0000000000000000")==1,"NONZERO_OR_MISSING_CAPABILITY:"+cap)
        need(proof.count("NoNewPrivs=1")==1 and proof.count("source_sha="+source_sha)==1,"PRIVILEGE_OR_PROOF_SOURCE_MISMATCH")
        def proof_num(key):
            rows=[line[len(key)+1:] for line in proof if line.startswith(key+"=")]
            need(len(rows)==1 and re.fullmatch(r"[1-9][0-9]*",rows[0]) is not None,"MISSING_NAMESPACE_OR_IDENTITY:"+key)
            return int(rows[0])
        for ns in ("net","mnt","pid"):
            need(proof_num("outer_"+ns)!=proof_num("inner_"+ns),"NAMESPACE_NOT_FRESH:"+ns)
        proof_num("uid");proof_num("gid")
        if excluded.get("credential_attempts")=="0":
            marker="# "+child+"_CREDENTIAL_ATTEMPTS_ZERO"
            need(proof.count(marker)==1 and not any("FORBIDDEN_CREDENTIAL_METHODS" in x for x in proof),"CREDENTIAL_ATTEMPTS_ZERO_NOT_PROVEN")
        if excluded.get("provider_fixture")=="EXPLICIT_SYNTHETIC_ONLY":
            need(proof.count("# "+child+"_PROVIDER_FIXTURE_ONLY")==1,"PROVIDER_FIXTURE_BOUNDARY_NOT_PROVEN")
        for rel in runtime:
            need(proof.count(rel+": OK")==1,"RUNTIME_FILE_VERIFICATION_MISSING:"+rel)
        negative_code=lane.upper().replace("-","_")
        need(f"ISOLATED_{negative_code}_BLOCKED:namespace-not-fresh" in data["negative-proof.stderr"].decode() and b"SAME_NAMESPACE_PRESTART_PROOF_PASS" not in data["negative-proof.txt"],"NEGATIVE_CONTROL_NOT_PROVEN")
        result.update(status="CONSISTENT_LANE_EVIDENCE_ONLY",runId=run_id,runAttempt=attempt,testCount=count,notRunOrBlocked=excluded,artifactDigest=artifact["digest"])
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError, zipfile.BadZipFile, UnicodeError) as e:
        result["reason"]=str(e)
    return result
if __name__=="__main__":
    if len(sys.argv)!=8: raise SystemExit("usage: verifier REPO SOURCE_SHA LANE ARTIFACT.zip RUN.json JOBS.json ARTIFACT.json")
    repo,source_sha,lane,z,*paths=sys.argv[1:]
    print(json.dumps(evaluate(repo,source_sha,lane,z,*(json.loads(Path(p).read_text()) for p in paths)),indent=2))
    sys.exit(78) # evidence-only tool intentionally cannot open a release gate.

