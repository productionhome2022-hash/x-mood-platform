"""Build a narrowly scoped successor to the already-live profile release."""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

OLD_SCOPE = "b9bbfb0f76e0424b6582f0015ff82f1dcfd83969cba4bf6f833807d493b1735b"
NEW_SCOPE = "2581e95259cd1ac53edb950249725c1d553637bd391c75e7f9f82a41e656f868"
OLD_SOURCE = "8a27df293e044fdf9b053c87473b8ac1032c1388"
NEW_SOURCE = "d580f6898e11f3f6dc79ac47fe104dca6e957ba9"
BEFORE = {
    "channel": "projects/mawda-app-2026/sites/x-mood-platform/channels/live",
    "release": "projects/mawda-app-2026/sites/x-mood-platform/channels/live/releases/1798723431289000",
    "version": "projects/mawda-app-2026/sites/x-mood-platform/versions/46c5fad2d248632a",
}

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

def build(old_root, new_root, out, source):
    need(re.fullmatch(r"[a-f0-9]{40}", source), "SOURCE")
    old = manifest(old_root, OLD_SCOPE, OLD_SOURCE)
    new = manifest(new_root, NEW_SCOPE, NEW_SOURCE)
    changed = delta(old, new)
    need(changed == ["auth-client.js"], "UNAPPROVED_BYTE_DELTA")
    need(not out.exists(), "OUTPUT_EXISTS")
    out.mkdir()
    shutil.copytree(new_root / "site", out / "site")
    shutil.copyfile(old_root / "hosting.json", out / "hosting.json")
    shutil.copyfile(old_root / "scope.json", out / "before-scope.json")
    shutil.copyfile(new_root / "scope.json", out / "target-scope.json")
    scope = {"scope": "PROFILE_SOVEREIGN_SUCCESSOR_V1", "sourceSha": source,
             "predecessor": BEFORE, "beforeScopeSha256": OLD_SCOPE,
             "targetScopeSha256": NEW_SCOPE, "hostingSha256": new["hostingSha256"],
             "changedFiles": changed, "files": new["files"]}
    (out / "scope.json").write_bytes(encode(scope))
    verify(out, source)

def verify(root, source):
    need(re.fullmatch(r"[a-f0-9]{40}", source), "SOURCE")
    scope = json.loads(read_regular(root / "scope.json"))
    need(scope["scope"] == "PROFILE_SOVEREIGN_SUCCESSOR_V1" and scope["sourceSha"] == source
         and scope["predecessor"] == BEFORE and scope["beforeScopeSha256"] == OLD_SCOPE
         and scope["targetScopeSha256"] == NEW_SCOPE, "SCOPE_IDENTITY")
    old_raw = read_regular(root / "before-scope.json")
    new_raw = read_regular(root / "target-scope.json")
    need(sha(old_raw) == OLD_SCOPE and sha(new_raw) == NEW_SCOPE, "LINEAGE_DIGEST")
    old, new = json.loads(old_raw), json.loads(new_raw)
    need(old["sourceSha"] == OLD_SOURCE and new["sourceSha"] == NEW_SOURCE, "LINEAGE_SOURCE")
    need(delta(old, new) == ["auth-client.js"] and scope["changedFiles"] == ["auth-client.js"]
         and scope["files"] == new["files"], "DELTA")
    need(sha(read_regular(root / "hosting.json")) == old["hostingSha256"]
         == new["hostingSha256"] == scope["hostingSha256"], "HOSTING")
    site = root / "site"
    need(site.is_dir() and not site.is_symlink(), "SITE")
    actual = set()
    for p in site.rglob("*"):
        need(not p.is_symlink(), "SYMLINK")
        if p.is_file(): actual.add(p.relative_to(site).as_posix())
        else: need(p.is_dir(), "SPECIAL_FILE")
    need(actual == set(new["files"]), "INVENTORY")
    for n,h in new["files"].items():
        need(safe(n) and sha(read_regular(site / n)) == h, "HASH:" + n)
    return scope

if __name__ == "__main__":
    if sys.argv[1] == "build":
        build(Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]), sys.argv[5])
    elif sys.argv[1] == "verify":
        verify(Path(sys.argv[2]), sys.argv[3])
    else:
        raise ValueError("COMMAND")
