"""Bounded private Management API readback and exact downloaded code check.
No deployment, secret API, account access, database, or credential output.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import urllib.request

PROJECT='wlhgbskmmrqlhcksomwm'
SLUG='firebase-identity-proof'
ID='7549dcb2-aba2-4594-a165-f0acecebbd6d'
URL=f'https://api.supabase.com/v1/projects/{PROJECT}/functions/{SLUG}'
PRIOR_SOURCE='3fd9feae38fb73cecf9580ad1672862d4ec383bfc3c1b71207392bc2c18dead7'
PRIOR_BUNDLE='1690173fb57a32b3f7e100df77972bb98c529f16d3eefa6d498b94cee7269136'
SOURCE_FILES={'firebase-identity-proof/index.ts','_shared/google-firebase-public-keys.mjs',
              '_shared/verified-callable-boundary.mjs','_shared/supabase-firebase-identity-proof-candidate.mjs',
              '_shared/supabase-identity-proof-runtime.mjs'}
def need(ok,reason):
    if not ok: raise ValueError(reason)
def sha(b):return hashlib.sha256(b).hexdigest()
def hex64(x):return isinstance(x,str) and re.fullmatch('[a-f0-9]{64}',x) is not None
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def metadata(value):
    need(isinstance(value,dict) and value.get('id')==ID and value.get('slug')==SLUG and value.get('status')=='ACTIVE' and value.get('verify_jwt') is True,'FUNCTION_SCOPE_MISMATCH')
    need(type(value.get('version')) is int and value['version']>0 and hex64(value.get('source_sha256')) and hex64(value.get('ezbr_sha256')),'FUNCTION_DIGEST_OR_VERSION_MISSING')
    return {k:value[k] for k in ('id','slug','status','version','verify_jwt','source_sha256','ezbr_sha256')}

def check_previous(row,version):
    row=metadata(row)
    need(row['version']==version and row['source_sha256']==PRIOR_SOURCE and row['ezbr_sha256']==PRIOR_BUNDLE,'EXACT_PREDECESSOR_MISMATCH')
    return row

def check_successor(before,after,version):
    before=check_previous(before,version);after=metadata(after)
    need(after['version']==before['version']+1 and after['source_sha256']!=before['source_sha256'] and after['ezbr_sha256']!=before['ezbr_sha256'],'EXACT_SUCCESSOR_CHANGE_UNPROVEN')
    return after

def read_metadata():
    token=os.environ.get('SUPABASE_ACCESS_TOKEN','')
    need(token.startswith('sbp_fc') and '\r' not in token and '\n' not in token,'SCOPED_TOKEN_REQUIRED')
    opener=urllib.request.build_opener(NoRedirect(),urllib.request.ProxyHandler({}))
    request=urllib.request.Request(URL,headers={'Authorization':'Bearer '+token,'Accept':'application/json'})
    with opener.open(request,timeout=20) as response:
        need(response.status==200 and response.geturl()==URL and response.headers.get_content_type()=='application/json','METADATA_RESPONSE_INVALID')
        raw=response.read(65537);need(len(raw)<=65536,'METADATA_RESPONSE_OVERSIZED')
        return metadata(json.loads(raw))

def exact_source(approved,downloaded):
    # Compare exact source module bytes, never execute downloaded code. The
    # upstream metadata validates Verify JWT, since download is not config proof.
    approved=approved/'supabase/functions'; downloaded=downloaded/'supabase/functions'
    for folder in (approved,downloaded):
        need(folder.is_dir() and not folder.is_symlink() and not folder.parent.is_symlink(),'SOURCE_ROOT_MISSING')
        actual=set()
        for path in folder.rglob('*'):
            need(not path.is_symlink() and (path.is_dir() or path.is_file()),'SOURCE_NODE_UNSAFE')
            if path.is_file(): actual.add(path.relative_to(folder).as_posix())
        need(actual==SOURCE_FILES,'SOURCE_FILE_SET_MISMATCH')
    for name in SOURCE_FILES:
        a,b=approved/name,downloaded/name
        need(a.stat().st_size==b.stat().st_size and a.stat().st_size<65536 and a.read_bytes()==b.read_bytes(),'DEPLOYED_SOURCE_BYTES_MISMATCH')
    return {'exactDeployedSourceFiles':len(SOURCE_FILES),'sourceByteReadback':'EXACT','databaseAccess':'NONE','iamGrants':'NONE'}

def write(path,value):
    with path.open('x') as out:json.dump(value,out,sort_keys=True)
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('mode',choices=('before','after','source'))
    ap.add_argument('--expected-version',type=int);ap.add_argument('--before',type=Path);ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--approved',type=Path);ap.add_argument('--downloaded',type=Path)
    a=ap.parse_args()
    if a.mode=='before':write(a.output,check_previous(read_metadata(),a.expected_version))
    if a.mode=='after':write(a.output,check_successor(json.loads(a.before.read_text()),read_metadata(),a.expected_version))
    if a.mode=='source':write(a.output,exact_source(a.approved,a.downloaded))
    print('OWNER_EDGE_READBACK_EXACT; NO_SOURCE_OR_TOKEN_OUTPUT')
if __name__=='__main__':
    try:main()
    except Exception:
        print('BLOCKED_OWNER_EDGE_READBACK')
        raise SystemExit(1)
