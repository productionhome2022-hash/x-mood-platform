import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import lineage

class TestLineage(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.prior = self.root / "old"
        (self.prior/"site").mkdir(parents=True)
        (self.prior/"site/auth-client.js").write_bytes(b"old")
        (self.prior/"site/index.html").write_bytes(b"unchanged")
        (self.prior/"hosting.json").write_bytes(b"hosting")
        data={"sourceSha":lineage.OLD_SOURCE,"hostingSha256":lineage.sha(b"hosting"),
              "files":{"auth-client.js":lineage.sha(b"old"),"index.html":lineage.sha(b"unchanged")}}
        raw=lineage.encode(data)
        (self.prior/"scope.json").write_bytes(raw)
        self.p=patch.object(lineage,"OLD_SCOPE",lineage.sha(raw))
        self.p.start()
        self.addCleanup(self.p.stop)
        self.bundle=self.root/"bundle.js"
        self.bundle.write_bytes(b"new")
        self.candidate=self.root/"candidate"
        self.source="a"*40

    def test_exact_auth_only(self):
        lineage.build(self.prior,self.bundle,self.candidate,self.source)
        s=lineage.verify(self.candidate,self.source,self.bundle)
        self.assertEqual(s["changedFiles"],["auth-client.js"])
        self.assertEqual((self.candidate/"site/index.html").read_bytes(),b"unchanged")

    def test_reject_stale_tampered_prior(self):
        (self.prior/"site/index.html").write_bytes(b"tamper")
        with self.assertRaises(ValueError):
            lineage.build(self.prior,self.bundle,self.candidate,self.source)

    def test_reject_new_unrelated_change(self):
        lineage.build(self.prior,self.bundle,self.candidate,self.source)
        (self.candidate/"site/index.html").write_bytes(b"tamper")
        with self.assertRaises(ValueError):
            lineage.verify(self.candidate,self.source,self.bundle)

    def test_reject_different_independent_bundle(self):
        lineage.build(self.prior,self.bundle,self.candidate,self.source)
        self.bundle.write_bytes(b"different")
        with self.assertRaises(ValueError):
            lineage.verify(self.candidate,self.source,self.bundle)

    def test_reject_wrong_source(self):
        lineage.build(self.prior,self.bundle,self.candidate,self.source)
        with self.assertRaises(ValueError):
            lineage.verify(self.candidate,"b"*40,self.bundle)

    def test_reject_extra_file(self):
        lineage.build(self.prior,self.bundle,self.candidate,self.source)
        (self.candidate/"site/extra").write_bytes(b"no")
        with self.assertRaises(ValueError):
            lineage.verify(self.candidate,self.source,self.bundle)
