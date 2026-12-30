"""Build only: preserve the approved 32-file Hosting predecessor, replace landing.js."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

BASE = {
    "source": "81667ff692b516143e5bbcc479301f26b35e57e0",
    "artifactId": 18208289292, "buildRun": 52673648068,
    "archiveSha256": "edb3c7c11c55fc6fcb88621218397581229374d50442603d34e908499500ffc0",
    "manifestSha256": "e21824abae38fca784c37fb48276bd79f71eb107a1fb61a243216dad18a0cd1d",
    "hostingConfigSha256": "b225f5ea421aba64fabf76daacdddef2d2dbabdde25397c16207283a29f2145d",
    "publicationRun": 52674219911, "publicationEvidenceArtifactId": 18209056627,
    "publicationEvidenceSha256": "9ee102f0d408a0804c2c2eb41c2a02e1cf11d0ed6003d8f0ae3659a9439a394d",
    "channel": "projects/mawda-app-2026/sites/x-mood-platform/channels/live",
    "release": "projects/mawda-app-2026/sites/x-mood-platform/channels/live/releases/1798602732218000",
    "version": "projects/mawda-app-2026/sites/x-mood-platform/versions/72553d07d1e6bda4",
}
LANDING = {
    "source": "322a2502654cdb27708609ec826e39d62c45004b",
    "artifactId": 18239116374, "buildRun": 52746595073,
    "archiveSha256": "667fe81c7dbd14bf6220600c944a02ab8248a4008c27b353d3a7984b5891b6e7",
    "manifestSha256": "4872ce5cb36407d17093334f7c70c0d6dfbccbb9bc94ec13c1da2d1befced783",
    "hostingConfigSha256": "6283cf9007ff5091ef324f31f23deaea7bf1c4b577e79d84211a60f5fc717e78",
    "attestationArtifactId": 18239052244,
    "attestationArchiveSha256": "383a7e069874c231a9b94337c6a3e4e89b427f3cc4ed848a540a40f50d66b2af",
}
LANDING_FILES = frozenset("""404.html brand/logo.png brand/wordmark.png icons/apple-touch-icon.png
icons/x-mood-192.png icons/x-mood-512-maskable.png icons/x-mood-512.png index.html
install-prompt.js landing-worker.js landing.css landing.js manifest.json scenes/desktop-dark.png
scenes/desktop-light.png""".split())
PROOF_FILES = frozenset("""security-appcheck-proof.html security-identity-proof.html
security-identity-proof/firebase-app-check.js security-identity-proof/firebase-app.js
security-identity-proof/firebase-auth.js security-identity-proof/owner-email-link-flow.mjs
security-identity-proof/proof-runtime.mjs security-identity-proof/proof.css
security-identity-proof/provider-config.mjs security-identity-proof/sealed-owner-proof-grant.mjs
security-proof/firebase-app-check.js security-proof/firebase-app.js security-proof/google-firebase-public-keys.mjs
security-proof/proof-runtime.mjs security-proof/proof.css security-proof/provider-config.mjs
security-proof/verified-callable-boundary.mjs""".split())
CHANGED = {"landing.js"}
ENVELOPE = {"artifact.sha256", "hosting.json", "scope.json"}
LIMIT = 30 * 1024 * 1024


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode_json(value):
    return (json.dumps(value, ensure_ascii=True, sort_keys=True, indent=2) + "\n").encode()


def read_archive(raw, lineage, paths):
    need(len(raw) < LIMIT and sha(raw) == lineage["archiveSha256"], "ARCHIVE_DIGEST_MISMATCH")
    expected = ENVELOPE | {"site/" + n for n in paths}
    output, seen = {}, set()
    total = 0
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        for i in archive.infolist():
            n = i.filename
            need(n not in seen and not n.startswith("/") and "\\" not in n and
                 all(x not in ("", ".", "..") for x in n.rstrip("/").split("/")) and
                 stat.S_IFMT(i.external_attr >> 16) in (0, stat.S_IFREG, stat.S_IFDIR),
                 "UNSAFE_ARCHIVE_NODE")
            seen.add(n)
            if i.is_dir():
                need(any(p.startswith(n) for p in expected), "UNEXPECTED_ARCHIVE_DIRECTORY")
                continue
            total += i.file_size
            need(total < LIMIT and n in expected, "ARCHIVE_SCOPE_MISMATCH")
            output[n] = archive.read(i)
    need(set(output) == expected, "ARCHIVE_SCOPE_MISMATCH")
    manifest = output["artifact.sha256"]
    need(sha(manifest) == lineage["manifestSha256"], "MANIFEST_DIGEST_MISMATCH")
    checks = {}
    for line in manifest.decode("ascii").splitlines():
        match = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9._/-]+)", line)
        need(match is not None, "MANIFEST_FORMAT_INVALID")
        h, name = match.groups()
        need(name not in checks and name in expected - {"artifact.sha256"} and
             sha(output[name]) == h, "MANIFEST_FILE_MISMATCH")
        checks[name] = h
    need(set(checks) == expected - {"artifact.sha256"}, "MANIFEST_SCOPE_MISMATCH")
    receipt = json.loads(output["scope.json"])
    need(receipt["sourceSha"] == lineage["source"] and receipt["releaseAuthorized"] is False
         and receipt["hostingConfigSha256"] == lineage["hostingConfigSha256"]
         and sha(output["hosting.json"]) == lineage["hostingConfigSha256"], "RECEIPT_SCOPE_MISMATCH")
    rows = receipt["files"]
    need(isinstance(rows, list) and len(rows) == len(paths), "RECEIPT_FILE_COUNT_MISMATCH")
    names = set()
    for row in rows:
        name = row["file"]
        need(name in paths and name not in names and row["sha256"] == sha(output["site/" + name])
             and type(row["bytes"]) is int and row["bytes"] == len(output["site/" + name]),
             "RECEIPT_FILE_MISMATCH")
        names.add(name)
    need(names == paths, "RECEIPT_SCOPE_MISMATCH")
    return output, receipt


def compose(old, fresh, source):
    need(re.fullmatch(r"[a-f0-9]{40}", source), "SOURCE_SHA_INVALID")
    previous, base_receipt = read_archive(old, BASE, LANDING_FILES | PROOF_FILES)
    landing, receipt = read_archive(fresh, LANDING, LANDING_FILES)
    need(base_receipt["scope"] == "NO_DATA_EXISTING_OWNER_IDENTITY_PROOF_ONLY" and
         base_receipt["baseExistingFiles"] == 23 and base_receipt["baseExistingFilesByteIdentical"] is True and
         base_receipt["databaseAccess"] == "NONE" and base_receipt["platformAdmission"] is False and
         receipt["scope"] == "PUBLIC_LANDING_PWA_INSTALL_ONLY", "SOURCE_SCOPE_MISMATCH")
    old_config = json.loads(previous["hosting.json"])["hosting"]
    new_config = json.loads(landing["hosting.json"])["hosting"]
    need(len(old_config["headers"]) == 3 and len(new_config["headers"]) == 1 and
         old_config["headers"][0] == new_config["headers"][0] and
         {k:v for k,v in old_config.items() if k != "headers"} ==
         {k:v for k,v in new_config.items() if k != "headers"}, "HOSTING_CONFIG_CONFLICT")
    delta = {n for n in LANDING_FILES if previous["site/" + n] != landing["site/" + n]}
    need(delta == CHANGED, "LANDING_CHANGE_SCOPE_MISMATCH")
    out = {"hosting.json": previous["hosting.json"]}
    for name in sorted(LANDING_FILES | PROOF_FILES):
        out["site/" + name] = (landing if name in CHANGED else previous)["site/" + name]
    meta = {
        "scope": "PUBLIC_LANDING_PWA_COMPOSITE_REPLACEMENT_ONLY",
        "sourceSha": source, "predecessor": BASE, "replacement": LANDING,
        "changedFiles": sorted(delta), "preservedFiles": 31, "independentProofFilesPreserved": 17,
        "hostingConfigSha256": sha(out["hosting.json"]), "releaseAuthorized": False,
        "actualLiveCompositeAcceptance": "NOT_RUN", "ownerCompositeAcceptance": "NOT_RECORDED",
        "accountAuthentication": "NOT_RUN", "databaseAccess": "NONE", "gatewayAcceptance": "NOT_RUN",
        "protectedRoutes": "REQUIRES_LIVE_VERIFICATION", "proofConfigurationRegenerated": False,
        "files": [{"file": n[5:], "sha256": sha(b), "bytes": len(b)}
                  for n,b in sorted(out.items()) if n.startswith("site/")],
    }
    out["scope.json"] = encode_json(meta)
    out["artifact.sha256"] = "".join(f"{sha(out[n])}  {n}\n" for n in sorted(out)).encode()
    return out, meta


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--predecessor", type=Path, required=True)
    parser.add_argument("--landing", type=Path, required=True)
    parser.add_argument("--source", required=True, help="Exact current composite build source SHA")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    need(args.out.is_absolute() and not args.out.exists() and not args.out.is_symlink(), "NEW_ABSOLUTE_OUTPUT_REQUIRED")
    for p in (args.predecessor, args.landing):
        need(p.is_file() and not p.is_symlink() and p.stat().st_size < LIMIT, "INPUT_ARCHIVE_INVALID")
    out, meta = compose(args.predecessor.read_bytes(), args.landing.read_bytes(), args.source)
    args.out.mkdir(mode=0o700)
    for name, data in out.items():
        p = args.out / name
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open("xb") as f:
            f.write(data)
    print(json.dumps({"scope": meta["scope"], "sourceSha": meta["sourceSha"], "files": len(meta["files"]),
                      "manifestSha256": sha(out["artifact.sha256"]), "changedFiles": meta["changedFiles"],
                      "releaseAuthorized": False}, sort_keys=True))


if __name__ == "__main__":
    main()
