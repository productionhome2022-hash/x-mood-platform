#!/usr/bin/env python3
"""Landing-only release contract; no provider/network or release authority.
The committed provider-state record must be populated from actual independent
readback, never synthetic placeholders. Owner dispatch remains a separate gate.
"""
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile
import stat
import struct
import zlib
from scoped_composite_live_record import STATE as COMPOSITE_STATE, validate_composite_record

PROJECT="mawda-app-2026"
SITE="x-mood-platform"
URL="https://x-mood-platform.web.app/"
SCOPE="PUBLIC_LANDING_PWA_INSTALL_ONLY"
DECISION="344669b6c2dc99e0319cf98ef80d78bd4e96cc510bdf6aa375046cef01f4e843"
DECISION_UTC="2026-12-29T22:36:25Z"
RULE_DECISION="c6a41e0729774142d170b9f80df46121c4388a064962ea271a4c43e3ddb6d571"
# Original live rules correction remains historical. This separately approved
# self-read change is restricted to the exact governing bytes and decision.
BASELINE_RULES_SHA="aa4788689954ad9327ef13cd6a95cd9a3b0eadba29da9216585dc342da752d0f"
PRIVACY_SELF_READ_RULES_SHA="8148618cc84e44ec5b202f83a47cff2a6eb16319939fba5fd85a6ef7e326395e"
PRIVACY_SELF_READ_DECISION="f900eb7f5c9b14e776f2bdff32acb4a7d8cee75a008c642fe25e0c4b4fd266b4"
PRIVACY_SELF_READ_DECISION_UTC="2026-12-30T11:08:55.067989Z"
PRIVACY_SELF_READ_APPROVED_SOURCE="9b5ab455c37fb7671b36a04b7e760035533019c3"
PRIVACY_SELF_READ_SCOPE="FIRESTORE_SELF_PRIVACY_GET_ONLY"
PROVIDER_RECORD=Path("scripts/landing-only/verified-provider-state.json")
VISUAL_RECORD=Path("scripts/landing-only/verified-visual-acceptance.json")
VISUAL_SLOTS={"desktop-light-fhd":(1920,1080),"desktop-dark-fhd":(1920,1080),"desktop-light-4k":(3840,2160),"desktop-dark-4k":(3840,2160)}
TEMPORARY_VISUAL_SLOTS={"desktop-light":(1672,941),"desktop-dark":(1672,941),"mobile-light":(941,1672),"mobile-dark":(941,1672)}
TEMPORARY_VISUAL_DECISION="21df86f1a7879e3e2ef0a45c83918e3bed7250eb8b241b9c21b394f6a8858b7d"
TEMPORARY_VISUAL_MESSAGE="Sentinel_c4a59ce3fc088191922735b7c5ea14cf"
TEMPORARY_VISUAL_DECISION_UTC="2026-12-29T23:00:09Z"
TEMPORARY_VISUAL_HASHES={"desktop-light":"56b6ccc55e84d9882cf71a1b22901d97054a6ecd631b71d4af1a115b054fe4ac","desktop-dark":"3f9c91702fb13d4a4f2265f2bd70beda5500462085428a9c3181872dcee21383","mobile-light":"a1b969c9219d6b1d6c2117a384c16f34457d10c186e1ac527e31af3c1ed83a15","mobile-dark":"fa2f4fe89e2f7c9eb93fe87702e4628cccbff33eac8ba2034d15c16f7878469f"}
ARTIFACT_BUILD_WORKFLOW=".github/workflows/scoped-landing-build.yml"
JOBS={"Build scoped landing artifact","Independent scoped landing verification"}
SHA=re.compile(r"^[a-f0-9]{40}$")
DIGEST=re.compile(r"^[a-f0-9]{64}$")
NUMBER=re.compile(r"^[1-9][0-9]*$")
def require(ok,reason):
    if not ok: raise ValueError(reason)
def sha(v):
    require(isinstance(v,str) and SHA.fullmatch(v),"INVALID_SOURCE_SHA")
    return v
def number(v):
    require(isinstance(v,str) and NUMBER.fullmatch(v),"INVALID_RUN_OR_ATTEMPT")
    return v
def digest_bytes(v): return hashlib.sha256(v).hexdigest()
def read_json(p): return json.loads(p.read_bytes())
def git(repo,*args):
    return subprocess.check_output(["git","-C",str(repo),*args],env={**os.environ,"GIT_NO_LAZY_FETCH":"1"})
def exact_file(repo,source,path):
    b=git(repo,"show",source+":"+str(path))
    require((repo/path).is_file() and not (repo/path).is_symlink() and (repo/path).read_bytes()==b,"NOT_EXACT_COMMITTED_FILE:"+str(path))
    return b
def provider_state(repo,source,now=None):
    """This validates a reviewed committed record against exact local rules.
    It cannot authenticate an arbitrary narrative or perform live readback.
    The input is authorized independently acquired provider evidence only.
    No such record is created by this helper.
    """
    raw=exact_file(repo,source,PROVIDER_RECORD)
    row=json.loads(raw)
    require(row.get("schema")=="xmood-landing-provider-state-v1" and row.get("scopeDecisionEvidenceSha256")==DECISION
      and row.get("rulesCorrectionDecisionEvidenceSha256")==RULE_DECISION
      and row.get("projectId")==PROJECT and row.get("projectNumber")=="697303475139" and row.get("siteId")==SITE,
      "PROVIDER_RECORD_SCOPE_OR_IDENTITY_MISMATCH")
    require(row.get("firestoreRulesState")=="LIVE_READBACK_VERIFIED"
      and row.get("billingState")=="SPARK_NO_BILLING_VERIFIED"
      and row.get("functionsState")=="ABSENT_OR_DISABLED_VERIFIED"
      and row.get("newSiteState") in ("RESERVED_NO_RELEASE_VERIFIED","SCOPED_LANDING_LIVE_VERIFIED",COMPOSITE_STATE)
      and row.get("legacyAndOldClients")=="EXCLUDED_NOT_ASSERTED_DISABLED"
      and row.get("authProviderState")=="NOT_ASSERTED_DISABLED_NO_ARTIFACT_CONSUMER"
      and row.get("protectedServicesScope")=="NO_NEW_ACCESS_NO_PROVIDER_MUTATION",
      "PROVIDER_READBACK_OR_EXCLUSION_EVIDENCE_INCOMPLETE")
    rules=exact_file(repo,source,Path("firestore.rules"))
    rules_source=sha(row.get("rulesSourceSha"))
    require(git(repo,"show",rules_source+":firestore.rules")==rules and
      row.get("rulesBlob")==git(repo,"rev-parse",source+":firestore.rules").decode().strip()
      and row.get("rulesSha256")==digest_bytes(rules)
      and row.get("liveRulesReadbackSha256")==digest_bytes(rules),"LIVE_RULES_NOT_BOUND_TO_CURRENT_SOURCE_BYTES")
    # A new or unapproved rule digest cannot inherit the original decision.
    rule_digest=digest_bytes(rules)
    rule_decision_fields={"privacySelfReadDecisionEvidenceSha256","privacySelfReadDecisionUtc",
      "privacySelfReadApprovedSourceSha","privacySelfReadDecisionScope","priorLiveRulesSha256",
      "rulesObservedAtUtc","rulesVerificationRecordedAtUtc"}
    if rule_digest==PRIVACY_SELF_READ_RULES_SHA:
      require(rule_decision_fields.issubset(row) and
        row.get("privacySelfReadDecisionEvidenceSha256")==PRIVACY_SELF_READ_DECISION and
        row.get("privacySelfReadDecisionUtc")==PRIVACY_SELF_READ_DECISION_UTC and
        row.get("privacySelfReadApprovedSourceSha")==PRIVACY_SELF_READ_APPROVED_SOURCE and
        row.get("privacySelfReadDecisionScope")==PRIVACY_SELF_READ_SCOPE and
        row.get("priorLiveRulesSha256")==BASELINE_RULES_SHA and
        git(repo,"show",PRIVACY_SELF_READ_APPROVED_SOURCE+":firestore.rules")==rules,
        "EXACT_SELF_PRIVACY_RULES_APPROVAL_MISSING")
      rule_observed=dt.datetime.fromisoformat(row["rulesObservedAtUtc"].replace("Z","+00:00"))
      decision_at=dt.datetime.fromisoformat(PRIVACY_SELF_READ_DECISION_UTC.replace("Z","+00:00"))
      recorded=dt.datetime.fromisoformat(row["rulesVerificationRecordedAtUtc"].replace("Z","+00:00"))
      check_now=now or dt.datetime.now(dt.timezone.utc)
      require(decision_at<=rule_observed<=recorded<=check_now and
        check_now-rule_observed<=dt.timedelta(hours=24),"SELF_PRIVACY_RULES_READBACK_STALE_OR_FUTURE")
    else:
      require(rule_digest==BASELINE_RULES_SHA and not rule_decision_fields.intersection(row),
        "UNKNOWN_OR_UNAPPROVED_RULESET")
    require(row.get("rtdbInstanceId")=="mawda-app-2026-default-rtdb"
      and row.get("rtdbState")=="LOCKED_READ_WRITE_FALSE_VERIFIED"
      and row.get("rtdbRules")=={"rules":{".read":False,".write":False}}
      and row.get("storageState")=="SPARK_BILLING_REQUIRED_NO_BUCKET_ACCESS_VERIFIED",
      "RTDB_OR_STORAGE_READBACK_INCOMPLETE")
    require(isinstance(row.get("liveRulesRevisionLabel"),str) and bool(row["liveRulesRevisionLabel"].strip())
      and row.get("liveRulesReadbackMethod")=="DASHBOARD_RELOAD_EXACT_TEXT"
      and isinstance(row.get("independentReadbackRef"),str) and bool(row["independentReadbackRef"].strip()),"LIVE_RULESET_OR_READBACK_REFERENCE_MISSING")
    number(row.get("rulesLaneRunId")); number(row.get("rulesLaneRunAttempt")); number(row.get("rulesLaneArtifactId"))
    require(isinstance(row.get("rulesLaneArtifactSha256"),str) and DIGEST.fullmatch(row["rulesLaneArtifactSha256"]),"RULES_LANE_ARTIFACT_DIGEST_MISSING")
    observed=dt.datetime.fromisoformat(str(row.get("observedAtUtc","")).replace("Z","+00:00"))
    now=now or dt.datetime.now(dt.timezone.utc)
    require(observed.tzinfo is not None and observed<=now and now-observed<=dt.timedelta(hours=24),"PROVIDER_READBACK_STALE_OR_FUTURE")
    if row["newSiteState"] in ("SCOPED_LANDING_LIVE_VERIFIED",COMPOSITE_STATE):
      evidence=row.get("scopedLiveReleaseEvidence")
      require(isinstance(evidence,dict) and set(evidence)=={"sourceSha","manifestSha256","buildRunId","releaseRunId","liveEvidenceArtifactId","liveEvidenceArtifactSha256","hostingReleaseIdentity"},"PREVIOUS_LIVE_EVIDENCE_MISSING")
      sha(evidence.get("sourceSha")); number(evidence.get("buildRunId"));number(evidence.get("releaseRunId"));number(evidence.get("liveEvidenceArtifactId"))
      require(DIGEST.fullmatch(evidence.get("manifestSha256","")) and DIGEST.fullmatch(evidence.get("liveEvidenceArtifactSha256","")),"PREVIOUS_LIVE_FINGERPRINT_INVALID")
      ident=evidence.get("hostingReleaseIdentity",{});channel=f"projects/{PROJECT}/sites/{SITE}/channels/live"
      require(ident.get("channel")==channel and re.fullmatch(re.escape(channel)+r"/releases/[0-9]+",ident.get("release","")) and re.fullmatch(r"projects/mawda-app-2026/sites/x-mood-platform/versions/[a-f0-9]+",ident.get("version","")),"PREVIOUS_LIVE_IDENTITY_INVALID")
      live_observed=dt.datetime.fromisoformat(str(row.get("siteStateObservedAtUtc","")).replace("Z","+00:00"))
      require(live_observed.tzinfo is not None and observed<=live_observed<=now,"PREVIOUS_LIVE_READBACK_FUTURE")
      if row["newSiteState"]==COMPOSITE_STATE:
        current=validate_composite_record(row)
        composite_observed=dt.datetime.fromisoformat(current["observedAtUtc"].replace("Z","+00:00"))
        require(live_observed<composite_observed<=now and now-composite_observed<=dt.timedelta(hours=24),"COMPOSITE_LIVE_READBACK_STALE_OR_FUTURE")
      else:
        require("scopedCompositeLiveReleaseEvidence" not in row and now-live_observed<=dt.timedelta(hours=24),"PREVIOUS_LIVE_READBACK_STALE_OR_FUTURE")
    else:
      require("scopedLiveReleaseEvidence" not in row and "scopedCompositeLiveReleaseEvidence" not in row,"INITIAL_SITE_RECORD_CONTRADICTORY")
    return digest_bytes(raw)
def verify_rules_lane(repo,source,archive,run,jobs,artifact):
    # Independently validate the existing exact-source actual emulator lane,
    # never treat its narrower result as a full application test or live proof.
    provider_state(repo,source)
    row=read_json(repo/PROVIDER_RECORD)
    require(str(artifact.get("id"))==row["rulesLaneArtifactId"] and
      artifact.get("digest")=="sha256:"+row["rulesLaneArtifactSha256"] and
      str(run.get("id"))==row["rulesLaneRunId"] and str(run.get("run_attempt"))==row["rulesLaneRunAttempt"],
      "RULES_LANE_ACTUAL_RECORD_MISMATCH")
    from verify_isolated_lane_evidence import evaluate
    result=evaluate(repo,row["rulesSourceSha"],"firestore-rules",archive,run,jobs,artifact)
    require(result.get("status")=="CONSISTENT_LANE_EVIDENCE_ONLY" and result.get("releaseAuthorized") is False
      and result.get("actualNetworkAccess") is False and result.get("testCount",0)>0,"RULES_LANE_EVIDENCE_NOT_VALID")
    return result

def native_png_dimensions(data,allowed_sizes=None):
    # Verify complete, real RGB/RGBA pixel payload, not just a forged header.
    # Noninterlaced 8-bit originals only; other encodings require explicit
    # decoder extension and review, never a fallback to metadata dimensions.
    require(data[:8]==b"\x89PNG\r\n\x1a\n" and len(data)<=64*1024*1024,"ORIGINAL_PNG_REQUIRED")
    offset=8; chunks=[]; info=None; ended=False
    while offset<len(data):
      require(offset+12<=len(data),"PNG_TRUNCATED_CHUNK")
      n=struct.unpack(">I",data[offset:offset+4])[0];kind=data[offset+4:offset+8]
      require(offset+12+n<=len(data),"PNG_TRUNCATED_DATA")
      payload=data[offset+8:offset+8+n];crc=struct.unpack(">I",data[offset+8+n:offset+12+n])[0]
      require(zlib.crc32(kind+payload)&0xffffffff==crc,"PNG_CHUNK_CRC_MISMATCH")
      if offset==8:
        require(kind==b"IHDR" and n==13,"PNG_IHDR_REQUIRED")
        info=struct.unpack(">IIBBBBB",payload)
      elif kind==b"IHDR":raise ValueError("PNG_DUPLICATE_IHDR")
      if kind==b"IDAT":chunks.append(payload)
      offset+=12+n
      if kind==b"IEND":
        require(n==0 and offset==len(data),"PNG_INVALID_END")
        ended=True;break
    require(info and ended and chunks,"PNG_PIXEL_PAYLOAD_MISSING")
    w,h,depth,color,comp,filt,interlace=info
    require((w,h) in (allowed_sizes or set(VISUAL_SLOTS.values())) and depth==8 and color in (2,6) and comp==0 and filt==0 and interlace==0,"PNG_ENCODING_OR_NATIVE_SIZE_UNSUPPORTED")
    stride=w*(3 if color==2 else 4)+1;expected=stride*h
    inflater=zlib.decompressobj();pixels=inflater.decompress(b"".join(chunks),expected+1)
    require(inflater.eof and not inflater.unused_data and not inflater.unconsumed_tail and len(pixels)==expected and all(pixels[i]<=4 for i in range(0,expected,stride)),"PNG_PIXEL_PAYLOAD_INVALID")
    return w,h

def visual_state(repo,source,out):
    # FullHD/4K remains the final requirement. Only the exact four source
    # images accepted by the owner for the initial narrow landing scope may
    # use the temporary native-resolution exception; never omit the scene.
    raw=exact_file(repo,source,VISUAL_RECORD)
    row=json.loads(raw)
    require(row.get("schema")=="xmood-landing-visual-acceptance-v1" and row.get("scope")==SCOPE and
      row.get("status") in ("OWNER_APPROVED_ORIGINAL_FULLHD_4K","OWNER_APPROVED_TEMPORARY_NATIVE_RESOLUTION_ONLY") and row.get("temporaryOmissionAuthorized") is False and
      isinstance(row.get("ownerApprovalEvidenceSha256"),str) and DIGEST.fullmatch(row["ownerApprovalEvidenceSha256"]),
      "ACTUAL_ORIGINAL_VISUAL_OWNER_APPROVAL_MISSING")
    temporary=row["status"]=="OWNER_APPROVED_TEMPORARY_NATIVE_RESOLUTION_ONLY"
    slots=TEMPORARY_VISUAL_SLOTS if temporary else VISUAL_SLOTS
    if temporary:
      require(row.get("ownerApprovalEvidenceSha256")==TEMPORARY_VISUAL_DECISION and row.get("ownerApprovalMessageId")==TEMPORARY_VISUAL_MESSAGE and row.get("ownerApprovalDecisionUtc")==TEMPORARY_VISUAL_DECISION_UTC and row.get("finalFullHd4kRequirementRemains") is True and row.get("layoutCorrectionEvidenceMessageId")=="Sentinel_139b0b2b16d4819190922e67b2833959" and row.get("layoutCorrectionEvidenceSha256")=="91917fd35acf88b1ca1a325c7bdd943c949024dfd43da4f2f380f86d919c18ab" and row.get("mobileLandingCinematic")=="NONE_PER_APPROVED_REFERENCE" and row.get("desktopLayoutReferencePolicy")=="APPROVED_DESKTOP_LAYOUT_WITH_AUTHORIZATION_ONLY_FOR_CINEMATIC_REPLACEMENT","TEMPORARY_NATIVE_EXCEPTION_NOT_EXACT_OWNER_DECISION")
    assets=row.get("assets")
    require(isinstance(assets,list) and len(assets)==4 and {a.get("slot") for a in assets}==set(slots),"FOUR_ORIGINAL_LANDING_SCENES_REQUIRED")
    hashes=set();paths=set()
    for a in assets:
      source_path=Path(a.get("sourcePath","")); mobile_home_only=temporary and a["slot"].startswith("mobile-"); site_path=None if mobile_home_only else Path(a.get("sitePath",""))
      require(source_path.parts[:1]==("assets",) and "design_references" not in source_path.parts and
        all(x not in ("..",".") for x in source_path.parts) and source_path.suffix.lower()==".png" and
        (mobile_home_only and a.get("sitePath") is None and a.get("usage")=="MOBILE_HOME_ONLY_RETAINED_NOT_PACKAGED" or (not mobile_home_only and not site_path.is_absolute() and all(x not in ("..",".") for x in site_path.parts) and site_path.suffix.lower()==".png")),
        "REFERENCE_ONLY_OR_UNSAFE_VISUAL_PATH")
      original=exact_file(repo,source,source_path); deployed=None if mobile_home_only else out/"site"/site_path
      width,height=native_png_dimensions(original,set(slots.values()))
      require((width,height)==slots[a["slot"]] and a.get("width")==width and a.get("height")==height,
        "VISUAL_NATIVE_SIZE_REQUIRED")
      h=digest_bytes(original)
      if temporary:
        require(h==TEMPORARY_VISUAL_HASHES[a["slot"]] and (mobile_home_only or (a.get("usage")=="DESKTOP_EXTERNAL_LANDING" and str(site_path)=="scenes/"+a["slot"]+".png")),"TEMPORARY_EXCEPTION_ASSET_NOT_EXACT")
      require(a.get("sha256")==h and h not in hashes and (mobile_home_only or (str(site_path) not in paths and deployed.is_file() and not deployed.is_symlink() and deployed.read_bytes()==original)) and
        a.get("originalIndependent") is True and a.get("notUpscaled") is True,"VISUAL_ARTIFACT_OR_ORIGINALITY_EVIDENCE_MISMATCH")
      hashes.add(h)
      if not mobile_home_only: paths.add(str(site_path))
    if temporary:
      require(not any((out/"site"/"scenes"/f"{slot}.png").exists() for slot in ("mobile-light","mobile-dark")),"MOBILE_HOME_SCENES_FORBIDDEN_IN_PUBLIC_LANDING")
    return digest_bytes(raw)

def exact_artifact(repo,source,out):
    require(git(repo,"rev-parse","HEAD").decode().strip()==source,"SOURCE_HEAD_MISMATCH")
    # Independent verifier from the same commit, not a caller's bare PASS.
    subprocess.check_call(["node","scripts/landing-only/verify.cjs",str(out.resolve())],cwd=repo,stdout=subprocess.DEVNULL)
    scope=read_json(out/"scope.json")
    require(scope.get("scope")==SCOPE and scope.get("sourceSha")==source and scope.get("actualProjectId")==PROJECT and
      scope.get("hostingTarget")=="branded" and scope.get("site")==URL and scope.get("releaseAuthorized") is False
      and scope.get("externalProviderAccess")=="NONE_IN_ARTIFACT" and scope.get("protectedAccountAndServiceRoutes")=="UNAVAILABLE"
      and scope.get("approvedNativeCinematicAssetAcceptance")=="OWNER_APPROVED_TEMPORARY_NATIVE_RESOLUTION_ONLY" and scope.get("finalFullHd4kRequirementRemains") is True and scope.get("mobileLandingCinematic")=="NONE_PER_APPROVED_REFERENCE","SCOPE_METADATA_OR_VISUAL_APPROVAL_MISMATCH")
    config=read_json(out/"hosting.json")
    require(set(config)=={"hosting"} and config["hosting"].get("target")=="branded" and config["hosting"].get("public")=="site" and
      not config["hosting"].get("rewrites") and not config["hosting"].get("redirects") and not config["hosting"].get("predeploy") and not config["hosting"].get("postdeploy"),"NON_HOSTING_OR_REWRITE_CONFIG")
    aliases=json.loads(exact_file(repo,source,Path(".firebaserc")))
    require(aliases.get("projects",{}).get("LOCKED_SUPER_OWNER_APPROVAL_REQUIRED")==PROJECT and aliases["targets"][PROJECT]["hosting"]["branded"]==[SITE],"EXACT_TARGET_MISMATCH")
    return digest_bytes((out/"artifact.sha256").read_bytes())
def receipt(repo,source,out,run,attempt):
    return {"schema":"xmood-landing-exact-evidence-v1","scope":SCOPE,"scopeDecisionEvidenceSha256":DECISION,"scopeDecisionUtc":DECISION_UTC,
          "sourceSha":sha(source),"buildRunId":number(run),"buildAttempt":number(attempt),
          "manifestSha256":exact_artifact(repo,source,out),"providerStateSha256":provider_state(repo,source),"visualAcceptanceSha256":visual_state(repo,source,out),
          "projectId":PROJECT,"siteId":SITE,"hostingTarget":"branded","fullReleaseGateSatisfied":False,
          "releaseAuthorized":False,"actualDeviceAcceptance":"REQUIRES_OWNER_EXACT_ARTIFACT_DISPATCH",
          "oldClientDirectBackendGlobalDenial":"NOT_ASSERTED_OUT_OF_SCOPE","actualPostDeployAcceptance":"NOT_RUN"}
def assert_receipt(repo,source,out,run,attempt,expected,receipt_path):
    require(DIGEST.fullmatch(expected),"INVALID_EXPECTED_MANIFEST")
    actual=receipt(repo,source,out,run,attempt)
    require(actual["manifestSha256"]==expected and read_json(receipt_path)==actual,"RECEIPT_OR_MANIFEST_MISMATCH")
def verify_run(run,jobs,source,run_id,attempt):
    require(str(run.get("id"))==run_id and str(run.get("run_attempt"))==attempt and run.get("head_sha")==source
      and run.get("head_branch")=="main" and run.get("event")=="workflow_dispatch" and run.get("path")==ARTIFACT_BUILD_WORKFLOW
      and run.get("status")=="completed" and run.get("conclusion")=="success"
      and run.get("repository",{}).get("full_name")=="productionhome2022-hash/x-mood-platform","WRONG_SOURCE_OR_BUILD_RUN")
    rows=jobs.get("jobs",[])
    require(jobs.get("total_count")==len(JOBS) and len(rows)==len(JOBS) and {j.get("name") for j in rows}==JOBS and
      all(str(j.get("run_id"))==run_id and str(j.get("run_attempt"))==attempt and j.get("head_sha")==source and
          j.get("status")=="completed" and j.get("conclusion")=="success" for j in rows),"BUILD_OR_INDEPENDENT_CHECK_NOT_SUCCESS")
def unpack_artifact(archive,out,expected_zip_digest):
    require(archive.is_file() and archive.stat().st_size<=128*1024*1024 and DIGEST.fullmatch(expected_zip_digest) and digest_bytes(archive.read_bytes())==expected_zip_digest,"ARCHIVE_DIGEST_MISMATCH")
    require(not out.exists(),"EXTRACTION_PATH_NOT_EMPTY")
    out.mkdir()
    with zipfile.ZipFile(archive) as z:
      names=set(); total=0
      for entry in z.infolist():
        n=entry.filename;p=Path(n)
        require(n not in names and not p.is_absolute() and "\\" not in n and
          all(x not in (".","..") for x in p.parts) and not stat.S_ISLNK(entry.external_attr>>16),"UNSAFE_ARCHIVE_ENTRY")
        names.add(n);total+=entry.file_size
        require(len(names)<=64 and total<=128*1024*1024,"ARCHIVE_LIMIT")
        dest=out/p
        if entry.is_dir():dest.mkdir(parents=True,exist_ok=True)
        else:
          dest.parent.mkdir(parents=True,exist_ok=True)
          with dest.open("xb") as f:f.write(z.read(entry))
def main():
    cmd,*a=sys.argv[1:]
    repo=Path.cwd()
    if cmd=="receipt":
      source,out,run,attempt,output=a
      Path(output).write_text(json.dumps(receipt(repo,source,Path(out),run,attempt),sort_keys=True)+"\n")
    elif cmd=="verify":
      source,out,run,attempt,digest,record=a
      assert_receipt(repo,source,Path(out),run,attempt,digest,Path(record))
    elif cmd=="run":
      r,j,source,run,attempt=a
      verify_run(read_json(Path(r)),read_json(Path(j)),sha(source),number(run),number(attempt))
    elif cmd=="rules-lane":
      source,z,r,j,a=a
      print(json.dumps(verify_rules_lane(repo,sha(source),Path(z),read_json(Path(r)),read_json(Path(j)),read_json(Path(a)))))
    elif cmd=="unpack":
      z,out,digest=a;unpack_artifact(Path(z),Path(out),digest)
    else: raise ValueError("UNKNOWN_COMMAND")
if __name__=="__main__":main()
