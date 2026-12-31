"""Scoped Hosting release; requires owner-dispatched exact artifact fingerprint."""
import argparse, hashlib, importlib.util, json, os, re, shutil, subprocess, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('previous',ROOT/'scripts/verify-scoped-composite-publication.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
def need(value,code):
    if not value: raise ValueError(code)
def sha(data): return hashlib.sha256(data).hexdigest()
def encode(value): return (json.dumps(value,sort_keys=True,separators=(',',':'))+'\n').encode()
def predecessor():
    return json.loads((ROOT/'scripts/landing-only/verified-provider-state.json').read_bytes())['scopedCompositeLiveReleaseEvidence']['hostingReleaseIdentity']
def fingerprint(source,scope,run,attempt,artifact,digest):
    need(re.fullmatch('[a-f0-9]{40}',source) and re.fullmatch('[a-f0-9]{64}',scope)
         and re.fullmatch('[a-f0-9]{64}',digest) and all(re.fullmatch('[1-9][0-9]*',x) for x in (run,attempt,artifact)),'INVALID_FINGERPRINT_INPUT')
    return sha(encode({'scope':'EMAIL_AUTH_BASIC_PROFILE_ONLY','source':source,'scopeSha256':scope,
        'buildRun':run,'buildAttempt':attempt,'artifactId':artifact,'artifactSha256':digest,'predecessor':predecessor()}))
def verify_site(directory,old=False):
    if old:
        files=json.loads((ROOT/'scripts/landing-auth/predecessor-files.json').read_bytes())
        hosting=json.loads(subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(require('./scripts/app-check-proof/build.cjs').hosting))"],cwd=ROOT))
        identity=json.loads(subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(require('./tool/security_identity_proof/assemble.cjs').headers))"],cwd=ROOT))
        hosting['hosting']['headers']+=identity
    else:
        scope=json.loads((directory/'scope.json').read_bytes())
        files=scope['files'];hosting=json.loads((directory/'hosting.json').read_bytes())
    for name,want in files.items():
        route='/' if name=='index.html' else '/'+name
        status,body,headers=p.public_fetch(route,32*1024*1024)
        need(status==200 and sha(body)==want,'LIVE_BYTES:'+name)
        required={}
        for rule in hosting['hosting']['headers']:
            if rule['source'] in ('**',route):
                required.update({h['key'].lower():h['value'] for h in rule['headers']})
        need(all(headers.get(k)==v for k,v in required.items()),'LIVE_HEADERS:'+name)
    for route in p.DENIED:
        status,_,_=p.public_fetch(route,0);need(status==404,'PROTECTED_ROUTE:'+route)
def main():
    a=argparse.ArgumentParser()
    for name in ('source','scope','run','attempt','artifact','digest','approval'):a.add_argument('--'+name,required=True)
    a.add_argument('--candidate',type=Path,required=True);a.add_argument('--fingerprint-only',action='store_true')
    x=a.parse_args()
    fp=fingerprint(x.source,x.scope,x.run,x.attempt,x.artifact,x.digest)
    if x.fingerprint_only: print(fp);return
    expected={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch',
       'GITHUB_REPOSITORY':'productionhome2022-hash/x-mood-platform','GITHUB_REF':'refs/heads/main',
       'GITHUB_ACTOR':'productionhome2022-hash','GITHUB_TRIGGERING_ACTOR':'productionhome2022-hash',
       'GITHUB_SHA':x.source,'GITHUB_WORKFLOW_REF':'productionhome2022-hash/x-mood-platform/.github/workflows/landing-email-auth-release.yml@refs/heads/main'}
    need(all(os.environ.get(k)==v for k,v in expected.items()),'OWNER_DISPATCH_REQUIRED')
    need(fp==x.approval,'EXACT_APPROVAL_FINGERPRINT_REQUIRED')
    need(sha((x.candidate/'scope.json').read_bytes())==x.scope,'SCOPE_DIGEST')
    subprocess.run(['node',str(ROOT/'scripts/landing-auth/verify.mjs'),str(x.candidate),x.source],check=True)
    before=p.current_identity(ROOT/'firebase.json');need(before==predecessor(),'LIVE_PREDECESSOR_CHANGED')
    verify_site(x.candidate,True)
    need(p.current_identity(ROOT/'firebase.json')==before,'LIVE_PREDECESSOR_CHANGED')
    head=subprocess.check_output(['gh','api','repos/productionhome2022-hash/x-mood-platform/commits/main','--jq','.sha'],text=True).strip()
    need(head==x.source,'STALE_MAIN')
    with tempfile.TemporaryDirectory(prefix='xmood-email-release-') as temp:
        target=Path(temp);shutil.copytree(x.candidate/'site',target/'site')
        shutil.copyfile(x.candidate/'hosting.json',target/'hosting.json')
        alias=json.loads((ROOT/'.firebaserc').read_bytes())
        need(alias['targets'][p.PROJECT]['hosting']['branded']==[p.SITE],'TARGET_MISMATCH')
        (target/'.firebaserc').write_bytes(encode(alias))
        p.run_private(['firebase','deploy','--config','hosting.json','--only','hosting:branded','--project',p.PROJECT,'--non-interactive'],target)
    after=p.current_identity(ROOT/'firebase.json')
    need(after['channel']==before['channel'] and after['version']!=before['version'] and after['release']!=before['release'],'RELEASE_IDENTITY')
    verify_site(x.candidate)
    need(p.current_identity(ROOT/'firebase.json')==after,'LIVE_RELEASE_CHANGED')
    print(json.dumps({'sourceSha':x.source,'scopeSha256':x.scope,'before':before,'after':after,
      'liveBytesVerified':34,'realUserSignIn':'NOT_RUN','ownerPrivileges':'NOT_GRANTED'},sort_keys=True))
if __name__=='__main__': main()
