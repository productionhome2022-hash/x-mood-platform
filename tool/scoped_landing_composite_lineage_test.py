import copy
import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch

ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('lineage',ROOT/'scripts/verify-scoped-composite-lineage.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Lineage(unittest.TestCase):
    def run_fixture(self, rid):
        sha,path,event,expected=m.RUNS[rid]
        run={'id':rid,'run_attempt':1,'head_sha':sha,'head_branch':'main','path':path,'event':event or 'workflow_run',
             'status':'completed','conclusion':'success','repository':{'full_name':m.REPO},
             'actor':{'login':m.OWNER},'triggering_actor':{'login':m.OWNER}}
        rows=[{'id':i,'name':name,'run_id':rid,'run_attempt':1,'head_sha':sha,'status':'completed','conclusion':'success',
               'steps':[{'name':step,'status':'completed','conclusion':'success'} for step in steps]} for i,(name,steps) in expected.items()]
        return run,{'total_count':len(rows),'jobs':rows}

    def test_exact_run_attempt_actor_sha_job_steps(self):
        for rid in m.RUNS:
            run,jobs=self.run_fixture(rid)
            m.verify_run(rid,run,jobs)
            for field,value in [('run_attempt',2),('head_sha','a'*40),('head_branch','feature'),('path','foreign.yml'),('conclusion','failure'),('actor',{'login':'other'}),('triggering_actor',{'login':'other'})]:
                with self.subTest(rid=rid,field=field),self.assertRaises(ValueError):
                    m.verify_run(rid,{**run,field:value},jobs)
            for field,value in [('id',1),('conclusion','cancelled'),('run_attempt',2),('head_sha','b'*40)]:
                bad=copy.deepcopy(jobs);bad['jobs'][0][field]=value
                with self.assertRaises(ValueError):m.verify_run(rid,run,bad)
            bad=copy.deepcopy(jobs);bad['jobs'][0]['steps'][0]['conclusion']='skipped'
            with self.assertRaises(ValueError):m.verify_run(rid,run,bad)
            bad=copy.deepcopy(jobs);bad['jobs'][0]['steps'].append(bad['jobs'][0]['steps'][0])
            with self.assertRaises(ValueError):m.verify_run(rid,run,bad)

    def test_exact_artifact_digest_and_metadata(self):
        raw=b'synthetic archive no actual provider data'
        aid,run,sha,prefix,_=m.ARTIFACTS['base']
        digest=m.sha(raw)
        row={'id':aid,'name':f'{prefix}-{sha}-{run}-1','expired':False,'digest':'sha256:'+digest,
             'workflow_run':{'id':run,'head_sha':sha}}
        with tempfile.TemporaryDirectory() as d:
            f=pathlib.Path(d)/'archive';f.write_bytes(raw)
            with patch.dict(m.ARTIFACTS,{'base':(aid,run,sha,prefix,digest)}):
                m.verify_artifact('base',row,f)
                for field,value in [('id',1),('expired',True),('digest','sha256:'+'1'*64),('workflow_run',{'id':run,'head_sha':'a'*40})]:
                    with self.assertRaises(ValueError):m.verify_artifact('base',{**row,field:value},f)
                f.write_bytes(b'changed')
                with self.assertRaises(ValueError):m.verify_artifact('base',row,f)

    def test_manual_build_only_scope_and_independent_reverification(self):
        w=(ROOT/'.github/workflows/scoped-landing-composite-build.yml').read_text()
        sh=(ROOT/'scripts/scoped-landing-composite-lineage.sh').read_text()
        self.assertIn('workflow_dispatch:',w)
        self.assertNotIn('workflow_run:',w)
        self.assertNotIn('secrets.',w)
        self.assertNotIn('id-token: write',w)
        self.assertNotIn('firebase deploy',w+sh)
        self.assertEqual(w.count('bash scripts/scoped-landing-composite-lineage.sh'),2)
        self.assertEqual(w.count('fetch-depth: 0'),2)
        self.assertIn('diff -r --no-dereference',w)
        self.assertIn('ownerCompositeAcceptance:"NOT_RECORDED"',w)
        self.assertIn('releaseAuthorized:false',w)
        self.assertIn('git diff --quiet "$component" "$sha"',sh)
        self.assertIn('scripts/landing-only web assets .firebaserc firebase.json firestore.rules',sh)
        self.assertIn('git merge-base --is-ancestor "$component" "$sha"',sh)
        self.assertIn('scripts/verify_constitution_governance.py',sh)
        self.assertIn('actions/workflows/constitution-governance.yml/runs?head_sha=$sha&event=push',sh)
        self.assertIn('Verify supreme constitution and lifecycle alignment',sh)
        self.assertIn('scripts/scoped-landing-verify-build-run.sh',sh)

if __name__=='__main__':unittest.main()
