"""Verify immutable predecessor evidence and exact scoped candidate files for a Hosting update."""
import hashlib
import json
import re
import sys
from pathlib import Path

SITE = "https://x-mood-platform.web.app/"
PROJECT = "mawda-app-2026"
CHANNEL = f"projects/{PROJECT}/sites/x-mood-platform/channels/live"
SCOPE = "PUBLIC_LANDING_PWA_INSTALL_ONLY"
HEX = re.compile(r"[a-f0-9]{64}\Z")
SHA = re.compile(r"[a-f0-9]{40}\Z")

def check(condition, reason):
    if not condition:
        raise ValueError(reason)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verify(evidence, candidate, source, digest):
    check(SHA.fullmatch(source) and HEX.fullmatch(digest), "Invalid exact prior fingerprints")
    e = json.loads(evidence.read_text())
    check(e.get("sourceSha") == source and e.get("manifestSha256") == digest and
          e.get("scope") == SCOPE and e.get("actualLiveScopedBytes") == "PASS" and
          e.get("actualPublicRouteDenial") == "PASS" and e.get("fullReleaseGateSatisfied") is False and
          HEX.fullmatch(e.get("artifactAcceptanceEvidenceSha256","")), "Prior evidence not exact accepted scoped release")
    identity=e.get("hostingReleaseIdentity",{})
    check(identity.get("channel")==CHANNEL and
          re.fullmatch(re.escape(CHANNEL)+r"/releases/[0-9]+",identity.get("release","")) and
          re.fullmatch(r"projects/mawda-app-2026/sites/x-mood-platform/versions/[a-f0-9]+",identity.get("version","")), "Wrong prior Hosting resource")
    scope=json.loads((candidate/"scope.json").read_text())
    check(scope.get("scope")==SCOPE and scope.get("sourceSha")==source and scope.get("site")==SITE and
          scope.get("actualProjectId")==PROJECT and scope.get("releaseAuthorized") is False and
          scope.get("protectedAccountAndServiceRoutes")=="UNAVAILABLE", "Wrong prior candidate scope")
    raw=(candidate/"artifact.sha256").read_bytes()
    check(sha(raw)==digest, "Prior manifest digest differs")
    expected=set()
    for line in raw.decode().splitlines():
        match=re.fullmatch(r"([a-f0-9]{64})  (hosting.json|scope.json|site/[A-Za-z0-9_./-]+)",line)
        check(match is not None, "Malformed prior manifest entry")
        fingerprint,name=match.groups()
        p=Path(name)
        check(name not in expected and not p.is_absolute() and ".." not in p.parts, "Unsafe or duplicated prior path")
        f=candidate/p
        check(f.is_file() and not f.is_symlink() and sha(f.read_bytes())==fingerprint, "Prior artifact file mismatch")
        expected.add(name)
    actual={str(f.relative_to(candidate)) for f in candidate.rglob("*") if f.is_file()}
    check(actual==expected|{"artifact.sha256"} and "site/index.html" in expected and "site/404.html" in expected,
          "Unexpected or missing prior files")
    return identity

if __name__=="__main__":
    if len(sys.argv)!=5: raise SystemExit("usage: verify_scoped_landing_successor.py evidence candidate source digest")
    verify(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3],sys.argv[4])
    print("PRIOR_SCOPED_LIVE_EVIDENCE_AND_BYTES_VERIFIED")
