#!/usr/bin/env python3
"""Generic, fail-closed successor resolver. No revision or authority is inferred.
A trusted owner-confirmed manifest and an exact current scope record are required.
This verifies recorded evidence, not the authenticity of a human conversation.
"""
from __future__ import annotations
import json,re,struct,subprocess
from datetime import datetime,timezone
from pathlib import Path
from typing import Callable

PREFIX="X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-"
RELEASE_RE=re.compile(re.escape(PREFIX)+r"(\d{8})-APPROVED-(\d{3,})\Z")
REPO="productionhome2022-hash/x-mood-platform"
SCOPE_PATH="scripts/approved_authority_scope.json"
DIRECT_TRANSITION="atomic-hidden-candidate-fast-forward-v1"
DIRECT_RETENTION="immutable-source-commit-only"
DIRECT_POLICY_PATHS={
    "AGENTS.md","docs/governance/README.md","docs/governance/SUPER_OWNER_LOCK.md",
    "docs/governance/CURRENT_EXECUTIVE_BASELINE.md","docs/governance/DEPLOYMENT_APPROVAL_POLICY.md",
    "docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md",
    "docs/FIREBASE_PROJECT_CONFIGURATION.md","docs/MAWADDA_PRODUCT_CONSTITUTION.md",
    "docs/governance/IDENTITY_AND_LEGACY_DOCUMENT_RECONCILIATION_REGISTER_2026-12-12.md",
}
def changes(v,start,end):
    raw=v.git("diff","--name-status","--no-renames","-z",start,end).decode().split("\x00")
    require(raw[-1]=="" and (len(raw)-1)%2==0,"Malformed exact tree change list")
    return {raw[i+1]:raw[i] for i in range(0,len(raw)-1,2)}

def direct_shape(m):
    mode=m.get("transition")
    if mode is None:
        require("retention" not in m["source"],"History-only source requires explicit direct transition")
        return False
    require(mode==DIRECT_TRANSITION and m["source"].get("retention")==DIRECT_RETENTION and "historical_archive" not in m["source"],"Unrecognized direct amendment transition/retention")
    return True

def verify_current_review_draft(v,sha,adopting_commit,source_path):
    """A later review draft is not an adopted authority or an adoption-time artifact."""
    from refresh_constitutional_version import DRAFT_NAME,validate_header,file_record,previous_version,next_revision,PREFIX
    paths=[p for p in v.committed_paths(sha) if v.CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(p)]
    if not paths:return None
    require(len(paths)==1,"At most one non-operative review draft is permitted")
    path=paths[0]
    require(path.startswith("docs/governance/drafts/") and DRAFT_NAME.fullmatch(path.rsplit("/",1)[-1]) and path!=source_path,
            "Historical source/archive cannot be restored as a current review draft")
    raw=v.read_at(sha,path)
    identity=validate_header(raw.decode("utf-8"),path)
    record=file_record(sha,path)
    commit=record["document_commit_sha"]
    require(commit!=adopting_commit,"Review draft cannot be part of adoption")
    subprocess.run(["git","-C",str(v.ROOT),"merge-base","--is-ancestor",adopting_commit,commit],check=True)
    edited=identity["modified_at"]; committed=datetime.fromisoformat(record["commit_time_utc"])
    require(edited<=committed and edited.date()==committed.astimezone(v.DAMASCUS).date(),"Review draft timestamp mismatch")
    require(identity["revision"]==next_revision(previous_version(commit),identity["day"]),"Review draft revision mismatch")
    structure=v.hierarchy(raw)
    return {**record,"status":"draft-not-operative","version":PREFIX+identity["day"]+"-DRAFT-"+format(identity["revision"],"03d"),
            "chapters":structure["chapters"],"articles":structure["articles"],"definitions":structure["definitions"],"references":structure["references"]}

def verify_direct_lineage(v,sha,doc_commit,m):
    p=m["previous"];src=m["source"];ap=m["approved"]
    c,k,a=p["main_commit"],src["commit"],doc_commit
    path=src["path"]
    require(len({c,k,a})==3 and v.gt("show","-s","--format=%P",k)==c and v.gt("show","-s","--format=%P",a)==k,"Direct amendment requires exact single-parent C→K→A ancestry")
    require(changes(v,c,k)=={path:"A"},"Hidden candidate must add only exact canonical source; no unrelated changes")
    require(v.approved_pointer(k)==v.approved_pointer(c),"Hidden candidate may not alter authority")
    require(not any(v.CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(x) for x in v.committed_paths(c)),"Published predecessor has a physical constitutional draft")
    require(not any(v.CONSTITUTIONAL_DRAFT_PATTERN.fullmatch(x) for x in v.committed_paths(a)),"Direct adoption must leave zero live constitutional drafts")
    verify_current_review_draft(v,sha,a,src["path"])
    delta=changes(v,k,a)
    mandatory={path:"D",ap["path"]:"A",manifest_path(ap["release"]):"A",decision_path(ap["release"]):"A",m["previous_issue_archive"]["path"]:"A",SCOPE_PATH:"M","AGENTS.md":"M"}
    require(all(delta.get(x)==status for x,status in mandatory.items()),"Missing atomic adoption evidence/pointer/source retirement")
    require(set(delta)<=set(mandatory)|DIRECT_POLICY_PATHS and all(status=="M" for x,status in delta.items() if x not in mandatory),"Unapproved adoption tree change outside direct constitutional scope")
    require(v.approved_pointer(a)==(ap["path"],ap["release"]),"Atomic adopted authority pointer mismatch")
    require(changes(v,c,a)=={x:status for x,status in delta.items() if x!=path},"Published C→A tree must never contain new physical draft or unrelated change")
    return {"mode":DIRECT_TRANSITION,"previous_published_main":c,"hidden_candidate_commit":k,"adopting_commit":a}

def expect_path(release):
    m=RELEASE_RE.fullmatch(release)
    if not m:raise ValueError("Malformed successor release")
    d=m.group(1);day=d[:4]+"-"+d[4:6]+"-"+d[6:]
    return "docs/governance/"+PREFIX+day+"-APPROVED-"+m.group(2)+".md"
def decision_path(release):
    if not RELEASE_RE.fullmatch(release):raise ValueError("Malformed decision release")
    return "docs/governance/authority/"+release+"-DECISION.json"
def manifest_path(release):
    if not RELEASE_RE.fullmatch(release):raise ValueError("Malformed successor release")
    return "docs/governance/authority/"+release+".json"
def require(ok,msg):
    if not ok:raise ValueError(msg)

def apply_body_edits(old_body,rows):
    require(isinstance(rows,list) and rows,"Exact approved body-edit specification required")
    result=old_body
    for row in rows:
        require(isinstance(row,dict) and set(row)=={"old","new"} and isinstance(row["old"],str) and isinstance(row["new"],str) and row["old"] and row["old"]!=row["new"],"Malformed exact amendment specification")
        require(result.count(row["old"])==1,"Ambiguous or absent approved edit anchor")
        result=result.replace(row["old"],row["new"],1)
    return result

def check_successor_sequence(prior,current):
    p=RELEASE_RE.fullmatch(prior);c=RELEASE_RE.fullmatch(current)
    require(p and c,"Malformed edition chain")
    require(c.group(1)>=p.group(1),"Successor edition moved backwards")
    expected=int(p.group(2))+1 if p.group(1)==c.group(1) else 1
    require(int(c.group(2))==expected,"Successor revision did not advance exactly")

# Approved visual reference inventories are optional for editions without
# such paths, but mandatory for every new cited reference inventory. Exact
# body citations and immutable manifest pins govern; draft preview never
# requires an uncommitted planned asset directory.
VISUAL_CITATION_RE=re.compile(r"assets/design_references/[A-Za-z0-9._/-]+\.png")
INVENTORY_RE=re.compile(r"assets/design_references/(approved-[A-Za-z0-9-]+)/reference-inventory\.json\Z")
def check_inventory_record(record,sha_regex):
    require(isinstance(record,dict) and set(record)=={"path","sha256","git_blob","count"},"Malformed manifest-bound visual inventory")
    require(isinstance(record["path"],str) and INVENTORY_RE.fullmatch(record["path"]) and ".." not in record["path"],"Unsafe visual inventory path")
    require(isinstance(record["sha256"],str) and re.fullmatch(r"[a-f0-9]{64}",record["sha256"]) and isinstance(record["git_blob"],str) and sha_regex.fullmatch(record["git_blob"]),"Visual inventory fingerprint malformed")
    require(type(record["count"]) is int and 0<record["count"]<=1000,"Visual inventory count invalid")
    return record["path"].rsplit("/",1)[0]
def png_dimensions(raw):
    require(len(raw)>=33 and raw[:8]==b"\x89PNG\r\n\x1a\n" and raw[8:12]==b"\x00\x00\x00\x0d" and raw[12:16]==b"IHDR","Visual reference is not a valid PNG IHDR")
    w,h=struct.unpack(">II",raw[16:24])
    require(w>0 and h>0,"Invalid PNG dimensions")
    return w,h
def validate_visual_inventory(v,sha,record,body_citations,origin_commit=None):
    root=check_inventory_record(record,v.SHA)
    raw=v.read_at(sha,record["path"])
    require(v.dig(raw)==record["sha256"] and v.blob(raw)==record["git_blob"],"Visual inventory actual Git blob/SHA256 mismatch")
    if origin_commit is not None:require(v.read_at(origin_commit,record["path"])==raw,"Inventory changed after edition adoption")
    data=json.loads(raw)
    require(data.get("schema")=="xmood-visual-reference-inventory-v1" and data.get("status")=="REFERENCE_ONLY","Visual references cannot be treated as production-ready assets")
    scope=data.get("approval_scope","");quality=data.get("production_requirement","")
    require(isinstance(scope,str) and "not production-ready" in scope.lower() and isinstance(quality,str) and "Full HD" in quality and "4K" in quality and "no artificial upscaling" in quality.lower(),"Visual inventory reference-only/native quality condition missing")
    rows=data.get("files")
    require(isinstance(rows,list) and len(rows)==record["count"],"Visual inventory count differs from manifest")
    found=set()
    for row in rows:
        require(isinstance(row,dict) and set(row)=={"relative","path","size","sha256","git_blob","width","height"},"Visual inventory row schema invalid")
        rel=row["relative"];path=row["path"]
        require(isinstance(rel,str) and re.fullmatch(r"[A-Za-z0-9_-]+/[A-Za-z0-9][A-Za-z0-9._-]*\.png",rel) and ".." not in rel and "contact-sheet" not in rel.lower(),"Unsafe/unapproved visual reference filename")
        require(path==root+"/"+rel and path not in found,"Visual inventory path mismatch or duplicate")
        require(type(row["size"]) is int and row["size"]>0 and type(row["width"]) is int and row["width"]>0 and type(row["height"]) is int and row["height"]>0,"Invalid inventory file dimensions/size")
        require(isinstance(row["sha256"],str) and re.fullmatch(r"[a-f0-9]{64}",row["sha256"]) and isinstance(row["git_blob"],str) and v.SHA.fullmatch(row["git_blob"]),"Invalid visual reference fingerprints")
        item=v.read_at(sha,path)
        require(len(item)==row["size"] and v.dig(item)==row["sha256"] and v.blob(item)==row["git_blob"],"Actual visual reference bytes or fingerprint differ: "+path)
        require(png_dimensions(item)==(row["width"],row["height"]),"PNG native IHDR dimensions differ: "+path)
        found.add(path)
    actual=set(v.git("ls-tree","-r","--name-only",sha,"--",root).decode().splitlines())
    require(actual==found|{record["path"]},"Missing or extra visual reference files in committed inventory directory")
    require(found=={p for p in body_citations if p.startswith(root+"/")},"Governing body visual citations and actual inventory are not identical")
    return found
def retirement_shape(record,sha_regex):
    require(isinstance(record,dict) and set(record)=={"scope","previous_inventory","removed_paths","retained_paths"},"Malformed explicit visual inventory retirement")
    require(record["scope"]=="REMOVE_ONLY_UNAPPROVED_UI_REFERENCE_PNGS","Visual inventory replacement lacks explicit narrow removal scope")
    root=check_inventory_record(record["previous_inventory"],sha_regex)
    for key in ("removed_paths","retained_paths"):
        paths=record[key]
        require(isinstance(paths,list) and paths and len(paths)==len(set(paths)) and all(isinstance(p,str) and p.startswith(root+"/") and p.endswith(".png") and ".." not in p for p in paths),"Malformed inventory retirement path list: "+key)
    require(not (set(record["removed_paths"])&set(record["retained_paths"])),"Retired and retained visual paths overlap")
    require(all(p.startswith((root+"/desktop/",root+"/mobile/")) for p in record["removed_paths"]),"Retirement scope may remove only unapproved UI-screen reference PNGs")
    require(all(p.startswith(root+"/scenes/") for p in record["retained_paths"]),"Retirement must preserve only the approved cinematic scene paths")
    return root
def validate_inventory_retirement(v,sha,doc_commit,approved_body,m,previous,old_record,new_record):
    retirement=m.get("visual_reference_retirement")
    root=retirement_shape(retirement,v.SHA)
    require(retirement["previous_inventory"]==old_record and check_inventory_record(new_record,v.SHA)==root and new_record["path"]==old_record["path"],"Retirement must bind exact immutable predecessor inventory and same current path")
    prior_sha=previous["main_sha"]
    old_body=v.split_header(v.read_at(prior_sha,previous["path"]).decode())[1]
    old_citations=set(VISUAL_CITATION_RE.findall(old_body))
    old_paths=validate_visual_inventory(v,prior_sha,old_record,old_citations)
    retained=set(retirement["retained_paths"]);removed=set(retirement["removed_paths"])
    require(old_paths==retained|removed and old_record["count"]==len(old_paths) and new_record["count"]==len(retained),"Explicit retirement must partition exact predecessor inventory; no unlisted removals")
    old_rows={row["path"]:row for row in json.loads(v.read_at(prior_sha,old_record["path"]))["files"]}
    new_raw=v.read_at(sha,new_record["path"])
    require(v.dig(new_raw)==new_record["sha256"] and v.blob(new_raw)==new_record["git_blob"],"Replacement inventory hash/blob mismatch")
    new_rows={row["path"]:row for row in json.loads(new_raw)["files"]}
    require(set(new_rows)==retained and all(new_rows[p]==old_rows[p] for p in retained),"Retained scene paths/bytes/dimensions must match predecessor exactly")
    actual=validate_visual_inventory(v,sha,new_record,set(VISUAL_CITATION_RE.findall(approved_body)),doc_commit)
    require(actual==retained and not actual&removed,"Only exact retained scene inventory may remain active")
    # Previous resolved Git commit preserves all 37 removed images and the
    # original inventory; the new current tree does not silently replace them.
    return retirement
def validate_visual_reference_chain(v,sha,doc_commit,approved_body,m,previous):
    citations=set(VISUAL_CITATION_RE.findall(approved_body));roots={p.rsplit("/",2)[0] for p in citations}
    # Existing records may be reused by successors only when still cited.
    inherited={check_inventory_record(rec,v.SHA):rec for rec in previous.get("visual_reference_inventories",[])}
    current=m.get("visual_reference_inventory")
    if current is not None:
        root=check_inventory_record(current,v.SHA)
        if root in inherited:
            require(m.get("visual_reference_retirement"),"New visual inventory must not override previous immutable inventory without explicit scoped retirement")
            validate_inventory_retirement(v,sha,doc_commit,approved_body,m,previous,inherited[root],current)
        else:
            require(m.get("visual_reference_retirement") is None,"Retirement cannot authorize a different inventory root")
        require(root in roots,"Manifest visual inventory is not cited by approved body")
        inherited[root]=current
    require(roots<=set(inherited),"Constitution cites visual references without an approved manifest-bound inventory")
    require(m.get("visual_reference_retirement") is None or current is not None,"Retirement missing exact replacement inventory")
    checked=[]
    for root in sorted(roots):
        rec=inherited[root]
        validate_visual_inventory(v,sha,rec,citations,doc_commit if current is rec else None)
        checked.append(rec)
    return checked

def validate_manifest_shape(m,scope,pointer_path,pointer_release,digest,sha_regex):
    require(m.get("schema")=="xmood-approved-successor-v1" and m.get("repository")==REPO and m.get("branch")=="main","Invalid successor manifest scope")
    require(pointer_path==expect_path(pointer_release) and m["approved"]["path"]==pointer_path and m["approved"]["release"]==pointer_release,"Successor pointer/manifest mismatch")
    for v in (m["approved"]["blob"],m["source"]["commit"],m["source"]["blob"],m["previous"]["main_commit"],m["previous"]["document_commit"],m["previous"]["blob"]):
        require(isinstance(v,str) and sha_regex.fullmatch(v),"Missing exact immutable successor identity")
    require(m["decision"]["authority"]=="Super Owner" and m["decision"]["scope"]=="FULL_CONSTITUTION_AMENDMENT" and m["decision"]["effect_condition"]=="actual-publication-on-main" and m["decision"]["conditions_status"]=="SATISFIED_OR_NONE","Unproved sovereign decision/effect scope")
    require(isinstance(m["decision"]["evidence_description"],str) and m["decision"]["evidence_description"].strip(),"Missing actual owner evidence description")
    require(re.fullmatch(r"[a-f0-9]{64}",m["decision"]["evidence_sha256"]),"No independently reviewed decision record digest")
    require(scope.get("schema")=="xmood-operative-writer-scope-v1" and scope.get("release")==pointer_release and scope.get("approved_blob")==m["approved"]["blob"] and scope.get("manifest_sha256")==digest and scope.get("issue_scope")=="issue-102-current-control-only" and scope.get("decision_evidence_sha256")==m["decision"]["evidence_sha256"],"No exact successor Issue synchronization authorization")
    check_successor_sequence(m["previous"]["release"],pointer_release)
    require(m["previous"]["path"]!=pointer_path,"Successor must retain previous operative file separately")
    require(m["source"]["path"].startswith("docs/governance/drafts/") and m["source"]["path"].endswith("-DRAFT.md") and ".." not in m["source"]["path"],"Invalid successor source draft path")
    if not direct_shape(m):
        require(m["source"]["historical_archive"].startswith("docs/governance/archive/") and "HISTORICAL-NON-OPERATIVE" in m["source"]["historical_archive"] and ".." not in m["source"]["historical_archive"],"Invalid source preservation path")
    archive=m["previous_issue_archive"]
    require(archive["path"].startswith("docs/governance/archive/") and "HISTORICAL-NON-OPERATIVE" in archive["path"] and ".." not in archive["path"],"Unsafe previous Issue archive path")
    for k in ("file_sha256","payload_sha256"):require(re.fullmatch(r"[a-f0-9]{64}",archive[k]),"Invalid previous Issue archive hash")
    if m.get("visual_reference_inventory") is not None:check_inventory_record(m["visual_reference_inventory"],sha_regex)
    if m.get("visual_reference_retirement") is not None:retirement_shape(m["visual_reference_retirement"],sha_regex)
    return m

def resolve_successor(v,sha):
    path,release=v.approved_pointer(sha)
    mp=manifest_path(release)
    mb=v.read_at(sha,mp);m=json.loads(mb)
    scope=json.loads(v.read_at(sha,SCOPE_PATH))
    validate_manifest_shape(m,scope,path,release,v.dig(mb),v.SHA)
    p=m["previous"];src=m["source"];ap=m["approved"];d=m["decision"]
    # Parent pointer must be immediately previous main at document-changing
    # commit; previous source/body is resolved through its own immutable chain.
    doc_commit=v.gt("log","-1","--format=%H",sha,"--",path)
    require(v.SHA.fullmatch(doc_commit),"Invalid adopting Commit")
    direct=verify_direct_lineage(v,sha,doc_commit,m) if direct_shape(m) else None
    if not direct:require(v.gt("show","-s","--format=%P",doc_commit)==p["main_commit"],"Successor document Commit was not atomic on exact predecessor main")
    require(v.read_at(doc_commit,mp)==mb and v.read_at(doc_commit,SCOPE_PATH)==v.read_at(sha,SCOPE_PATH),"Successor manifest/scope modified after adoption")
    dp=decision_path(release);db=v.read_at(sha,dp);decision_record=json.loads(db)
    require(v.read_at(doc_commit,dp)==db and v.dig(db)==d["evidence_sha256"],"Public-safe decision record digest/immutability mismatch")
    require(decision_record.get("schema")=="xmood-sovereign-decision-record-v1" and decision_record.get("approved_release")==release and decision_record.get("source_commit")==src["commit"] and decision_record.get("source_blob")==src["blob"] and decision_record.get("approval_utc")==d["approval_utc"] and decision_record.get("scope_confirmation_utc")==d["scope_confirmation_utc"] and decision_record.get("effect_condition")==d["effect_condition"],"Public-safe decision record differs from exact manifest source/times/effect")
    if direct:
        require(decision_record.get("transition")==DIRECT_TRANSITION and decision_record.get("previous_published_main")==p["main_commit"] and decision_record.get("source_path")==src["path"] and decision_record.get("source_release")==src["release"],"Direct amendment decision record must bind exact predecessor, mode and source")
    previous=v.resolve(p["main_commit"])
    require(previous["version"]==p["release"] and previous["path"]==p["path"] and previous["blob_sha"]==p["blob"] and previous["document_commit"]==p["document_commit"],"Predecessor manifest does not match actual prior authority")
    previous_raw=v.read_at(p["main_commit"],p["path"])
    require(v.read_at(sha,p["path"])==previous_raw,"Previous operative edition not retained byte-for-byte")
    source=v.read_at(src["commit"],src["path"]);approved=v.read_at(sha,path)
    require(v.blob(source)==src["blob"] and v.blob(approved)==ap["blob"],"Successor immutable document pins mismatch")
    if not direct:
        subprocess.run(["git","-C",str(v.ROOT),"merge-base","--is-ancestor",src["commit"],p["main_commit"]],check=True)
        require(v.read_at(p["main_commit"],src["path"])==source,"Source draft not exact in predecessor main")
    require(v.read_at(doc_commit,path)==approved,"Approved content differs from adopting Commit")
    from refresh_constitutional_version import validate_header,file_record,previous_version,next_revision
    identity=validate_header(source.decode(),src["path"])
    record=file_record(src["commit"],src["path"])
    if direct:
        prior_identity=validate_header(v.read_at(previous["source_commit"],previous["source_path"]).decode(),previous["source_path"])
        prior_version=(prior_identity["day"],prior_identity["revision"])
    else:prior_version=previous_version(src["commit"])
    require(record["document_commit_sha"]==src["commit"] and identity["revision"]==next_revision(prior_version,identity["day"]),"Source not the actual draft-changing revision")
    require(src["release"]==PREFIX+identity["day"]+"-DRAFT-"+format(identity["revision"],"03d"),"Source release does not match exact header")
    se=identity["modified_at"];sc=datetime.fromisoformat(record["commit_time_utc"])
    require(se<=sc and se.date()==sc.astimezone(v.DAMASCUS).date(),"Source publication seal invalid")
    old_body=v.split_header(previous_raw.decode())[1];source_body=v.split_header(source.decode())[1];h,approved_body=v.split_header(approved.decode())
    require(apply_body_edits(old_body,m["body_edit_spec"])==source_body and source_body==approved_body,"Unapproved substantive change or approved/source body drift")
    for n,val in (("الاسم الرسمي","X-MOOD PLATFORM"),("معرّف الإصدار",release),("المسار الرسمي لهذا الإصدار",path),("الإصدار المصدر",src["release"]),("مسار الإصدار المصدر",src["path"]),("بصمة Commit المصدر",src["commit"]),("بصمة Blob المصدر",src["blob"]),("وقت الاعتماد بتوقيت UTC",d["approval_utc"])):
        require(v.field(h,n)==val,"Successor approved header mismatch: "+n)
    require("نافذ من لحظة نشر" in v.field(h,"الحالة") and "النشر الفعلي" in v.field(h,"شرط بدء النفاذ"),"Successor missing publication effect condition")
    decision=v.pair(v.field(h,"وقت الاعتماد بتوقيت دمشق"),v.field(h,"وقت الاعتماد بتوقيت UTC"))
    edit=v.pair(v.field(h,"تاريخ آخر تعديل لهذا الإصدار"),v.field(h,"وقت التحرير المقابل بتوقيت UTC"))
    require(v.field(h,"تاريخ إنشاء الإصدار الحالي")==v.field(h,"تاريخ آخر تعديل لهذا الإصدار") and sc<=decision<=v.instant(d["scope_confirmation_utc"])<=edit,"Successor approval/edit chronology invalid")
    commit_dt=datetime.fromisoformat(v.gt("show","-s","--format=%cI",doc_commit)).astimezone(timezone.utc)
    require(edit<=commit_dt and edit.astimezone(v.DAMASCUS).date()==commit_dt.astimezone(v.DAMASCUS).date(),"Successor editorial/Commit seal mismatch")
    require(RELEASE_RE.fullmatch(release).group(1)==edit.astimezone(v.DAMASCUS).date().isoformat().replace("-",""),"Successor release date mismatch")
    readme=v.read_at(sha,"README.md")
    require(readme!=approved and b"X-MOOD PLATFORM" in readme and v.START.encode() not in readme and "## المادة ".encode() not in readme,"Root README must remain independent product overview")
    structure=v.hierarchy(approved)
    visual_inventories=validate_visual_reference_chain(v,sha,doc_commit,approved_body,m,previous)
    active=verify_current_review_draft(v,sha,doc_commit,src["path"]) if direct else v.verify_active_draft_after_adoption(sha,source,src["path"],src["commit"],src["historical_archive"])
    arch=m["previous_issue_archive"];raw=v.read_at(sha,arch["path"]);require(v.dig(raw)==arch["file_sha256"],"Previous Issue archive file changed")
    return {"status":"approved-operative-pointer","version":release,"path":path,"blob_sha":ap["blob"],"main_sha":sha,"document_commit":doc_commit,"document_commit_utc":commit_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),"approval_utc":d["approval_utc"],"approval_damascus":v.field(h,"وقت الاعتماد بتوقيت دمشق"),"confirmation_utc":d["scope_confirmation_utc"],"editorial_utc":v.field(h,"وقت التحرير المقابل بتوقيت UTC"),"editorial_damascus":v.field(h,"تاريخ آخر تعديل لهذا الإصدار"),"effect_condition":"actual-publication-on-main","source_commit":src["commit"],"source_blob":src["blob"],"source_path":src["path"],"chapters":structure["chapters"],"articles":structure["articles"],"definitions":structure["definitions"],"references":structure["references"],"active_draft":active,"previous_authority":p,"previous_issue_archive":arch,"visual_reference_inventories":visual_inventories,"visual_reference_retirement":m.get("visual_reference_retirement"),**({"direct_amendment_transition":direct} if direct else {})}
