"""Release only the tested, explicitly approved connection/session repair."""
import argparse, hashlib, importlib.util, json, os, re, shutil, subprocess, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('prior',ROOT/'scripts/landing-authority/release.py')
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)
p=prior.p
BEFORE={
 'channel':'projects/mawda-app-2026/sites/x-mood-platform/channels/live',
 'release':'projects/mawda-app-2026/sites/x-mood-platform/channels/live/releases/1798717847802000',
 'version':'projects/mawda-app-2026/sites/x-mood-platform/versions/b14101ca89677aee'}
def need(x,m):
 if not x: raise ValueError(m)
def fingerprint(source,scope,run,attempt,artifact,digest):
 need(re.fullmatch('[a-f0-9]{40}',source) and re.fullmatch('[a-f0-9]{64}',scope) and re.fullmatch('[a-f0-9]{64}',digest)
  and all(re.fullmatch('[1-9][0-9]*',x) for x in (run,attempt,artifact)),'INPUT')
 return prior.sha(prior.encode({'scope':'LANDING_CONNECTION_SESSION_REPAIR_V1','source':source,
  'scopeSha256':scope,'buildRun':run,'buildAttempt':attempt,'artifactId':artifact,
  'artifactSha256':digest,'predecessor':BEFORE}))
def main():
 ap=argparse.ArgumentParser()
 for n in ('source','scope','run','attempt','artifact','digest','approval'):ap.add_argument('--'+n,required=True)
 ap.add_argument('--candidate',type=Path,required=True)
 ap.add_argument('--fingerprint-only',action='store_true');x=ap.parse_args()
 fp=fingerprint(x.source,x.scope,x.run,x.attempt,x.artifact,x.digest)
 if x.fingerprint_only:print(fp);return
 need(os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('GITHUB_EVENT_NAME')=='workflow_dispatch'
  and os.environ.get('GITHUB_REPOSITORY')=='productionhome2022-hash/x-mood-platform'
  and os.environ.get('GITHUB_REF')=='refs/heads/main' and os.environ.get('GITHUB_SHA')==x.source
  and os.environ.get('GITHUB_ACTOR')=='productionhome2022-hash'
  and os.environ.get('GITHUB_TRIGGERING_ACTOR')=='productionhome2022-hash'
  and os.environ.get('GITHUB_WORKFLOW_REF')=='productionhome2022-hash/x-mood-platform/.github/workflows/landing-connection-release.yml@refs/heads/main','OWNER_DISPATCH')
 need(fp==x.approval,'EXACT_APPROVAL')
 need(prior.sha((x.candidate/'scope.json').read_bytes())==x.scope,'SCOPE_HASH')
 subprocess.run(['node',str(ROOT/'scripts/landing-connection-repair/verify.mjs'),str(x.candidate),x.source],check=True)
 head=subprocess.check_output(['gh','api','repos/productionhome2022-hash/x-mood-platform/commits/main','--jq','.sha'],text=True).strip()
 need(head==x.source,'STALE_MAIN')
 need(p.current_identity(ROOT/'firebase.json')==BEFORE,'LIVE_PREDECESSOR_CHANGED')
 with tempfile.TemporaryDirectory(prefix='xmood-connection-') as d:
  target=Path(d)
  # Check every currently served file against the pinned predecessor.
  shutil.copyfile(x.candidate/'before-scope.json',target/'scope.json')
  shutil.copyfile(x.candidate/'hosting.json',target/'hosting.json')
  prior.verify_site(target)
  need(p.current_identity(ROOT/'firebase.json')==BEFORE,'LIVE_PREDECESSOR_CHANGED')
  shutil.copytree(x.candidate/'site',target/'site')
  alias=json.loads((ROOT/'.firebaserc').read_bytes())
  need(alias['targets'][p.PROJECT]['hosting']['branded']==[p.SITE],'TARGET')
  (target/'.firebaserc').write_bytes(prior.encode(alias))
  p.run_private(['firebase','deploy','--config','hosting.json','--only','hosting:branded','--project',p.PROJECT,'--non-interactive'],target)
 after=p.current_identity(ROOT/'firebase.json')
 need(after['version']!=BEFORE['version'] and after['release']!=BEFORE['release'],'RELEASE_ID')
 prior.verify_site(x.candidate)
 need(p.current_identity(ROOT/'firebase.json')==after,'LIVE_CHANGED')
 print(json.dumps({'source':x.source,'scope':x.scope,'before':BEFORE,'after':after,'liveBytesVerified':len(json.loads((x.candidate/'scope.json').read_bytes())['files']),'realUserSignIn':'NOT_RUN'},sort_keys=True))
if __name__=='__main__':main()
