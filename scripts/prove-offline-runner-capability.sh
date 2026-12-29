#!/usr/bin/env bash
# Diagnostic namespace capability only. Never starts Firebase, Java, a test
# suite, a provider request, or a release. It deliberately cannot open gates.
set -Eeuo pipefail
export LC_ALL=C
fail() {
  printf 'OFFLINE_CAPABILITY_BLOCKED:%s\n' "$*" >&2
  if [[ "${evidence_initialized:-}" == 1 ]]; then printf 'reason=%s\n' "$*" >> "$out/status.txt"; fi
  exit 78
}
trap 'fail "unexpected failure at line $LINENO"' ERR
readonly SELF="$(/usr/bin/realpath -e -- "$0")"
readonly REL="scripts/prove-offline-runner-capability.sh"
readonly WORKFLOW=".github/workflows/offline-runner-capability.yml"

if [[ "${1:-}" == "--inside" ]]; then
  [[ $# -eq 7 ]] || fail "invalid-inside-arguments"
  shift
  readonly expected_sha="$1" expected_uid="$2" expected_gid="$3" outer_net="$4" outer_mnt="$5" outer_pid="$6"
  [[ "$expected_sha" =~ ^[0-9a-f]{40}$ && "$expected_uid" =~ ^[1-9][0-9]*$ && "$expected_gid" =~ ^[1-9][0-9]*$ ]] || fail "invalid-identity"
  inner_net="$(/usr/bin/stat -Lc %i /proc/self/ns/net)"
  inner_mnt="$(/usr/bin/stat -Lc %i /proc/self/ns/mnt)"
  inner_pid="$(/usr/bin/stat -Lc %i /proc/self/ns/pid)"
  [[ "$inner_net" != "$outer_net" && "$inner_mnt" != "$outer_mnt" && "$inner_pid" != "$outer_pid" ]] || fail "namespace-not-fresh"
  [[ "$(/usr/bin/id -u)" == "$expected_uid" && "$(/usr/bin/id -g)" == "$expected_gid" && "$(/usr/bin/id -G)" == "$expected_gid" ]] || fail "privilege-drop-failed"
  # /etc is intentionally empty. Do not invoke /usr/bin/awk through an
  # alternatives symlink; use only an actual executable inside the mounted
  # system binary directory. No /etc or additional host paths are exposed.
  for binary in /usr/bin/id /usr/bin/stat /usr/bin/grep /usr/bin/ls /usr/bin/readlink /usr/bin/env /usr/bin/realpath; do
    [[ -x "$binary" && "$(/usr/bin/readlink -f -- "$binary")" == "$binary" ]] || fail "proof-tool-unavailable:${binary##*/}"
  done
  awk_bin=""
  for candidate in /usr/bin/mawk /usr/bin/gawk; do
    [[ -x "$candidate" ]] || continue
    if [[ "$(/usr/bin/readlink -f -- "$candidate")" == "$candidate" ]]; then awk_bin="$candidate"; break; fi
  done
  [[ -n "$awk_bin" ]] || fail "direct-awk-unavailable"
  ip_bin="$(/usr/bin/readlink -f -- /usr/sbin/ip)" || fail "proof-ip-unavailable"
  [[ ( "$ip_bin" == /usr/sbin/ip || "$ip_bin" == /usr/bin/ip ) && -x "$ip_bin" ]] || fail "proof-ip-unavailable"
  for field in CapInh CapPrm CapEff CapBnd CapAmb; do
    value="$("$awk_bin" -v field="$field:" '$1==field {print $2}' "/proc/$$/status")"
    [[ "$value" =~ ^0+$ ]] || fail "capabilities-not-dropped:$field"
    printf '%s=%s\n' "$field" "$value"
  done
  /usr/bin/grep -Eq '^NoNewPrivs:[[:space:]]+1$' "/proc/$$/status" || fail "new-privileges-not-disabled"
  printf 'NoNewPrivs=1\n'
  [[ "$HOME" == /home/sandbox && -d /home/sandbox ]] || fail "HOME-not-isolated"
  home_entries="$(/usr/bin/ls -A /home/sandbox)" || fail "HOME-inventory-unavailable"
  [[ -z "$home_entries" ]] || fail "HOME-not-isolated"
  for directory in /root /run /tmp /work /etc; do
    [[ -d "$directory" ]] || fail "required-directory-missing:$directory"
    entries="$(/usr/bin/ls -A "$directory")" || fail "directory-inventory-unavailable:$directory"
    [[ -z "$entries" ]] || fail "unexpected-files:$directory"
  done
  for forbidden in /workspace /github /home/runner /mnt /opt /usr/local /var /root/.config /etc/gcloud /run/docker.sock; do
    [[ ! -e "$forbidden" && ! -L "$forbidden" ]] || fail "host-path-exposed:$forbidden"
  done
  # No inherited credential/host file descriptors beyond STDIO and this script.
  for fd in /proc/$$/fd/*; do
    number="${fd##*/}"
    if [[ "$number" =~ ^[012]$ ]]; then continue; fi
    # Directory enumeration can expose a transient descriptor already closed.
    [[ -L "$fd" ]] || continue
    [[ "$(/usr/bin/readlink "$fd")" == /input/proof.sh ]] || fail "unexpected-inherited-descriptor:$number"
  done
  # No inherited credentials, proxy, cloud configuration or host socket.
  environment_rows="$(/usr/bin/env)" || fail "environment-inventory-unavailable"
  [[ -n "$environment_rows" ]] || fail "environment-inventory-empty"
  while IFS='=' read -r name _; do
    case "$name" in PATH|HOME|LC_ALL|PWD|SHLVL|_) ;; *) fail "unexpected-environment-name:$name";; esac
  done <<< "$environment_rows"
  for target in / /tmp /run /home /root /work /input /etc /dev; do
    "$awk_bin" -v target="$target" '$5==target && $0 ~ / - tmpfs / {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "mount-not-isolated:$target"
  done
  for target in /usr/bin /usr/sbin /usr/lib /usr/lib64 /input/proof.sh; do
    "$awk_bin" -v target="$target" '$5==target && $6 ~ /(^|,)ro(,|$)/ {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "mount-not-readonly:$target"
  done
  # Only the expected read-only system binaries and the source-bound proof
  # are host-backed. Host HOME, workspace, /var, sockets and credentials are absent.
  mount_rows="$("$awk_bin" '{for(i=7;i<=NF;i++) if($i=="-"){print $5,$(i+1);break}}' /proc/self/mountinfo)" || fail "mount-inventory-unavailable"
  [[ -n "$mount_rows" ]] || fail "mount-inventory-empty"
  while read -r target kind; do
    case "$target:$kind" in
      /:tmpfs|/tmp:tmpfs|/run:tmpfs|/home:tmpfs|/root:tmpfs|/work:tmpfs|/input:tmpfs|/etc:tmpfs|/dev:tmpfs|/proc:proc|/usr/bin:*|/usr/sbin:*|/usr/lib:*|/usr/lib64:*|/input/proof.sh:*) ;;
      *) fail "unexpected-mount:$target";;
    esac
  done <<< "$mount_rows"
  link_rows="$("$ip_bin" -o link show)" || fail "interface-inventory-unavailable"
  [[ -n "$link_rows" ]] || fail "interface-inventory-empty"
  mapfile -t links <<< "$link_rows"
  [[ "${#links[@]}" -eq 1 && "${links[0]}" =~ ^[0-9]+:\ lo:\ .*LOOPBACK.*UP ]] || fail "network-interface-not-loopback-only"
  "$ip_bin" -o -4 addr show dev lo | /usr/bin/grep -Fq '127.0.0.1/8' || fail "loopback-not-ready"
  # Route lookups query local kernel state only; no traffic is transmitted.
  if "$ip_bin" -4 route get 192.0.2.1 >"$HOME/route4" 2>&1; then fail "nonlocal-IPv4-route"; fi
  /usr/bin/grep -Eiq "network is unreachable|no route to host" "$HOME/route4" || fail "IPv4-route-proof-error"
  if "$ip_bin" -6 route get 2001:db8::1 >"$HOME/route6" 2>&1; then fail "nonlocal-IPv6-route"; fi
  /usr/bin/grep -Eiq "network is unreachable|no route to host" "$HOME/route6" || fail "IPv6-route-proof-error"
  for family in -4 -6; do
    routes="$( "$ip_bin" "$family" route show table all)"
    while IFS= read -r route; do
      [[ -z "$route" || "$route" == *" dev lo "* || "$route" == *" dev lo" ]] || fail "nonlocal-route-table"
      [[ "$route" != default* && "$route" != *" via "* ]] || fail "routed-egress"
    done <<< "$routes"
  done
  printf 'source_sha=%s\nouter_net=%s\ninner_net=%s\nouter_mnt=%s\ninner_mnt=%s\nouter_pid=%s\ninner_pid=%s\nuid=%s\ngid=%s\n' "$expected_sha" "$outer_net" "$inner_net" "$outer_mnt" "$inner_mnt" "$outer_pid" "$inner_pid" "$expected_uid" "$expected_gid"
  printf 'loopback_ready=true\nnonlocal_route_present=false\ncredential_paths_exposed=false\nCAPABILITY_PROOF_PASS_ONLY_NO_EMULATOR_STARTED\n'
  exit 0
fi

if [[ "${1:-}" == "--setup" ]]; then
  [[ $# -eq 9 && "$(id -u)" == 0 ]] || fail "privileged-setup-invalid"
  shift
  readonly expected_sha="$1" expected_digest="$2" target_uid="$3" target_gid="$4" outer_net="$5" outer_mnt="$6" outer_pid="$7" rootfs="$8"
  [[ "$expected_sha" =~ ^[0-9a-f]{40}$ && "$expected_digest" =~ ^[0-9a-f]{64}$ && "$target_uid" =~ ^[1-9][0-9]*$ && "$target_gid" =~ ^[1-9][0-9]*$ ]] || fail "invalid-setup-identity"
  [[ "$rootfs" == /tmp/xmood-offline-proof.* && -d "$rootfs" && ! -L "$rootfs" && -z "$(ls -A "$rootfs")" ]] || fail "invalid-disposable-root"
  [[ "$(sha256sum "$SELF" | cut -d ' ' -f1)" == "$expected_digest" ]] || fail "proof-source-changed"
  [[ "$(stat -Lc %i /proc/self/ns/net)" != "$outer_net" && "$(stat -Lc %i /proc/self/ns/mnt)" != "$outer_mnt" && "$(stat -Lc %i /proc/self/ns/pid)" != "$outer_pid" ]] || fail "setup-not-in-fresh-namespace"
  # All privileged operations below are confined to the new namespace.
  /usr/bin/mount --make-rprivate /
  /usr/bin/mount -t tmpfs -o mode=0755,nosuid,nodev tmpfs "$rootfs"
  mkdir -p "$rootfs"/{usr/bin,usr/sbin,usr/lib,usr/lib64,proc,tmp,run,home,root,work,input,etc,dev}
  for target in tmp run home root work input etc dev; do
    /usr/bin/mount -t tmpfs -o mode=0755,nosuid,nodev,noexec tmpfs "$rootfs/$target"
  done
  ln -s /proc/self/fd "$rootfs/dev/fd"
  ln -s /proc/self/fd/0 "$rootfs/dev/stdin"
  ln -s /proc/self/fd/1 "$rootfs/dev/stdout"
  ln -s /proc/self/fd/2 "$rootfs/dev/stderr"
  mkdir -p "$rootfs/home/sandbox"
  chown "$target_uid:$target_gid" "$rootfs/home/sandbox"
  for directory in usr/bin usr/sbin usr/lib usr/lib64; do
    [[ -d "/$directory" ]] || fail "required-runtime-missing:$directory"
    /usr/bin/mount --bind "/$directory" "$rootfs/$directory"
    /usr/bin/mount -o remount,bind,ro,nosuid,nodev "$rootfs/$directory"
  done
  ln -s usr/bin "$rootfs/bin"
  ln -s usr/sbin "$rootfs/sbin"
  ln -s usr/lib "$rootfs/lib"
  ln -s usr/lib64 "$rootfs/lib64"
  : > "$rootfs/input/proof.sh"
  /usr/bin/mount --bind "$SELF" "$rootfs/input/proof.sh"
  /usr/bin/mount -o remount,bind,ro,nosuid,nodev,noexec "$rootfs/input/proof.sh"
  /usr/bin/mount -t proc -o nosuid,nodev,noexec proc "$rootfs/proc"
  /usr/sbin/ip link set lo up
  # Root is used solely to configure isolated kernel namespaces/mounts.
  # The only executed proof then runs as the original non-root UID with zero
  # capabilities, no supplementary groups, and no-new-privs.
  exec /usr/sbin/chroot "$rootfs" /usr/bin/setpriv --reuid "$target_uid" --regid "$target_gid" --clear-groups --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs /usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME=/home/sandbox LC_ALL=C /usr/bin/bash /input/proof.sh --inside "$expected_sha" "$target_uid" "$target_gid" "$outer_net" "$outer_mnt" "$outer_pid"
fi

[[ $# -eq 2 && "$(id -u)" != 0 ]] || fail "usage: expected_commit_sha evidence_directory"
readonly expected_sha="$1" out="$2"
[[ "$expected_sha" =~ ^[0-9a-f]{40}$ && "$out" == /* ]] || fail "invalid-source-or-evidence-path"
umask 077
mkdir -p "$out"
[[ -z "$(ls -A "$out")" ]] || fail "evidence-directory-must-be-empty"
printf 'status=BLOCKED\nsource_sha=%s\n' "$expected_sha" > "$out/status.txt"
evidence_initialized=1
finalize() {
  rc=$?
  if [[ "$rc" != 0 ]]; then printf 'exit_code=%s\n' "$rc" >> "$out/status.txt"; fi
  (cd "$out" && for file in status.txt source-sha256.txt runner.txt negative-proof.txt negative-proof.stderr proof.txt proof.stderr; do [[ ! -f "$file" ]] || sha256sum "$file"; done) > "$out/evidence.sha256"
}
trap finalize EXIT
repo="$(git -C "$(dirname "$SELF")" rev-parse --show-toplevel)" || fail "source-not-a-git-checkout"
[[ "$SELF" == "$repo/$REL" && "$(git -C "$repo" rev-parse HEAD)" == "$expected_sha" && "${GITHUB_SHA:-}" == "$expected_sha" && "${GITHUB_REF:-}" == refs/heads/main ]] || fail "not-exact-main-workflow-checkout"
for relative in "$REL" "$WORKFLOW"; do
  git -C "$repo" show "$expected_sha:$relative" | cmp -s - "$repo/$relative" || fail "proof-input-not-commit-exact:$relative"
done
sha256sum "$SELF" "$repo/$WORKFLOW" > "$out/source-sha256.txt"
source_digest="$(sha256sum "$SELF" | cut -d ' ' -f1)"
uid="$(id -u)"; gid="$(id -g)"
outer_net="$(stat -Lc %i /proc/self/ns/net)"
outer_mnt="$(stat -Lc %i /proc/self/ns/mnt)"
outer_pid="$(stat -Lc %i /proc/self/ns/pid)"
rootfs="$(mktemp -d /tmp/xmood-offline-proof.XXXXXXXX)"
# Independent negative control: supplying the host namespace as if the proof
# were isolated must fail with no success marker, before privileged setup.
if /usr/bin/bash "$SELF" --inside "$expected_sha" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" > "$out/negative-proof.txt" 2>"$out/negative-proof.stderr"; then
  fail "negative-control-incorrectly-passed"
else
  negative_rc=$?
fi
[[ "$negative_rc" == 78 ]] && grep -Fq "OFFLINE_CAPABILITY_BLOCKED:namespace-not-fresh" "$out/negative-proof.stderr" && ! grep -Fq "CAPABILITY_PROOF_PASS_ONLY_NO_EMULATOR_STARTED" "$out/negative-proof.txt" || fail "negative-control-not-proven"
printf 'runner=%s\nrun_id=%s\nrun_attempt=%s\nobserved_utc=%s\n' "${RUNNER_OS:-unknown}" "${GITHUB_RUN_ID:-unknown}" "${GITHUB_RUN_ATTEMPT:-unknown}" "$(date -u +%FT%TZ)" > "$out/runner.txt"
[[ -x /usr/bin/sudo && -x /usr/bin/unshare && -x /usr/bin/setpriv ]] || fail "host-namespace-tools-unavailable"
if ! /usr/bin/env -i PATH=/usr/sbin:/usr/bin LC_ALL=C /usr/bin/sudo -n -- /usr/bin/unshare --net --mount --pid --ipc --uts --fork --kill-child=SIGKILL -- /usr/bin/bash "$SELF" --setup "$expected_sha" "$source_digest" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" "$rootfs" </dev/null > "$out/proof.txt" 2>"$out/proof.stderr"; then
  # Raw stderr remains in the hashed artifact. Print only bounded, classified
  # diagnostics; never dump arbitrary root-setup stderr or environment values.
  /usr/bin/python3 - "$out/proof.stderr" <<'PY'
import re, sys
with open(sys.argv[1], "rb") as f:
    sample = f.read(4096).decode("ascii", errors="replace")
shown = 0
for line in sample.splitlines():
    code = re.fullmatch(r"OFFLINE_CAPABILITY_BLOCKED:([A-Za-z0-9_-]{1,80})(?::[^\r\n]*)?", line)
    missing = re.fullmatch(r"/input/proof\.sh: line (\d{1,4}): ([A-Za-z0-9_.-]{1,80}): (command not found|No such file or directory|Permission denied)", line)
    if code:
        print("proof-diagnostic: " + code.group(1)); shown += 1
    elif missing:
        print("proof-diagnostic: isolated line " + missing.group(1) + ": " + missing.group(2) + ": " + missing.group(3)); shown += 1
    if shown >= 12:
        break
if not shown:
    print("proof-diagnostic: unclassified failure; inspect hashed artifact")
PY
  fail "runner-cannot-prove-offline-capability"
fi
[[ "$(grep -Fxc 'CAPABILITY_PROOF_PASS_ONLY_NO_EMULATOR_STARTED' "$out/proof.txt")" == 1 ]] || fail "success-proof-marker-missing"
printf 'status=CAPABILITY_PROOF_PASS_ONLY\nsource_sha=%s\nactual_emulator=NOT_RUN\nrelease_authorized=false\n' "$expected_sha" > "$out/status.txt"
cat "$out/status.txt"
