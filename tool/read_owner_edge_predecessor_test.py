import datetime as dt
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('meta',ROOT/'scripts/read-owner-edge-predecessor.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);r=m.r
SOURCE='a'*40;APPROVAL='b'*64;RUN='33';ATTEMPT='1'
ENV={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':m.REPO,
     'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'productionhome2022-hash','GITHUB_TRIGGERING_ACTOR':'productionhome2022-hash',
     'GITHUB_SHA':SOURCE,'GITHUB_RUN_ID':RUN,'GITHUB_RUN_ATTEMPT':ATTEMPT,'SCOPE':m.SCOPE,'GITHUB_WORKFLOW_REF':m.WORKFLOW}
class Metadata(unittest.TestCase):
    def row(self):return {'id':r.ID,'slug':r.SLUG,'status':'ACTIVE','version':7,'verify_jwt':True,'source_sha256':r.PRIOR_SOURCE,'ezbr_sha256':r.PRIOR_BUNDLE,'private_other_field':'must never emit'}
    def test_only_exact_sanitized_readback_unknown_current_version(self):
        v=m.receipt(self.row(),SOURCE,APPROVAL,RUN,ATTEMPT,dt.datetime(2026,12,30,12,tzinfo=dt.timezone.utc))
        self.assertEqual(v['provider']['version'],7);self.assertNotIn('private_other_field',v['provider']);self.assertEqual(v['observedAtUtc'],'2026-12-30T12:00:00Z')
        self.assertFalse(v['providerMutation']);self.assertFalse(v['proofActivation']);self.assertFalse(v['releaseAuthorized']);self.assertEqual(v['databaseAccess'],'NONE')
    def test_wrong_predecessor_or_missing_version_or_unapproved_binding(self):
        for field,val in [('id','foreign'),('source_sha256','a'*64),('ezbr_sha256',None),('version',None),('version',True),('verify_jwt',False)]:
            with self.assertRaises(ValueError):m.receipt({**self.row(),field:val},SOURCE,APPROVAL,RUN,ATTEMPT,dt.datetime.now(dt.timezone.utc))
        with self.assertRaises(ValueError):m.receipt(self.row(),SOURCE,'0'*64,RUN,ATTEMPT,dt.datetime.now(dt.timezone.utc))
    def test_unauthorized_owner_never_reads_provider(self):
        with tempfile.TemporaryDirectory() as t:
            argv=['script','--source',SOURCE,'--approval',APPROVAL,'--run',RUN,'--attempt',ATTEMPT,'--output',str(Path(t)/'output.json')]
            for k in ENV:
                with patch.dict(os.environ,{**ENV,k:'foreign'},clear=True),patch('sys.argv',argv),patch.object(r,'read_metadata') as read:
                    with self.assertRaises(ValueError):m.main()
                    read.assert_not_called()
            with patch.dict(os.environ,ENV,clear=True),patch('sys.argv',argv),patch.object(r,'read_metadata',return_value=self.row()) as read:
                m.main();read.assert_called_once_with()
            self.assertNotIn('private_other_field',(Path(t)/'output.json').read_text())
    def test_fixed_read_only_transport_and_workflow(self):
        w=(ROOT/'.github/workflows/scoped-owner-edge-predecessor-metadata.yml').read_text();helper=(ROOT/'scripts/verify-owner-identity-edge-readback.py').read_text()
        self.assertIn('workflow_dispatch:',w);self.assertNotIn('workflow_run:',w);self.assertEqual(w.count('secrets.'),1)
        self.assertTrue('XMOOD_SUPABASE_EDGE_METADATA_READ_PAT' in w and 'XMOOD_SUPABASE_EDGE_PROOF_DEPLOY_PAT' not in w)
        self.assertLess(w.index('verify_constitution_governance.py'),w.index('secrets.'))
        self.assertIn('NoRedirect',helper);self.assertIn('urllib.request.Request(URL,headers=',helper)
        self.assertNotIn('functions deploy',w);self.assertNotIn('id-token: write',w)
if __name__=='__main__':unittest.main()
