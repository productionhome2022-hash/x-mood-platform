"""Non-deploying fixtures for exact previous scoped Hosting update gates."""
import json, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import verify_scoped_landing_successor as v
class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);self.c=self.root/"candidate";(self.c/"site").mkdir(parents=True)
  self.source="a"*40
  files={"hosting.json":b"{}","scope.json":json.dumps({"scope":v.SCOPE,"sourceSha":self.source,"site":v.SITE,"actualProjectId":v.PROJECT,"releaseAuthorized":False,"protectedAccountAndServiceRoutes":"UNAVAILABLE"}).encode(),"site/index.html":b"public","site/404.html":b"denied"}
  for p,b in files.items():(self.c/p).write_bytes(b)
  raw="".join(f"{v.sha(b)}  {p}\n" for p,b in sorted(files.items())).encode();(self.c/"artifact.sha256").write_bytes(raw);self.digest=v.sha(raw)
  self.e=self.root/"evidence.json";self.record={"sourceSha":self.source,"manifestSha256":self.digest,"scope":v.SCOPE,"actualLiveScopedBytes":"PASS","actualPublicRouteDenial":"PASS","fullReleaseGateSatisfied":False,"artifactAcceptanceEvidenceSha256":"b"*64,"hostingReleaseIdentity":{"channel":v.CHANNEL,"release":v.CHANNEL+"/releases/123","version":"projects/mawda-app-2026/sites/x-mood-platform/versions/abc"}}
  self.e.write_text(json.dumps(self.record))
 def tearDown(self):self.tmp.cleanup()
 def verify(self):return v.verify(self.e,self.c,self.source,self.digest)
 def test_exact_prior(self):self.assertEqual(self.verify(),self.record["hostingReleaseIdentity"])
 def test_mismatch_and_denial(self):
  for key,val in [("sourceSha","b"*40),("manifestSha256","b"*64),("actualLiveScopedBytes","FAIL"),("actualPublicRouteDenial","FAIL"),("scope","FULL"),("fullReleaseGateSatisfied",True),("artifactAcceptanceEvidenceSha256","PASS")]:
   with self.subTest(key=key):
    self.e.write_text(json.dumps({**self.record,key:val}))
    with self.assertRaises(ValueError):self.verify()
 def test_foreign_identity(self):
  self.record["hostingReleaseIdentity"]["version"]="projects/mawda-app-2026/sites/legacy/versions/abc";self.e.write_text(json.dumps(self.record))
  with self.assertRaises(ValueError):self.verify()
 def test_tampered_prior_bytes(self):
  (self.c/"site/index.html").write_bytes(b"tamper")
  with self.assertRaises(ValueError):self.verify()
 def test_unlisted_prior_file(self):
  (self.c/"site/unlisted.js").write_bytes(b"extra")
  with self.assertRaises(ValueError):self.verify()
if __name__=="__main__":unittest.main()
