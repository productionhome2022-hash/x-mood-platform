#!/usr/bin/env python3
"""Read-only approved adoption resolver and exact, scoped Issue #102 transition.
This package is prepared locally; actual publication and permission checked at runtime.
"""
from __future__ import annotations
import argparse, hashlib, json, os, plistlib, re, subprocess, sys, time
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parent.parent
REPO="productionhome2022-hash/x-mood-platform"
SOURCE_COMMIT="f03b78d3914ffe626d33685489fa99712476cf2b"
SOURCE_BLOB="94cb5a5f9d1cf11b434e7d0c20b13c8e5999492b"
SOURCE="docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-DRAFT.md"
OLD_PATH="docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md"
OLD_RELEASE="X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05"
OLD_BLOB="c7798f35563847977526ac223e0fb0c27b5f5a6b"
APPROVED_PATH="docs/governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-APPROVED.md"
APPROVED_RELEASE="X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-APPROVED-001"
AUTHORIZED_APPROVED_BLOB="96a1800d81efbaf99c685010fd55d92690a9d68d"
APPROVAL="2026-12-29T12:03:30Z"
CONFIRMATION="2026-12-29T12:04:49Z"
SHA=re.compile(r"[a-f0-9]{40}\Z")
DAMASCUS=ZoneInfo("Asia/Damascus")
START="<!-- CONSTITUTIONAL_VERSION_IDENTITY_START -->"
END="<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->"
ARCHIVE="\n## IMMUTABLE PRE-ADOPTION ISSUE BODY ARCHIVE — HISTORICAL / NON-OPERATIVE\n"
CONTROL="## CURRENT OPERATIVE CONSTITUTIONAL CONTROL"
ARCHIVE_FILE="docs/governance/archive/ISSUE-102-PRE-RECONCILIATION-2026-12-29-HISTORICAL-NON-OPERATIVE.md"
ARCHIVE_PAYLOAD_SHA="9dea49cece03d01dc5577b2471f2840f3a893b53ba7e02738e5b56e8daeec77a"
ARCHIVE_FILE_SHA="37a2a04363047396890b803279fd0bc82479588a423ed0b79499c1a3984d8033"
ARCHIVE_SEPARATOR=b"<!-- BEGIN EXACT PRE-RECONCILIATION ISSUE 102 BODY PAYLOAD -->\n"
TRACE_MARKER="\n## CURRENT EXECUTION TRACKING — subordinate evidence, not constitutional authority\n"
CONTROL_SCHEMA="XMOOD-ISSUE-102-V2"
TRACE_FIELDS=("task_id","request","scope","constitutional_refs","paths","resources","dependencies","risk","rollback","responsible","plan","authorization","acceptance","stage","status","source_sha","artifact_hashes","evidence","next_action","recorded_utc")
TRACE_STATUSES={"PASS","FAIL","IN_PROGRESS","PENDING","BLOCKED","NOT RUN","SKIPPED","CANCELLED"}
FIELDS=("Supreme Constitution","Release","Status","Effective runtime environment","Authority","Official identity","Repository","Branch","Approval decision timestamp","Approval scope confirmation timestamp","Editorial seal timestamp","Document Commit timestamp","Actual publication evidence","Publication observed upper-bound timestamp","Publication Commit SHA","Current main Commit SHA","Constitution Git Blob SHA","Constitution structure","Approved source Git Commit SHA","Approved source Git Blob SHA","Root README","Production identifiers","Native release gates","Provider and cost control","Execution governance","Release hold","Prior Issue body SHA-256")

def require(ok,msg):
    if not ok: raise ValueError(msg)
def git(*args):
    return subprocess.check_output(["git","-C",str(ROOT),*args],stderr=subprocess.PIPE)
def gt(*args): return git(*args).decode().strip()
def blob(b): return hashlib.sha1(("blob "+str(len(b))+"\x00").encode()+b).hexdigest()
def dig(b): return hashlib.sha256(b).hexdigest()
def read_at(sha,path):
    require(bool(SHA.fullmatch(sha)) and not path.startswith("/") and ".." not in path and ":" not in path,"Unsafe pinned read")
    b=git("show",sha+":"+path)
    require(blob(b)==gt("rev-parse",sha+":"+path),"Git blob/body mismatch: "+path)
    return b
def field(text,name):
    matches=re.findall(r"(?m)^\*\*"+re.escape(name)+r":\*\*[ \t]*(.*?)[ \t]*$",text)
    require(len(matches)==1,"Missing/ambiguous field "+name)
    return matches[0]
def instant(s):
    require(isinstance(s,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z",s),"Invalid UTC timestamp")
    return datetime.fromisoformat(s.replace("Z","+00:00"))
def pair(d,u):
    dt=instant(u)
    require(dt.astimezone(DAMASCUS).isoformat(timespec="seconds")==d,"Invalid UTC/Damascus pair")
    return dt
def stamp(u): return u+" (UTC) = "+instant(u).astimezone(DAMASCUS).isoformat(timespec="seconds")+" (Asia/Damascus)."
def split_header(t):
    require(t.startswith(START) and t.count(START)==1 and t.count(END)==1,"Ambiguous identity block")
    p=t.index(END)+len(END)
    return t[:p],t[p:]
def approved_pointer(sha):
    a=read_at(sha,"AGENTS.md").decode()
    return field(a,"Supreme Constitution"),field(a,"Release")
def current_is_new(sha):
    p,r=approved_pointer(sha)
    if p==OLD_PATH and r==OLD_RELEASE:return False
    # Never fall back to the historical constitution on ambiguous/newer authority.
    if p==APPROVED_PATH and r==APPROVED_RELEASE:return True
    from successor_authority import expect_path,manifest_path
    require(p==expect_path(r),"New or otherwise unauthorized authority requires a new explicit lifecycle decision")
    read_at(sha,manifest_path(r)) # existence only; full trust/chain verified in resolve
    return True

def manifest_at(sha):
    b=read_at(sha,"scripts/approved_adoption_manifest.json")
    m=json.loads(b)
    require(m.get("source_commit")==SOURCE_COMMIT and m.get("source_blob")==SOURCE_BLOB and m.get("approved_path")==APPROVED_PATH and m.get("approved_release")==APPROVED_RELEASE,"Adoption scope differs from owner-pinned source")
    require(m.get("approval_utc")==APPROVAL and m.get("scope_confirmation_utc")==CONFIRMATION and m.get("effect_condition")=="actual-publication-on-main","Decision evidence mismatch")
    require(m.get("issue_scope")=="issue-102-current-control-only" and m.get("transition_gate_required") is True and m.get("approved_blob")==AUTHORIZED_APPROVED_BLOB,"Scope or release hold missing")
    return m
def compare_source(source,approved,m):
    require(blob(source)==SOURCE_BLOB and blob(approved)==m.get("approved_blob"),"Exact source/approved blob mismatch")
    ss=source.decode();aa=approved.decode()
    sh,sb=split_header(ss);ah,ab=split_header(aa)
    spec=m["transformation"]
    require(sh==spec["headerOld"].rstrip("\n") and ah==spec["headerNew"].rstrip("\n"),"Source/approved header differs from authorized editorial spec")
    # The source line numbers refer to the immutable original, not shifted approved line numbers.
    orig=ss.splitlines(keepends=True)
    for row in spec["bodySpec"]:
        i=row["line"]-1
        require(0<=i<len(orig) and orig[i].count(row["old"])==1,"Ambiguous authorized body transformation")
        orig[i]=orig[i].replace(row["old"],row["new"],1)
    transformed="".join(orig)
    require(split_header(transformed)[1]==ab,"Unapproved body change")
    return ah,ab
def hierarchy(approved):
    r=subprocess.run(["node",str(ROOT/"scripts/constitutional-hierarchy.mjs")],input=approved,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    data=json.loads(r.stdout)
    require(not data.get("errors"),"Hierarchical validation failed: "+str(data.get("errors")))
    return data
# Historical source identity follows the actual pinned Commit/Blob even after
# a separately authorized next draft advances at the canonical draft path.
INITIAL_SOURCE_ARCHIVE="docs/governance/archive/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-DRAFT-156-HISTORICAL-NON-OPERATIVE.md"

# Post-effect physical draft cleanup is distinct from constitutional adoption.
# Exact historical Git objects remain reachable; absence is not accepted by
# itself. This narrow record proves authorized constitutional draft retirement.
HISTORY_RETIREMENT="docs/governance/authority/HISTORICAL-REVISION-RETIREMENT.json"
CONSTITUTIONAL_DRAFT_PATTERN=re.compile(r"docs/governance/(?:drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md|archive/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT-\d+-HISTORICAL-NON-OPERATIVE\.md)\Z")
def committed_paths(sha):
    return set(git("ls-tree","-r","--name-only",sha).decode().splitlines())
def verify_retirement_inventory(listed,before,at_cleanup,current):
    # The retirement decision applies to the cleanup commit, not every future
    # tree. A later review draft must be verified separately, never restored
    # from the retired paths or treated as operative authority.
    require(listed==before and not at_cleanup,"Retirement must exactly remove all constitutional draft paths at the cleanup commit")
    require(not (listed & current) and len(current)<=1,"Retired draft restored or multiple current drafts")

def verify_history_only_retirement(sha,source_commit=None,source_path=None,source_blob=None):
    paths=committed_paths(sha)
    if HISTORY_RETIREMENT not in paths:return None
    raw=read_at(sha,HISTORY_RETIREMENT);record=json.loads(raw)
    require(record.get("schema")=="xmood-constitutional-draft-history-retirement-v1" and record.get("scope")=="REMOVE_ALL_CONSTITUTIONAL_DRAFT_FILES_AFTER_EFFECT_KEEP_IMMUTABLE_HISTORY","Missing explicit draft-retirement scope")
    # Persistent retirement remains bound to its actual historical edition,
    # not the newest authority. Only a matching requested source may use it
    # instead of a physical source archive; unrelated successors still need
    # their own exact historical source retention mechanism.
    approved_path=record.get("authority_path");release=record.get("authority_release")
    retired_source_commit=record.get("source_commit");retired_source_path=record.get("source_path");retired_source_blob=record.get("source_blob")
    if source_commit is not None or source_path is not None or source_blob is not None:
        require((source_commit,source_path,source_blob)==(retired_source_commit,retired_source_path,retired_source_blob),"Retirement source pin mismatch; cannot substitute for another edition's archive")
    from successor_authority import manifest_path,decision_path,expect_path
    require(approved_path==expect_path(release),"Retirement authority path malformed")
    base=record.get("base_main_commit");require(isinstance(base,str) and SHA.fullmatch(base),"Missing pinned pre-cleanup main")
    cleanup=gt("log","-1","--format=%H",sha,"--",HISTORY_RETIREMENT)
    require(SHA.fullmatch(cleanup) and gt("show","-s","--format=%P",cleanup)==base and read_at(cleanup,HISTORY_RETIREMENT)==raw,"Draft cleanup record is not immutable on exact predecessor main")
    subprocess.run(["git","-C",str(ROOT),"merge-base","--is-ancestor",base,sha],check=True)
    immutable_approved=read_at(base,approved_path)
    require(approved_pointer(base)==(approved_path,release) and approved_pointer(cleanup)==(approved_path,release) and record.get("authority_blob")==blob(immutable_approved) and read_at(cleanup,approved_path)==immutable_approved and read_at(sha,approved_path)==immutable_approved,"Historical retirement authority not preserved or cleanup changed authority")
    m=json.loads(read_at(base,manifest_path(release)));db=read_at(base,decision_path(release));decision_record=json.loads(db)
    require(read_at(sha,manifest_path(release))==read_at(base,manifest_path(release)) and read_at(sha,decision_path(release))==db,"Historical retirement manifest/decision record changed")
    require(record.get("decision_evidence_sha256")==dig(db)==m["decision"]["evidence_sha256"] and record.get("decision_utc")==m["decision"]["approval_utc"]==decision_record["approval_utc"],"Draft retirement decision evidence mismatch")
    require((m["source"]["commit"],m["source"]["path"],m["source"]["blob"])==(retired_source_commit,retired_source_path,retired_source_blob),"Retirement source differs from historical adopted manifest")
    revision=release.split("-")[-1]
    require("removal of all draft files from the active repository after APPROVED-"+revision+" adoption" in decision_record.get("description",""),"Actual sovereign decision does not authorize this draft retirement")
    require(isinstance(retired_source_commit,str) and SHA.fullmatch(retired_source_commit),"Pinned retired source invalid")
    subprocess.run(["git","-C",str(ROOT),"merge-base","--is-ancestor",retired_source_commit,base],check=True)
    require(blob(read_at(retired_source_commit,retired_source_path))==retired_source_blob,"Approved source Git history unavailable")
    before={p for p in committed_paths(base) if CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(p)}
    after_cleanup={p for p in committed_paths(cleanup) if CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(p)}
    current={p for p in paths if CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(p)}
    rows=record.get("files");require(isinstance(rows,list) and rows,"Missing exact predecessor draft inventory")
    listed=set()
    for row in rows:
        require(isinstance(row,dict) and set(row)=={"path","blob","source_commit","source_path"},"Malformed exact retirement file record")
        path=row["path"];sc=row["source_commit"];sp=row["source_path"]
        require(isinstance(path,str) and CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(path) and path not in listed and isinstance(sc,str) and SHA.fullmatch(sc) and isinstance(sp,str) and re.fullmatch(r"docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md",sp),"Unsafe or duplicate retirement file/source path")
        require(isinstance(row["blob"],str) and SHA.fullmatch(row["blob"]),"Retirement file blob malformed")
        old=read_at(base,path);history=read_at(sc,sp)
        require(blob(old)==row["blob"] and old==history and gt("log","-1","--format=%H",sc,"--",sp)==sc,"Removed path is not exact immutable source history: "+path)
        subprocess.run(["git","-C",str(ROOT),"merge-base","--is-ancestor",sc,base],check=True)
        listed.add(path)
    verify_retirement_inventory(listed,before,after_cleanup,current)
    if current:
        from successor_authority import verify_current_review_draft
        require(verify_current_review_draft(sys.modules[__name__],sha,cleanup,retired_source_path) is not None,
                "Later review draft failed independent non-operative validation")
    require(any(row["source_commit"]==retired_source_commit and row["blob"]==retired_source_blob for row in rows),"Retirement omitted historical approved source")
    # The contract draft is a distinct, explicitly approved additional scope;
    # preserve its exact bytes at the pinned prior tree and change only the
    # obsolete register row to a non-operative historical link.
    contract=record.get("contract_retirement")
    require(isinstance(contract,dict) and contract.get("scope")=="REMOVE_UNEXECUTED_CONTRACT_DRAFT_KEEP_IMMUTABLE_HISTORY" and contract.get("source_commit")==base,"Missing separate unexecuted contract draft retirement scope")
    contract_path=contract.get("path");register_path=contract.get("register_path")
    require(contract_path=="docs/contracts/ADVERTISING_MODERATOR_COMMISSION_AGREEMENT_DRAFT_2026-12-11.md" and register_path=="docs/MAWADDA_CONTRACTS_AND_GOVERNANCE_REGISTER_2026.md","Unexpected contract draft or register scope")
    require(isinstance(contract.get("evidence_description"),str) and "explicitly selected removal" in contract["evidence_description"],"Separate owner contract-removal evidence missing")
    cleanup_time=datetime.fromisoformat(gt("show","-s","--format=%cI",cleanup)).astimezone(timezone.utc)
    require(instant(record["decision_utc"])<=instant(contract["decision_utc"])<=cleanup_time,"Contract retirement decision chronology invalid")
    contract_old=read_at(base,contract_path)
    require(blob(contract_old)==contract["blob"] and b"DRAFT " in contract_old and b"NOT FOR SIGNATURE" in contract_old and b"Not executed" in contract_old and contract_path not in paths,"Contract must be exact unexecuted historical draft and absent from current tree")
    register_old=read_at(base,register_path);register_new=read_at(cleanup,register_path)
    old_row=contract["old_row"].encode();new_row=contract["new_row"].encode()
    require(blob(register_old)==contract["register_before_blob"] and blob(register_new)==contract["register_after_blob"] and register_old.count(old_row)==1 and register_old.replace(old_row,new_row,1)==register_new,"Contract register changed beyond the one authorized historical row")
    require(base.encode() in new_row and contract_path.encode() in new_row and b"HISTORICAL" in new_row and b"NON-OPERATIVE" in new_row and b"NOT FOR SIGNATURE" in new_row,"Register historical reference lacks exact source/non-operative status")
    register_current=read_at(sha,register_path);require(register_current.count(new_row)==1 and old_row not in register_current,"Obsolete active contract draft register reference restored")
    diff=git("diff-tree","--no-commit-id","--name-status","-r",cleanup).decode().splitlines()
    removed={line.split("\t",1)[1] for line in diff if line.startswith("D\t")}
    changed={line.split("\t",1)[1] for line in diff if "\t" in line}
    allowed=listed|{contract_path,register_path,HISTORY_RETIREMENT,"scripts/verify_approved_adoption.py","tool/app_quality_release_contract.test.cjs"}
    require(removed==listed|{contract_path} and changed<=allowed,"Cleanup commit removed or modified files outside exact authorized scope")
    return {**record,"record_path":HISTORY_RETIREMENT,"record_blob":blob(raw),"retirement_commit":cleanup}

def verify_active_draft_after_adoption(sha,historical_source,source_path=SOURCE,source_commit=SOURCE_COMMIT,archive_path=INITIAL_SOURCE_ARCHIVE):
    from refresh_constitutional_version import tracked_draft,validate_header,file_record,previous_version,next_revision,PREFIX
    relative=tracked_draft(sha,allow_absent=True)
    if relative==source_path and read_at(sha,relative)==historical_source:
        return None
    if relative is None and archive_path not in committed_paths(sha) and HISTORY_RETIREMENT in committed_paths(sha):
        require(verify_history_only_retirement(sha,source_commit,source_path,blob(historical_source)) is not None,"History-only retirement not verified")
        return None
    require(read_at(sha,archive_path)==historical_source,"Original approved source draft is not retained in immutable historical archive")
    if relative is None:return None
    raw=read_at(sha,relative)
    identity=validate_header(raw.decode(),relative)
    record=file_record(sha,relative)
    t=identity["modified_at"]
    committed=datetime.fromisoformat(record["commit_time_utc"])
    require(t<=committed and t.date()==committed.astimezone(DAMASCUS).date(),"Active non-operative draft edit/Commit chronology mismatch")
    prior=previous_version(record["document_commit_sha"])
    require(identity["revision"]==next_revision(prior,identity["day"]),"Active non-operative draft revision did not advance exactly")
    require(record["document_commit_sha"]!=source_commit,"Historical approved source cannot be treated as a new active draft")
    subprocess.run(["git","-C",str(ROOT),"merge-base","--is-ancestor",source_commit,record["document_commit_sha"]],check=True)
    h=hierarchy(raw)
    record.update({"status":"draft-not-operative","version":PREFIX+identity["day"]+"-DRAFT-"+format(identity["revision"],"03d"),"chapters":h["chapters"],"articles":h["articles"],"definitions":h["definitions"],"references":h["references"]})
    return record

def resolve(sha):
    if sha=="HEAD":sha=gt("rev-parse","HEAD")
    require(bool(SHA.fullmatch(sha)),"Expected exact SHA")
    require(current_is_new(sha),"This resolver cannot replace old operative gate")
    if approved_pointer(sha)!=(APPROVED_PATH,APPROVED_RELEASE):
        from successor_authority import resolve_successor
        result=resolve_successor(sys.modules[__name__],sha)
        if HISTORY_RETIREMENT in committed_paths(sha):
            result["draft_history_retirement"]=verify_history_only_retirement(sha)
        return result
    m=manifest_at(sha);source=read_at(SOURCE_COMMIT,SOURCE);approved=read_at(sha,APPROVED_PATH)
    active_draft=verify_active_draft_after_adoption(sha,source)
    subprocess.run(["git","-C",str(ROOT),"merge-base","--is-ancestor",SOURCE_COMMIT,sha],check=True)
    h,b=compare_source(source,approved,m)
    for n,v in (("الاسم الرسمي","X-MOOD PLATFORM"),("معرّف الإصدار",APPROVED_RELEASE),("المسار الرسمي لهذا الإصدار",APPROVED_PATH),("الإصدار المصدر","X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-DRAFT-156"),("مسار الإصدار المصدر",SOURCE),("بصمة Commit المصدر",SOURCE_COMMIT),("بصمة Blob المصدر",SOURCE_BLOB),("وقت الاعتماد بتوقيت UTC",APPROVAL)):
        require(field(h,n)==v,"Identity mismatch "+n)
    require("نافذ من لحظة نشر" in field(h,"الحالة") and "النشر الفعلي" in field(h,"شرط بدء النفاذ"),"Missing event-based effect condition")
    decision=pair(field(h,"وقت الاعتماد بتوقيت دمشق"),field(h,"وقت الاعتماد بتوقيت UTC"))
    edit=pair(field(h,"تاريخ آخر تعديل لهذا الإصدار"),field(h,"وقت التحرير المقابل بتوقيت UTC"))
    require(field(h,"تاريخ إنشاء الإصدار الحالي")==field(h,"تاريخ آخر تعديل لهذا الإصدار") and edit>=instant(CONFIRMATION)>=decision,"Bad edition chronology")
    authority_commit=gt("log","-1","--format=%H",sha,"--",APPROVED_PATH)
    require(bool(SHA.fullmatch(authority_commit)) and read_at(authority_commit,APPROVED_PATH)==approved,"Unverifiable approved document-changing Commit")
    commit_dt=datetime.fromisoformat(gt("show","-s","--format=%cI",authority_commit)).astimezone(timezone.utc)
    require(edit<=commit_dt and edit.astimezone(DAMASCUS).date()==commit_dt.astimezone(DAMASCUS).date(),"Editorial stamp not aligned to actual document-changing Commit")
    readme=read_at(sha,"README.md")
    require(readme!=approved and b"X-MOOD PLATFORM" in readme and START.encode() not in readme and "## المادة ".encode() not in readme,"README must be product overview only")
    require(read_at(sha,OLD_PATH) and blob(read_at(sha,OLD_PATH))==OLD_BLOB,"Historical old Constitution not retained")
    structure=hierarchy(approved)
    require(structure["chapters"]>0 and structure["articles"]>0,"Empty hierarchy")
    return {"status":"approved-operative-pointer","version":APPROVED_RELEASE,"path":APPROVED_PATH,"blob_sha":blob(approved),"main_sha":sha,"document_commit":authority_commit,"document_commit_utc":commit_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),"approval_utc":APPROVAL,"approval_damascus":field(h,"وقت الاعتماد بتوقيت دمشق"),"editorial_utc":field(h,"وقت التحرير المقابل بتوقيت UTC"),"editorial_damascus":field(h,"تاريخ آخر تعديل لهذا الإصدار"),"effect_condition":"actual-publication-on-main","source_commit":SOURCE_COMMIT,"source_blob":SOURCE_BLOB,"source_path":SOURCE,"chapters":structure["chapters"],"articles":structure["articles"],"definitions":structure["definitions"],"references":structure["references"],"active_draft":active_draft}

def local_policy_check(f):
    # Current active policy links must align. Preserve historical records, never grep-ban all historical IDs.
    for p in ("AGENTS.md","docs/governance/README.md","docs/governance/SUPER_OWNER_LOCK.md","docs/governance/CURRENT_EXECUTIVE_BASELINE.md","docs/governance/DEPLOYMENT_APPROVAL_POLICY.md","docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md","docs/FIREBASE_PROJECT_CONFIGURATION.md","docs/MAWADDA_PRODUCT_CONSTITUTION.md","docs/governance/IDENTITY_AND_LEGACY_DOCUMENT_RECONCILIATION_REGISTER_2026-12-12.md"):
        t=read_at(f["main_sha"],p).decode()
        require(f["version"] in t,"Stale current policy release: "+p)
        require(f["path"] in t or Path(f["path"]).name in t or p.endswith("FIREBASE_PROJECT_CONFIGURATION.md"),"Stale policy authority link: "+p)
    # Retain old physical asset/config controls from the existing gate.
    import verify_constitution_governance as legacy
    cfg=json.loads(read_at(f["main_sha"],"android/app/google-services.json"))
    options=read_at(f["main_sha"],"lib/firebase_options.dart").decode()
    ios_bytes=read_at(f["main_sha"],"ios/Runner/GoogleService-Info.plist")
    register=read_at(f["main_sha"],"docs/FIREBASE_PROJECT_CONFIGURATION.md").decode()
    legacy.production_metadata_blockers(cfg, ios_bytes, options, register)
    gradle=read_at(f["main_sha"],"android/app/build.gradle.kts").decode()
    require('applicationId = "com.mawdda.platform.app"' in gradle and "minSdk = 23" in gradle,"Android package/SDK mismatch")
    for p,h in legacy.ASSET_HASHES.items():require(blob(read_at(f["main_sha"],p))==h,"Identity asset mismatch: "+p)
    for p in legacy.FORBIDDEN_ACTIVE_ASSETS:
        result=subprocess.run(["git","-C",str(ROOT),"cat-file","-e",f["main_sha"]+":"+p],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        require(result.returncode!=0,"Prohibited former identity asset: "+p)
    require("mawda-app-2026" in read_at(f["main_sha"],f["path"]).decode(),"Constitution production identifier missing")

def publication(f, api, existing_body=None, trigger=None, run_id=None):
    # Authenticated push-triggered Actions evidence proves that the published
    # exact SHA reached refs/heads/main. Run creation is an observed upper
    # bound, NOT the exact publication timestamp. GitHub Events API can lag.
    # Persist the original evidence kind/id/timestamp and never switch it to
    # a newer push time on subsequent synchronization runs.
    def verify_run(rid):
        require(str(rid).isdigit(),"Malformed proof run ID")
        run=api("/actions/runs/"+str(rid))
        require(str(run.get("id"))==str(rid) and run.get("event")=="push" and run.get("head_branch")=="main" and run.get("head_sha")==f["document_commit"],"Incorrect authenticated publication run")
        require(run.get("repository",{}).get("full_name")==REPO and run.get("path","").split("@")[0]==".github/workflows/constitution-governance.yml","Wrong repository/workflow publication evidence")
        created=run.get("created_at")
        require(instant(created)>=instant(f.get("approval_utc",APPROVAL)) and instant(created)>=instant(f["document_commit_utc"]),"Publication observation predates approval/Commit")
        return {"publication_observed_utc":created,"publication_run_id":str(rid)}
    if existing_body and (ARCHIVE in existing_body or TRACE_MARKER in existing_body):
        front=existing_body.split(TRACE_MARKER,1)[0] if TRACE_MARKER in existing_body else existing_body.split(ARCHIVE,1)[0]
        if field(front,"Release")!=f["version"]:
            require("previous_authority" in f and existing_body==successor_issue_payload(f),"Prior Issue body does not match committed successor transition archive")
            existing_body=None
        else:
            require(field(front,"Publication Commit SHA")==f["document_commit"],"Stored publication Commit mismatch")
        if existing_body is not None:
            match=re.fullmatch(r"GitHub push-triggered Constitution Governance Gate run (\d+); exact main publication verified; run creation is an observed upper bound, not the exact publication time\.",field(front,"Actual publication evidence"))
            require(bool(match),"Stored publication evidence malformed")
            proof=verify_run(match.group(1))
            require(field(front,"Publication observed upper-bound timestamp")==stamp(proof["publication_observed_utc"]),"Stored publication observation timestamp changed")
            return proof
    if f["document_commit"]==f["main_sha"]:
        require(isinstance(trigger,dict) and trigger.get("ref")=="refs/heads/main" and trigger.get("after")==f["document_commit"] and trigger.get("repository",{}).get("full_name")==REPO and not trigger.get("deleted"),"Actual triggering push payload does not prove exact main publication")
        if f.get("direct_amendment_transition"):
            require(trigger.get("before")==f["direct_amendment_transition"]["previous_published_main"],"Direct approval requires authenticated atomic C→A push; hidden candidate must never have been main")
        return verify_run(run_id)
    require(not f.get("direct_amendment_transition"),"Initial direct publication requires its original authenticated C→A push event; no late inferred publication")
    # Initial sync may be retried on a later main push. Retrieve the actual
    # original adoption commit's authenticated original push run, never use
    # the subsequent run's time. API results must prove exact SHA and workflow.
    runs=api("/actions/runs?head_sha="+f["document_commit"]+"&event=push&per_page=100").get("workflow_runs",[])
    candidates=[r for r in runs if r.get("event")=="push" and r.get("head_branch")=="main" and r.get("head_sha")==f["document_commit"] and r.get("path","").split("@")[0]==".github/workflows/constitution-governance.yml"]
    require(bool(candidates),"Original publication push evidence unavailable")
    selected=min(candidates,key=lambda x:instant(x["created_at"]))
    return verify_run(selected["id"])
def current_fields(f,pub,arch):
    return dict(zip(FIELDS,(
        f["path"],f["version"],"APPROVED AND OPERATIVE — explicit Super Owner decision, effective upon verified publication on main.",
        "Actual Production environment; verified identifiers/resources only.","Super Owner — sole sovereign authority.","X-MOOD PLATFORM — full name only.",REPO,"main only.",
        stamp(f.get("approval_utc",APPROVAL)),stamp(f.get("confirmation_utc",CONFIRMATION)),stamp(f["editorial_utc"]),stamp(f["document_commit_utc"]),
        "GitHub push-triggered Constitution Governance Gate run "+pub["publication_run_id"]+"; exact main publication verified; run creation is an observed upper bound, not the exact publication time.",stamp(pub["publication_observed_utc"]),
        f["document_commit"],f["main_sha"],f["blob_sha"],f'{f["chapters"]} chapters, {f["articles"]} hierarchically numbered articles;',
        f.get("source_commit",SOURCE_COMMIT),f.get("source_blob",SOURCE_BLOB),"Independent product overview; not a constitutional mirror or a synchronization target.",
        "Firebase mawda-app-2026; number 697303475139; Android 1:697303475139:android:0aad1a52d2276f273ed376; iOS 1:697303475139:ios:7be58cfe1ac9c4c23ed376; Web 1:697303475139:web:8869603bda6f1a3c3ed376; package com.mawdda.platform.app. Unverified Storage Bucket/RTDB/Cloudflare identifiers must not be guessed.",
        "Web/PWA acceptance and separate native-phase approval required; no native build, signing or publication opened by adoption.",
        "Provider conditions govern eligibility; no Billing, paid plan, spending or protected mutation without independent explicit authorization.",
        "Constitution 2.3/5.7: initial audit, build and tests, final governance/verified artifacts/acceptance, separately authorized automatic deployment, live verification. No skipped or stale evidence.",
        "Transition held until exact authority/publication and Issue synchronization verified; thereafter standard constitutional gate and authorized release scope apply. Adoption itself is not product publication.",
        dig(arch.encode())
    )))
def archive_payload(f, fixture=None):
    raw=fixture if fixture is not None else read_at(f["main_sha"],ARCHIVE_FILE)
    require(dig(raw)==ARCHIVE_FILE_SHA,"Immutable quarantined archive file changed")
    require(raw.startswith(b"# HISTORICAL ") and raw.count(ARCHIVE_SEPARATOR)==1,"Historical archive quarantine wrapper malformed")
    payload=raw.split(ARCHIVE_SEPARATOR,1)[1]
    require(dig(payload)==ARCHIVE_PAYLOAD_SHA,"Pre-reconciliation Issue payload integrity mismatch")
    # Check the older embedded original body hash, too; it remains in the
    # quarantined historical file only, not the new active Issue body.
    old_front,old_arc=payload.decode().split(ARCHIVE,1)
    require(field(old_front,"Prior Issue body SHA-256")==dig(old_arc.encode()),"Prior embedded historical body integrity mismatch")
    return payload.decode(),blob(raw)

def exact_clause(text,identifier):
    matches=re.findall(r"(?m)^"+re.escape(identifier)+r"\. [^\n]+$",text)
    require(len(matches)==1,"Missing/ambiguous governing provision "+identifier)
    return matches[0]

def policy_fields(text):
    # Directly extract text from current exact approved authority on every
    # sync. These are subordinate control references, not parallel policy.
    result={}
    for i in range(1,9):
        result["Execution trace provision "+str(i)]=exact_clause(text,"2.3."+str(i))
    result["Execution cycle general rule"]=exact_clause(text,"2.3.9")
    for i in range(1,9):
        result["Execution step "+str(i)]=exact_clause(text,"2.3.9."+str(i))
    for i in range(10,17):
        result["Execution governance provision "+str(i)]=exact_clause(text,"2.3."+str(i))
    for i in range(1,17):
        result["Evidence and trace provision "+str(i)]=exact_clause(text,"2.4."+str(i))
    for i in (1,5,6):
        result["Sole constitutional authority provision "+str(i)]=exact_clause(text,"2.1."+str(i))
    for i in (41,42,43):
        result["Constitutional synchronization provision "+str(i)]=exact_clause(text,"21.1."+str(i))
    result["Nine gate chronology"]=exact_clause(text,"5.7.1")
    for i in range(2,9):
        result["Acceptance provision "+str(i)]=exact_clause(text,"5.7."+str(i))
    result["Production and local isolation"]=exact_clause(text,"1.5.14")
    result["Android Phase 1 freeze"] = exact_clause(text,"16.1.152.185")
    result["Android Phase 2"] = exact_clause(text,"16.1.152.205")
    result["iOS Phase 3"] = exact_clause(text,"16.1.152.208")
    result["Independent iOS workflow gate"] = exact_clause(text,"16.1.152.211")
    result["Official branded Web/PWA target"]=exact_clause(text,"15.6.2")
    result["Branded live verification and transition"]=exact_clause(text,"15.6.9")
    for i in range(1,7):
        result["Provider provision "+str(i)]=exact_clause(text,"5.5."+str(i))
    result["Current policy links"]="AGENTS.md; docs/governance/README.md; docs/governance/SUPER_OWNER_LOCK.md; docs/governance/CURRENT_EXECUTIVE_BASELINE.md; docs/governance/DEPLOYMENT_APPROVAL_POLICY.md; docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md; docs/FIREBASE_PROJECT_CONFIGURATION.md; the exact approved Constitution governs each, not this record."
    result["Executive trace rule"]="Before intake, review open tasks. Record every task/scope, governing provisions, paths/resources, dependencies, risk/rollback, responsibility/authorization, measurable acceptance, stage/status, exact SHA/artifact fingerprints, run/job/step/time evidence and next action. Update each stage; no closure without required evidence, no re-labeling earlier evidence to newer SHA. See 2.3.1–2.3.16, 2.4 and 5.7."
    return result

def initial_trace():
    common={"recorded_utc":"2026-12-29T12:16:59Z","artifact_hashes":[]}
    def task(t,request,scope,refs,paths,resources,deps,risk,rollback,auth,acceptance,stage,status,source,evidence,next_action):
        return dict(common,task_id=t,request=request,scope=scope,constitutional_refs=refs,paths=paths,resources=resources,dependencies=deps,risk=risk,rollback=rollback,responsible="Assigned executor for technical evidence; Super Owner for sovereign decisions",plan=next_action,authorization=auth,acceptance=acceptance,stage=stage,status=status,source_sha=source,evidence=evidence,next_action=next_action)
    sha="bd095213bdfbcce7a64fc4a055b32d6d73f833d2"
    def run(r,state,job=None,step=None,source=sha):
        return {"source_sha":source,"run_id":str(r),"job_id":str(job) if job else None,"step":step,"status":state}
    return [
        task("CONSTITUTION-ADOPTION","Adopt approved Constitution and synchronize operative record","Constitutional authority only",["21.1","21.2"],[APPROVED_PATH,"AGENTS.md","README.md"],["Issue #102"],[],"Do not confuse approval with product release","Preserve historical versions and actual evidence","Explicit sovereign decision/confirmation on record","Exact identity and independent governance/Issue verification", "constitutional authority", "PASS",sha,[run(52518106507,"PASS"),run(52518106502,"PASS")],"Adoption verified; no application publication claimed."),
        task("ISSUE-102-RECONCILIATION","Replace complete operative Issue body","Current authorized Issue body + separately quarantined exact prior body",["2.3","2.4","21.1.41","21.1.42"],[ARCHIVE_FILE,"scripts/verify_approved_adoption.py"],["Issue #102"],["Actual new Commit and exact current body readback"],"No loss or accidental overwrite of historical evidence","Stop if original body/hash or main differs","Owner expressly authorized full body reconciliation; no software publication","New schema, complete current control, exact historical archive and independent final check", "preflight/reconciliation", "IN_PROGRESS",None,[],"Commit exact archive/validator only within scope; update then independently verify same SHA; do not claim PASS yet."),
        task("BRANDED-WEB-PWA","Complete branded Web/PWA migration","Registered USER_SITE x-mood-platform; no claim of live release",["15.2.3","15.6","5.7"],["firebase.json","Web/PWA release workflow"],["https://x-mood-platform.web.app"],["Exact release gates","Actual live user/site verification"],"Old technical origin must not become public substitute; no account/identity duplication","Preserve authorized rollback route","Registered site and authorized Auth domain; no assumption of separate live release","Live branded URL, correct Web App ID, functional services and real acceptance", "release readiness", "BLOCKED","51e2d81264264bd80e6eeeb59987329dbf4055d1",[run(52518531320,"SKIPPED"),run(52518523243,"SKIPPED")],"Resolve safety gates and verify actual branded live release before acceptance."),
        task("EMULATOR-IDENTITY-ISOLATION","Repair production identifier/local emulator isolation","Reports and local safety interlock; no live resource contact",["1.5.14","2.3.9.6","5.7"],["emulator launchers and safety checks"],["Verified production IDs; Storage Bucket ID unverified"],["Same-process isolation proof","Explicit loopback","Actual Storage resource verification"],"34 legacy project-flag occurrences and backup/restore mismatch; explicit loopback proof absent; no same-process isolation launcher; no verified Production Storage ID; exit 78 before emulator launch","Keep failing safety interlock; stop affected actions","Authorized technical repair within Constitution; no resource invention","Actual production IDs only, isolated process, verified resources, exact SHA test evidence", "initial static/security interlock", "BLOCKED",sha,[run(52518304677,"PASS"),run(52518304772,"PASS"),run(52518304773,"PASS"),run(52518304691,"FAIL",162481025151,4),run(52518523050,"SKIPPED"),run(52518531320,"SKIPPED")],"Repair confirmed interlock blockers; rerun exact SHA checks. Static success does not open downstream tests or Hosting; no emulator launch."),
        task("NATIVE-PHASES","Maintain constitutional Native stage freezes","Metadata verification only; no native build/signing/tests or phase opening",["16.1.152.185","16.1.152.205","16.1.152.208","16.1.152.211","15.8"],["Native stage governance and protected settings"],["Android/iOS registered Firebase IDs; iOS official full secret required"],["Actual Web/PWA final acceptance and explicit Phase 2","Actual Android final acceptance, official Apple readiness and explicit Phase 3"],"Shared old acceptance variable alone cannot open either phase","Keep both gates closed; no native workflow execution","No phase opening or native release authorization granted","Exact recorded final acceptance and explicit independent phase approvals", "frozen prerequisites", "BLOCKED",sha,[],"Preserve freeze; prepare read-only specifications only until proper phase."),
        task("CLOUD-PROVIDERS","Resume provider resource reconciliation","No unverified activation or actual charge",["1.5","5.5","5.7","15.2"],["Provider readiness register"],["Storage","Functions","Cloud Run","Cloudflare R2","Realtime Database"],["Provider actual prerequisites","Verified resource identifiers","Applicable explicit financial authorization"],"Payment/service prerequisite blockers and absent identifiers; no invented resource or bypass","Keep affected operations blocked; preserve independent free permitted work","No actual charge or protected activation authorized in this trace","Provider-confirmed readiness, exact identifiers, applicable approved scope and actual live checks", "resource prerequisites", "BLOCKED",None,[],"Verify each provider independently; continue permitted independent work without charge.")
    ]

def validate_trace(raw,constitutional_text=None):
    require(raw.startswith("&#x60;&#x60;&#x60;json\n".replace("&#x60;","`")) and raw.endswith("\n```\n"),"Malformed execution trace envelope")
    rows=json.loads(raw[len("```json\n"):-len("\n```\n")])
    require(isinstance(rows,list) and rows,"Missing current task tracking")
    ids=set()
    valid_refs=set(re.findall(r"(?m)^\s*(?:#{1,6}\s+(?:المادة\s+)?)?(\d+(?:\.\d+)+)(?=[.:\s])",constitutional_text)) if constitutional_text is not None else None
    for row in rows:
        require(isinstance(row,dict) and set(row)==set(TRACE_FIELDS),"Task trace field missing/unexpected")
        require(isinstance(row["task_id"],str) and re.fullmatch(r"[A-Z0-9-]+",row["task_id"]) and row["task_id"] not in ids,"Invalid or duplicate task ID");ids.add(row["task_id"])
        require(row["status"] in TRACE_STATUSES,"Invalid trace status")
        instant(row["recorded_utc"])
        src=row["source_sha"];require(src is None or isinstance(src,str) and SHA.fullmatch(src),"Invalid task SHA")
        for k in ("request","scope","risk","rollback","responsible","plan","authorization","acceptance","stage","next_action"):
            require(isinstance(row[k],str) and row[k].strip(),"Missing trace text: "+k)
        for k in ("constitutional_refs","paths","resources","dependencies","artifact_hashes","evidence"):
            require(isinstance(row[k],list),"Invalid trace list: "+k)
        require(row["constitutional_refs"] and all(isinstance(x,str) and re.fullmatch(r"[1-9]\d*(?:\.\d+)+",x) for x in row["constitutional_refs"]),"Missing/invalid governing refs")
        if valid_refs is not None:require(all(x in valid_refs for x in row["constitutional_refs"]),"Trace governing reference missing from actual Constitution")
        for k in ("paths","resources","dependencies"):require(all(isinstance(x,str) and x.strip() for x in row[k]),"Invalid trace list text: "+k)
        for artifact in row["artifact_hashes"]:require(isinstance(artifact,str) and re.fullmatch(r"[a-f0-9]{64}",artifact),"Artifact fingerprint invalid")
        for ev in row["evidence"]:
            require(isinstance(ev,dict) and set(ev)=={"source_sha","run_id","job_id","step","status"},"Malformed evidence record")
            require(isinstance(ev["source_sha"],str) and SHA.fullmatch(ev["source_sha"]) and isinstance(ev["run_id"],str) and ev["run_id"].isdigit() and ev["status"] in TRACE_STATUSES,"Evidence identity malformed")
            require(ev["job_id"] is None or isinstance(ev["job_id"],str) and ev["job_id"].isdigit(),"Invalid evidence job")
            require(ev["step"] is None or isinstance(ev["step"],int) and ev["step"]>0 and ev["job_id"] is not None,"Invalid evidence step or absent evidence job")
        if row["status"]=="PASS":require(src and any(ev["source_sha"]==src and ev["status"]=="PASS" for ev in row["evidence"]),"PASS lacks exact-source evidence")
    require(OLD_RELEASE not in raw and OLD_PATH not in raw and ARCHIVE not in raw,"Obsolete authority leaked into active trace")
    return rows

def render_trace(rows):
    raw="```json\n"+json.dumps(rows,ensure_ascii=False,indent=2)+"\n```\n"
    validate_trace(raw);return raw

def current_v2(f,pub,payload,archive_blob,text):
    old_front,old_arc=payload.split(ARCHIVE,1)
    base=current_fields(f,pub,old_arc)
    base.pop("Prior Issue body SHA-256")
    base["Native release gates"]="Android Phase 2 requires actual final Web/PWA acceptance and explicit Super Owner Phase 2 approval; iOS Phase 3 requires actual final Android acceptance, verified Apple readiness and separate Super Owner Phase 3 approval. Both frozen unless all applicable conditions are satisfied; adoption does not open them."
    base["Execution governance"]="The exact approved Constitution alone governs the full eight-step cycle and nine ordered gates. Do not use older policies, stale or skipped results, changed artifacts or inferred PASS. See provisions below."
    base["Release hold"]="No extra permanent gate: transition reconciliation and actual applicable constitutional checks must pass; only authorized resources may be automatically published. Issue synchronization, constitutional adoption and successful preflight are not product acceptance or live publication."
    prior={}
    if "previous_authority" in f:
        a=f["previous_issue_archive"]
        prior={"Previous operative control archive":a["path"]+" — HISTORICAL / NON-OPERATIVE; prior Issue control preserved separately.","Previous operative control payload SHA-256":a["payload_sha256"]}
    visual={}
    if f.get("visual_reference_inventories"):
        visual["Approved visual reference inventories"]="; ".join(f'{r["path"]} ({r["count"]} reference PNGs, SHA256 {r["sha256"]}, Git blob {r["git_blob"]})' for r in f["visual_reference_inventories"])+". Reference-only design scope; no production-quality/native-resolution or release acceptance claimed. Original independent wide and portrait Full HD/4K variants and actual verification remain required under the Constitution."
    if any("/approved-mobile-ui-" in r["path"] for r in f.get("visual_reference_inventories",[])):
        visual["Approved mobile UI style scope"]="Only the four day/night landing/home visual references are approved; other mobile screens follow palette, gradients, glow, effects and icon color/style only. Constitution governs layout, content, functionality, access and navigation. These reference images are not production acceptance; independent original Full HD/4K quality requirements apply to cinematic scenes."
    if f.get("visual_reference_retirement"):
        retirement=f["visual_reference_retirement"]
        visual["Retired unapproved visual UI references"]=f'{len(retirement["removed_paths"])} unapproved UI-screen PNGs excluded from active inventory/tree; {len(retirement["retained_paths"])} original approved scene paths/blobs retained unchanged. Entire prior Issue and inventory remain historical evidence; no UI screen design acceptance implied.'
    return {"Control schema":CONTROL_SCHEMA,**base,"Historical record archive":ARCHIVE_FILE+" — HISTORICAL / NON-OPERATIVE; exact prior body outside current Issue only.","Historical record payload SHA-256":dig(payload.encode()),"Historical record file Git Blob SHA":archive_blob,**prior,**visual,**policy_fields(text)}

def successor_issue_payload(f):
    record=f["previous_issue_archive"]
    raw=read_at(f["main_sha"],record["path"])
    separator=b"<!-- BEGIN EXACT PRE-SUCCESSOR ISSUE 102 BODY PAYLOAD -->\n"
    require(dig(raw)==record["file_sha256"] and raw.startswith(b"# HISTORICAL ") and raw.count(separator)==1,"Previous operative Issue archive quarantine/integrity failed")
    payload=raw.split(separator,1)[1]
    require(dig(payload)==record["payload_sha256"],"Previous operative Issue payload SHA mismatch")
    body=payload.decode();require(body.count(TRACE_MARKER)==1 and ARCHIVE not in body,"Prior body is not clean V2 control")
    front,trace=body.split(TRACE_MARKER,1)
    previous=f["previous_authority"]
    require(field(front,"Release")==previous["release"] and field(front,"Supreme Constitution")==previous["path"] and field(front,"Constitution Git Blob SHA")==previous["blob"] and field(front,"Publication Commit SHA")==previous["document_commit"] and field(front,"Current main Commit SHA")==previous["main_commit"],"Previous Issue control disagrees with exact predecessor authority/main")
    validate_trace(trace)
    return body

def append_new_design_trace(f,pub,trace,text):
    # Only add a task when this exact successor actually introduces both design
    # provisions. Preserve all prior row text/values and the separate archive.
    rows=validate_trace(trace,text)
    prior=f["previous_authority"]
    previous_text=read_at(prior["main_commit"],prior["path"]).decode()
    targets=("4.7.12.1","4.9.4")
    def exists(document,ref):
        return bool(re.search(r"(?m)^"+re.escape(ref)+r"\. ",document))
    introduced=[ref for ref in targets if exists(text,ref) and not exists(previous_text,ref)]
    if not introduced:return trace
    require(tuple(introduced)==targets,"Unexpected partial design amendment; review tracking scope")
    task_id="DESIGN-AMENDMENT-"+f["source_commit"][:12].upper()
    if any(row["task_id"]==task_id for row in rows):return trace
    row={"task_id":task_id,"request":"Implement and verify the approved design amendment when the applicable scope and gates permit","scope":"Fixed dark chrome where prescribed in Light/Dark/Auto and responsive wide header/identity/overflow; preserve mobile-specific layout, transparency, roles and functions","constitutional_refs":list(targets),"paths":["Affected responsive UI source paths to be identified by authorized impact review"],"resources":["Web/PWA responsive design; wide desktop/laptop/tablet; mobile-specific UI remains separate"],"dependencies":["Approved operative amendment and exact design scope","Applicable Web/PWA acceptance and freeze gates","Measured readability, accessibility and layout on supported screens/languages/themes"],"risk":"No visibility expansion before authentication, no forced desktop layout on phones, no hidden or removed function, no false design acceptance","rollback":"Preserve prior assets and compatible interaction paths; use authorized safe rollback if acceptance fails","responsible":"Assigned implementation executor; Super Owner for constitutional scope and applicable approvals","plan":"Identify affected design tokens/layouts; implement only authorized changes and verify each required scenario on the exact source/artifact","authorization":"Constitutional amendment expressly approved; implementation and acceptance remain subject to actual applicable scope and gates; no native build or release opened by adoption","acceptance":"Demonstrate correct dark chrome and adaptive contrast in all modes; logo and full X-MOOD PLATFORM remain visually left-to-right on wide layouts, no clipping/overflow/function loss; preserve mobile and auth-specific rules, transparency and accessibility","stage":"Pending implementation and design acceptance","status":"PENDING","source_sha":f["source_commit"],"artifact_hashes":[],"evidence":[],"next_action":"Prepare the scoped impact/acceptance matrix and then execute only authorized work; record actual artifacts/tests and do not claim PASS until evidenced","recorded_utc":pub["publication_observed_utc"]}
    require(trace.endswith("\n]\n```\n"),"Trace formatting unexpectedly changed; refusing to rewrite existing rows")
    # Preserve exact prior row characters: insert only a comma and the new
    # serialized row before the existing closing bracket/fence.
    end="\n]\n```\n"
    new_row="\n".join("  "+line for line in json.dumps(row,ensure_ascii=False,indent=2).splitlines())
    result=trace[:-len(end)]+",\n"+new_row+end
    after=validate_trace(result,text)
    require(after[:-1]==rows and after[-1]==row,"Prior trace rows changed during design task append")
    return result

def append_mobile_style_trace(f,pub,trace,text,introduced):
    # Exact user-approved mobile UI references, separate from cinematic scene
    # references and from the previously retired unapproved UI inventory.
    rows=validate_trace(trace,text)
    require(len(introduced)==1 and introduced[0]["count"]==4,"Mobile style reference scope must be exactly one four-image inventory")
    rec=introduced[0]
    root=rec["path"].rsplit("/",1)[0]
    require(re.fullmatch(r"assets/design_references/approved-mobile-ui-\d{8}",root),"Unexpected mobile style inventory root")
    refs=["4.10.3.1","4.10.3.2"]
    require(all(re.search(r"(?m)^"+re.escape(ref)+r"\. ",text) for ref in refs),"Approved mobile style authority provisions missing")
    task_id="MOBILE-STYLE-"+f["source_commit"][:12].upper()
    if any(row["task_id"]==task_id for row in rows):return trace
    row={"task_id":task_id,"request":"Implement approved mobile visual style on remaining constitution-governed screens, then perform actual visual/functional acceptance","scope":"Only four approved mobile reference images (day/night landing and home); extend their palette, gradients, glow, visual effects and icon color/style to remaining screens. The Constitution governs all layout, content, functions, navigation, access and auth-state visibility; no additional UI image approved.","constitutional_refs":refs,"paths":[rec["path"]],"resources":[f'Exactly four reference-only mobile UI PNGs, inventory SHA256 {rec["sha256"]}; separate from retained four cinematic scene references'],"dependencies":["Actual approved operative source and verified manifest inventory","Responsive UI implementation scope and constitutional screen/role rules","Applicable measurable visual, accessibility and functional acceptance gates"],"risk":"Reference images are not built/accepted screens; no additional UI mockups approved; do not infer content, service availability, role access or layout changes from visual style","rollback":"Keep existing approved cinematic references and previous compatible UI functions; use authorized safe rollback if actual validation fails","responsible":"Assigned implementation executor; Super Owner for required approvals","plan":"Derive reusable palette, gradients, effects and icon styling from only the four reference images. Apply to constitution-compliant layouts/content and validate actual responsive behavior without inventing screens or roles.","authorization":"Super Owner approved only four mobile visual references and their visual-style extension; actual implementation/acceptance remains within applicable constitutional scope and exact gates","acceptance":"Actual implemented screens maintain approved style and constitution-specific layout/content, readable contrast, responsiveness, permitted functions and access. No production acceptance until exact-source tests and applicable live verification.","stage":"Pending style implementation and actual acceptance","status":"PENDING","source_sha":f["source_commit"],"artifact_hashes":[],"evidence":[],"next_action":"Translate approved reference style into authorized design tokens/UI implementation; record exact artifact/tests and actual visual acceptance, no fifth reference or inferred approval.","recorded_utc":pub["publication_observed_utc"]}
    end="\n]\n```\n";require(trace.endswith(end),"Unexpected prior trace formatting; refusing rewrite")
    serialized="\n".join("  "+line for line in json.dumps(row,ensure_ascii=False,indent=2).splitlines())
    result=trace[:-len(end)]+",\n"+serialized+end
    after=validate_trace(result,text);require(after[:-1]==rows and after[-1]==row,"Previous trace rows changed during mobile style task append")
    return result

def append_new_visual_trace(f,pub,trace,text):
    rows=validate_trace(trace,text)
    inventories=f.get("visual_reference_inventories",[])
    if not inventories:return trace
    prior=f["previous_authority"]
    previous_text=read_at(prior["main_commit"],prior["path"]).decode()
    introduced=[r for r in inventories if r["path"].rsplit("/",1)[0]+"/" not in previous_text]
    if not introduced:return trace
    if any(re.fullmatch(r"assets/design_references/approved-mobile-ui-\d{8}/reference-inventory\.json",r["path"]) for r in introduced):
        require(all(re.fullmatch(r"assets/design_references/approved-mobile-ui-\d{8}/reference-inventory\.json",r["path"]) for r in introduced),"Mixed mobile-style and cinematic inventory introductions require separate scope")
        return append_mobile_style_trace(f,pub,trace,text,introduced)
    task_id="VISUAL-REFERENCE-"+f["source_commit"][:12].upper()
    if any(row["task_id"]==task_id for row in rows):return trace
    refs=["4.3.1.1","4.5.3","4.5.3.1","4.5.4","4.5.5","4.6.1.1","4.6.1.2","4.10.3.1","4.10.3.2","4.10.3.3","4.10.3.4","4.10.3.5","4.10.3.6","4.20.7","4.20.7.1"]
    require(all(re.search(r"(?m)^"+re.escape(ref)+r"\. ",text) for ref in refs),"Visual design tracking references missing from actual Constitution")
    row={"task_id":task_id,"request":"Implement and verify original-resolution cinematic assets from the approved design-reference inventory; actual production quality remains pending","scope":"Approved reference-only desktop/mobile screen compositions and natural-sky/laptop scenes, exact original logo; no production runtime asset acceptance or Native phase opening","constitutional_refs":refs,"paths":[r["path"] for r in introduced],"resources":[f'{r["count"]} reference-only PNGs at {r["path"]}; inventory SHA256 {r["sha256"]}' for r in introduced],"dependencies":["Exact approved body and actual manifest-bound visual inventory","Independent original Full HD and 4K day/night variants for wide and portrait mobile","Actual scope, build/test/visual acceptance and applicable release gates"],"risk":"Reference dimensions are not final production Full HD/4K scene assets; no fake upscaling, cartoon/graphic elements, substituted logo, hidden controls, or implied service availability","rollback":"Preserve prior runtime assets and historical references; do not substitute reference-only files for production until approved originals and gates pass","responsible":"Assigned design/implementation executor; Super Owner for required sovereign decisions","plan":"Produce independent original full-resolution wide and portrait day/night assets; validate actual resolution, composition, logo and supported UI design; then run applicable acceptance checks","authorization":"Constitutional design-reference scope and saving references approved; actual production asset creation, use and release remain under applicable authorized scope and gates; no native release opened","acceptance":"Exact real Full HD and 4K wide and portrait scenes, each day/night, no artificial enlargement; natural sky, realistic laptop with exact original logo, no artificial graphic elements; verify functional responsive design and actual live acceptance where required","stage":"Pending original production-quality asset implementation and actual design acceptance","status":"PENDING","source_sha":f["source_commit"],"artifact_hashes":[],"evidence":[],"next_action":"Keep references segregated from runtime; produce and verify actual original Full HD/4K assets and applicable UI evidence before any production claim","recorded_utc":pub["publication_observed_utc"]}
    end="\n]\n```\n";require(trace.endswith(end),"Unexpected prior trace formatting; refusing rewrite")
    new_row="\n".join("  "+line for line in json.dumps(row,ensure_ascii=False,indent=2).splitlines())
    result=trace[:-len(end)]+",\n"+new_row+end
    after=validate_trace(result,text);require(after[:-1]==rows and after[-1]==row,"Previous trace rows changed during visual tracking append")
    return result

def retire_unapproved_visual_trace(f,pub,trace,text):
    retirement=f.get("visual_reference_retirement")
    if not retirement:return trace
    # This is only the manifest-bound, owner-authorized UI screen retirement;
    # its complete prior active Issue body is already committed in the
    # immutable predecessor archive and checked by successor_issue_payload.
    prior=f["previous_authority"]
    previous_text=read_at(prior["main_commit"],prior["path"]).decode()
    previous_header,_=split_header(previous_text)
    previous_source=field(previous_header,"بصمة Commit المصدر")
    rows=validate_trace(trace,previous_text)
    previous_id="VISUAL-REFERENCE-"+previous_source[:12].upper()
    matching=[r for r in rows if r["task_id"]==previous_id]
    task_id="VISUAL-SCENES-"+f["source_commit"][:12].upper()
    require(len(matching)==1 and not any(r["task_id"]==task_id for r in rows),"Expected exact predecessor visual-reference trace missing or duplicate")
    target=matching[0]
    revoked={"4.6.1.1","4.6.1.2",*(f"4.10.3.{i}" for i in range(1,7))}
    require(target["source_sha"]==previous_source and target["status"]=="PENDING" and not target["evidence"] and revoked<=set(target["constitutional_refs"]),"Unexpected predecessor visual task state; preserve evidence and seek review instead of overwriting")
    remaining=[r for r in rows if r["task_id"]!=previous_id]
    require(all(not revoked.intersection(r["constitutional_refs"]) for r in remaining),"Other active tasks reference revoked design clauses; review individually")
    # Remove just the exact serialized prior row from active control; all
    # other rows remain byte-for-byte unchanged, and the original full
    # predecessor body is already archived outside current Issue.
    rendered="\n".join("  "+line for line in json.dumps(target,ensure_ascii=False,indent=2).splitlines())
    require(trace.count(rendered)==1,"Predecessor visual row formatting differs; refuse to rewrite other rows")
    start=trace.index(rendered);end=start+len(rendered)
    if trace[start-2:start]==",\n":trace=trace[:start-2]+trace[end:]
    elif trace[end:end+2]==",\n":trace=trace[:start]+trace[end+2:]
    else:raise ValueError("Cannot safely remove exact retired trace row")
    require(validate_trace(trace,text)==remaining,"Other trace rows changed during exact retirement")
    refs=["4.3.1.1","4.5.3","4.5.3.1","4.5.4","4.5.5","4.20.7","4.20.7.1"]
    inventory=f["visual_reference_inventories"]
    require(len(inventory)==1 and inventory[0]["count"]==len(retirement["retained_paths"]) and len(retirement["retained_paths"])==4,"Expected exact four approved cinematic scene inventory")
    rec=inventory[0]
    row={"task_id":task_id,"request":"Implement and verify original-quality assets from the four approved cinematic scene composition references only","scope":"Retain exact existing four wide desktop/mobile day/night cinematic scene reference paths and original logo; all 37 newly proposed UI designs are unapproved and excluded. No UI acceptance or product release implied.","constitutional_refs":refs,"paths":[rec["path"]]+retirement["retained_paths"],"resources":[f'Four reference-only scene PNGs, same original paths/blobs; inventory SHA256 {rec["sha256"]}'],"dependencies":["Exact approved scene-only constitutional references and manifest inventory","Independent original Full HD and 4K wide/portrait day/night variants","Actual authorized production scope and applicable tests/release gates"],"risk":"No unapproved UI mockup, no artificial upscaling, no cartoon/graphic substitutes or fabricated production readiness","rollback":"Preserve exact approved scene references and prior runtime assets; historical unapproved UI files remain only in immutable prior Git history","responsible":"Assigned design/implementation executor; Super Owner for applicable approvals","plan":"Create original native-resolution wide and portrait scenes using only approved composition and exact logo; validate native dimensions and actual quality/acceptance before runtime use","authorization":"Super Owner approved only four cinematic scene references and original logo, explicitly revoked added UI reference files; no UI design implementation acceptance or native release granted","acceptance":"Actual independent original Full HD and 4K day/night wide/portrait cinematic scenes with natural sky, realistic laptop and exact original logo; no upscaling; verified original quality and applicable production checks","stage":"Pending native-resolution cinematic implementation and actual acceptance","status":"PENDING","source_sha":f["source_commit"],"artifact_hashes":[],"evidence":[],"next_action":"Keep four scenes as references only; await separately authorized UI references; produce and test required original-resolution scene assets before any production claim","recorded_utc":pub["publication_observed_utc"]}
    close="\n]\n```\n";require(trace.endswith(close),"Unexpected trace formatting after exact retirement")
    serialized="\n".join("  "+line for line in json.dumps(row,ensure_ascii=False,indent=2).splitlines())
    result=trace[:-len(close)]+",\n"+serialized+close
    after=validate_trace(result,text)
    require(after[:-1]==remaining and after[-1]==row,"Retained prior trace rows changed or new scene task invalid")
    return result

def new_body(f,pub,original,archive_fixture=None,policy_fixture=None):
    require(isinstance(original,str) and original.startswith(CONTROL),"Malformed current Issue control")
    payload,archive_blob=archive_payload(f,archive_fixture)
    text=policy_fixture if policy_fixture is not None else read_at(f["main_sha"],f["path"]).decode()
    expected=current_v2(f,pub,payload,archive_blob,text)
    if TRACE_MARKER in original:
        require(original.count(TRACE_MARKER)==1 and ARCHIVE not in original,"Legacy archive visible or duplicate trace marker in current Issue")
        front,trace=original.split(TRACE_MARKER,1)
        if field(front,"Release")!=f["version"]:
            require("previous_authority" in f and original==successor_issue_payload(f),"Previous operative Issue differs from exact archived predecessor")
            trace=retire_unapproved_visual_trace(f,pub,trace,text)
            trace=append_new_design_trace(f,pub,trace,text)
            trace=append_new_visual_trace(f,pub,trace,text)
            result=CONTROL+" — "+f["editorial_damascus"][:10]+"\n\n"+"".join(f"**{k}:** {val}\n" for k,val in expected.items())+TRACE_MARKER+trace
            require(len(result)<=65536,"Issue body exceeds GitHub character limit")
            return result
        require(tuple(re.findall(r"(?m)^\*\*([^\n]+?):\*\*",front))==tuple(expected),"Unexpected current-control schema; refusing overwrite")
        for k,v in expected.items():
            if k!="Current main Commit SHA":require(field(front,k)==v,"Unexpected active-control drift: "+k)
        require(bool(SHA.fullmatch(field(front,"Current main Commit SHA"))),"Malformed current SHA")
        validate_trace(trace,text)
    else:
        # One-time V1 -> V2 migration only after exact prior live body has
        # been preserved in the committed quarantined archive.
        require(original==payload,"Live previous Issue differs from exact committed historical archive; refuse overwrite")
        old_front,old_arc=payload.split(ARCHIVE,1)
        v1=current_fields(f,pub,old_arc)
        require(tuple(re.findall(r"(?m)^\*\*([^\n]+?):\*\*",old_front))==FIELDS,"Prior current control schema mismatch")
        for k,v in v1.items():
            if k!="Current main Commit SHA":require(field(old_front,k)==v,"Prior control drift: "+k)
        require(bool(SHA.fullmatch(field(old_front,"Current main Commit SHA"))),"Prior current SHA malformed")
        trace=render_trace(initial_trace())
        validate_trace(trace,text)
    result=CONTROL+(" — "+f["editorial_damascus"][:10] if "previous_authority" in f else " — 29 DECEMBER 2026")+"\n\n"+"".join(f"**{k}:** {v}\n" for k,v in expected.items())+TRACE_MARKER+trace
    require(len(result)<=65536,"Issue body exceeds GitHub 65,536 character limit")
    return result
def sync(f,pub,get_main,get_body,patch):
    sha=f["main_sha"];require(get_main()==sha,"Stale main before synchronization")
    original=get_body();desired=new_body(f,pub,original)
    require(get_main()==sha and get_body()==original and get_main()==sha,"Main or issue changed; refusing overwrite")
    if desired!=original:patch(desired)
    require(get_body()==desired and get_main()==sha,"Issue readback or main drift")
def verify_trace_evidence(rows,api):
    # Authenticate actual terminal evidence via GitHub REST. No inference from
    # a run ID string, green summary on another SHA, or editable Issue body.
    states={"PASS":"success","FAIL":"failure","SKIPPED":"skipped","CANCELLED":"cancelled"}
    runs={};jobs={}
    for row in rows:
        for ev in row["evidence"]:
            if ev["status"] not in states:continue
            rid=ev["run_id"]; expected=states[ev["status"]]
            if rid not in runs:runs[rid]=api("/actions/runs/"+rid)
            run=runs[rid]
            require(str(run.get("id"))==rid and run.get("head_sha")==ev["source_sha"] and run.get("repository",{}).get("full_name")==REPO and run.get("head_branch")=="main","Trace run is missing, unrelated repository/branch, or wrong SHA: "+rid)
            jid=ev["job_id"]
            # A completed failed workflow can contain independently successful jobs.
            # Accept that narrow evidence only for a non-PASS task row; it does not
            # establish a successful workflow, gate, publication or task.
            partial_job_pass=(jid is not None and ev["status"]=="PASS" and
                              row["status"]!="PASS" and run.get("conclusion")=="failure")
            require(run.get("event") in ("push","workflow_run") and run.get("status")=="completed" and
                    (run.get("conclusion")==expected or partial_job_pass),
                    "Trace terminal run status/event does not match actual evidence: "+rid)
            if jid is not None:
                if jid not in jobs:jobs[jid]=api("/actions/jobs/"+jid)
                job=jobs[jid]
                require(str(job.get("id"))==jid and str(job.get("run_id"))==rid and job.get("head_sha",ev["source_sha"])==ev["source_sha"],"Trace job does not belong to evidence run/SHA: "+jid)
                require(job.get("status")=="completed" and job.get("conclusion")==expected,"Trace job conclusion does not match: "+jid)
                if ev["step"] is not None:
                    steps=[x for x in job.get("steps",[]) if x.get("number")==ev["step"]]
                    require(len(steps)==1 and steps[0].get("status")=="completed" and steps[0].get("conclusion")==expected,"Trace step conclusion does not match: "+jid+"/"+str(ev["step"]))
    return len(runs),len(jobs)

def verify(f,pub,get_main,get_body,api):
    require(get_main()==f["main_sha"],"Stale main before final check")
    actual=get_body()
    require(TRACE_MARKER in actual and new_body(f,pub,actual)==actual,"Issue not synchronized to current approved authority")
    rows=validate_trace(actual.split(TRACE_MARKER,1)[1],read_at(f["main_sha"],f["path"]).decode())
    verified_runs,verified_jobs=verify_trace_evidence(rows,api)
    require(get_main()==f["main_sha"] and get_body()==actual and get_main()==f["main_sha"],"Issue/main drift during independent verification")
    print(f"Independent trace evidence verified: {verified_runs} exact-source terminal runs, {verified_jobs} named jobs; structural tracking is not proof of untested work.")
def remote_facts():
    import verify_constitution_governance as legacy
    sha=legacy.require_exact_checkout()
    require(legacy.get_main_sha()==sha,"Stale triggering SHA")
    f=resolve(sha);local_policy_check(f)
    event_path=os.environ.get("GITHUB_EVENT_PATH")
    trigger=json.loads(Path(event_path).read_text()) if event_path else None
    issue=legacy.get_issue_body()
    pub=publication(f,lambda endpoint:legacy.github_json(legacy.API_BASE+endpoint),issue,trigger,os.environ.get("GITHUB_RUN_ID"))
    require(legacy.get_main_sha()==sha,"Main changed during approval/publication preflight")
    return legacy,f,pub
def remote_mode(mode):
    legacy,f,pub=remote_facts()
    if mode=="preflight":
        # Existing workflow uses job-scoped token; exact approved blob scope.
        out=os.environ.get("GITHUB_OUTPUT")
        if out:
            with open(out,"a",encoding="utf8") as file:file.write("issue_sync_authorized=true\n")
        print("Approved adoption local/publication preflight; independent remote final required.")
    elif mode=="sync":
        require(os.environ.get("GITHUB_REPOSITORY")==REPO and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_REF_NAME")=="main","Writer allowed only main push")
        sync(f,pub,legacy.get_main_sha,legacy.get_issue_body,legacy.patch_issue_body)
        print("Issue #102 scoped sync readback; independent verify still mandatory")
    else:
        verify(f,pub,legacy.get_main_sha,legacy.get_issue_body,lambda endpoint:legacy.github_json(legacy.API_BASE+endpoint))
        print("CONSTITUTION GOVERNANCE PASS — adoption and Issue synchronization independently verified; standard constitutional release gates remain required")

def self_test():
    from verify_constitution_governance import production_metadata_self_test
    production_metadata_self_test()
    # At committed CI checkout these are actual immutable inputs. Local
    # dry-run passes fixture paths via environment, never requests GitHub write.
    ap=Path(os.environ.get("XMOOD_TEST_ARCHIVE",str(ROOT/ARCHIVE_FILE)))
    cp=Path(os.environ.get("XMOOD_TEST_CONSTITUTION",str(ROOT/APPROVED_PATH)))
    raw=ap.read_bytes(); text=cp.read_text()
    old=raw.split(ARCHIVE_SEPARATOR,1)[1].decode();front=old.split(ARCHIVE,1)[0]
    f={"path":APPROVED_PATH,"version":APPROVED_RELEASE,"blob_sha":field(front,"Constitution Git Blob SHA"),"main_sha":"b"*40,"document_commit":field(front,"Publication Commit SHA"),"document_commit_utc":field(front,"Document Commit timestamp").split(" ")[0],"editorial_utc":field(front,"Editorial seal timestamp").split(" ")[0],"chapters":21,"articles":279}
    pub={"publication_observed_utc":field(front,"Publication observed upper-bound timestamp").split(" ")[0],"publication_run_id":re.search(r"run (\d+);",field(front,"Actual publication evidence")).group(1)}
    def convert(fact,body,arc=raw):return new_body(fact,pub,body,arc,text)
    new=convert(f,old);assert ARCHIVE not in new and old not in new and TRACE_MARKER in new
    assert convert(f,new)==new
    changed={**f,"main_sha":"d"*40}; updated=convert(changed,new)
    assert updated.split(TRACE_MARKER,1)[1]==new.split(TRACE_MARKER,1)[1]
    assert field(updated.split(TRACE_MARKER,1)[0],"Current main Commit SHA")==changed["main_sha"]
    def rejects(call):
        try:call()
        except (ValueError,KeyError,json.JSONDecodeError):return
        raise AssertionError("Negative test unexpectedly passed")
    rejects(lambda:convert(f,old+"changed"))
    rejects(lambda:convert(f,new,raw+b"changed"))
    rejects(lambda:convert(f,new.replace("**Release:**","**Unexpected:**",1)))
    rejects(lambda:convert(f,new.replace("**Current main Commit SHA:** "+f["main_sha"],"**Current main Commit SHA:** invalid")))
    rejects(lambda:convert(f,new.replace("**Historical record payload SHA-256:** "+ARCHIVE_PAYLOAD_SHA,"**Historical record payload SHA-256:** "+"0"*64)))
    rejects(lambda:convert(f,new.replace('"task_id": "NATIVE-PHASES"','"task_id": "ISSUE-102-RECONCILIATION"')))
    rejects(lambda:convert(f,new.replace('"status": "IN_PROGRESS"','"status": "PASS"',1)))
    rejects(lambda:convert(f,new+"\n"+ARCHIVE))
    # Same exact publish proof persisted after schema change; metadata read only.
    run={"id":int(pub["publication_run_id"]),"event":"push","head_branch":"main","head_sha":f["document_commit"],"created_at":pub["publication_observed_utc"],"path":".github/workflows/constitution-governance.yml","repository":{"full_name":REPO}}
    assert publication(f,lambda _:run,existing_body=new)==pub
    rejects(lambda:publication(f,lambda _:{**run,"head_sha":"0"*40},existing_body=new))
    trace=new.split(TRACE_MARKER,1)[1]; rows=validate_trace(trace);rows[1]["next_action"]="Independent evidence review pending"
    edited=new.split(TRACE_MARKER,1)[0]+TRACE_MARKER+render_trace(rows)
    assert convert(f,edited)==edited
    # Test independent evidence checks using explicit synthetic API responses;
    # actual remote run proof is fetched only by the read-only final gate.
    mock_runs={};mock_jobs={};states={"PASS":"success","FAIL":"failure","SKIPPED":"skipped","CANCELLED":"cancelled"}
    rows=validate_trace(trace,text)
    for row in rows:
        for ev in row["evidence"]:
            if ev["status"] not in states:continue
            expected=states[ev["status"]];rid=ev["run_id"]
            mock_runs["/actions/runs/"+rid]={"id":int(rid),"head_sha":ev["source_sha"],"repository":{"full_name":REPO},"head_branch":"main","event":"push","status":"completed","conclusion":expected}
            if ev["job_id"]:
                jid=ev["job_id"];mock_jobs["/actions/jobs/"+jid]={"id":int(jid),"run_id":int(rid),"head_sha":ev["source_sha"],"status":"completed","conclusion":expected,"steps":[{"number":ev["step"],"status":"completed","conclusion":expected}]}
    mock={**mock_runs,**mock_jobs}; assert verify_trace_evidence(rows,lambda endpoint:mock[endpoint])==(9,1)
    first=next(iter(mock_runs)); job=next(iter(mock_jobs))
    rejects(lambda:verify_trace_evidence(rows,lambda endpoint:{**mock[endpoint],"head_sha":"0"*40} if endpoint==first else mock[endpoint]))
    rejects(lambda:verify_trace_evidence(rows,lambda endpoint:{**mock[endpoint],"conclusion":"failure"} if endpoint==first else mock[endpoint]))
    rejects(lambda:verify_trace_evidence(rows,lambda endpoint:{**mock[endpoint],"event":"workflow_dispatch"} if endpoint==first else mock[endpoint]))
    rejects(lambda:verify_trace_evidence(rows,lambda endpoint:{**mock[endpoint],"run_id":0} if endpoint==job else mock[endpoint]))
    rejects(lambda:verify_trace_evidence(rows,lambda endpoint:{**mock[endpoint],"steps":[]} if endpoint==job else mock[endpoint]))
    # A blocked task can record PASS for a completed job in a failed parent,
    # but must never promote the partial result to a successful task or run.
    source="a"*40; rid="12345"; jid="12346"
    ev={"source_sha":source,"run_id":rid,"job_id":jid,"step":7,"status":"PASS"}
    partial=[{"status":"BLOCKED","evidence":[ev]}]
    run_key="/actions/runs/"+rid; job_key="/actions/jobs/"+jid
    partial_mock={
        run_key:{"id":int(rid),"head_sha":source,"repository":{"full_name":REPO},
                 "head_branch":"main","event":"workflow_run","status":"completed","conclusion":"failure"},
        job_key:{"id":int(jid),"run_id":int(rid),"head_sha":source,"status":"completed",
                 "conclusion":"success","steps":[{"number":7,"status":"completed","conclusion":"success"}]}}
    assert verify_trace_evidence(partial,lambda endpoint:partial_mock[endpoint])==(1,1)
    rejects(lambda:verify_trace_evidence([{"status":"PASS","evidence":[ev]}],lambda endpoint:partial_mock[endpoint]))
    rejects(lambda:verify_trace_evidence([{"status":"BLOCKED","evidence":[{**ev,"job_id":None,"step":None}]}],lambda endpoint:partial_mock[endpoint]))
    for endpoint,changes in ((run_key,{"status":"in_progress"}),(run_key,{"conclusion":"cancelled"}),
                             (job_key,{"conclusion":"failure"}),(job_key,{"head_sha":"0"*40}),
                             (job_key,{"steps":[{"number":7,"status":"completed","conclusion":"failure"}]})):
        rejects(lambda:verify_trace_evidence(partial,lambda key:{**partial_mock[key],**changes} if key==endpoint else partial_mock[key]))
    invalid=validate_trace(trace);invalid[0]["constitutional_refs"]=["99.999"]
    rejects(lambda:validate_trace(render_trace(invalid),text))
    print(f"Issue #102 V2 exact actual archive and generated body size {len(new)} characters / {len(new.encode())} UTF-8 bytes; trace, publication, structural and mocked remote evidence negatives: PASS (no remote write)")

if __name__=="__main__":
    parser=argparse.ArgumentParser();g=parser.add_mutually_exclusive_group(required=True)
    g.add_argument("--resolve");g.add_argument("--self-test",action="store_true");g.add_argument("--remote-mode",choices=("preflight","sync","verify"))
    a=parser.parse_args()
    try:
        if a.self_test:self_test()
        elif a.resolve:print(json.dumps(resolve(a.resolve),ensure_ascii=False))
        else:remote_mode(a.remote_mode)
    except (ValueError,OSError,subprocess.SubprocessError) as e:
        print("APPROVED ADOPTION BLOCKED: "+str(e),file=sys.stderr);sys.exit(1)
