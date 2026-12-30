import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('publication',ROOT/'scripts/verify-scoped-composite-publication.py')
p=importlib.util.module_from_spec(spec); spec.loader.exec_module(p)


class Publication(unittest.TestCase):
    def files(self):
        names=p.d.LANDING_FILES|p.d.PROOF_FILES
        result={'site/'+n:n.encode() for n in names}
        rules=[{'source':'**','headers':[{'key':'Content-Security-Policy','value':'strict'},{'key':'Cache-Control','value':'no-store'}]},
               {'source':'/security-appcheck-proof.html','headers':[{'key':'Content-Security-Policy','value':'appcheck'}]},
               {'source':'/security-identity-proof.html','headers':[{'key':'Content-Security-Policy','value':'owner'}]}]
        result['hosting.json']=p.d.encode_json({'hosting':{'headers':rules}})
        return result

    def fake_fetch(self,files,wrong_path=None,wrong_header=None,wrong_denial=None):
        def fetch(route,maximum):
            if route in p.DENIED:
                self.assertEqual(maximum,0)
                return (200 if route==wrong_denial else 404),b'',{}
            name='site/index.html' if route=='/' else 'site'+route
            data=files[name]
            headers={'content-security-policy':'appcheck' if route=='/security-appcheck-proof.html'
                     else 'owner' if route=='/security-identity-proof.html' else 'strict','cache-control':'no-store'}
            if route==wrong_header: headers['content-security-policy']='weakened'
            return 200,data if route!=wrong_path else b'different',headers
        return fetch

    def test_exact_32_files_and_proof_headers(self):
        files=self.files()
        proof=p.verify_live(files,self.fake_fetch(files))
        self.assertEqual(proof,{'actualLiveIdenticalFiles':32,'allConfiguredHeadersExact':True,'protectedRoutes':'404'})

    def test_proof_file_header_or_protected_route_change_blocks(self):
        files=self.files()
        for key in ('wrong_path','wrong_header','wrong_denial'):
            route='/security-identity-proof/provider-config.mjs' if key=='wrong_path' else '/security-appcheck-proof.html' if key=='wrong_header' else '/login'
            with self.subTest(key=key):
                with self.assertRaises(ValueError):
                    p.verify_live(files,self.fake_fetch(files,**{key:route}))

    def test_exact_identity_requires_one_channel_and_strict_ids(self):
        b=p.d.BASE
        row={'name':b['channel'],'release':{'name':b['release'],'version':{'name':b['version']}}}
        self.assertEqual(p.identity({'result':{'channels':[row]}}),{k:b[k] for k in ('channel','release','version')})
        with self.assertRaises(ValueError): p.identity({'result':{'channels':[row,row]}})
        row['release']['version']['name']='projects/foreign/sites/x-mood-platform/versions/72553d07d1e6bda4'
        with self.assertRaises(ValueError): p.identity({'result':{'channels':[row]}})

    def test_exact_files_no_extra_or_changed_data(self):
        files={'a':b'actual'}
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); (root/'a').write_bytes(b'actual')
            p.exact_files(root,files)
            (root/'a').write_bytes(b'wrong')
            with self.assertRaises(ValueError): p.exact_files(root,files)
            (root/'a').write_bytes(b'actual');(root/'extra').write_bytes(b'content')
            with self.assertRaises(ValueError):p.exact_files(root,files)

    def test_pinned_cli_exact_metadata_shape_and_paths(self):
        b=p.d.BASE
        site_response={'status':'success','result':{'sites':[{'name':'projects/mawda-app-2026/sites/x-mood-platform'}]}}
        channel_response={'status':'success','result':{'channels':[{'name':b['channel'],'release':{'name':b['release'],'version':{'name':b['version']}}}]}}
        with patch.object(p,'run_private',side_effect=[site_response,channel_response]) as run:
            self.assertEqual(p.current_identity(ROOT/'firebase.json'),{k:b[k] for k in ('channel','release','version')})
            self.assertEqual(run.call_args_list[0].args[0],['firebase','hosting:sites:list','--project',p.PROJECT,'--non-interactive','--json'])
            self.assertEqual(run.call_args_list[1].args[0],['firebase','hosting:channel:list','--site',p.SITE,'--project',p.PROJECT,'--non-interactive','--json','--config',str(ROOT/'firebase.json')])

    def test_publication_workflow_only_owner_manual_and_scoped(self):
        text=(ROOT/'.github/workflows/scoped-landing-composite-hosting.yml').read_text()
        self.assertIn('workflow_dispatch:',text)
        self.assertNotIn('workflow_run:',text)
        self.assertIn('ACCEPT_EXACT_COMPOSITE_LANDING_JS_ONLY',text)
        self.assertIn('test "$GITHUB_TRIGGERING_ACTOR" = productionhome2022-hash',text)
        self.assertIn('Independent scoped landing composite verification',text)
        self.assertIn('Independently re-download exact lineage and verify composite determinism; no release authority',text)
        self.assertEqual(text.count('secrets.'),1)
        self.assertNotIn('id-token: write',text)
        code=(ROOT/'scripts/verify-scoped-composite-publication.py').read_text()
        self.assertEqual(code.count("['firebase','deploy'"),1)
        self.assertIn("'--only','hosting:branded'",code)
        self.assertNotIn("'--token'",code)

if __name__=='__main__': unittest.main()
