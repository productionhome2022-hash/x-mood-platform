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
    require(p==APPROVED_PATH and r==APPROVED_RELEASE,"New or otherwise unauthorized authority requires a new explicit lifecycle decision")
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
def resolve(sha):
    if sha=="HEAD":sha=gt("rev-parse","HEAD")
    require(bool(SHA.fullmatch(sha)),"Expected exact SHA")
    require(current_is_new(sha),"This resolver cannot replace old operative gate")
    m=manifest_at(sha);source=read_at(SOURCE_COMMIT,SOURCE);approved=read_at(sha,APPROVED_PATH)
    require(read_at(sha,SOURCE)==source,"Source draft no longer retained byte-for-byte")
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
    return {"status":"approved-operative-pointer","version":APPROVED_RELEASE,"path":APPROVED_PATH,"blob_sha":blob(approved),"main_sha":sha,"document_commit":authority_commit,"document_commit_utc":commit_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),"approval_utc":APPROVAL,"approval_damascus":field(h,"وقت الاعتماد بتوقيت دمشق"),"editorial_utc":field(h,"وقت التحرير المقابل بتوقيت UTC"),"editorial_damascus":field(h,"تاريخ آخر تعديل لهذا الإصدار"),"effect_condition":"actual-publication-on-main","source_commit":SOURCE_COMMIT,"source_blob":SOURCE_BLOB,"chapters":structure["chapters"],"articles":structure["articles"],"definitions":structure["definitions"],"references":structure["references"]}

def local_policy_check(f):
    # Current active policy links must align. Preserve historical records, never grep-ban all historical IDs.
    for p in ("AGENTS.md","docs/governance/README.md","docs/governance/SUPER_OWNER_LOCK.md","docs/governance/CURRENT_EXECUTIVE_BASELINE.md","docs/governance/DEPLOYMENT_APPROVAL_POLICY.md","docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md","docs/FIREBASE_PROJECT_CONFIGURATION.md","docs/MAWADDA_PRODUCT_CONSTITUTION.md","docs/governance/IDENTITY_AND_LEGACY_DOCUMENT_RECONCILIATION_REGISTER_2026-12-12.md"):
        t=read_at(f["main_sha"],p).decode()
        require(f["version"] in t,"Stale current policy release: "+p)
        require(f["path"] in t or Path(f["path"]).name in t or p.endswith("FIREBASE_PROJECT_CONFIGURATION.md"),"Stale policy authority link: "+p)
    # Retain old physical asset/config controls from the existing gate.
    import verify_constitution_governance as legacy
    cfg=json.loads(read_at(f["main_sha"],"android/app/google-services.json"))
    project=cfg.get("project_info",{})
    require(project.get("project_id")==legacy.PRODUCTION_IDS[0] and project.get("project_number")==legacy.PRODUCTION_IDS[1],"Android production identity mismatch")
    clients=[c for c in cfg.get("client",[]) if c.get("client_info",{}).get("android_client_info",{}).get("package_name")==legacy.PRODUCTION_IDS[5]]
    require(len(clients)==1 and clients[0]["client_info"]["mobilesdk_app_id"]==legacy.PRODUCTION_IDS[2],"Android production app mismatch")
    options=read_at(f["main_sha"],"lib/firebase_options.dart").decode()
    require(all(x in options for x in (legacy.PRODUCTION_IDS[0],legacy.PRODUCTION_IDS[1],legacy.PRODUCTION_IDS[3],legacy.PRODUCTION_IDS[4])),"Flutter production identifier mismatch")
    ios_bytes=read_at(f["main_sha"],"ios/Runner/GoogleService-Info.plist")
    ios_cfg=plistlib.loads(ios_bytes)
    require(ios_cfg.get("PROJECT_ID")==legacy.PRODUCTION_IDS[0] and str(ios_cfg.get("GCM_SENDER_ID"))==legacy.PRODUCTION_IDS[1] and ios_cfg.get("GOOGLE_APP_ID")==legacy.PRODUCTION_IDS[3] and ios_cfg.get("BUNDLE_ID")==legacy.PRODUCTION_IDS[5],"iOS production metadata mismatch")
    register=read_at(f["main_sha"],"docs/FIREBASE_PROJECT_CONFIGURATION.md").decode()
    require(all(v in register for v in legacy.PRODUCTION_IDS),"Production identifier register differs from verified IDs")
    blockers=(not project.get("storage_bucket") or bool(re.search(r"PRODUCTION_.*API_KEY.*INJECTED|YOUR_API_KEY|REPLACE_ME|INJECTED_FROM_SECRET_STORE",options+json.dumps(cfg)+ios_bytes.decode())))
    if blockers:require("BLOCKED" in register and "Storage" in register,"Actual production configuration blockers not disclosed")
    gradle=read_at(f["main_sha"],"android/app/build.gradle.kts").decode()
    require('applicationId = "com.mawdda.platform.app"' in gradle and "minSdk = 23" in gradle,"Android package/SDK mismatch")
    for p,h in legacy.ASSET_HASHES.items():require(blob(read_at(f["main_sha"],p))==h,"Identity asset mismatch: "+p)
    for p in legacy.FORBIDDEN_ACTIVE_ASSETS:
        result=subprocess.run(["git","-C",str(ROOT),"cat-file","-e",f["main_sha"]+":"+p],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        require(result.returncode!=0,"Prohibited former identity asset: "+p)
    require("mawda-app-2026" in read_at(f["main_sha"],APPROVED_PATH).decode(),"Constitution production identifier missing")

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
        require(instant(created)>=instant(APPROVAL) and instant(created)>=instant(f["document_commit_utc"]),"Publication observation predates approval/Commit")
        return {"publication_observed_utc":created,"publication_run_id":str(rid)}
    if existing_body and ARCHIVE in existing_body:
        front,_=existing_body.split(ARCHIVE,1)
        require(field(front,"Publication Commit SHA")==f["document_commit"],"Stored publication Commit mismatch")
        match=re.fullmatch(r"GitHub push-triggered Constitution Governance Gate run (\d+); exact main publication verified; run creation is an observed upper bound, not the exact publication time\.",field(front,"Actual publication evidence"))
        require(bool(match),"Stored publication evidence malformed")
        proof=verify_run(match.group(1))
        require(field(front,"Publication observed upper-bound timestamp")==stamp(proof["publication_observed_utc"]),"Stored publication observation timestamp changed")
        return proof
    if f["document_commit"]==f["main_sha"]:
        require(isinstance(trigger,dict) and trigger.get("ref")=="refs/heads/main" and trigger.get("after")==f["document_commit"] and trigger.get("repository",{}).get("full_name")==REPO and not trigger.get("deleted"),"Actual triggering push payload does not prove exact main publication")
        return verify_run(run_id)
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
        stamp(APPROVAL),stamp(CONFIRMATION),stamp(f["editorial_utc"]),stamp(f["document_commit_utc"]),
        "GitHub push-triggered Constitution Governance Gate run "+pub["publication_run_id"]+"; exact main publication verified; run creation is an observed upper bound, not the exact publication time.",stamp(pub["publication_observed_utc"]),
        f["document_commit"],f["main_sha"],f["blob_sha"],f'{f["chapters"]} chapters, {f["articles"]} hierarchically numbered articles;',
        SOURCE_COMMIT,SOURCE_BLOB,"Independent product overview; not a constitutional mirror or a synchronization target.",
        "Firebase mawda-app-2026; number 697303475139; Android 1:697303475139:android:0aad1a52d2276f273ed376; iOS 1:697303475139:ios:7be58cfe1ac9c4c23ed376; Web 1:697303475139:web:8869603bda6f1a3c3ed376; package com.mawdda.platform.app. Unverified Storage Bucket/RTDB/Cloudflare identifiers must not be guessed.",
        "Web/PWA acceptance and separate native-phase approval required; no native build, signing or publication opened by adoption.",
        "Provider conditions govern eligibility; no Billing, paid plan, spending or protected mutation without independent explicit authorization.",
        "Constitution 2.3/5.7: initial audit, build and tests, final governance/verified artifacts/acceptance, separately authorized automatic deployment, live verification. No skipped or stale evidence.",
        "Transition held until exact authority/publication and Issue synchronization verified; thereafter standard constitutional gate and authorized release scope apply. Adoption itself is not product publication.",
        dig(arch.encode())
    )))
def new_body(f,pub,original):
    require(isinstance(original,str) and original.startswith(CONTROL),"Malformed current Issue control")
    if ARCHIVE in original:
        front,arch=original.split(ARCHIVE,1)
        require(front.count(ARCHIVE)==0 and field(front,"Release")==f["version"] and field(front,"Supreme Constitution")==f["path"] and field(front,"Constitution Git Blob SHA")==f["blob_sha"],"New writer scope does not match approved authority")
        require(field(front,"Prior Issue body SHA-256")==dig(arch.encode()),"Historical archive integrity mismatch")
        require(tuple(re.findall(r"(?m)^\*\*([^\n]+?):\*\*",front))==FIELDS,"Unexpected current-control schema; refusing overwrite")
        expected_previous=current_fields(f,pub,arch)
        # Only current main SHA may change in steady state. All other fields must already match.
        for k,v in expected_previous.items():
            if k!="Current main Commit SHA":require(field(front,k)==v,"Unexpected live field drift: "+k)
        require(SHA.fullmatch(field(front,"Current main Commit SHA")),"Malformed previous current SHA")
    else:
        old,sep,_=original.partition("## HISTORICAL EXECUTION RECORD — NON-OPERATIVE")
        require(sep and field(old,"Release")==OLD_RELEASE and field(old,"Supreme Constitution")==OLD_PATH and field(old,"Constitution/README Git Blob SHA")==OLD_BLOB+" (identical).","Old current-control not exact authorized migration baseline")
        arch=original
    fields=current_fields(f,pub,arch)
    return CONTROL+" — 29 DECEMBER 2026\n\n"+"".join(f"**{k}:** {v}\n" for k,v in fields.items())+ARCHIVE+arch
def sync(f,pub,get_main,get_body,patch):
    sha=f["main_sha"];require(get_main()==sha,"Stale main before synchronization")
    original=get_body();desired=new_body(f,pub,original)
    require(get_main()==sha and get_body()==original and get_main()==sha,"Main or issue changed; refusing overwrite")
    if desired!=original:patch(desired)
    require(get_body()==desired and get_main()==sha,"Issue readback or main drift")
def verify(f,pub,get_main,get_body):
    require(get_main()==f["main_sha"],"Stale main before final check")
    actual=get_body()
    require(ARCHIVE in actual and new_body(f,pub,actual)==actual,"Issue not synchronized to current approved authority")
    require(get_main()==f["main_sha"] and get_body()==actual and get_main()==f["main_sha"],"Issue/main drift during independent verification")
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
        verify(f,pub,legacy.get_main_sha,legacy.get_issue_body)
        print("CONSTITUTION GOVERNANCE PASS — adoption and Issue synchronization independently verified; standard constitutional release gates remain required")

def self_test():
    f={"path":APPROVED_PATH,"version":APPROVED_RELEASE,"blob_sha":"a"*40,"main_sha":"b"*40,"document_commit":"c"*40,"document_commit_utc":"2099-01-01T12:00:00Z","editorial_utc":"2099-01-01T11:59:00Z","chapters":21,"articles":279}
    pub={"publication_observed_utc":"2099-01-01T12:01:00Z","publication_run_id":"123"}
    old=CONTROL+"\n**Release:** "+OLD_RELEASE+"\n**Supreme Constitution:** "+OLD_PATH+"\n**Constitution/README Git Blob SHA:** "+OLD_BLOB+" (identical).\n## HISTORICAL EXECUTION RECORD — NON-OPERATIVE\nprior history\n"
    new=new_body(f,pub,old);assert new.split(ARCHIVE,1)[1]==old
    assert new_body(f,pub,new)==new
    g={**f,"main_sha":"d"*40};updated=new_body(g,pub,new);assert updated.split(ARCHIVE,1)[1]==old
    assert updated.replace(g["main_sha"],f["main_sha"],1)==new
    def rejects(call):
        try:call()
        except ValueError:return
        raise AssertionError("Negative test unexpectedly passed")
    rejects(lambda:new_body(f,pub,new+"tampered"))
    rejects(lambda:new_body({**f,"blob_sha":"e"*40},pub,new))
    rejects(lambda:new_body(f,pub,new.replace("**Root README:**","**Unexpected:**",1)))
    rejects(lambda:new_body(f,pub,old.replace(OLD_RELEASE,"INVALID")))
    run={"id":123,"event":"push","head_branch":"main","head_sha":f["document_commit"],"created_at":pub["publication_observed_utc"],"path":".github/workflows/constitution-governance.yml","repository":{"full_name":REPO}}
    trigger={"ref":"refs/heads/main","after":f["document_commit"],"repository":{"full_name":REPO},"deleted":False}
    original_f={**f,"main_sha":f["document_commit"]}
    assert publication(original_f,lambda _:run,trigger=trigger,run_id="123")==pub
    assert publication(f,lambda endpoint: {"workflow_runs":[run]} if "?" in endpoint else run)==pub
    assert publication(f,lambda _:run,existing_body=new)==pub
    rejects(lambda:publication(original_f,lambda _:run,trigger={**trigger,"after":"0"*40},run_id="123"))
    rejects(lambda:publication(original_f,lambda _:{**run,"created_at":"2098-01-01T12:01:00Z"},trigger=trigger,run_id="123"))
    rejects(lambda:publication(f,lambda _:{**run,"head_sha":"0"*40},existing_body=new))
    rejects(lambda:publication(f,lambda _:run,existing_body=new.replace(pub["publication_observed_utc"],"2099-01-01T12:05:00Z",1)))
    memory=[old];sync(f,pub,lambda:f["main_sha"],lambda:memory[0],lambda b:memory.__setitem__(0,b));verify(f,pub,lambda:f["main_sha"],lambda:memory[0])
    rejects(lambda:sync(f,pub,lambda:"0"*40,lambda:old,lambda _:None))
    rejects(lambda:verify(f,pub,lambda:f["main_sha"],lambda:old))
    print("Approved adoption Issue-archive, exact field scope, publication and race tests: PASS (synthetic only)")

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
