"""Read exact existing owner proof metadata, without provider mutation."""
import argparse
import datetime as dt
import importlib.util
import json
import os
from pathlib import Path
import re

spec=importlib.util.spec_from_file_location('owner_readback',Path(__file__).with_name('verify-owner-identity-edge-readback.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
SCOPE='READ_ONLY_OWNER_EDGE_PREDECESSOR_METADATA'
REPO='productionhome2022-hash/x-mood-platform'
WORKFLOW=REPO+'/.github/workflows/scoped-owner-edge-predecessor-metadata.yml@refs/heads/main'
def binding(source,approval,run,attempt):
    r.need(re.fullmatch('[a-f0-9]{40}',source) and r.hex64(approval) and approval!='0'*64,'INVALID_APPROVAL_BINDING')
    r.need(re.fullmatch('[1-9][0-9]*',run) and re.fullmatch('[1-9][0-9]*',attempt),'INVALID_RUN_BINDING')

def require_owner(source,approval,run,attempt):
    binding(source,approval,run,attempt)
    expected={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':REPO,
              'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'productionhome2022-hash','GITHUB_TRIGGERING_ACTOR':'productionhome2022-hash',
              'GITHUB_SHA':source,'GITHUB_RUN_ID':run,'GITHUB_RUN_ATTEMPT':attempt,'SCOPE':SCOPE,'GITHUB_WORKFLOW_REF':WORKFLOW}
    r.need(all(os.environ.get(k)==v for k,v in expected.items()),'OWNER_EXACT_SOURCE_REQUIRED')

def receipt(row,source,approval,run,attempt,observed):
    binding(source,approval,run,attempt)
    row=r.metadata(row)
    r.need(isinstance(observed,dt.datetime) and observed.tzinfo is not None,'OBSERVATION_TIME_REQUIRED')
    # The version is unknown before the read; do not assume historical version.
    # Exact original reviewed source and bundle must remain, otherwise deny.
    r.check_previous(row,row['version'])
    return {'scope':SCOPE,'sourceSha':source,'approvalEvidenceSha256':approval,'runId':run,'runAttempt':attempt,
            'observedAtUtc':observed.astimezone(dt.timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z'),
            'provider':{'projectRef':r.PROJECT,**row},'predecessorIdentityMatched':True,
            'providerMutation':False,'databaseAccess':'NONE','iamGrants':'NONE','proofActivation':False,
            'actualUserDeviceAcceptance':'NOT_RUN','releaseAuthorized':False}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for flag in ('source','approval','run','attempt'):ap.add_argument('--'+flag,required=True)
    ap.add_argument('--output',type=Path,required=True);a=ap.parse_args()
    require_owner(a.source,a.approval,a.run,a.attempt)
    r.need(not a.output.exists() and not a.output.is_symlink(),'OUTPUT_ALREADY_EXISTS')
    # Exactly one fixed GET; no retry, CLI, secrets API or data lookup.
    result=receipt(r.read_metadata(),a.source,a.approval,a.run,a.attempt,dt.datetime.now(dt.timezone.utc))
    with a.output.open('x') as out:json.dump(result,out,sort_keys=True)
    print('OWNER_EDGE_PREDECESSOR_METADATA_VERIFIED; READ_ONLY; NO_RELEASE_AUTHORITY')
if __name__=='__main__':
    try:main()
    except Exception:
        print('BLOCKED_OWNER_EDGE_PREDECESSOR_METADATA')
        raise SystemExit(1)
