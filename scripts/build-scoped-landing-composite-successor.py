"""Build only: advance the current composite without touching its proof files.

GitHub run/attempt/artifact provenance is a mandatory independent workflow
precondition. This module validates exact bytes and never publishes, contacts
providers, mints credentials, or trusts a caller to select the predecessor.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path
import re
import stat
import zipfile

from scoped_composite_live_record import validate_composite_record

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('composite', ROOT/'scripts/build-scoped-landing-composite.py')
d=importlib.util.module_from_spec(spec);spec.loader.exec_module(d)
RECORD=ROOT/'scripts/landing-only/verified-provider-state.json'
SCOPE='PUBLIC_LANDING_PWA_COMPOSITE_REPLACEMENT_ONLY'
PROOF_SCOPE='PUBLIC_LANDING_PWA_INSTALL_ONLY'
SMALL_LIMIT=65536

def bounded_json_zip(raw,digest,name):
    d.need(len(raw)<SMALL_LIMIT and d.sha(raw)==digest,'EVIDENCE_ARCHIVE_DIGEST_MISMATCH')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        entries=z.infolist()
        d.need(len(entries)==1 and entries[0].filename==name and
               stat.S_IFMT(entries[0].external_attr>>16) in (0,stat.S_IFREG) and
               entries[0].file_size<SMALL_LIMIT,'EVIDENCE_ARCHIVE_SCOPE_MISMATCH')
        return json.loads(z.read(entries[0]))

def scope_from_pinned_archive(raw,digest):
    d.need(len(raw)<d.LIMIT and d.sha(raw)==digest,'ARCHIVE_DIGEST_MISMATCH')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        entries=[i for i in z.infolist() if i.filename=='scope.json']
        d.need(len(entries)==1 and entries[0].file_size<SMALL_LIMIT and
               stat.S_IFMT(entries[0].external_attr>>16) in (0,stat.S_IFREG),'RECEIPT_SCOPE_MISMATCH')
        scope=json.loads(z.read(entries[0]))
    d.need(isinstance(scope,dict) and isinstance(scope.get('hostingConfigSha256'),str) and
           re.fullmatch('[a-f0-9]{64}',scope['hostingConfigSha256']),'RECEIPT_SCOPE_MISMATCH')
    return scope

def component_metadata(raw):
    value=json.loads(raw)
    fields={'sourceSha','buildRunId','buildAttempt','candidateArtifactId','candidateArchiveSha256',
            'manifestSha256','attestationArtifactId','attestationArchiveSha256'}
    d.need(isinstance(value,dict) and set(value)==fields,'COMPONENT_LINEAGE_FIELDS_INVALID')
    for k in ('buildRunId','buildAttempt','candidateArtifactId','attestationArtifactId'):
        d.need(isinstance(value[k],str) and re.fullmatch('[1-9][0-9]*',value[k]),'COMPONENT_ID_INVALID')
    d.need(isinstance(value['sourceSha'],str) and re.fullmatch('[a-f0-9]{40}',value['sourceSha']),'COMPONENT_SOURCE_INVALID')
    for k in ('candidateArchiveSha256','manifestSha256','attestationArchiveSha256'):
        d.need(isinstance(value[k],str) and re.fullmatch('[a-f0-9]{64}',value[k]),'COMPONENT_DIGEST_INVALID')
    return value

def verified_predecessor_evidence(record_evidence,live_zip,attestation_zip):
    e=record_evidence
    live=bounded_json_zip(live_zip,e['liveEvidenceArtifactSha256'],'composite-live-evidence.json')
    expected={
        'sourceSha':e['sourceSha'],'manifestSha256':e['manifestSha256'],
        'attestationArchiveSha256':e['attestationArtifactSha256'],
        'ownerCompositeAcceptanceEvidenceSha256':e['ownerCompositeAcceptanceEvidenceSha256'],
        'predecessor':e['predecessorHostingReleaseIdentity'],'successor':e['hostingReleaseIdentity'],
        'before':e['before'],'after':e['after'],'changedFiles':e['changedFiles'],
        'independentProofFilesPreserved':17,'actualUserDeviceAcceptance':'NOT_RUN',
        'accountAuthentication':'NOT_RUN','databaseAccess':'NONE','gatewayAcceptance':'NOT_RUN',
    }
    d.need(live==expected,'PREDECESSOR_LIVE_EVIDENCE_MISMATCH')
    att=bounded_json_zip(attestation_zip,e['attestationArtifactSha256'],'scoped-landing-composite-attestation.json')
    d.need(att['sourceSha']==e['sourceSha'] and att['manifestSha256']==e['manifestSha256'] and
           str(att['buildRun'])==e['buildRunId'] and str(att['buildAttempt'])==e['buildRunAttempt'] and
           str(att['candidateArtifactId'])==e['candidateArtifactId'] and
           att['candidateArchiveSha256']==e['candidateArtifactSha256'] and
           att['releaseAuthorized'] is False and att['independentVerification']=='PASS' and
           att['ownerCompositeAcceptance']=='NOT_RECORDED' and att['actualLiveCompositeAcceptance']=='NOT_RUN' and
           att['fullReleaseGateSatisfied'] is False,'PREDECESSOR_ATTESTATION_MISMATCH')

def compose_successor(record_raw,old_zip,old_live_zip,old_attestation_zip,new_zip,new_attestation_zip,component_raw,source,requested):
    row=json.loads(record_raw);prior=validate_composite_record(row)
    component=component_metadata(component_raw)
    d.need(re.fullmatch('[a-f0-9]{40}',source) and component['sourceSha']==source
           and source!=prior['sourceSha'],'EXACT_COMPONENT_SOURCE_MISMATCH')
    d.need(isinstance(requested,list) and bool(requested) and all(isinstance(n,str) and n in d.LANDING_FILES for n in requested)
           and len(requested)==len(set(requested)),'LANDING_CHANGE_ALLOWLIST_INVALID')
    verified_predecessor_evidence(prior,old_live_zip,old_attestation_zip)
    old_receipt=scope_from_pinned_archive(old_zip,prior['candidateArtifactSha256'])
    old_lineage={'source':prior['sourceSha'],'archiveSha256':prior['candidateArtifactSha256'],
                 'manifestSha256':prior['manifestSha256'],'hostingConfigSha256':old_receipt['hostingConfigSha256']}
    previous,base_scope=d.read_archive(old_zip,old_lineage,d.LANDING_FILES|d.PROOF_FILES)
    d.need(base_scope['scope']==SCOPE and base_scope['independentProofFilesPreserved']==17 and
           base_scope['ownerCompositeAcceptance']=='NOT_RECORDED' and base_scope['actualLiveCompositeAcceptance']=='NOT_RUN' and
           base_scope['proofConfigurationRegenerated'] is False and base_scope['changedFiles']==prior['changedFiles'] and
           base_scope['databaseAccess']=='NONE','PREDECESSOR_SCOPE_MISMATCH')
    candidate=bounded_json_zip(new_attestation_zip,component['attestationArchiveSha256'],'scoped-landing-attestation.json')
    d.need(candidate.get('schema')=='xmood-landing-exact-evidence-v1' and candidate.get('scope')==PROOF_SCOPE and
           candidate.get('sourceSha')==source and candidate.get('buildRunId')==component['buildRunId'] and
           candidate.get('buildAttempt')==component['buildAttempt'] and candidate.get('manifestSha256')==component['manifestSha256'] and
           candidate.get('providerStateSha256')==d.sha(record_raw) and candidate.get('releaseAuthorized') is False and
           candidate.get('fullReleaseGateSatisfied') is False and candidate.get('actualPostDeployAcceptance')=='NOT_RUN',
           'COMPONENT_INDEPENDENT_RECEIPT_MISMATCH')
    receipt=scope_from_pinned_archive(new_zip,component['candidateArchiveSha256'])
    new_lineage={'source':source,'archiveSha256':component['candidateArchiveSha256'],
                 'manifestSha256':component['manifestSha256'],'hostingConfigSha256':receipt['hostingConfigSha256']}
    landing,scope=d.read_archive(new_zip,new_lineage,d.LANDING_FILES)
    d.need(scope['scope']==PROOF_SCOPE and scope.get('actualProjectId')=='mawda-app-2026' and
           scope.get('hostingTarget')=='branded' and scope.get('site')=='https://x-mood-platform.web.app/' and
           scope.get('externalProviderAccess')=='NONE_IN_ARTIFACT' and
           scope.get('protectedAccountAndServiceRoutes')=='UNAVAILABLE','REPLACEMENT_SCOPE_MISMATCH')
    old_config=json.loads(previous['hosting.json']);new_config=json.loads(landing['hosting.json'])
    d.need(set(old_config)=={'hosting'} and set(new_config)=={'hosting'},'HOSTING_CONFIG_SCOPE_INVALID')
    a,b=old_config['hosting'],new_config['hosting']
    d.need(a.get('target')=='branded' and a.get('public')=='site' and len(a['headers'])==3 and len(b['headers'])==1 and
           a['headers'][0]==b['headers'][0] and a['headers'][1]['source']=='/security-appcheck-proof.html' and
           a['headers'][2]['source']=='/security-identity-proof.html' and
           {k:v for k,v in a.items() if k!='headers'}=={k:v for k,v in b.items() if k!='headers'},'HOSTING_CONFIG_CHANGE_FORBIDDEN')
    delta={n for n in d.LANDING_FILES if previous['site/'+n]!=landing['site/'+n]}
    d.need(delta==set(requested),'EXACT_LANDING_CHANGE_ALLOWLIST_MISMATCH')
    out={'hosting.json':previous['hosting.json']}
    for n in sorted(d.LANDING_FILES|d.PROOF_FILES):
        out['site/'+n]=(landing if n in delta else previous)['site/'+n]
    meta={'scope':SCOPE,'sourceSha':source,'predecessorRecordSha256':d.sha(record_raw),'predecessor':prior,
          'replacement':component,'changedFiles':sorted(delta),'preservedFiles':32-len(delta),
          'independentProofFilesPreserved':17,'hostingConfigSha256':d.sha(out['hosting.json']),
          'proofConfigurationRegenerated':False,'releaseAuthorized':False,'ownerCompositeAcceptance':'NOT_RECORDED',
          'actualLiveCompositeAcceptance':'NOT_RUN','accountAuthentication':'NOT_RUN','databaseAccess':'NONE',
          'gatewayAcceptance':'NOT_RUN','protectedRoutes':'REQUIRES_LIVE_VERIFICATION',
          'files':[{'file':n[5:],'sha256':d.sha(b),'bytes':len(b)} for n,b in sorted(out.items()) if n.startswith('site/')]}
    out['scope.json']=d.encode_json(meta)
    out['artifact.sha256']=''.join(f'{d.sha(out[n])}  {n}\n' for n in sorted(out)).encode()
    return out,meta

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('predecessor','previous-live','previous-attestation','landing','landing-attestation','component','out'):
        parser.add_argument('--'+key,type=Path,required=True)
    parser.add_argument('--source',required=True)
    parser.add_argument('--allow-changes',required=True,help='Exact comma-separated relative landing paths')
    args=parser.parse_args()
    d.need(args.out.is_absolute() and not args.out.exists() and not args.out.is_symlink(),'NEW_ABSOLUTE_OUTPUT_REQUIRED')
    paths=(args.predecessor,args.previous_live,args.previous_attestation,args.landing,args.landing_attestation,args.component)
    for p in paths:
        d.need(p.is_file() and not p.is_symlink() and p.stat().st_size<d.LIMIT,'INPUT_ARTIFACT_INVALID')
    out,meta=compose_successor(RECORD.read_bytes(),*(p.read_bytes() for p in paths),args.source,args.allow_changes.split(','))
    args.out.mkdir(mode=0o700)
    for name,data in out.items():
        p=args.out/name;p.parent.mkdir(parents=True,exist_ok=True)
        with p.open('xb') as f:f.write(data)
    print(json.dumps({'scope':SCOPE,'sourceSha':args.source,'manifestSha256':d.sha(out['artifact.sha256']),
                      'changedFiles':meta['changedFiles'],'files':len(meta['files']),
                      'releaseAuthorized':False},sort_keys=True))

if __name__=='__main__':main()
