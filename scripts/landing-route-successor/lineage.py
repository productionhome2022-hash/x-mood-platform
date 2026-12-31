"""Build a narrowly scoped successor to the already-live profile release."""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

OLD_SCOPE = "6765d05ed922e3a8d209b1a623862ce10cc0be99d82ead9546f96b2abcb5d0e1"
OLD_SOURCE = "31ea482a0a72a788f0c86ae612ae2bb942f6c386"
BEFORE = {
    "channel": "projects/mawda-app-2026/sites/x-mood-platform/channels/live",
    "release": "projects/mawda-app-2026/sites/x-mood-platform/channels/live/releases/1798728590174000",
    "version": "projects/mawda-app-2026/sites/x-mood-platform/versions/8389be26c30f0c2b",
}
SCOPE = "LANDING_ROUTE_GUARD_SUCCESSOR_V1"

def need(value, reason):
    if not value:
        raise ValueError(reason)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()

def safe(name):
    return isinstance(name, str) and bool(re.fullmatch(r"[A-Za-z0-9_./-]+", name)) and not name.startswith("/") and all(p not in ("", ".", "..") for p in name.split("/"))

def read_regular(path):
    need(path.is_file() and not path.is_symlink(), "NOT_REGULAR")
    return path.read_bytes()

def manifest(root, expected, source):
    raw = read_regular(root / "scope.json")
    need(sha(raw) == expected, "SCOPE_DIGEST")
    obj = json.loads(raw)
    need(obj["sourceSha"] == source, "SCOPE_SOURCE")
    files = obj["files"]
    need(isinstance(files, dict) and files and all(safe(n) and re.fullmatch(r"[a-f0-9]{64}", h) for n,h in files.items()), "FILE_MAP")
    site = root / "site"
    need(site.is_dir() and not site.is_symlink(), "SITE_DIRECTORY")
    actual = set()
    for p in site.rglob("*"):
        need(not p.is_symlink(), "SYMLINK")
        if p.is_file():
            actual.add(p.relative_to(site).as_posix())
        else:
            need(p.is_dir(), "SPECIAL_FILE")
    need(actual == set(files), "SITE_INVENTORY")
    for n,h in files.items():
        need(sha(read_regular(site / n)) == h, "SITE_HASH:" + n)
    need(sha(read_regular(root / "hosting.json")) == obj["hostingSha256"], "HOSTING_HASH")
    return obj

def delta(old, new):
    need(set(old["files"]) == set(new["files"]), "INVENTORY_CHANGED")
    need(old["hostingSha256"] == new["hostingSha256"], "HOSTING_CHANGED")
    return sorted(n for n in old["files"] if old["files"][n] != new["files"][n])

def build(old_root, bundle, out, source):
    need(re.fullmatch(r"[a-f0-9]{40}", source), "SOURCE")
    old = manifest(old_root, OLD_SCOPE, OLD_SOURCE)
    new_bundle = read_regular(bundle)
    need(new_bundle and sha(new_bundle) != old["files"]["auth-client.js"], "BUNDLE_UNCHANGED")
    need(not out.exists(), "OUTPUT_EXISTS")
    out.mkdir()
    shutil.copytree(old_root / "site", out / "site")
    shutil.copyfile(old_root / "hosting.json", out / "hosting.json")
    shutil.copyfile(old_root / "scope.json", out / "before-scope.json")
    (out / "site/auth-client.js").write_bytes(new_bundle)
    files = dict(old["files"])
    files["auth-client.js"] = sha(new_bundle)
    scope = {"scope": SCOPE, "sourceSha": source, "predecessor": BEFORE,
             "beforeScopeSha256": OLD_SCOPE, "hostingSha256": old["hostingSha256"],
             "changedFiles": ["auth-client.js"], "files": files}
    (out / "scope.json").write_bytes(encode(scope))
    verify(out, source, bundle)

def verify(root, source, bundle=None):
    need(re.fullmatch(r"[a-f0-9]{40}", source), "SOURCE")
    raw = read_regular(root / "scope.json")
    scope = json.loads(raw)
    need(raw == encode(scope) and scope["scope"] == SCOPE and scope["sourceSha"] == source
         and scope["predecessor"] == BEFORE and scope["beforeScopeSha256"] == OLD_SCOPE, "SCOPE_IDENTITY")
    old_raw = read_regular(root / "before-scope.json")
    need(sha(old_raw) == OLD_SCOPE, "LINEAGE_DIGEST")
    old = json.loads(old_raw)
    need(old["sourceSha"] == OLD_SOURCE and delta(old, scope) == ["auth-client.js"]
         and scope["changedFiles"] == ["auth-client.js"], "DELTA")
    need(sha(read_regular(root / "hosting.json")) == old["hostingSha256"] == scope["hostingSha256"], "HOSTING")
    manifest(root, sha(raw), source)
    if bundle is not None:
        need(sha(read_regular(bundle)) == scope["files"]["auth-client.js"], "INDEPENDENT_BUNDLE_MISMATCH")
    return scope

if __name__ == "__main__":
    if sys.argv[1] == "build":
        build(Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]), sys.argv[5])
    elif sys.argv[1] == "verify":
        verify(Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4]) if len(sys.argv) > 4 else None)
    else:
        raise ValueError("COMMAND")
