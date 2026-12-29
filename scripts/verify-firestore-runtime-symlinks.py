#!/usr/bin/env python3
"""Validate a disposable public runtime tree; never follow links outside it."""
import collections
import json
import os
import pathlib
import stat
import sys

MAX_DETAILS = 12

class LinkError(Exception):
    pass

def check_link(root, relative, kind):
    pending = collections.deque(relative.parts)
    resolved = []
    hops = 0
    while pending:
        part = pending.popleft()
        if part in ("", "."):
            continue
        if part == "..":
            if not resolved:
                raise LinkError("relative-target-escapes-tree")
            resolved.pop()
            continue
        candidate = root.joinpath(*resolved, part)
        try:
            mode = candidate.lstat().st_mode
        except OSError:
            raise LinkError("target-unavailable-within-tree") from None
        if stat.S_ISLNK(mode):
            hops += 1
            if hops > 64:
                raise LinkError("symlink-cycle-or-depth-limit")
            raw = os.readlink(candidate)
            # Never stat, resolve, copy or mount an external target. Absolute
            # links are not relocatable into our chroot, even if host-local.
            if os.path.isabs(raw):
                if kind == "java" and candidate.relative_to(root).as_posix() == "lib/security/cacerts" and raw == "/etc/ssl/certs/adoptium/cacerts":
                    raise LinkError("runner-shared-adoptium-truststore")
                raise LinkError("absolute-link-not-relocatable")
            pending = collections.deque(pathlib.PurePosixPath(raw).parts + tuple(pending))
        else:
            if pending and not stat.S_ISDIR(mode):
                raise LinkError("target-component-not-directory")
            if not (stat.S_ISDIR(mode) or stat.S_ISREG(mode)):
                raise LinkError("target-not-regular-runtime-file-or-directory")
            resolved.append(part)
    if not resolved:
        raise LinkError("symlink-target-is-tree-root")

def verify_tree(root, kind):
    root = pathlib.Path(root)
    if not root.is_absolute() or root.is_symlink() or not root.is_dir() or root.resolve() != root:
        return {"tree": kind, "links": 0, "violations": 1, "details": [{"link": ".", "classification": "tree-root-not-canonical"}]}
    details = []
    checked = violations = 0
    def report(relative, classification):
        nonlocal violations
        violations += 1
        if len(details) < MAX_DETAILS:
            # Only bounded relative names from staged public files. Never
            # include symlink target values, absolute paths or file contents.
            name = "".join(c if c.isascii() and (c.isalnum() or c in "/._-@+") else "?" for c in relative)
            details.append({"link": name[:160], "classification": classification})
    def on_error(_):
        report(".", "tree-inventory-failed")
    for directory, dirs, files in os.walk(root, followlinks=False, onerror=on_error):
        for name in sorted(dirs + files):
            p = pathlib.Path(directory) / name
            relative = p.relative_to(root)
            try:
                entry_mode = p.lstat().st_mode
            except OSError:
                report(relative.as_posix(), "tree-entry-metadata-unavailable")
                continue
            if not stat.S_ISLNK(entry_mode):
                continue
            checked += 1
            try:
                check_link(root, relative, kind)
            except LinkError as error:
                report(relative.as_posix(), str(error))
            except OSError:
                report(relative.as_posix(), "symlink-metadata-unavailable")
    return {"tree": kind, "links": checked, "violations": violations, "details": details}

def main():
    if len(sys.argv) != 3:
        print(json.dumps({"status": "BLOCKED", "reason": "expected-npm-and-java-trees"}))
        return 78
    results = [verify_tree(pathlib.Path(sys.argv[1]), "npm"), verify_tree(pathlib.Path(sys.argv[2]), "java")]
    blocked = any(r["violations"] for r in results)
    print(json.dumps({"status": "BLOCKED" if blocked else "CONFINED_SYMLINKS_ONLY", "trees": results}, separators=(",", ":")))
    return 78 if blocked else 0

if __name__ == "__main__":
    raise SystemExit(main())
