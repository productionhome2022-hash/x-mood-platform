"""Owner-bound exact successor publication. Verify mode has zero provider calls."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
def load(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/file)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
s=load('successor','build-scoped-landing-composite-successor.py')
p=load('publication','verify-scoped-composite-publication.py')
d=s.d
ACCEPT='ACCEPT_EXACT_COMPOSITE_SUCCESSOR_AND_NO_OTHER_SCOPE'
def authorization_fingerprint(meta,manifest,attestation,candidate_digest,owner_evidence,run,attempt):
    for value in (manifest,attestation,candidate_digest,owner_evidence):
        d.need(isinstance(value,str) and re.fullmatch('[a-f0-9]{64}',value) and value!='0'*64,'INVALID_ACCEPTANCE_DIGEST')
    for value in (run,attempt): d.need(isinstance(value,str) and re.fullmatch('[1-9][0-9]*',value),'INVALID_BUILD_ID')
    decision={'scope':ACCEPT,'sourceSha':meta['sourceSha'],'manifestSha256':manifest,
              'attestationArchiveSha256':attestation,'candidateArchiveSha256':candidate_digest,
              'ownerDecisionEvidenceSha256':owner_evidence,'buildRun':run,'buildAttempt':attempt,
              'predecessorRecordSha256':meta['predecessorRecordSha256'],
              'livePredecessor':meta['predecessor']['hostingReleaseIdentity'],'changedFiles':meta['changedFiles']}
    return d.sha(d.encode_json(decision))

def verify_candidate(lineage,record_raw,candidate,attestation_archive,source,changes,manifest,attestation,candidate_id,candidate_digest,run,attempt,owner_evidence,fingerprint):
    inputs=[lineage/name for name in ('base.zip','base-live.zip','base-attestation.zip','candidate.zip','attestation.zip','component.json')]
    for path in [*inputs,attestation_archive]:
        d.need(path.is_file() and not path.is_symlink() and path.stat().st_size<d.LIMIT,'INPUT_ARTIFACT_INVALID')
    expected,meta=s.compose_successor(record_raw,*(path.read_bytes() for path in inputs),source,changes)
    p.exact_files(candidate,expected)
    d.need(d.sha(expected['artifact.sha256'])==manifest,'ACCEPTED_MANIFEST_MISMATCH')
    att=s.bounded_json_zip(attestation_archive.read_bytes(),attestation,'scoped-landing-composite-attestation.json')
    required={'sourceSha':source,'manifestSha256':manifest,'releaseAuthorized':False,'independentVerification':'PASS',
              'predecessorArtifactId':meta['predecessor']['candidateArtifactId'],'replacementArtifactId':meta['replacement']['candidateArtifactId'],
              'predecessorRecordSha256':meta['predecessorRecordSha256'],'changedFiles':meta['changedFiles'],
              'buildRun':run,'buildAttempt':attempt,'candidateArtifactId':candidate_id,'candidateArchiveSha256':candidate_digest,
              'ownerCompositeAcceptance':'NOT_RECORDED','actualLiveCompositeAcceptance':'NOT_RUN','fullReleaseGateSatisfied':False}
    d.need(att==required and att['releaseAuthorized'] is False and att['fullReleaseGateSatisfied'] is False,'INDEPENDENT_SUCCESSOR_ATTESTATION_MISMATCH')
    d.need(fingerprint==authorization_fingerprint(meta,manifest,attestation,candidate_digest,owner_evidence,run,attempt),'OWNER_APPROVAL_FINGERPRINT_MISMATCH')
    old_receipt=s.scope_from_pinned_archive(inputs[0].read_bytes(),meta['predecessor']['candidateArtifactSha256'])
    prior=meta['predecessor'];old,_=d.read_archive(inputs[0].read_bytes(),{'source':prior['sourceSha'],'archiveSha256':prior['candidateArtifactSha256'],'manifestSha256':prior['manifestSha256'],'hostingConfigSha256':old_receipt['hostingConfigSha256']},d.LANDING_FILES|d.PROOF_FILES)
    return old,expected,meta

def require_owner(source):
    expected={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':'productionhome2022-hash/x-mood-platform',
              'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'productionhome2022-hash','GITHUB_TRIGGERING_ACTOR':'productionhome2022-hash',
              'GITHUB_SHA':source,'ACCEPTANCE':ACCEPT,'GITHUB_WORKFLOW_REF':'productionhome2022-hash/x-mood-platform/.github/workflows/scoped-landing-composite-successor-hosting.yml@refs/heads/main'}
    d.need(all(os.environ.get(k)==v for k,v in expected.items()),'OWNER_EXACT_SOURCE_REQUIRED')

def deploy_verified(old,expected,meta,identity,fetch,head,deploy):
    before=identity();d.need(before==meta['predecessor']['hostingReleaseIdentity'],'LIVE_PREDECESSOR_MISMATCH')
    before_proof=p.verify_live(old,fetch)
    d.need(identity()==before,'LIVE_PREDECESSOR_CHANGED')
    d.need(head()==meta['sourceSha'],'STALE_MAIN')
    deploy(expected)  # exactly one attempt; ambiguous exceptions propagate, never retry
    after=identity()
    d.need(after['channel']==before['channel'] and after['release']!=before['release'] and after['version']!=before['version'],'NEW_RELEASE_IDENTITY_NOT_PROVEN')
    after_proof=p.verify_live(expected,fetch)
    d.need(identity()==after,'LIVE_SUCCESSOR_CHANGED')
    return before,after,before_proof,after_proof

def actual_deploy(expected):
    with tempfile.TemporaryDirectory(prefix='xmood-composite-successor-deploy-') as staging:
        path=Path(staging)
        for name,data in expected.items():
            target=path/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
        alias=json.loads((ROOT/'.firebaserc').read_bytes())
        d.need(alias['targets'][p.PROJECT]['hosting']['branded']==[p.SITE],'BRANDED_TARGET_MISMATCH')
        (path/'.firebaserc').write_bytes(d.encode_json(alias))
        p.run_private(['firebase','deploy','--config','hosting.json','--only','hosting:branded','--project',p.PROJECT,'--non-interactive'],path)

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('mode',choices=('verify','publish'))
    for flag in ('lineage','candidate','attestation-archive','output'): parser.add_argument('--'+flag,type=Path,required=True)
    for flag in ('source','changes','manifest','attestation','candidate-id','candidate-digest','run','attempt','owner-evidence','fingerprint'): parser.add_argument('--'+flag,required=True)
    a=parser.parse_args()
    require_owner(a.source)
    d.need(not a.output.exists() and not a.output.is_symlink(),'OUTPUT_ALREADY_EXISTS')
    old,expected,meta=verify_candidate(a.lineage,s.RECORD.read_bytes(),a.candidate,a.attestation_archive,a.source,a.changes.split(','),a.manifest,a.attestation,a.candidate_id,a.candidate_digest,a.run,a.attempt,a.owner_evidence,a.fingerprint)
    if a.mode=='verify':
        print('EXACT_SUCCESSOR_APPROVAL_BINDING_AND_ARCHIVE_VERIFIED; NO_PROVIDER_ACCESS');return
    before,after,proof_before,proof_after=deploy_verified(old,expected,meta,lambda:p.current_identity(ROOT/'firebase.json'),p.public_fetch,
        lambda:subprocess.check_output(['gh','api','repos/productionhome2022-hash/x-mood-platform/commits/main','--jq','.sha'],text=True,cwd=ROOT).strip(),actual_deploy)
    report={'sourceSha':a.source,'manifestSha256':a.manifest,'ownerCompositeAcceptanceEvidenceSha256':a.owner_evidence,
            'attestationArchiveSha256':a.attestation,'predecessor':before,'successor':after,'before':proof_before,'after':proof_after,
            'changedFiles':meta['changedFiles'],'independentProofFilesPreserved':17,'actualUserDeviceAcceptance':'NOT_RUN',
            'accountAuthentication':'NOT_RUN','databaseAccess':'NONE','gatewayAcceptance':'NOT_RUN'}
    with a.output.open('xb') as f:f.write(d.encode_json(report))
    print('EXACT_COMPOSITE_SUCCESSOR_PUBLIC_BYTES_AND_HEADERS_VERIFIED')
if __name__=='__main__':
    try: main()
    except Exception:
        print('BLOCKED_SCOPED_COMPOSITE_SUCCESSOR_PUBLICATION')
        raise SystemExit(1)
