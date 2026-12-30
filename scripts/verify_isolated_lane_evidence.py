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
 "auth-firestore-business": ("AUTH_FIRESTORE_EMAIL_RENEWAL","AUTH_FIRESTORE_BUSINESS","email-verification-renewal.integration.test.js","auth-firestore-business-only", {"credential_attempts":"0","business_handler_injection":"EMAIL_VERIFICATION_RENEWAL_ONLY","generic_admin_injection":"NOT_RUN","email_delivery_link_redemption":"NOT_RUN","storage":"BLOCKED_OR_NOT_RUN"}),
 "firebase-auth": ("FIREBASE_AUTH","FIREBASE_AUTH","firebase-auth.test.js","firebase-auth-only", {"credential_attempts":"0","business_handler_injection":"NOT_RUN","client_login_token_verification":"NOT_RUN","google_email_mfa_owner_business":"NOT_RUN","storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-notification-business": ("FIRESTORE_NOTIFICATION_BUSINESS","FIRESTORE_NOTIFICATION_BUSINESS","firestore-notification-business.test.js","firestore-notification-business-only", {"business_handler_injection":"NOTIFICATION_HANDLERS_ONLY_PASS","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-storage-quota": ("FIRESTORE_STORAGE_QUOTA","FIRESTORE_STORAGE_QUOTA","firestore-storage-quota.test.js","firestore-storage-quota-only", {"credential_attempts":"0","business_handler_injection":"STORAGE_QUOTA_LEDGER_ONLY_PASS","provider_access":"NOT_RUN","fixture_evidence":"LOCAL_SYNTHETIC_ONLY","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-private-composition": ("FIRESTORE_PRIVATE_COMPOSITION","FIRESTORE_PRIVATE_COMPOSITION","firestore-private-composition.test.js","firestore-private-composition-only", {"credential_attempts":"0","business_handler_injection":"PRIVATE_COMPOSITION_FIRESTORE_AND_SYNTHETIC_PROVIDER_ONLY_PASS","provider_access":"NOT_RUN","physical_provider_deletion":"NOT_RUN","provider_fixture":"EXPLICIT_SYNTHETIC_ONLY","fixture_evidence":"LOCAL_SYNTHETIC_ONLY","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-chat-text-retention": ("FIRESTORE_CHAT_TEXT_RETENTION","FIRESTORE_CHAT_TEXT_RETENTION","firestore-chat-text-retention.test.js","firestore-chat-text-retention-only", {"business_handler_injection":"CHAT_TEXT_SWEEP_ONLY_PASS","physical_media_deletion":"NOT_RUN","temporary_full_conversation_sweep":"NOT_RUN","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "firestore-temporary-chat-retention": ("FIRESTORE_TEMPORARY_CHAT_RETENTION","FIRESTORE_TEMPORARY_CHAT_RETENTION","firestore-temporary-chat-retention.test.js","firestore-temporary-chat-retention-only", {"business_handler_injection":"TEMPORARY_CHAT_METADATA_ONLY_PASS","physical_media_deletion":"NOT_RUN","unbounded_conversations":"BLOCKED","physical_storage":"NOT_RUN","credential_attempts":"0","auth_transport":"NOT_RUN","auth_storage":"BLOCKED_OR_NOT_RUN"}),
 "rtdb-rules": ("RTDB_RULES","RTDB_RULES","rtdb-locked.rules.test.js","rtdb-rules-only", {"auth_firestore_storage_functions":"BLOCKED_OR_NOT_RUN"}),
}
FILES=set("status.txt source-sha256.txt runner.txt runtime.txt runtime-manifest.sha256 dependency-cache.log business-build.log java-version.txt runtime-symlink-diagnostics.json negative-proof.txt negative-proof.stderr proof.txt proof.stderr".split())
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
ADMIN_BUSINESS = {
    "guest-privacy.integration.test.js": "GUEST_PRIVACY_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "premium-profile.integration.test.js": "PREMIUM_PROFILE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "advertising-intake.integration.test.js": "ADVERTISING_INTAKE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "direct-text-read.integration.test.js": "DIRECT_TEXT_READ_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "owner-control-negative.integration.test.js": "OWNER_CONTROL_NEGATIVE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "push-token.integration.test.js": "PUSH_TOKEN_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "room-events.integration.test.js": "ROOM_EVENTS_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "wallet-transfer-member.integration.test.js": "WALLET_TRANSFER_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "direct-call-signaling.integration.test.js": "DIRECT_CALL_SIGNALING_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
    "room-rental-member.integration.test.js": "ROOM_RENTAL_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO",
}
ADMIN_VARIANTS = {
    tuple(list(ADMIN_BUSINESS)[:5]): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_AND_OWNER_CONTROL_NEGATIVE_ONLY",
    tuple(list(ADMIN_BUSINESS)[:6]): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_AND_PUSH_TOKEN_ONLY",
    tuple(list(ADMIN_BUSINESS)[:7]): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_AND_ROOM_EVENTS_ONLY",
    tuple(list(ADMIN_BUSINESS)[:8]): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_ROOM_EVENTS_AND_WALLET_TRANSFER_MEMBER_ONLY",
    tuple(list(ADMIN_BUSINESS)[:9]): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_ROOM_EVENTS_WALLET_TRANSFER_MEMBER_AND_DIRECT_CALL_SIGNALING_ONLY",
    tuple(ADMIN_BUSINESS): "GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_ROOM_EVENTS_WALLET_TRANSFER_MEMBER_DIRECT_CALL_SIGNALING_AND_ROOM_RENTAL_MEMBER_ONLY",
}
def lane_details(repo,source_sha,lane):
    prefix,child,test,job,excluded=LANES[lane]
    excluded=dict(excluded)
    script="scripts/run-isolated-"+lane+".sh"
    content=git(repo,source_sha,script).decode()
    names=["functions/test/rules/"+test]
    preflight_count=1
    credential_markers=["# "+child+"_CREDENTIAL_ATTEMPTS_ZERO"] if excluded.get("credential_attempts")=="0" else []
    actual_emulator=prefix+"_ONLY"
    execution_step=None
    if lane=="firebase-admin-sdk-firestore":
        # Derive only from the exact committed fixed command, then compare to
        # reviewed allowlists. No arbitrary source/receipt-selected test paths.
        entries=re.findall(r"^.* /runtime/node --test --test-concurrency=1 --test-reporter=tap (.+?) >\"\$HOME/results.tap\" ",content,re.M)
        need(len(entries)==1,"UNSUPPORTED_ADMIN_TEST_COMMAND_SCHEMA")
        if entries[0]=='"${test_entries[@]}"':
            arrays=re.findall(r"^  readonly -a test_entries=\(\n((?:    /work/functions/test/[A-Za-z0-9._/-]+\n)+)  \)$",content,re.M)
            need(len(arrays)==1,"UNSUPPORTED_ADMIN_TEST_ARRAY_SCHEMA")
            paths=arrays[0].split()
            need('readonly expected_entries="${#test_entries[@]}"' in content and
                 'for entry in "${test_entries[@]}"; do' in content and
                 'verify_admin_suite_tap "$HOME/results.tap" "$expected_entries" "$expected_tests"' in content,
                 "ADMIN_EXECUTION_AND_EVIDENCE_INVENTORY_NOT_BOUND")
        else:
            # Previously published exact-source archive variants used literals
            # directly in the command. No fabricated count or arbitrary entry.
            paths=entries[0].split()
        need(paths[:1]==["/work/"+names[0]],"ADMIN_BASE_PROBE_MISSING")
        business=tuple(Path(x).name for x in paths[1:])
        need(paths[1:]==["/work/functions/test/integration/"+name for name in business] and business in ADMIN_VARIANTS,"UNREVIEWED_ADMIN_BUSINESS_INVENTORY")
        names.extend("functions/test/integration/"+name for name in business)
        excluded["business_handler_injection"]=ADMIN_VARIANTS[business]
        excluded["generic_admin_injection"]="NOT_RUN"
        preflight_count=len(names)
        credential_markers.extend("# "+ADMIN_BUSINESS[name] for name in business)
        credential_markers.append("# OWNER_CONTROL_NEGATIVE_ZERO_DATA_PROVIDER_ATTEMPTS")
        execution_step="Execute only Firebase Admin SDK Firestore in proven same-process offline namespace"
    elif lane=="auth-firestore-business":
        names=["functions/test/integration/"+test]
        actual_emulator="AUTH_AND_FIRESTORE_ONLY"
        credential_markers=["# AUTH_FIRESTORE_EMAIL_RENEWAL_CREDENTIAL_ATTEMPTS_ZERO"]
        need("/runtime/node --test --test-concurrency=1 --test-reporter=tap /work/"+names[0]+" >" in content,"UNREVIEWED_COMBINED_TEST_COMMAND")
        need("PINNED_FIRESTORE_INTERNAL_GRPC_SOCKET_PROVEN" in content and "XMOOD_PROOF_INTERNAL_GRPC_PORT" in content,"COMBINED_INTERNAL_GRPC_PROOF_NOT_REQUIRED")
        execution_step="Execute only Firebase Auth and Firestore email renewal in proven same-process offline namespace"
    return {"prefix":prefix,"child":child,"job":job,"excluded":excluded,"names":names,"preflight_count":preflight_count,"credential_markers":credential_markers,"actual_emulator":actual_emulator,"execution_step":execution_step}

def verify_success_payload(repo,source_sha,lane,zip_path,artifact,run_id,attempt):
    """Check exact archive payload with independent artifact metadata; does not authenticate run/job records."""
    need(isinstance(source_sha,str) and re.fullmatch(r"[a-f0-9]{40}",source_sha) is not None,"INVALID_EXPECTED_SOURCE_SHA")
    need(subprocess.check_output(["git","-C",str(repo),"cat-file","-t",source_sha],stderr=subprocess.DEVNULL).decode().strip()=="commit","EXPECTED_SOURCE_NOT_COMMIT")
    need(lane in LANES and positive(run_id) and positive(attempt),"INVALID_ARCHIVE_SCOPE")
    details=lane_details(repo,source_sha,lane)
    prefix,child,job,excluded=(details[k] for k in ("prefix","child","job","excluded"))
    workflow=".github/workflows/isolated-"+lane+".yml"
    script="scripts/run-isolated-"+lane+".sh"
    need(artifact.get("name")==f"isolated-{lane}-{source_sha}-{attempt}" and artifact.get("expired") is False and positive(artifact.get("id")),"WRONG_OR_STALE_ARTIFACT")
    ar=artifact.get("workflow_run") or {}
    need(ar.get("id")==run_id and ar.get("head_sha")==source_sha and ar.get("head_branch")=="main","ARTIFACT_RUN_MISMATCH")
    need(artifact.get("digest")=="sha256:"+digest(Path(zip_path).read_bytes()),"EXTERNAL_ARCHIVE_DIGEST_MISMATCH")
    data=read_zip(zip_path)
    status=pairs(data["status.txt"])
    expected={"status":prefix+"_ONLY_PASS","source_sha":source_sha,"actual_emulator":details["actual_emulator"],"release_authorized":"false",**excluded}
    need(status==expected,"STATUS_SCOPE_MISMATCH")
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
    count=sum(len(re.findall(r'^test\("',git(repo,source_sha,name).decode(),re.M)) for name in details["names"])
    need(count>0,"EMPTY_TEST_INVENTORY")
    proof=data["proof.txt"].decode().splitlines()
    for line in ("loopback_ready=true","nonlocal_route_present=false","credential_paths_exposed=false","SAME_NAMESPACE_PRESTART_PROOF_PASS",f"{prefix}_SAME_NAMESPACE_PASS_ONLY tests={count} release_authorized=false",f"# tests {count}",f"# pass {count}","# fail 0","# skipped 0","# cancelled 0","# todo 0"):
        need(proof.count(line)==1,"MISSING_OR_DUPLICATED_POSITIVE_MARKER:"+line)
    need(proof.count("# SAME_PROCESS_"+child+"_PREFLIGHT_PASS")==details["preflight_count"],"CHILD_PREFLIGHT_NOT_PROVEN")
    if lane=="auth-firestore-business":
        readiness=[re.fullmatch(r"AUTH_FIRESTORE_LOCAL_DAEMONS_READY project=mawda-app-2026 database=\(default\) firestore=127\.0\.0\.1:8080 auth=127\.0\.0\.1:9099 firestore_auxiliary=127\.0\.0\.1:9150,127\.0\.0\.1:9151 internal_grpc_port=([1-9]\d{0,4})",line) for line in proof]
        ports=[int(m.group(1)) for m in readiness if m]
        need(len(ports)==1 and 1024<=ports[0]<=65535 and ports[0] not in (8080,9099,9150,9151) and proof.count(f"# PINNED_FIRESTORE_INTERNAL_GRPC_SOCKET_PROVEN port={ports[0]} owner=firestore_only family=ipv4 address_class=loopback")==1,"COMBINED_INTERNAL_GRPC_PROOF_MISMATCH")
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
        need(all(proof.count(marker)==1 for marker in details["credential_markers"]) and not any("FORBIDDEN_CREDENTIAL_METHODS" in x for x in proof),"CREDENTIAL_ATTEMPTS_ZERO_NOT_PROVEN")
    if excluded.get("provider_fixture")=="EXPLICIT_SYNTHETIC_ONLY":
        need(proof.count("# "+child+"_PROVIDER_FIXTURE_ONLY")==1,"PROVIDER_FIXTURE_BOUNDARY_NOT_PROVEN")
    for rel in runtime:
        need(proof.count(rel+": OK")==1,"RUNTIME_FILE_VERIFICATION_MISSING:"+rel)
    negative_code=lane.upper().replace("-","_")
    need(f"ISOLATED_{negative_code}_BLOCKED:namespace-not-fresh" in data["negative-proof.stderr"].decode() and b"SAME_NAMESPACE_PRESTART_PROOF_PASS" not in data["negative-proof.txt"],"NEGATIVE_CONTROL_NOT_PROVEN")
    return {"testCount":count,"notRunOrBlocked":excluded,"artifactDigest":artifact["digest"],"runId":run_id,"runAttempt":attempt,"status":"CONSISTENT_ARCHIVE_PAYLOAD_ONLY","releaseAuthorized":False,"globalReleaseGateSatisfied":False,"externalRecordsAuthenticatedByThisTool":False}

def evaluate(repo,source_sha,lane,zip_path,run,jobs,artifact):
    result={"lane":lane,"sourceSha":source_sha,"releaseAuthorized":False,"actualNetworkAccess":False,
            "externalRecordsAuthenticatedByThisTool":False,"globalReleaseGateSatisfied":False,"status":"BLOCKED"}
    try:
        need(isinstance(source_sha,str) and re.fullmatch(r"[a-f0-9]{40}",source_sha) is not None,"INVALID_EXPECTED_SOURCE_SHA")
        kind=subprocess.check_output(["git","-C",str(repo),"cat-file","-t",source_sha],env={**os.environ,"GIT_NO_LAZY_FETCH":"1"},stderr=subprocess.DEVNULL).decode().strip()
        need(kind=="commit","EXPECTED_SOURCE_NOT_COMMIT")
        need(lane in LANES,"UNSUPPORTED_LANE")
        details=lane_details(repo,source_sha,lane)
        prefix,child,job,excluded=(details[k] for k in ("prefix","child","job","excluded"))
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
        expected={"status":prefix+"_ONLY_PASS","source_sha":source_sha,"actual_emulator":details["actual_emulator"],"release_authorized":"false",**excluded}
        need(status==expected,"STATUS_SCOPE_MISMATCH")
        need(run.get("status")=="completed" and run.get("conclusion")=="success","EXTERNAL_RUN_NOT_SUCCESS")
        rows=jobs.get("jobs")
        need(jobs.get("total_count")==1 and isinstance(rows,list) and len(rows)==1,"EXTERNAL_JOB_SET_MISMATCH")
        j=rows[0]
        need(j.get("name")==job and j.get("run_id")==run_id and j.get("run_attempt")==attempt and j.get("head_sha")==source_sha and j.get("status")=="completed" and j.get("conclusion")=="success","EXTERNAL_JOB_NOT_EXACT_SUCCESS")
        # Only the selected successful job. No independent proof elevates the release.
        if details["execution_step"]:
            need(sum(1 for step in j.get("steps",[]) if step.get("name")==details["execution_step"] and step.get("status")=="completed" and step.get("conclusion")=="success")==1,"ACTUAL_LANE_EXECUTION_STEP_NOT_SUCCESS")
        payload=verify_success_payload(repo,source_sha,lane,zip_path,artifact,run_id,attempt)
        count=payload["testCount"]
        result.update(status="CONSISTENT_LANE_EVIDENCE_ONLY",runId=run_id,runAttempt=attempt,testCount=count,notRunOrBlocked=excluded,artifactDigest=artifact["digest"])
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError, zipfile.BadZipFile, UnicodeError) as e:
        result["reason"]=str(e)
    return result
if __name__=="__main__":
    if len(sys.argv)!=8: raise SystemExit("usage: verifier REPO SOURCE_SHA LANE ARTIFACT.zip RUN.json JOBS.json ARTIFACT.json")
    repo,source_sha,lane,z,*paths=sys.argv[1:]
    print(json.dumps(evaluate(repo,source_sha,lane,z,*(json.loads(Path(p).read_text()) for p in paths)),indent=2))
    sys.exit(78) # evidence-only tool intentionally cannot open a release gate.

