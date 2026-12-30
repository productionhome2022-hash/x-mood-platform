import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch,Mock
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
sys.path.insert(0,str(ROOT/'tool'))
from scoped_landing_composite_successor_test import Successor,zipfiles,SOURCE
spec=importlib.util.spec_from_file_location('publish',ROOT/'scripts/verify-scoped-composite-successor-publication.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
d=p.d

class SuccessorPublication(unittest.TestCase):
    def test_exact_owner_bound_reconstruction_and_negative_attestation(self):
        prior,args,_,_=Successor().fixture()
        with tempfile.TemporaryDirectory() as tmp,patch.object(p.s,'validate_composite_record',return_value=prior):
            root=Path(tmp);lineage=root/'lineage';lineage.mkdir();candidate=root/'candidate';candidate.mkdir()
            for name,data in zip(('base.zip','base-live.zip','base-attestation.zip','candidate.zip','attestation.zip','component.json'),args[1:7]):(lineage/name).write_bytes(data)
            expected,meta=p.s.compose_successor(*args,['landing.css'])
            for name,data in expected.items():
                f=candidate/name;f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(data)
            manifest=d.sha(expected['artifact.sha256']);digest='a'*64;owner='b'*64;run='11';attempt='1';id='99'
            att={'sourceSha':SOURCE,'manifestSha256':manifest,'releaseAuthorized':False,'independentVerification':'PASS',
                 'predecessorArtifactId':prior['candidateArtifactId'],'replacementArtifactId':meta['replacement']['candidateArtifactId'],
                 'predecessorRecordSha256':meta['predecessorRecordSha256'],'changedFiles':['landing.css'],'buildRun':run,'buildAttempt':attempt,
                 'candidateArtifactId':id,'candidateArchiveSha256':digest,'ownerCompositeAcceptance':'NOT_RECORDED','actualLiveCompositeAcceptance':'NOT_RUN','fullReleaseGateSatisfied':False}
            archive=root/'att.zip';archive.write_bytes(zipfiles({'scoped-landing-composite-attestation.json':d.encode_json(att)}));att_digest=d.sha(archive.read_bytes())
            fp=p.authorization_fingerprint(meta,manifest,att_digest,digest,owner,run,attempt)
            params=(lineage,args[0],candidate,archive,SOURCE,['landing.css'],manifest,att_digest,id,digest,run,attempt,owner,fp)
            self.assertEqual(p.verify_candidate(*params)[1],expected)
            for index in (6,7,8,9,10,11,12,13):
                bad=list(params);bad[index]='e'*64
                with self.assertRaises((ValueError,TypeError)):p.verify_candidate(*bad)
            (candidate/'site/landing.css').write_bytes(b'tampered')
            with self.assertRaisesRegex(ValueError,'CANDIDATE_BYTES_MISMATCH'):p.verify_candidate(*params)

    def test_owner_auth_not_just_fingerprint(self):
        with patch.dict('os.environ',{'ACCEPTANCE':p.ACCEPT},clear=True):
            with self.assertRaisesRegex(ValueError,'OWNER_EXACT_SOURCE_REQUIRED'):p.require_owner(SOURCE)
        complete={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_REPOSITORY':'productionhome2022-hash/x-mood-platform',
                  'GITHUB_REF':'refs/heads/main','GITHUB_ACTOR':'productionhome2022-hash','GITHUB_TRIGGERING_ACTOR':'productionhome2022-hash',
                  'GITHUB_SHA':SOURCE,'ACCEPTANCE':p.ACCEPT,'GITHUB_WORKFLOW_REF':'productionhome2022-hash/x-mood-platform/.github/workflows/scoped-landing-composite-successor-hosting.yml@refs/heads/main'}
        with patch.dict('os.environ',complete,clear=True):p.require_owner(SOURCE)
        for name in complete:
            with patch.dict('os.environ',{**complete,name:'foreign'},clear=True):
                with self.assertRaises(ValueError):p.require_owner(SOURCE)

    def test_live_predecessor_bytes_headers_current_head_and_no_retry(self):
        before={'channel':'one','release':'old','version':'old'};after={'channel':'one','release':'new','version':'new'}
        scope={'sourceSha':SOURCE,'predecessor':{'hostingReleaseIdentity':before}}
        for identities,head,proof in (([after],SOURCE,None),([before,after],SOURCE,None),([before,before],'foreign',None),([before],SOURCE,ValueError('bad headers'))):
            deploy=Mock()
            with patch.object(p.p,'verify_live',side_effect=proof,return_value={'proof':True}):
                with self.assertRaises(ValueError):p.deploy_verified({}, {},scope,Mock(side_effect=identities),Mock(),lambda:head,deploy)
            deploy.assert_not_called()
        deploy=Mock(side_effect=RuntimeError('ambiguous'))
        with patch.object(p.p,'verify_live',return_value={}):
            with self.assertRaises(RuntimeError):p.deploy_verified({}, {},scope,Mock(side_effect=[before,before]),Mock(),lambda:SOURCE,deploy)
        deploy.assert_called_once()
        deploy=Mock()
        with patch.object(p.p,'verify_live',side_effect=[{'before':True},{'after':True}]) as check:
            self.assertEqual(p.deploy_verified({}, {'exact':b'bytes'},scope,Mock(side_effect=[before,before,after,after]),Mock(),lambda:SOURCE,deploy),(before,after,{'before':True},{'after':True}))
            self.assertEqual(check.call_count,2)
        deploy.assert_called_once_with({'exact':b'bytes'})

    def test_manual_scoped_workflow_no_provider_credential_before_verified_artifact(self):
        w=(ROOT/'.github/workflows/scoped-landing-composite-successor-hosting.yml').read_text()
        self.assertIn('workflow_dispatch:',w);self.assertNotIn('workflow_run:',w)
        self.assertIn('owner_approval_fingerprint',w);self.assertIn('GITHUB_TRIGGERING_ACTOR',w)
        self.assertIn('scoped-landing-composite-successor-build.yml',w)
        self.assertIn('scoped-landing-composite-successor-lineage.sh',w)
        self.assertEqual(w.count('secrets.'),1)
        self.assertLess(w.index('publication.sh verify'),w.index('secrets.'))
        self.assertIn('x-mood-production-hosting-branded-site',w)
        self.assertNotIn('id-token: write',w)

if __name__=='__main__':unittest.main()
