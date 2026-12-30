"""Public-byte/evidence verification and one exact Hosting publication entrypoint."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('composite', ROOT/'scripts/build-scoped-landing-composite.py')
d = importlib.util.module_from_spec(spec)
spec.loader.exec_module(d)
ORIGIN = 'https://x-mood-platform.web.app'
DENIED = ('/login', '/members', '/api/account', '/main.dart.js')
PROJECT = 'mawda-app-2026'
SITE = 'x-mood-platform'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def exact_files(directory, expected):
    actual = set()
    for path in directory.rglob('*'):
        d.need(not path.is_symlink() and (path.is_dir() or path.is_file()), 'UNSAFE_CANDIDATE_NODE')
        if path.is_file():
            actual.add(path.relative_to(directory).as_posix())
    d.need(actual == set(expected), 'CANDIDATE_SCOPE_MISMATCH')
    for name in expected:
        p = directory/name
        d.need(p.stat().st_size == len(expected[name]) and p.read_bytes() == expected[name],
               'CANDIDATE_BYTES_MISMATCH')

def verify_evidence(raw):
    d.need(len(raw) < 30000 and d.sha(raw) == d.BASE['publicationEvidenceSha256'], 'PREVIOUS_EVIDENCE_DIGEST_MISMATCH')
    import io
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names = z.namelist()
        d.need(len(names) == 3 and set(names) == {'channels-before.json','channels-after.json','proof-live-check.json'}, 'PREVIOUS_EVIDENCE_SCOPE_MISMATCH')
        response = json.loads(z.read('channels-after.json'))
        d.need(identity(response) == {k:d.BASE[k] for k in ('channel','release','version')}, 'PREVIOUS_EVIDENCE_IDENTITY_MISMATCH')
        proof = json.loads(z.read('proof-live-check.json'))
        d.need(proof == {'mode':'after','actualLiveIdenticalFiles':32,'protectedRoutes':'404',
                         'accountAuthentication':'NOT_RUN','databaseAccess':'NONE','realAppCheck':'NOT_RUN',
                         'gatewayAcceptance':'NOT_RUN'}, 'PREVIOUS_EVIDENCE_READBACK_MISMATCH')

def identity(value):
    rows = value.get('result',{}).get('channels')
    d.need(isinstance(rows,list) and len(rows)==1 and isinstance(rows[0],dict), 'CHANNEL_COUNT_MISMATCH')
    channel = rows[0]
    release = channel.get('release')
    version = release.get('version') if isinstance(release,dict) else None
    d.need(isinstance(version,dict) and channel.get('name') == d.BASE['channel'], 'CHANNEL_IDENTITY_MISMATCH')
    rn,vn=release.get('name'),version.get('name')
    d.need(isinstance(rn,str) and re.fullmatch(re.escape(d.BASE['channel'])+r'/releases/[0-9]{16}',rn)
           and isinstance(vn,str) and re.fullmatch(r'projects/mawda-app-2026/sites/x-mood-platform/versions/[a-f0-9]{16}',vn),
           'RELEASE_IDENTITY_MISMATCH')
    return {'channel':channel['name'],'release':rn,'version':vn}

def verify_live(files, fetch):
    config=json.loads(files['hosting.json'])['hosting']
    d.need(len(config['headers'])==3, 'HOSTING_HEADER_SCOPE_MISMATCH')
    routes={('/' if n=='site/index.html' else '/'+n[5:]): b for n,b in files.items() if n.startswith('site/')}
    d.need(len(routes)==32, 'LIVE_FILE_COUNT_MISMATCH')
    for route, expected in routes.items():
        status,body,headers=fetch(route,len(expected))
        d.need(status==200 and body==expected,'LIVE_BYTES_MISMATCH')
        required={}
        for rule in config['headers']:
            if rule['source'] in ('**',route):
                required.update({r['key'].lower():r['value'] for r in rule['headers']})
        for key,value in required.items():
            d.need(headers.get(key)==value,'LIVE_SECURITY_HEADER_MISMATCH')
    for route in DENIED:
        status,_,_=fetch(route,0)
        d.need(status==404,'PROTECTED_ROUTE_NOT_DENIED')
    return {'actualLiveIdenticalFiles':32,'allConfiguredHeadersExact':True,'protectedRoutes':'404'}

def public_fetch(route, maximum):
    d.need(re.fullmatch(r'/[A-Za-z0-9._/-]*',route) and '..' not in route.split('/'),'INVALID_PUBLIC_ROUTE')
    opener=urllib.request.build_opener(NoRedirect(),urllib.request.ProxyHandler({}))
    request=urllib.request.Request(ORIGIN+route,headers={'Cache-Control':'no-cache','Accept-Encoding':'identity'})
    try:
        with opener.open(request,timeout=25) as response:
            d.need(response.geturl()==ORIGIN+route, 'PUBLIC_REDIRECT_REFUSED')
            return response.status,response.read(maximum+1),{k.lower():v for k,v in response.headers.items()}
    except urllib.error.HTTPError as error:
        # Never inspect arbitrary error bodies, cookies or headers.
        return error.code,b'',{}

def run_private(argv,cwd,timeout=600,expected_json=False):
    # Existing protected credential remains solely in this subprocess environment.
    # No token argv, raw CLI logging, debug artifacts, generic admin credentials.
    env={k:os.environ[k] for k in ('PATH','FIREBASE_TOKEN') if k in os.environ}
    d.need(bool(env.get('FIREBASE_TOKEN')), 'EXISTING_CREDENTIAL_MISSING')
    with tempfile.TemporaryDirectory(prefix='xmood-composite-cli-') as home:
        env.update({'HOME':home,'XDG_CONFIG_HOME':home,'CI':'true'})
        result=subprocess.run(argv,cwd=cwd,env=env,capture_output=True,timeout=timeout,check=False)
        d.need(result.returncode==0,'FIREBASE_CLI_FAILED_NO_RAW_OUTPUT')
        if expected_json:
            value=json.loads(result.stdout)
            d.need(value.get('status')=='success','FIREBASE_CLI_RESPONSE_INVALID')
            return value

def current_identity(config):
    with tempfile.TemporaryDirectory(prefix='xmood-composite-read-') as cwd:
        sites=run_private(['firebase','hosting:sites:list','--project',PROJECT,'--non-interactive','--json'],cwd,90,True)
        rows=sites.get('result',{}).get('sites')
        d.need(isinstance(rows,list) and sum(1 for r in rows if isinstance(r,dict) and r.get('name') in
               {f'projects/{PROJECT}/sites/{SITE}',f'projects/697303475139/sites/{SITE}'})==1,'SITE_IDENTITY_MISMATCH')
        channels=run_private(['firebase','hosting:channel:list','--site',SITE,'--project',PROJECT,'--non-interactive',
                             '--json','--config',str(config)],cwd,90,True)
        return identity(channels)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('verify','publish'))
    for flag in ('predecessor','landing','publication-evidence','candidate','output'):
        parser.add_argument('--'+flag,type=Path,required=True)
    parser.add_argument('--source',required=True)
    parser.add_argument('--manifest',required=True)
    parser.add_argument('--owner-evidence',required=True)
    parser.add_argument('--attestation-digest',required=True)
    args=parser.parse_args()
    for digest in (args.manifest,args.owner_evidence,args.attestation_digest):
        d.need(re.fullmatch('[a-f0-9]{64}',digest),'INVALID_ACCEPTANCE_DIGEST')
    old_raw=args.predecessor.read_bytes()
    expected,meta=d.compose(old_raw,args.landing.read_bytes(),args.source)
    verify_evidence(args.publication_evidence.read_bytes())
    d.need(d.sha(expected['artifact.sha256'])==args.manifest,'ACCEPTED_MANIFEST_MISMATCH')
    exact_files(args.candidate,expected)
    if args.mode=='verify':
        print('EXACT_COMPOSITE_AND_PREDECESSOR_EVIDENCE_VERIFIED')
        return
    # Owner dispatch and GitHub artifact evidence gates are required by the
    # workflow, not inferred from this script's ability to invoke the CLI.
    d.need(os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('GITHUB_EVENT_NAME')=='workflow_dispatch'
           and os.environ.get('GITHUB_REPOSITORY')=='productionhome2022-hash/x-mood-platform'
           and os.environ.get('GITHUB_REF')=='refs/heads/main'
           and os.environ.get('GITHUB_ACTOR')=='productionhome2022-hash'
           and os.environ.get('GITHUB_TRIGGERING_ACTOR')=='productionhome2022-hash'
           and os.environ.get('GITHUB_SHA')==args.source
           and os.environ.get('ACCEPTANCE')=='ACCEPT_EXACT_COMPOSITE_LANDING_JS_ONLY','OWNER_EXACT_SOURCE_REQUIRED')
    d.need(not args.output.exists() and not args.output.is_symlink(),'OUTPUT_ALREADY_EXISTS')
    previous,_=d.read_archive(old_raw,d.BASE,d.LANDING_FILES|d.PROOF_FILES)
    config=ROOT/'firebase.json'
    before=current_identity(config)
    d.need(before=={k:d.BASE[k] for k in ('channel','release','version')},'LIVE_PREDECESSOR_MISMATCH')
    previous_readback=verify_live(previous,public_fetch)
    # Check live pointer again, before the one mutation. No retry on ambiguous result.
    d.need(current_identity(config)==before,'LIVE_PREDECESSOR_CHANGED')
    # Fresh exact-main interlock uses only read-only GitHub token in parent process.
    head=subprocess.check_output(['gh','api','repos/productionhome2022-hash/x-mood-platform/commits/main','--jq','.sha'],
                                 text=True,cwd=ROOT).strip()
    d.need(head==args.source,'STALE_MAIN')
    exact_files(args.candidate,expected)
    with tempfile.TemporaryDirectory(prefix='xmood-composite-deploy-') as staging:
        path=Path(staging)
        for name,data in expected.items():
            target=path/name
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(data)
        alias=json.loads((ROOT/'.firebaserc').read_bytes())
        d.need(alias['targets'][PROJECT]['hosting']['branded']==[SITE],'BRANDED_TARGET_MISMATCH')
        (path/'.firebaserc').write_bytes(d.encode_json(alias))
        run_private(['firebase','deploy','--config','hosting.json','--only','hosting:branded','--project',PROJECT,'--non-interactive'],path)
    after=current_identity(config)
    d.need(after['channel']==before['channel'] and after['release']!=before['release']
           and after['version']!=before['version'],'NEW_RELEASE_IDENTITY_NOT_PROVEN')
    readback=verify_live(expected,public_fetch)
    d.need(current_identity(config)==after,'LIVE_SUCCESSOR_CHANGED')
    report={'sourceSha':args.source,'manifestSha256':args.manifest,
            'ownerCompositeAcceptanceEvidenceSha256':args.owner_evidence,'attestationArchiveSha256':args.attestation_digest,
            'predecessor':before,'successor':after,'before':previous_readback,'after':readback,
            'changedFiles':meta['changedFiles'],'independentProofFilesPreserved':17,
            'actualUserDeviceAcceptance':'NOT_RUN','accountAuthentication':'NOT_RUN',
            'databaseAccess':'NONE','gatewayAcceptance':'NOT_RUN'}
    with args.output.open('xb') as f:
        f.write(d.encode_json(report))
    print('EXACT_COMPOSITE_PUBLIC_BYTES_AND_HEADERS_VERIFIED')

if __name__=='__main__':
    try:
        main()
    except Exception:
        # No raw provider exception, URLs, credential or content leak.
        print('BLOCKED_SCOPED_COMPOSITE_PUBLICATION')
        raise SystemExit(1)
