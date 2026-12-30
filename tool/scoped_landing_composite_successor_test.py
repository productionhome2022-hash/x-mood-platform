import importlib.util
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
import zipfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
spec=importlib.util.spec_from_file_location('successor',ROOT/'scripts/build-scoped-landing-composite-successor.py')
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
d=s.d
SOURCE='a'*40
OLD='b'*40
def zipfiles(files):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,'w') as archive:
        for n,b in files.items():archive.writestr(n,b)
    return stream.getvalue()
def package(paths,source,scope,config,changed=(),extra=None):
    files={'site/'+n:n.encode('ascii')+(b'CHANGED' if n in changed else b'') for n in paths}
    files['hosting.json']=d.encode_json(config)
    meta={'scope':scope,'sourceSha':source,'releaseAuthorized':False,'hostingConfigSha256':d.sha(files['hosting.json']),
          'independentProofFilesPreserved':17,'ownerCompositeAcceptance':'NOT_RECORDED','actualLiveCompositeAcceptance':'NOT_RUN',
          'proofConfigurationRegenerated':False,'changedFiles':['landing.js'],'databaseAccess':'NONE',
          'actualProjectId':'mawda-app-2026','hostingTarget':'branded','site':'https://x-mood-platform.web.app/',
          'externalProviderAccess':'NONE_IN_ARTIFACT','protectedAccountAndServiceRoutes':'UNAVAILABLE',
          'files':[{'file':n,'sha256':d.sha(files['site/'+n]),'bytes':len(files['site/'+n])} for n in sorted(paths)]}
    files['scope.json']=d.encode_json(meta)
    files['artifact.sha256']=''.join(f'{d.sha(files[n])}  {n}\n' for n in sorted(files)).encode()
    if extra:files.update(extra)
    return zipfiles(files),d.sha(files['artifact.sha256']),files

class Successor(unittest.TestCase):
    def fixture(self,changed=('landing.css',),conflict=False,extra=None):
        headers=[{'source':'**','headers':[{'key':'Content-Security-Policy','value':'strict'}]},
                 {'source':'/security-appcheck-proof.html','headers':[]},
                 {'source':'/security-identity-proof.html','headers':[]}]
        old_config={'hosting':{'target':'branded','public':'site','headers':headers}}
        new_config={'hosting':{'target':'legacy' if conflict else 'branded','public':'site','headers':headers[:1]}}
        old,old_manifest,old_files=package(d.LANDING_FILES|d.PROOF_FILES,OLD,s.SCOPE,old_config)
        new,manifest,new_files=package(d.LANDING_FILES,SOURCE,s.PROOF_SCOPE,new_config,changed,extra)
        prior={'sourceSha':OLD,'manifestSha256':old_manifest,'candidateArtifactSha256':d.sha(old),'candidateArtifactId':'5',
               'buildRunId':'3','buildRunAttempt':'1','ownerCompositeAcceptanceEvidenceSha256':'c'*64,
               'predecessorHostingReleaseIdentity':{'old':'previous'},'hostingReleaseIdentity':{'new':'current'},
               'before':{'actualLiveIdenticalFiles':32},'after':{'actualLiveIdenticalFiles':32},'changedFiles':['landing.js']}
        att={'sourceSha':OLD,'manifestSha256':old_manifest,'buildRun':'3','buildAttempt':'1','candidateArtifactId':'5',
             'candidateArchiveSha256':d.sha(old),'releaseAuthorized':False,'independentVerification':'PASS',
             'ownerCompositeAcceptance':'NOT_RECORDED','actualLiveCompositeAcceptance':'NOT_RUN','fullReleaseGateSatisfied':False}
        old_att=zipfiles({'scoped-landing-composite-attestation.json':d.encode_json(att)})
        prior['attestationArtifactSha256']=d.sha(old_att)
        live={'sourceSha':OLD,'manifestSha256':old_manifest,'attestationArchiveSha256':d.sha(old_att),
              'ownerCompositeAcceptanceEvidenceSha256':'c'*64,'predecessor':prior['predecessorHostingReleaseIdentity'],
              'successor':prior['hostingReleaseIdentity'],'before':prior['before'],'after':prior['after'],'changedFiles':['landing.js'],
              'independentProofFilesPreserved':17,'actualUserDeviceAcceptance':'NOT_RUN','accountAuthentication':'NOT_RUN',
              'databaseAccess':'NONE','gatewayAcceptance':'NOT_RUN'}
        old_live=zipfiles({'composite-live-evidence.json':d.encode_json(live)})
        prior['liveEvidenceArtifactSha256']=d.sha(old_live)
        record=d.encode_json({'fixture':prior})
        new_att=zipfiles({'scoped-landing-attestation.json':d.encode_json({'schema':'xmood-landing-exact-evidence-v1',
             'scope':s.PROOF_SCOPE,'sourceSha':SOURCE,'buildRunId':'6','buildAttempt':'1','manifestSha256':manifest,
             'providerStateSha256':d.sha(record),'releaseAuthorized':False,'fullReleaseGateSatisfied':False,
             'actualPostDeployAcceptance':'NOT_RUN'})})
        component={'sourceSha':SOURCE,'buildRunId':'6','buildAttempt':'1','candidateArtifactId':'7',
                   'candidateArchiveSha256':d.sha(new),'manifestSha256':manifest,'attestationArtifactId':'8',
                   'attestationArchiveSha256':d.sha(new_att)}
        return prior,(record,old,old_live,old_att,new,new_att,d.encode_json(component),SOURCE),old_files,new_files

    def test_workflow_independently_retrieves_lineage_without_provider_credentials(self):
        w=(ROOT/'.github/workflows/scoped-landing-composite-successor-build.yml').read_text()
        helper=(ROOT/'scripts/scoped-landing-composite-successor-lineage.sh').read_text()
        self.assertIn('workflow_dispatch:',w)
        self.assertIn('BUILD_COMPOSITE_SUCCESSOR_NO_PUBLICATION',w)
        self.assertNotIn('workflow_run:',w)
        self.assertNotIn('secrets.',w)
        self.assertNotIn('FIREBASE_TOKEN',w+helper)
        self.assertNotIn('firebase deploy',w+helper)
        self.assertEqual(w.count('scripts/scoped-landing-composite-successor-lineage.sh'),2)
        self.assertEqual(w.count('scripts/build-scoped-landing-composite-successor.py'),2)
        self.assertIn('diff -r --no-dereference',w)
        self.assertIn('validate_composite_record',helper)
        self.assertIn('scoped-landing-verify-build-run.sh',helper)
        self.assertIn('verify_scoped_landing_release.py verify',helper)
        self.assertIn('Render and exercise desktop and mobile in actual isolated Chromium',helper)
        self.assertNotIn('18238873997',helper+w)
    def test_exact_delta_preserves_proof_bytes_and_three_header_configuration(self):
        prior,args,old,new=self.fixture(('landing.css','landing.js'))
        with patch.object(s,'validate_composite_record',return_value=prior):
            out,meta=s.compose_successor(*args,['landing.js','landing.css'])
        self.assertEqual(len(out),35);self.assertEqual(meta['changedFiles'],['landing.css','landing.js'])
        self.assertEqual(meta['preservedFiles'],30);self.assertFalse(meta['releaseAuthorized'])
        self.assertEqual(out['hosting.json'],old['hosting.json'])
        for n in d.PROOF_FILES:self.assertEqual(out['site/'+n],old['site/'+n])
        self.assertEqual(out['site/landing.css'],new['site/landing.css'])
        self.assertEqual(meta['predecessorRecordSha256'],d.sha(args[0]))

    def test_undeclared_proof_changes_or_noop_never_create_successor(self):
        for changed,allowed in [((),['landing.css']),(('landing.css',),['landing.js']),
                                (('landing.css',),['landing.css','security-identity-proof.html']),
                                (('landing.css',),['landing.css','landing.css'])]:
            prior,args,_,_=self.fixture(changed)
            with patch.object(s,'validate_composite_record',return_value=prior):
                with self.assertRaises(ValueError):s.compose_successor(*args,allowed)

    def test_wrong_archive_or_config_or_attestation_denied(self):
        prior,args,_,_=self.fixture(conflict=True)
        with patch.object(s,'validate_composite_record',return_value=prior):
            with self.assertRaisesRegex(ValueError,'HOSTING_CONFIG_CHANGE_FORBIDDEN'):s.compose_successor(*args,['landing.css'])
        prior,args,_,_=self.fixture(extra={'site/security-identity-proof.html':b'x'})
        with patch.object(s,'validate_composite_record',return_value=prior):
            with self.assertRaises(ValueError):s.compose_successor(*args,['landing.css'])
        prior,args,_,_=self.fixture()
        for index in (1,2,3,4,5):
            modified=list(args);modified[index]+=b'x'
            with patch.object(s,'validate_composite_record',return_value=prior):
                with self.assertRaises(ValueError):s.compose_successor(*modified,['landing.css'])
        modified=list(args);modified[7]=OLD
        with patch.object(s,'validate_composite_record',return_value=prior):
            with self.assertRaises(ValueError):s.compose_successor(*modified,['landing.css'])

if __name__=='__main__':unittest.main()
