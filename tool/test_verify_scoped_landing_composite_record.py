import json
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from scoped_composite_live_record import STATE, SUCCESSOR, PREDECESSOR, validate_composite_record, active_hosting_identity

class CompositeRecord(unittest.TestCase):
    def record(self):
        return json.loads((ROOT/'scripts/landing-only/verified-provider-state.json').read_text())
    def test_exact_current_composite_does_not_replace_historical_landing(self):
        row=self.record()
        self.assertEqual(row['newSiteState'],STATE)
        self.assertEqual(row['siteStateObservedAtUtc'],'2026-12-30T01:53:40Z')
        self.assertEqual(row['scopedLiveReleaseEvidence']['hostingReleaseIdentity']['release'].rsplit('/',1)[1],'1798595580887000')
        actual=validate_composite_record(row)
        self.assertEqual(actual['predecessorHostingReleaseIdentity'],PREDECESSOR)
        self.assertEqual(active_hosting_identity(row),SUCCESSOR)
        self.assertEqual(actual['actualUserDeviceAcceptance'],'NOT_RUN')
        self.assertEqual(actual['accountAuthentication'],'NOT_RUN')
        self.assertEqual(actual['databaseAccess'],'NONE')
    def test_reject_relabelled_composite_or_historical_fallback(self):
        row=self.record();row['newSiteState']='SCOPED_LANDING_LIVE_VERIFIED'
        with self.assertRaises(ValueError): active_hosting_identity(row)
        row=self.record();del row['scopedCompositeLiveReleaseEvidence']
        with self.assertRaises(ValueError): active_hosting_identity(row)
    def test_reject_fake_success_changed_resource_or_acceptance(self):
        for key,value in [('manifestSha256','a'*64),('ownerCompositeAcceptanceEvidenceSha256','b'*64),
                          ('actualUserDeviceAcceptance','PASS'),('databaseAccess','GENERAL'),
                          ('changedFiles',['landing.js','landing.css']),('hostingReleaseIdentity',PREDECESSOR),
                          ('after',{'actualLiveIdenticalFiles':15,'allConfiguredHeadersExact':True,'protectedRoutes':'404'})]:
            with self.subTest(key=key):
                row=self.record();row['scopedCompositeLiveReleaseEvidence'][key]=value
                with self.assertRaises(ValueError): validate_composite_record(row)
    def test_old_automatic_lane_is_explicitly_not_applicable_and_manual_publication_denied(self):
        auto=(ROOT/'.github/workflows/scoped-landing-build.yml').read_text()
        self.assertIn('STANDALONE_LANDING_LANE_NOT_APPLICABLE_COMPOSITE_ACTIVE; NO_ARTIFACT_OR_RELEASE_CANDIDATE; CURRENT_LIVE_STATE_NOT_CHECKED',auto)
        self.assertIn('validate_composite_record',auto)
        publish=(ROOT/'.github/workflows/scoped-landing-hosting.yml').read_text()
        self.assertIn('BLOCKED_STANDALONE_LANDING_SUPERSEDED_BY_COMPOSITE',publish)
        self.assertLess(publish.index('BLOCKED_STANDALONE_LANDING_SUPERSEDED_BY_COMPOSITE'),publish.index('FIREBASE_TOKEN:'))
        for name in ('scoped-app-check-proof-hosting.yml','scoped-owner-identity-proof-web-hosting.yml','scoped-landing-composite-hosting.yml'):
            workflow=(ROOT/'.github/workflows'/name).read_text()
            self.assertLess(workflow.index('BLOCKED_HISTORICAL_PREDECESSOR_SUPERSEDED_BY_COMPOSITE'),workflow.index('FIREBASE_TOKEN:'))
        predecessor=(ROOT/'scripts/scoped-landing-verified-predecessor.sh').read_text()
        self.assertIn('has("scopedCompositeLiveReleaseEvidence")|not',predecessor)
if __name__=='__main__':unittest.main()
