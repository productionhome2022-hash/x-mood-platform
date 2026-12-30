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
