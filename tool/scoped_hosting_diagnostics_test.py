import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('diagnostics', ROOT / 'scripts/scoped_hosting_diagnostics.py')
d = importlib.util.module_from_spec(spec)
spec.loader.exec_module(d)

class Diagnostics(unittest.TestCase):
    def test_categories_do_not_emit_provider_text(self):
        for phrase, category in [
            ('HTTP 401 authentication error', 'AUTHENTICATION_REJECTED'),
            ('HTTP 403 permission_denied', 'PERMISSION_OR_POLICY_DENIED'),
            ('HTTP 429 quota exceeded', 'QUOTA_OR_RATE_LIMIT'),
            ('HTTP 404 not_found', 'RESOURCE_NOT_FOUND'),
            ('Not in a Firebase project directory (could not locate firebase.json)', 'FIREBASE_CONFIG_MISSING'),
            ('could not find channels for site "x-mood-platform"', 'RESOURCE_NOT_FOUND'),
            ('HTTP 503', 'PROVIDER_OR_TRANSPORT_FAILURE'),
            ('unrecognized reason', 'UNCLASSIFIED_CLI_FAILURE')]:
            with self.subTest(category=category):
                with patch.object(d.subprocess, 'run', return_value=subprocess.CompletedProcess([], 1, b'opaque-token-secret', phrase.encode())):
                    out = io.StringIO()
                    with contextlib.redirect_stdout(out):
                        self.assertIsNone(d.query('sites', '/tmp'))
                    self.assertEqual(out.getvalue(), f'HOSTING_DIAGNOSTIC stage=sites result={category}\n')
                    self.assertNotIn('secret', out.getvalue())

    def test_pinned_cli_json_error_envelope(self):
        for phrase, category in [
            ('Not in a Firebase project directory (could not locate firebase.json)', 'FIREBASE_CONFIG_MISSING'),
            ('could not find channels for site "x-mood-platform"', 'RESOURCE_NOT_FOUND'),
        ]:
            with self.subTest(category=category):
                raw = json.dumps({'status': 'error', 'error': phrase}).encode()
                self.assertEqual(d.classify(raw, b'', 1), category)

    def test_malformed_success_response_fails_closed(self):
        self.assertEqual(d.classify(b'not JSON', b'', 0), 'UNEXPECTED_CLI_RESPONSE')
        self.assertEqual(d.classify(b'{"status":"error"}', b'', 0), 'UNEXPECTED_CLI_RESPONSE')
        self.assertEqual(d.classify(b'{"status":"success"}', b'', 0), 'OK')

    def test_site_and_channel_are_exact_not_any_resource(self):
        site = next(iter(d.SITE_NAMES))
        raw = lambda x: json.dumps(x).encode()
        self.assertTrue(d.check_sites(raw({'result': [{'name': site}]})))
        self.assertFalse(d.check_sites(raw({'result': [{'name': site}, {'name': site}]})))
        self.assertFalse(d.check_sites(raw({'result': [{'name': 'projects/another/sites/x-mood-platform'}]})))
        self.assertFalse(d.check_sites(raw({'result': [{'name': []}]})))
        expected = json.loads((ROOT / 'scripts/landing-only/verified-provider-state.json').read_text())['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
        channel = {'name': expected['channel'], 'release': {'name': expected['release'], 'version': {'name': expected['version']}}}
        self.assertTrue(d.check_channels(raw({'result': {'channels': [channel]}}), expected))
        self.assertFalse(d.check_channels(raw({'result': {'channels': [channel, channel]}}), expected))
        channel['release']['version']['name'] += '-wrong'
        self.assertFalse(d.check_channels(raw({'result': {'channels': [channel]}}), expected))


    def test_mismatch_diagnostics_normalize_without_gate_bypass(self):
        expected = json.loads((ROOT / 'scripts/landing-only/verified-provider-state.json').read_text())['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
        channel = {'name': expected['channel'].replace(d.PROJECT, '697303475139'),
                   'updateTime': '2026-12-30T01:52:00.123456789Z',
                   'release': {'name': expected['release'].replace('projects/' + d.PROJECT + '/', ''),
                               'releaseTime': '2026-12-30T01:52:00Z',
                               'version': {'name': expected['version'].replace(d.PROJECT, '697303475139')},
                               'releaseUser': {'email': 'SENSITIVE@example.org'}}}
        preview = {'name': f'projects/{d.PROJECT}/sites/{d.SITE}/channels/private-preview-secret'}
        raw = json.dumps({'result': {'channels': [channel, preview]}}).encode()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            d.diagnose_channels(raw, expected)
        self.assertIn('channel_count result=2', out.getvalue())
        self.assertIn('live_channel_count result=1', out.getvalue())
        for field in ('channel', 'release', 'version'):
            self.assertIn(f'observed_{field}_identity result=EQUIVALENT_NAME_FORMAT', out.getvalue())
        self.assertIn('2026-12-30T01:52:00.123456789Z', out.getvalue())
        self.assertNotIn('private-preview-secret', out.getvalue())
        self.assertNotIn('SENSITIVE', out.getvalue())
        self.assertFalse(d.check_channels(raw, expected))

    def test_mismatch_diagnostics_changed_ids_and_malformed_fields(self):
        expected = json.loads((ROOT / 'scripts/landing-only/verified-provider-state.json').read_text())['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
        channel = {'name': expected['channel'], 'updateTime': '2026-02-31T01:52:00Z',
                   'release': {'name': expected['release'].rsplit('/', 1)[0] + '/1798595580999999',
                               'releaseTime': 'password-sensitive',
                               'version': {'name': expected['version'].rsplit('/', 1)[0] + '/abcdabcdabcdabcd'}}}
        def diagnose(channels):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                d.diagnose_channels(json.dumps({'result': {'channels': channels}}).encode(), expected)
            return out.getvalue()
        text = diagnose([channel])
        self.assertIn('observed_release_identity result=DIFFERENT_RESOURCE_ID', text)
        self.assertIn('observed_version_identity result=DIFFERENT_RESOURCE_ID', text)
        self.assertIn('observed_channel_update_time result=MISSING_OR_INVALID', text)
        self.assertNotIn('password-sensitive', text)
        channel['release']['name'] += '\nsecret'
        channel['release']['version']['name'] = 'projects/foreign/sites/x-mood-platform/versions/abcdabcdabcdabcd'
        text = diagnose([channel])
        self.assertNotIn('secret', text)
        self.assertNotIn('foreign', text)
        self.assertIn('observed_release_identity result=MISSING_OR_INVALID', text)
        self.assertIn('observed_version_identity result=MISSING_OR_INVALID', text)
        self.assertNotIn('observed_release_name', text)
        self.assertNotIn('observed_version_name', text)
        self.assertNotIn('observed_release_name', diagnose([channel, channel]))
        self.assertNotIn('observed_channel_name', diagnose([{'name': 'projects/foreign/sites/x-mood-platform/channels/live'}]))


    def test_probe_mismatch_diagnostic_still_blocks_release(self):
        expected = json.loads((ROOT / 'scripts/landing-only/verified-provider-state.json').read_text())['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
        site = {'status': 'success', 'result': [{'name': next(iter(d.SITE_NAMES))}]}
        channels = {'status': 'success', 'result': {'channels': [{
            'name': expected['channel'], 'release': {'name': expected['release'],
            'version': {'name': expected['version'].rsplit('/', 1)[0] + '/abcdabcdabcdabcd'},
            'message': 'never emit this secret'}}]}}
        cli_results = [subprocess.CompletedProcess([], 0, json.dumps(x).encode(), b'') for x in (site, channels)]
        with patch.dict(os.environ, {'FIREBASE_TOKEN': 'synthetic-only'}), patch.object(d.sys, 'argv', ['script', 'probe']), patch.object(d.subprocess, 'run', side_effect=cli_results):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(d.main(), 1)
            self.assertIn('previous_live_identity result=MISSING_OR_MISMATCH', out.getvalue())
            self.assertIn('observed_version_identity result=DIFFERENT_RESOURCE_ID', out.getvalue())
            self.assertNotIn('secret', out.getvalue())
            self.assertNotIn('VERIFIED_BY_TWO_READS', out.getvalue())
            self.assertNotIn('release_authorization', out.getvalue())

    def test_missing_secret_fails_without_cli(self):
        with patch.dict(os.environ, {'FIREBASE_TOKEN': ''}), patch.object(d.subprocess, 'run') as cli:
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(d.main(), 1)
            cli.assert_not_called()

    def test_only_exact_commands_and_no_publication_claim(self):
        expected = json.loads((ROOT / 'scripts/landing-only/verified-provider-state.json').read_text())['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
        site = {'status':'success','result':[{'name': next(iter(d.SITE_NAMES))}]}
        channels = {'status':'success','result':{'channels':[{'name':expected['channel'],'release':{'name':expected['release'],'version':{'name':expected['version']}}}]}}
        cli_results = [subprocess.CompletedProcess([], 0, json.dumps(x).encode(), b'') for x in (site,channels)]
        with patch.dict(os.environ, {'FIREBASE_TOKEN': 'synthetic-only'}), patch.object(d.sys, 'argv', ['script','probe']), patch.object(d.subprocess, 'run', side_effect=cli_results) as cli:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(d.main(), 0)
            self.assertEqual([x.args[0] for x in cli.call_args_list], [
                ['firebase', 'hosting:sites:list', '--json', '--project', d.PROJECT, '--non-interactive'],
                ['firebase', 'hosting:channel:list', '--site', d.SITE, '--json', '--project', d.PROJECT, '--non-interactive', '--config', str(ROOT / 'firebase.json')],
            ])
            for call in cli.call_args_list:
                self.assertNotEqual(Path(call.kwargs['cwd']), ROOT)
                self.assertEqual(call.kwargs['cwd'], cli.call_args_list[0].kwargs['cwd'])
                self.assertTrue(call.kwargs['capture_output'])
            self.assertFalse(Path(cli.call_args_list[0].kwargs['cwd']).exists())
            self.assertIn('hosting_publish_permissions result=NOT_TESTED', out.getvalue())
            self.assertIn('release_authorization result=NOT_ASSERTED', out.getvalue())
            self.assertNotIn(expected['release'], out.getvalue())

    def test_channel_missing_or_symlink_config_fails_before_cli(self):
        for exists, symlink in [(False, False), (True, True)]:
            with self.subTest(exists=exists, symlink=symlink):
                with patch.object(Path, 'is_file', return_value=exists), patch.object(Path, 'is_symlink', return_value=symlink), patch.object(d.subprocess, 'run') as cli:
                    out = io.StringIO()
                    with contextlib.redirect_stdout(out):
                        self.assertIsNone(d.query('channels', '/tmp'))
                    self.assertEqual(out.getvalue(), 'HOSTING_DIAGNOSTIC stage=channels result=FIREBASE_CONFIG_MISSING\n')
                    cli.assert_not_called()

    def test_workflow_read_only_and_exact_owner(self):
        text = (ROOT / '.github/workflows/scoped-hosting-read-diagnostics.yml').read_text()
        self.assertIn('test "$GITHUB_ACTOR" = productionhome2022-hash', text)
        self.assertIn('test "$GITHUB_TRIGGERING_ACTOR" = productionhome2022-hash', text)
        self.assertIn('test "$SHA" = "$GITHUB_SHA"', text)
        self.assertIn('test "$GITHUB_REF" = refs/heads/main', text)
        self.assertIn('FIREBASE_TOKEN: ${{ secrets.FIREBASE_TOKEN }}', text)
        self.assertEqual(text.count('secrets.'), 1)
        self.assertNotIn('firebase deploy', text)
        self.assertNotIn('upload-artifact', text)
        self.assertNotIn('id-token: write', text)
        self.assertIn('persist-credentials: false', text)
        self.assertIn('fetch-depth: 0', text)
        self.assertIn('issues: read', text)
        self.assertNotIn('issues: write', text)

if __name__ == '__main__':
    unittest.main()
