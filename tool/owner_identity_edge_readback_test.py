import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('r',ROOT/'scripts/verify-owner-identity-edge-readback.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
class Readback(unittest.TestCase):
    def old(self):return {'id':r.ID,'slug':r.SLUG,'status':'ACTIVE','version':3,'verify_jwt':True,'source_sha256':r.PRIOR_SOURCE,'ezbr_sha256':r.PRIOR_BUNDLE}
    def new(self):return {**self.old(),'version':4,'source_sha256':'a'*64,'ezbr_sha256':'b'*64}
    def test_exact_metadata_and_one_version_increment(self):
        self.assertEqual(r.check_previous(self.old(),3),self.old());self.assertEqual(r.check_successor(self.old(),self.new(),3),self.new())
        for name,value in [('id','foreign'),('slug','wrong'),('status','INACTIVE'),('verify_jwt',False),('verify_jwt',1),('version',True),('version',5),('version',3),('source_sha256',None),('source_sha256',r.PRIOR_SOURCE),('ezbr_sha256','bad'),('ezbr_sha256',r.PRIOR_BUNDLE)]:
            with self.subTest(name=name,value=value),self.assertRaises(ValueError):r.check_successor(self.old(),{**self.new(),name:value},3)
        with self.assertRaises(ValueError):r.check_previous(self.old(),4)
    def test_exact_sources_missing_tampered_extra_and_symlink(self):
        with tempfile.TemporaryDirectory() as t:
            a,b=Path(t)/'a',Path(t)/'b'
            for root in (a,b):
                for name in r.SOURCE_FILES:
                    p=root/'supabase/functions'/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(name.encode())
            self.assertEqual(r.exact_source(a,b)['exactDeployedSourceFiles'],5)
            target=b/'supabase/functions/firebase-identity-proof/index.ts';target.write_bytes(b'wrong')
            with self.assertRaisesRegex(ValueError,'DEPLOYED_SOURCE_BYTES_MISMATCH'):r.exact_source(a,b)
            target.unlink()
            with self.assertRaisesRegex(ValueError,'SOURCE_FILE_SET_MISMATCH'):r.exact_source(a,b)
            target.symlink_to(a/'supabase/functions/firebase-identity-proof/index.ts')
            with self.assertRaisesRegex(ValueError,'SOURCE_NODE_UNSAFE'):r.exact_source(a,b)
            target.unlink();target.write_bytes(b'firebase-identity-proof/index.ts');(target.parent/'extra.ts').write_bytes(b'extra')
            with self.assertRaisesRegex(ValueError,'SOURCE_FILE_SET_MISMATCH'):r.exact_source(a,b)
    def test_no_genuine_provider_read_without_scoped_token(self):
        with patch.dict('os.environ',{'SUPABASE_ACCESS_TOKEN':'invalid'},clear=True),patch.object(r.urllib.request,'build_opener') as opener:
            with self.assertRaises(ValueError):r.read_metadata()
            opener.assert_not_called()
    def test_workflow_readback_and_default_deny_interlocks(self):
        w=(ROOT/'.github/workflows/scoped-owner-identity-proof-edge.yml').read_text()
        self.assertIn('PREDECESSOR_VERSION',w);self.assertEqual(w.count('functions deploy firebase-identity-proof'),1)
        self.assertIn('functions download firebase-identity-proof',w);self.assertNotIn('--no-verify-jwt',w)
        self.assertLess(w.index('[[ "$status" == 404 ]]'),w.index('functions deploy firebase-identity-proof'))
        self.assertLess(w.index('readback.py before'),w.index('functions deploy firebase-identity-proof'))
        self.assertLess(w.index('functions download firebase-identity-proof'),w.index('readback.py source'))
        self.assertIn('cmp -s',w);self.assertIn('disabled_branded_and_foreign_preflight 404',w)
        self.assertEqual(w.count('secrets.'),1)
        self.assertNotIn('secret set',w);self.assertNotIn('supabase link',w)
if __name__=='__main__':unittest.main()
