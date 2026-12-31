import unittest
from lineage import delta, safe, need, encode, sha

class LineageTests(unittest.TestCase):
    def test_only_changed_file(self):
        a = {"files":{"auth-client.js":"a","index.html":"b"},"hostingSha256":"c"}
        b = {"files":{"auth-client.js":"d","index.html":"b"},"hostingSha256":"c"}
        self.assertEqual(delta(a,b), ["auth-client.js"])
    def test_inventory_and_hosting_are_fixed(self):
        a = {"files":{"index.html":"a"},"hostingSha256":"x"}
        for b in ({"files":{},"hostingSha256":"x"}, {"files":a["files"],"hostingSha256":"y"}):
            with self.assertRaises(ValueError): delta(a,b)
    def test_path_validation(self):
        for n in ("../x","a/../b","/etc/passwd","a//b","./x"):
            self.assertFalse(safe(n))
        self.assertTrue(safe("assets/a.js"))
    def test_canonical_encoding(self):
        self.assertEqual(encode({"b":2,"a":1}), b'{"a":1,"b":2}\n')
        self.assertEqual(len(sha(encode({"a":1}))),64)


class SuccessorIntegrationTests(unittest.TestCase):
    def setUp(self):
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        import lineage
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.old, self.new, self.out = (self.root / x for x in ("old","new","out"))
        self.source = "a" * 40
        for root, source, js in ((self.old,lineage.OLD_SOURCE,b"old"),(self.new,lineage.NEW_SOURCE,b"new")):
            (root / "site").mkdir(parents=True)
            (root / "site/index.html").write_bytes(b"same")
            (root / "site/auth-client.js").write_bytes(js)
            (root / "hosting.json").write_bytes(b"hosting")
            obj = {"sourceSha":source, "hostingSha256":sha(b"hosting"),
                   "files":{"index.html":sha(b"same"),"auth-client.js":sha(js)}}
            (root / "scope.json").write_bytes(encode(obj))
        self.patch = patch.multiple(lineage, OLD_SCOPE=sha((self.old/"scope.json").read_bytes()),
                                   NEW_SCOPE=sha((self.new/"scope.json").read_bytes()))
        self.patch.start()
    def tearDown(self):
        self.patch.stop()
        self.tmp.cleanup()
    def test_build_verify_and_reject_tampering(self):
        import lineage
        lineage.build(self.old,self.new,self.out,self.source)
        self.assertEqual(lineage.verify(self.out,self.source)["changedFiles"],["auth-client.js"])
        (self.out/"site/index.html").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError,"HASH:"): lineage.verify(self.out,self.source)
    def test_wrong_source_and_extra_file_rejected(self):
        import lineage
        lineage.build(self.old,self.new,self.out,self.source)
        with self.assertRaises(ValueError): lineage.verify(self.out,"b"*40)
        (self.out/"site/extra.js").write_bytes(b"unexpected")
        with self.assertRaisesRegex(ValueError,"INVENTORY"): lineage.verify(self.out,self.source)
    def test_symlink_rejected(self):
        import lineage
        (self.new/"site/link").symlink_to(self.old/"site/index.html")
        with self.assertRaisesRegex(ValueError,"SYMLINK"): lineage.build(self.old,self.new,self.out,self.source)

if __name__ == "__main__": unittest.main()
