#!/usr/bin/env python3
"""Fail-closed candidate fingerprint and exact-run release attestation (no network)."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys

MANIFEST = "release_integrity.sha256"
REQUIRED = {"index.html", "manifest.json", "flutter_bootstrap.js", "main.dart.js",
            "firebase-web-config.js", "firebase-messaging-sw.js", "install-prompt.js"}
TESTS = (
    "Web/PWA CI — responsive validation and tests",
    "Full Safe Functions Emulator Regression",
    "X-MOOD Platform domain regression",
    "X-MOOD Platform economy regression",
    "X-MOOD media scanner regression",
)

def require(condition, message):
    if not condition:
        raise ValueError(message)

def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def candidate_manifest(root):
    require(root.is_dir() and not root.is_symlink(), "candidate directory missing")
    entries = {}
    for path in root.rglob("*"):
        require(not path.is_symlink(), "candidate contains a symlink")
        if path.is_dir():
            continue
        require(path.is_file(), "candidate contains a non-regular file")
        rel = path.relative_to(root).as_posix()
        require(not any(c in rel for c in ("\n", "\r", "\\", "\x00")), "invalid artifact path")
        if rel != MANIFEST:
            entries[rel] = sha256(path)
    require(REQUIRED.issubset(entries), "candidate is missing required files")
    return "".join(f"{entries[name]}  ./{name}\n" for name in sorted(entries)).encode()

def verify(root, expected=None):
    manifest = root / MANIFEST
    require(manifest.is_file() and not manifest.is_symlink(), "candidate manifest missing")
    actual = manifest.read_bytes()
    require(actual == candidate_manifest(root), "candidate file set or bytes mismatch")
    digest = hashlib.sha256(actual).hexdigest()
    if expected is not None:
        require(re.fullmatch(r"[0-9a-f]{64}", expected) and digest == expected, "attested candidate digest mismatch")
    return digest

def sha(value):
    require(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{40}", value), "invalid source SHA")
    return value

def numeric(value):
    value = str(value)
    require(re.fullmatch(r"[1-9][0-9]*", value), "invalid run/attempt identity")
    return value

def receipt(root):
    return {
        "source_sha": sha(os.environ["SHA"]),
        "build_run_id": numeric(os.environ["BUILD_RUN_ID"]),
        "build_attempt": numeric(os.environ["BUILD_ATTEMPT"]),
        "manifest_sha256": verify(root),
        "test_run_id": numeric(os.environ["GITHUB_RUN_ID"]),
        "test_attempt": numeric(os.environ["GITHUB_RUN_ATTEMPT"]),
        "workflow": os.environ["GITHUB_WORKFLOW"],
    }

def validate_receipts(root, test_runs, receipt_dir):
    digest = verify(root)
    common = {
        "source_sha": sha(os.environ["SHA"]),
        "build_run_id": numeric(os.environ["BUILD_RUN_ID"]),
        "build_attempt": numeric(os.environ["BUILD_ATTEMPT"]),
        "manifest_sha256": digest,
    }
    runs = json.loads(test_runs.read_text())
    require(set(runs) == set(TESTS), "exact required test-run set missing")
    for name, row in runs.items():
        run_id, attempt = numeric(row["id"]), numeric(row["attempt"])
        r = json.loads((receipt_dir / run_id / "receipt.json").read_text())
        require(r == dict(common, workflow=name, test_run_id=run_id, test_attempt=attempt),
                "test receipt does not bind exact tested candidate and workflow run")
    return dict(common, test_gate_run_id=numeric(os.environ["GITHUB_RUN_ID"]),
                test_gate_attempt=numeric(os.environ["GITHUB_RUN_ATTEMPT"]), tested_runs=runs)

def release(attestation):
    require(sha(attestation["source_sha"]) == os.environ["SHA"], "wrong source SHA")
    require(numeric(attestation["test_gate_run_id"]) == os.environ["TEST_GATE_RUN_ID"], "wrong final gate run")
    require(numeric(attestation["test_gate_attempt"]) == os.environ["TEST_GATE_ATTEMPT"], "wrong final gate attempt")
    require(set(attestation["tested_runs"]) == set(TESTS), "required test attestations missing")
    for row in attestation["tested_runs"].values():
        numeric(row["id"]); numeric(row["attempt"])
    require(re.fullmatch(r"[0-9a-f]{64}", attestation["manifest_sha256"]), "bad manifest digest")
    with open(os.environ["GITHUB_OUTPUT"], "a") as f:
        f.write("build_run_id=" + numeric(attestation["build_run_id"]) + "\n")
        f.write("build_attempt=" + numeric(attestation["build_attempt"]) + "\n")
        f.write("manifest_sha256=" + attestation["manifest_sha256"] + "\n")

def main():
    command, path, *extra = sys.argv[1:]
    root = Path(path)
    if command == "create":
        (root / MANIFEST).write_bytes(candidate_manifest(root))
        print("CANDIDATE_MANIFEST_SHA256", verify(root))
    elif command == "verify":
        print("CANDIDATE_MANIFEST_SHA256", verify(root, os.environ.get("EXPECTED_MANIFEST_SHA256")))
    elif command == "receipt":
        Path(extra[0]).write_text(json.dumps(receipt(root)) + "\n")
    elif command == "final":
        Path(extra[2]).write_text(json.dumps(validate_receipts(root, Path(extra[0]), Path(extra[1]))) + "\n")
    elif command == "release":
        release(json.loads(root.read_text()))
    else:
        raise ValueError("unknown command")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"BLOCKED: {type(e).__name__}", file=sys.stderr)
        sys.exit(1)
