import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('composite', ROOT / 'scripts/build-scoped-landing-composite.py')
d = importlib.util.module_from_spec(spec)
spec.loader.exec_module(d)
SOURCE = 'a' * 40


def archive(paths, lineage, scope, changed=(), config=None, extra=None):
    files = {'site/' + n: n.encode() + (b'changed' if n in changed else b'') for n in paths}
    files['hosting.json'] = d.encode_json(config)
    meta = {'sourceSha': lineage['source'], 'scope': scope, 'releaseAuthorized': False,
            'hostingConfigSha256': d.sha(files['hosting.json']), 'baseExistingFiles': 23,
            'baseExistingFilesByteIdentical': True, 'databaseAccess': 'NONE', 'platformAdmission': False,
            'files': [{'file': n, 'bytes': len(files['site/' + n]),
                       'sha256': d.sha(files['site/' + n])} for n in sorted(paths)]}
    files['scope.json'] = d.encode_json(meta)
    files['artifact.sha256'] = ''.join(f'{d.sha(files[n])}  {n}\n' for n in sorted(files)).encode()
    if extra:
        files.update(extra)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name, value in files.items():
            z.writestr(name, value)
    raw = buf.getvalue()
    return raw, {**lineage, 'archiveSha256':d.sha(raw), 'manifestSha256':d.sha(files['artifact.sha256']),
                 'hostingConfigSha256':d.sha(files['hosting.json'])}, files


class Composite(unittest.TestCase):
    def fixtures(self, changed=('landing.js',), extra=None, conflict=False):
        generic = {'source':'**','headers':[{'key':'Content-Security-Policy','value':'strict'}]}
        old_config={'hosting':{'target':'branded','public':'site','headers':[generic, {'source':'/security-appcheck-proof.html'}, {'source':'/security-identity-proof.html'}]}}
        fresh_config={'hosting':{'target':'branded','public':'site','headers':[generic]}}
        if conflict:
            fresh_config['hosting']['target']='legacy'
        old = archive(d.LANDING_FILES | d.PROOF_FILES, d.BASE, 'NO_DATA_EXISTING_OWNER_IDENTITY_PROOF_ONLY', config=old_config)
        fresh = archive(d.LANDING_FILES, d.LANDING, 'PUBLIC_LANDING_PWA_INSTALL_ONLY', changed, fresh_config, extra)
        return old, fresh

    def test_exact_composite_preserves_everything_but_landing_js(self):
        old, fresh = self.fixtures()
        with patch.object(d,'BASE',old[1]), patch.object(d,'LANDING',fresh[1]):
            out,meta = d.compose(old[0],fresh[0],SOURCE)
        self.assertEqual(len(out),35)
        self.assertEqual(meta['changedFiles'],['landing.js'])
        self.assertEqual(meta['independentProofFilesPreserved'],17)
        self.assertEqual(out['hosting.json'],old[2]['hosting.json'])
        for n in d.LANDING_FILES | d.PROOF_FILES:
            self.assertEqual(out['site/'+n],(fresh if n=='landing.js' else old)[2]['site/'+n])
        self.assertFalse(meta['releaseAuthorized'])
        self.assertEqual(meta['ownerCompositeAcceptance'],'NOT_RECORDED')
        for line in out['artifact.sha256'].decode().splitlines():
            h,n=line.split('  ')
            self.assertEqual(h,d.sha(out[n]))

    def test_reject_unchanged_or_excessive_delta(self):
        for changed in ((), ('landing.js','landing.css'), ('landing.css',)):
            old,fresh=self.fixtures(changed)
            with patch.object(d,'BASE',old[1]),patch.object(d,'LANDING',fresh[1]):
                with self.assertRaisesRegex(ValueError,'LANDING_CHANGE_SCOPE_MISMATCH'):
                    d.compose(old[0],fresh[0],SOURCE)

    def test_reject_unexpected_path_and_config_change(self):
        for extra in ({'site/security-identity-proof.html':b'x'}, {'../outside':b'x'}):
            old,fresh=self.fixtures(extra=extra)
            with patch.object(d,'BASE',old[1]),patch.object(d,'LANDING',fresh[1]):
                with self.assertRaises(ValueError):
                    d.compose(old[0],fresh[0],SOURCE)
        old,fresh=self.fixtures(conflict=True)
        with patch.object(d,'BASE',old[1]),patch.object(d,'LANDING',fresh[1]):
            with self.assertRaisesRegex(ValueError,'HOSTING_CONFIG_CONFLICT'):
                d.compose(old[0],fresh[0],SOURCE)

    def test_reject_unpinned_archive_and_invalid_source(self):
        old,fresh=self.fixtures()
        with self.assertRaisesRegex(ValueError,'ARCHIVE_DIGEST_MISMATCH'):
            d.compose(old[0],fresh[0],SOURCE)
        with self.assertRaisesRegex(ValueError,'SOURCE_SHA_INVALID'):
            d.compose(old[0],fresh[0],"main")


if __name__ == '__main__':
    unittest.main()
