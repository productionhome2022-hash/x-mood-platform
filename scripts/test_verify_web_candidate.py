#!/usr/bin/env python3
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import verify_web_candidate as candidate

class CandidateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "web"
        self.root.mkdir()
        for name in candidate.REQUIRED:
            (self.root / name).write_bytes(b"candidate bytes")
        self.manifest = self.root / candidate.MANIFEST
        self.manifest.write_bytes(candidate.candidate_manifest(self.root))
        self.digest = hashlib.sha256(self.manifest.read_bytes()).hexdigest()
        self.env = {"SHA":"a"*40,"BUILD_RUN_ID":"10","BUILD_ATTEMPT":"1",
                    "GITHUB_RUN_ID":"20","GITHUB_RUN_ATTEMPT":"2"}
    def tearDown(self):
        self.tmp.cleanup()
    def test_exact_candidate(self):
        self.assertEqual(candidate.verify(self.root, self.digest), self.digest)
    def test_changed_missing_extra_and_forged_manifest_fail(self):
        p = self.root / "index.html"
        p.write_bytes(b"tampered")
        with self.assertRaises(ValueError): candidate.verify(self.root)
        self.manifest.write_bytes(candidate.candidate_manifest(self.root))
        with self.assertRaises(ValueError): candidate.verify(self.root, self.digest)
        p.unlink()
        with self.assertRaises(ValueError): candidate.verify(self.root)
        p.write_bytes(b"candidate bytes")
        self.manifest.write_bytes(candidate.candidate_manifest(self.root))
        (self.root / "extra.js").write_bytes(b"unexpected")
        with self.assertRaises(ValueError): candidate.verify(self.root)
    def test_symlink_fails(self):
        (self.root / "link").symlink_to(self.root / "index.html")
        with self.assertRaises(ValueError): candidate.verify(self.root)
    def test_all_five_receipts_bind_source_artifact_gate_and_attempt(self):
        receipts = Path(self.tmp.name) / "receipts"
        receipts.mkdir()
        records = {}
        for i, name in enumerate(candidate.TESTS, 100):
            run_id = str(i)
            records[name] = {"id":run_id,"attempt":"1"}
            folder = receipts / run_id
            folder.mkdir()
            with patch.dict(os.environ, dict(self.env, GITHUB_RUN_ID=run_id,
                 GITHUB_RUN_ATTEMPT="1", GITHUB_WORKFLOW=name)):
                record = candidate.receipt(self.root)
            (folder / "receipt.json").write_text(json.dumps(record))
        runs = Path(self.tmp.name) / "runs.json"
        runs.write_text(json.dumps(records))
        with patch.dict(os.environ, self.env):
            att = candidate.validate_receipts(self.root, runs, receipts)
            self.assertEqual(att["manifest_sha256"], self.digest)
            self.assertEqual(att["test_gate_run_id"], "20")
            output = Path(self.tmp.name) / "output"
            with patch.dict(os.environ, {"GITHUB_OUTPUT":str(output), "TEST_GATE_RUN_ID":"20", "TEST_GATE_ATTEMPT":"2"}):
                candidate.release(att)
                self.assertIn("build_run_id=10", output.read_text())
                with self.assertRaises(ValueError):
                    candidate.release(dict(att, test_gate_attempt="3"))
            first = receipts / "100" / "receipt.json"
            record = json.loads(first.read_text())
            first.write_text(json.dumps(dict(record, build_attempt="2")))
            with self.assertRaises(ValueError):
                candidate.validate_receipts(self.root, runs, receipts)
            first.write_text(json.dumps(record))
            records.pop(candidate.TESTS[-1])
            runs.write_text(json.dumps(records))
            with self.assertRaises(ValueError):
                candidate.validate_receipts(self.root, runs, receipts)

if __name__ == "__main__":
    unittest.main()
