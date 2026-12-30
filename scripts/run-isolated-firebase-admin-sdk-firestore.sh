#!/usr/bin/env bash
# Runs only isolated Firebase Admin SDK Firestore probe, guest privacy, premium profile, advertising intake, direct text read and owner-control negatives using the official pinned
# Java emulator. No Auth/Storage/Functions emulator, ADC fetch, real credentials,
# live provider resource request, or release authorization. Public artifact
# caching occurs before restricted execution; all test records are isolated.
set -Eeuo pipefail
export LC_ALL=C
fail() {
  printf 'ISOLATED_FIREBASE_ADMIN_SDK_FIRESTORE_BLOCKED:%s\n' "$*" >&2
  if [[ "${evidence_initialized:-}" == 1 ]]; then printf 'reason=%s\n' "$*" >> "$out/status.txt"; fi
  exit 78
}
trap 'fail "unexpected failure at line $LINENO"' ERR
# BEGIN_ADMIN_TAP_VERIFIER
# Pure receipt verifier; actual launcher must first prove isolation and execute.
# Test inventory count is passed from the identical reviewed literal array.
# Bash dynamic scope: do not shadow read-only caller inventory variables.
verify_admin_suite_tap() {
  local admin_tap_tap="$1" admin_tap_expected_entries="$2" admin_tap_expected_tests="$3" admin_tap_marker admin_tap_reason admin_tap_actual
  local -a admin_tap_entry_markers=(
    FIREBASE_ADMIN_SDK_CREDENTIAL_ATTEMPTS_ZERO:credential-zero-proof-missing
    GUEST_PRIVACY_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:guest-privacy-injection-proof-missing
    PREMIUM_PROFILE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:premium-profile-injection-proof-missing
    ADVERTISING_INTAKE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:advertising-intake-injection-proof-missing
    DIRECT_TEXT_READ_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:direct-text-read-injection-proof-missing
    OWNER_CONTROL_NEGATIVE_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:owner-control-negative-injection-proof-missing
    PUSH_TOKEN_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:push-token-injection-proof-missing
    ROOM_EVENTS_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:room-events-injection-proof-missing
    WALLET_TRANSFER_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:wallet-transfer-member-injection-proof-missing
    DIRECT_CALL_SIGNALING_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:direct-call-signaling-injection-proof-missing
    ROOM_RENTAL_MEMBER_ADMIN_INJECTION_CREDENTIAL_ATTEMPTS_ZERO:room-rental-member-injection-proof-missing
  )
  [[ "$admin_tap_expected_entries" =~ ^[1-9][0-9]*$ && "$admin_tap_expected_tests" =~ ^[1-9][0-9]*$ &&
     "$admin_tap_expected_entries" == "${#admin_tap_entry_markers[@]}" ]] || fail "admin-sdk-probe-entry-marker-inventory-mismatch"
  [[ "$(/usr/bin/grep -Fxc '# SAME_PROCESS_FIREBASE_ADMIN_SDK_PREFLIGHT_PASS' "$admin_tap_tap")" == "$admin_tap_expected_entries" ]] || fail "child-proof-marker-missing"
  for admin_tap_actual in "${admin_tap_entry_markers[@]}"; do
    admin_tap_marker="${admin_tap_actual%%:*}"; admin_tap_reason="${admin_tap_actual#*:}"
    [[ "$(/usr/bin/grep -Fxc "# $admin_tap_marker" "$admin_tap_tap")" == 1 ]] || fail "$admin_tap_reason"
  done
  [[ "$(/usr/bin/grep -Fxc '# OWNER_CONTROL_NEGATIVE_ZERO_DATA_PROVIDER_ATTEMPTS' "$admin_tap_tap")" == 1 ]] || fail "owner-control-negative-zero-attempts-proof-missing"
  # Exact terminal summary cardinality, not substring or success by presence.
  for admin_tap_marker in "# tests $admin_tap_expected_tests" "# pass $admin_tap_expected_tests" '# fail 0' '# skipped 0' '# cancelled 0' '# todo 0'; do
    [[ "$(/usr/bin/grep -Fxc "$admin_tap_marker" "$admin_tap_tap")" == 1 ]] || fail "required-admin-sdk-probe-results-incomplete"
  done
  for admin_tap_marker in tests pass fail skipped cancelled todo; do
    [[ "$(/usr/bin/grep -Ec "^# $admin_tap_marker [0-9]+$" "$admin_tap_tap")" == 1 ]] || fail "duplicate-or-conflicting-admin-sdk-terminal-summary"
  done
}
# END_ADMIN_TAP_VERIFIER
readonly SELF="$(/usr/bin/realpath -e -- "$0")"
readonly REL="scripts/run-isolated-firebase-admin-sdk-firestore.sh"
readonly WORKFLOW=".github/workflows/isolated-firebase-admin-sdk-firestore.yml"
readonly SYMLINK_VERIFIER="scripts/verify-firestore-runtime-symlinks.py"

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
  for directory in /root /run /tmp /etc; do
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
  for target in / /tmp /run /home /root /work /input /runtime /etc /dev; do
    "$awk_bin" -v target="$target" '$5==target && $0 ~ / - tmpfs / {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "mount-not-isolated:$target"
  done
  for target in /work/functions/lib /usr/bin /usr/sbin /usr/lib /usr/lib64 /input/proof.sh /input/runtime-manifest.sha256 /runtime/node /runtime/java /runtime/firestore.jar /work/firebase.json /work/firestore.rules /work/functions/package.json /work/functions/package-lock.json /work/functions/node_modules /work/functions/test/rules/firebase-admin-sdk-firestore.test.js /work/functions/test/integration/guest-privacy.integration.test.js /work/functions/test/integration/premium-profile.integration.test.js /work/functions/test/integration/advertising-intake.integration.test.js /work/functions/test/integration/direct-text-read.integration.test.js /work/functions/test/integration/owner-control-negative.integration.test.js /work/functions/test/integration/push-token.integration.test.js /work/functions/test/integration/room-events.integration.test.js /work/functions/test/integration/wallet-transfer-member.integration.test.js /work/functions/test/integration/direct-call-signaling.integration.test.js /work/functions/test/integration/room-rental-member.integration.test.js /work/functions/scripts/local-emulator-routing.cjs /work/functions/scripts/verified-firebase-admin-sdk-preflight.cjs; do
    "$awk_bin" -v target="$target" '$5==target && $6 ~ /(^|,)ro(,|$)/ {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "mount-not-readonly:$target"
  done
  # Only selected runtime executables/native modules may execute; all are
  # still read-only, nosuid and nodev. Other source and jar inputs are noexec.
  for target in /runtime/node /runtime/java /work/functions/node_modules; do
    "$awk_bin" -v target="$target" '$5==target && $6 ~ /(^|,)ro(,|$)/ && $6 ~ /(^|,)nosuid(,|$)/ && $6 ~ /(^|,)nodev(,|$)/ && $6 !~ /(^|,)noexec(,|$)/ {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "runtime-mount-execution-flags:$target"
  done
  for target in /work/functions/lib /runtime/firestore.jar /input/runtime-manifest.sha256 /work/firebase.json /work/firestore.rules /work/functions/package.json /work/functions/package-lock.json /work/functions/test/rules/firebase-admin-sdk-firestore.test.js /work/functions/test/integration/guest-privacy.integration.test.js /work/functions/test/integration/premium-profile.integration.test.js /work/functions/test/integration/advertising-intake.integration.test.js /work/functions/test/integration/direct-text-read.integration.test.js /work/functions/test/integration/owner-control-negative.integration.test.js /work/functions/test/integration/push-token.integration.test.js /work/functions/test/integration/room-events.integration.test.js /work/functions/test/integration/wallet-transfer-member.integration.test.js /work/functions/test/integration/direct-call-signaling.integration.test.js /work/functions/test/integration/room-rental-member.integration.test.js /work/functions/scripts/local-emulator-routing.cjs /work/functions/scripts/verified-firebase-admin-sdk-preflight.cjs; do
    "$awk_bin" -v target="$target" '$5==target && $6 ~ /(^|,)noexec(,|$)/ {ok=1} END{exit !ok}' /proc/self/mountinfo || fail "data-input-executable:$target"
  done
  # Only the expected read-only system binaries and the source-bound proof
  # are host-backed. Host HOME, workspace, /var, sockets and credentials are absent.
  mount_rows="$("$awk_bin" '{for(i=7;i<=NF;i++) if($i=="-"){print $5,$(i+1);break}}' /proc/self/mountinfo)" || fail "mount-inventory-unavailable"
  [[ -n "$mount_rows" ]] || fail "mount-inventory-empty"
  while read -r target kind; do
    case "$target:$kind" in
      /:tmpfs|/tmp:tmpfs|/run:tmpfs|/home:tmpfs|/root:tmpfs|/work:tmpfs|/input:tmpfs|/runtime:tmpfs|/etc:tmpfs|/dev:tmpfs|/proc:proc|/usr/bin:*|/usr/sbin:*|/usr/lib:*|/usr/lib64:*|/input/proof.sh:*|/input/runtime-manifest.sha256:*|/runtime/node:*|/runtime/java:*|/runtime/firestore.jar:*|/work/firebase.json:*|/work/firestore.rules:*|/work/functions/package.json:*|/work/functions/package-lock.json:*|/work/functions/node_modules:*|/work/functions/test/rules/firebase-admin-sdk-firestore.test.js:*|/work/functions/test/integration/guest-privacy.integration.test.js:*|/work/functions/test/integration/premium-profile.integration.test.js:*|/work/functions/test/integration/advertising-intake.integration.test.js:*|/work/functions/test/integration/direct-text-read.integration.test.js:*|/work/functions/test/integration/owner-control-negative.integration.test.js:*|/work/functions/test/integration/push-token.integration.test.js:*|/work/functions/test/integration/room-events.integration.test.js:*|/work/functions/test/integration/wallet-transfer-member.integration.test.js:*|/work/functions/test/integration/direct-call-signaling.integration.test.js:*|/work/functions/test/integration/room-rental-member.integration.test.js:*|/work/functions/lib:*|/work/functions/scripts/local-emulator-routing.cjs:*|/work/functions/scripts/verified-firebase-admin-sdk-preflight.cjs:*|/dev/null:*|/dev/random:*|/dev/urandom:*) ;;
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
  printf 'loopback_ready=true\nnonlocal_route_present=false\ncredential_paths_exposed=false\nSAME_NAMESPACE_PRESTART_PROOF_PASS\n'
  # Every runtime input was staged outside the namespace, then mounted read-only.
  /usr/bin/sha256sum -c --strict /input/runtime-manifest.sha256 || fail "runtime-input-integrity"
  [[ "$(/usr/bin/stat -c %s /runtime/firestore.jar)" == 136707194 ]] || fail "jar-size-mismatch"
  [[ "$(/usr/bin/sha256sum /runtime/firestore.jar | /usr/bin/cut -d ' ' -f1)" == 9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c ]] || fail "jar-digest-mismatch"
  /runtime/node -e 'const fs=require("node:fs"), read=p=>JSON.parse(fs.readFileSync(p,"utf8"));const c=read("/work/firebase.json"), l=read("/work/functions/package-lock.json"), cli=read("/work/functions/node_modules/firebase-tools/package.json"), j=read("/work/functions/node_modules/firebase-tools/lib/emulator/downloadableEmulatorInfo.json").firestore;if(c.emulators?.firestore?.host!=="127.0.0.1"||c.emulators?.firestore?.port!==8080||l.packages["node_modules/firebase-tools"].version!=="15.37.0"||cli.version!=="15.37.0"||j.version!=="1.22.0"||j.expectedSize!==136707194||j.expectedChecksumSHA256!=="9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c") process.exit(78)' || fail "locked-CLI-jar-config-mismatch"
  # Recheck the same staged runtime inside the isolated namespace before Java
  # Firestore startup; no provider or emulator action occurs in this version query.
  /runtime/java/bin/java -version >"$HOME/java-version.txt" 2>&1 || fail "isolated-Java-version-query-failed"
  /usr/bin/grep -Eq '^(openjdk|java) version "21([.][0-9]+)*([-+][0-9A-Za-z.-]+)?"([[:space:]]|$)' "$HOME/java-version.txt" || fail "isolated-Java-major-mismatch"
  /usr/bin/cat "$HOME/java-version.txt"
  # The pinned firebase-tools 15.37.0 source defines these exact jar flags.
  # Direct Java invocation avoids Firebase CLI provider discovery, auth and
  # synthetic Storage defaults for the actual production project identifier.
  cd /home/sandbox
  # A shell cd exports OLDPWD. Start the daemon with an exact empty-env
  # boundary, rather than inheriting shell state or allowing extra names.
  /usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME=/home/sandbox LC_ALL=C /runtime/java/bin/java -Djava.net.preferIPv4Stack=true -Duser.language=en -Duser.home=/home/sandbox -Djava.io.tmpdir=/tmp -jar /runtime/firestore.jar --host 127.0.0.1 --port 8080 --project_id mawda-app-2026 --single_project_mode true --rules /work/firestore.rules >"$HOME/emulator.log" 2>&1 &
  emulator_pid=$!
  stop_daemon() { rc=$?; kill "$emulator_pid" 2>/dev/null || true; wait "$emulator_pid" 2>/dev/null || true; if [[ "$rc" != 0 ]]; then printf 'EMULATOR_FAILURE_LOG_BOUNDED\n'; /usr/bin/tail -c 4096 "$HOME/emulator.log" || true; fi; }
  trap stop_daemon EXIT
  ready=false
  for ((i=0; i<60; i++)); do
    kill -0 "$emulator_pid" 2>/dev/null || fail "emulator-exited-before-readiness"
    for name in net mnt pid; do
      [[ "$(/usr/bin/stat -Lc %i "/proc/$emulator_pid/ns/$name")" == "$(/usr/bin/stat -Lc %i "/proc/self/ns/$name")" ]] || fail "daemon-namespace-differs"
    done
    tcp4="$("$awk_bin" '$4=="0A"{print $2}' /proc/net/tcp)" || fail "listener-proof-unavailable"
    tcp6="$("$awk_bin" '$4=="0A"{print $2}' /proc/net/tcp6)" || fail "listener-proof-unavailable"
    [[ -z "$tcp6" ]] || fail "non-IPv4-listener"
    while IFS= read -r listener; do [[ -z "$listener" || "$listener" == 0100007F:* ]] || fail "non-loopback-listener"; done <<< "$tcp4"
    if /usr/bin/grep -Fxq '0100007F:1F90' <<< "$tcp4"; then ready=true; break; fi
    /usr/bin/sleep 1
  done
  [[ "$ready" == true ]] || fail "emulator-readiness-timeout"
  printf 'FIRESTORE_LOCAL_DAEMON_READY project=mawda-app-2026 database=(default) host=127.0.0.1:8080 pid=%s\n' "$emulator_pid"
  # Environment is explicitly constructed after pre-start proof. The Node test
  # process proves its own namespaces, daemon namespaces, capabilities, mounts,
  # credential exclusions and listener before importing Firebase Admin SDK.
  # Single reviewed literal inventory for execution and all count gates.
  readonly -a test_entries=(
    /work/functions/test/rules/firebase-admin-sdk-firestore.test.js
    /work/functions/test/integration/guest-privacy.integration.test.js
    /work/functions/test/integration/premium-profile.integration.test.js
    /work/functions/test/integration/advertising-intake.integration.test.js
    /work/functions/test/integration/direct-text-read.integration.test.js
    /work/functions/test/integration/owner-control-negative.integration.test.js
    /work/functions/test/integration/push-token.integration.test.js
    /work/functions/test/integration/room-events.integration.test.js
    /work/functions/test/integration/wallet-transfer-member.integration.test.js
    /work/functions/test/integration/direct-call-signaling.integration.test.js
    /work/functions/test/integration/room-rental-member.integration.test.js
  )
  readonly expected_entries="${#test_entries[@]}"
  [[ "$expected_entries" -gt 0 ]] || fail "admin-sdk-probe-entry-inventory-empty"
  expected_tests=0
  declare -A seen_entries=()
  for entry in "${test_entries[@]}"; do
    [[ -z "${seen_entries[$entry]:-}" && -f "$entry" && ! -L "$entry" ]] || fail "admin-sdk-probe-entry-invalid-or-duplicate"
    seen_entries["$entry"]=1
    entry_tests="$(/usr/bin/grep -c '^test("' "$entry")" || fail "admin-sdk-probe-entry-test-inventory-empty"
    [[ "$entry_tests" =~ ^[1-9][0-9]*$ ]] || fail "admin-sdk-probe-entry-test-inventory-empty"
    expected_tests=$((expected_tests + entry_tests))
  done
  /usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME=/home/sandbox LC_ALL=C GCLOUD_PROJECT=mawda-app-2026 FIREBASE_PROJECT_ID=mawda-app-2026 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIRESTORE_ENABLE_TRACING=off XMOOD_FIREBASE_ADMIN_SDK_FIRESTORE_MODE=same-process-local-only XMOOD_FIRESTORE_JAVA_PID="$emulator_pid" XMOOD_PROOF_UID="$expected_uid" XMOOD_PROOF_OUTER_NET="$outer_net" XMOOD_PROOF_OUTER_MNT="$outer_mnt" XMOOD_PROOF_OUTER_PID="$outer_pid" XMOOD_PROOF_INNER_NET="$inner_net" XMOOD_PROOF_INNER_MNT="$inner_mnt" XMOOD_PROOF_INNER_PID="$inner_pid" /usr/bin/timeout --kill-after=15s 120s /runtime/node --test --test-concurrency=1 --test-reporter=tap "${test_entries[@]}" >"$HOME/results.tap" 2>&1 || { /usr/bin/cat "$HOME/results.tap"; fail "firebase-admin-sdk-firestore-suite-failed"; }
  /usr/bin/cat "$HOME/results.tap"
  verify_admin_suite_tap "$HOME/results.tap" "$expected_entries" "$expected_tests"
  kill -0 "$emulator_pid" 2>/dev/null || fail "daemon-died-during-tests"
  printf 'FIREBASE_ADMIN_SDK_FIRESTORE_SAME_NAMESPACE_PASS_ONLY tests=%s release_authorized=false\n' "$expected_tests"
  exit 0
fi

if [[ "${1:-}" == "--setup" ]]; then
  [[ $# -eq 10 && "$(id -u)" == 0 ]] || fail "privileged-setup-invalid"
  shift
  readonly expected_sha="$1" expected_digest="$2" target_uid="$3" target_gid="$4" outer_net="$5" outer_mnt="$6" outer_pid="$7" rootfs="$8" stage="$9"
  [[ "$expected_sha" =~ ^[0-9a-f]{40}$ && "$expected_digest" =~ ^[0-9a-f]{64}$ && "$target_uid" =~ ^[1-9][0-9]*$ && "$target_gid" =~ ^[1-9][0-9]*$ ]] || fail "invalid-setup-identity"
  [[ "$rootfs" == /tmp/xmood-firebase-admin-sdk-root.* && -d "$rootfs" && ! -L "$rootfs" && -z "$(ls -A "$rootfs")" ]] || fail "invalid-disposable-root"
  [[ "$stage" == /tmp/xmood-firebase-admin-sdk-stage.* && -d "$stage" && ! -L "$stage" ]] || fail "stage-not-disposable"
  [[ "$(sha256sum "$SELF" | cut -d ' ' -f1)" == "$expected_digest" ]] || fail "proof-source-changed"
  [[ "$(stat -Lc %i /proc/self/ns/net)" != "$outer_net" && "$(stat -Lc %i /proc/self/ns/mnt)" != "$outer_mnt" && "$(stat -Lc %i /proc/self/ns/pid)" != "$outer_pid" ]] || fail "setup-not-in-fresh-namespace"
  # All privileged operations below are confined to the new namespace.
  /usr/bin/mount --make-rprivate /
  /usr/bin/mount -t tmpfs -o mode=0755,nosuid,nodev tmpfs "$rootfs"
  mkdir -p "$rootfs"/{usr/bin,usr/sbin,usr/lib,usr/lib64,proc,tmp,run,home,root,work,input,runtime,etc,dev}
  for target in tmp run home root work input runtime etc dev; do
    /usr/bin/mount -t tmpfs -o mode=0755,nosuid,nodev,noexec tmpfs "$rootfs/$target"
  done
  chmod 1777 "$rootfs/tmp"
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
  mkdir -p "$rootfs/work/functions/test/rules" "$rootfs/work/functions/test/integration" "$rootfs/work/functions/lib" "$rootfs/work/functions/scripts" "$rootfs/work/functions/node_modules" "$rootfs/runtime/java"
  bind_ro_file() {
    [[ -f "$1" && ! -L "$1" ]] || fail "runtime-file-missing"
    : > "$rootfs/$2"
    /usr/bin/mount --bind "$1" "$rootfs/$2"
    if [[ "$2" == runtime/node ]]; then
      /usr/bin/mount -o remount,bind,ro,nosuid,nodev,exec "$rootfs/$2"
    else
      /usr/bin/mount -o remount,bind,ro,nosuid,nodev,noexec "$rootfs/$2"
    fi
  }
  bind_ro_file "$stage/runtime-manifest.sha256" input/runtime-manifest.sha256
  bind_ro_file "$stage/node" runtime/node
  bind_ro_file "$stage/firestore.jar" runtime/firestore.jar
  for relative in firebase.json firestore.rules functions/package.json functions/package-lock.json functions/test/rules/firebase-admin-sdk-firestore.test.js functions/test/integration/guest-privacy.integration.test.js functions/test/integration/premium-profile.integration.test.js functions/test/integration/advertising-intake.integration.test.js functions/test/integration/direct-text-read.integration.test.js functions/test/integration/owner-control-negative.integration.test.js functions/test/integration/push-token.integration.test.js functions/test/integration/room-events.integration.test.js functions/test/integration/wallet-transfer-member.integration.test.js functions/test/integration/direct-call-signaling.integration.test.js functions/test/integration/room-rental-member.integration.test.js functions/scripts/local-emulator-routing.cjs functions/scripts/verified-firebase-admin-sdk-preflight.cjs; do
    bind_ro_file "$stage/source/$relative" "work/$relative"
  done
  for spec in "java runtime/java" "source/functions/node_modules work/functions/node_modules"; do
    read -r relative target <<< "$spec"
    [[ -d "$stage/$relative" && ! -L "$stage/$relative" ]] || fail "readonly-runtime-directory-missing"
    /usr/bin/mount --bind "$stage/$relative" "$rootfs/$target"
    /usr/bin/mount -o remount,bind,ro,nosuid,nodev,exec "$rootfs/$target"
  done
  [[ -d "$stage/source/functions/lib" && ! -L "$stage/source/functions/lib" ]] || fail "compiled-business-source-missing"
  /usr/bin/mount --bind "$stage/source/functions/lib" "$rootfs/work/functions/lib"
  /usr/bin/mount -o remount,bind,ro,nosuid,nodev,noexec "$rootfs/work/functions/lib"
  # Only the three kernel pseudo-devices required by Node/JVM are exposed.
  for spec in "null 1:3" "random 1:8" "urandom 1:9"; do
    read -r device expected <<< "$spec"
    [[ -c "/dev/$device" && "$(stat -c '%t:%T' "/dev/$device")" == "$expected" ]] || fail "kernel-device-mismatch"
    : > "$rootfs/dev/$device"
    /usr/bin/mount --bind "/dev/$device" "$rootfs/dev/$device"
    /usr/bin/mount -o remount,bind,nosuid,noexec,dev "$rootfs/dev/$device"
  done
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
  (cd "$out" && for file in status.txt source-sha256.txt runner.txt runtime.txt runtime-manifest.sha256 dependency-cache.log business-build.log java-version.txt runtime-symlink-diagnostics.json negative-proof.txt negative-proof.stderr proof.txt proof.stderr; do [[ ! -f "$file" ]] || sha256sum "$file"; done) > "$out/evidence.sha256"
}
trap finalize EXIT
repo="$(git -C "$(dirname "$SELF")" rev-parse --show-toplevel)" || fail "source-not-a-git-checkout"
[[ "$SELF" == "$repo/$REL" && "$(git -C "$repo" rev-parse HEAD)" == "$expected_sha" && "${GITHUB_SHA:-}" == "$expected_sha" && "${GITHUB_REF:-}" == refs/heads/main ]] || fail "not-exact-main-workflow-checkout"
for relative in "$REL" "$WORKFLOW" "$SYMLINK_VERIFIER"; do
  git -C "$repo" show "$expected_sha:$relative" | cmp -s - "$repo/$relative" || fail "proof-input-not-commit-exact:$relative"
done
sha256sum "$SELF" "$repo/$WORKFLOW" "$repo/$SYMLINK_VERIFIER" > "$out/source-sha256.txt"
source_digest="$(sha256sum "$SELF" | cut -d ' ' -f1)"
uid="$(id -u)"; gid="$(id -g)"
outer_net="$(stat -Lc %i /proc/self/ns/net)"
outer_mnt="$(stat -Lc %i /proc/self/ns/mnt)"
outer_pid="$(stat -Lc %i /proc/self/ns/pid)"
# Stage verified public runtime material outside the restricted namespace.
# No Firebase CLI, SDK, provider project API, secrets, or npm install scripts.
stage="$(mktemp -d /tmp/xmood-firebase-admin-sdk-stage.XXXXXXXX)"
mkdir -p "$stage/source/functions/test/rules" "$stage/source/functions/test/integration" "$stage/source/functions/src" "$stage/source/functions/scripts" "$stage/java" "$stage/public-cache" "$stage/public-home"
# npm rejects loading the same config inode for the user and global layers.
# Use separate empty, private regular files; never load runner npm settings.
user_npmrc="$stage/public-home/user.npmrc"
global_npmrc="$stage/public-home/global.npmrc"
/usr/bin/install -m 0600 /dev/null "$user_npmrc"
/usr/bin/install -m 0600 /dev/null "$global_npmrc"
[[ -f "$user_npmrc" && ! -L "$user_npmrc" && ! -s "$user_npmrc" && -f "$global_npmrc" && ! -L "$global_npmrc" && ! -s "$global_npmrc" && "$(stat -c '%d:%i' "$user_npmrc")" != "$(stat -c '%d:%i' "$global_npmrc")" ]] || fail "public-npm-config-not-distinct-and-empty"
for relative in "$REL" "$WORKFLOW" "$SYMLINK_VERIFIER" firebase.json firestore.rules functions/package.json functions/package-lock.json functions/test/rules/firebase-admin-sdk-firestore.test.js functions/test/integration/guest-privacy.integration.test.js functions/test/integration/premium-profile.integration.test.js functions/test/integration/advertising-intake.integration.test.js functions/test/integration/direct-text-read.integration.test.js functions/test/integration/owner-control-negative.integration.test.js functions/test/integration/push-token.integration.test.js functions/test/integration/room-events.integration.test.js functions/test/integration/wallet-transfer-member.integration.test.js functions/test/integration/direct-call-signaling.integration.test.js functions/test/integration/room-rental-member.integration.test.js functions/scripts/local-emulator-routing.cjs functions/scripts/verified-firebase-admin-sdk-preflight.cjs tool/isolated_firebase_admin_sdk_preflight.test.cjs; do
  git -C "$repo" show "$expected_sha:$relative" | cmp -s - "$repo/$relative" || fail "runtime-input-not-commit-exact:$relative"
done
for relative in firebase.json firestore.rules functions/package.json functions/package-lock.json functions/test/rules/firebase-admin-sdk-firestore.test.js functions/test/integration/guest-privacy.integration.test.js functions/test/integration/premium-profile.integration.test.js functions/test/integration/advertising-intake.integration.test.js functions/test/integration/direct-text-read.integration.test.js functions/test/integration/owner-control-negative.integration.test.js functions/test/integration/push-token.integration.test.js functions/test/integration/room-events.integration.test.js functions/test/integration/wallet-transfer-member.integration.test.js functions/test/integration/direct-call-signaling.integration.test.js functions/test/integration/room-rental-member.integration.test.js functions/scripts/local-emulator-routing.cjs functions/scripts/verified-firebase-admin-sdk-preflight.cjs; do
  git -C "$repo" show "$expected_sha:$relative" > "$stage/source/$relative"
done
# Stage only committed TypeScript source and tsconfig; compare to the exact
# checkout before compilation, never use existing lib or untracked inputs.
git -C "$repo" show "$expected_sha:functions/tsconfig.json" | cmp -s - "$repo/functions/tsconfig.json" || fail "tsconfig-not-commit-exact"
git -C "$repo" show "$expected_sha:functions/tsconfig.json" > "$stage/source/functions/tsconfig.json"
while IFS= read -r relative; do
  [[ "$relative" =~ ^functions/src/[A-Za-z0-9_./-]+\.ts$ && "$relative" != *..* ]] || fail "unexpected-compiler-input"
  git -C "$repo" show "$expected_sha:$relative" | cmp -s - "$repo/$relative" || fail "business-compiler-input-not-exact:$relative"
  mkdir -p "$stage/source/$(dirname "$relative")"
  git -C "$repo" show "$expected_sha:$relative" > "$stage/source/$relative"
done < <(git -C "$repo" ls-tree -r --name-only "$expected_sha" -- functions/src | grep -E '[.]ts$')
host_node="$(realpath -e -- "$(command -v node)")"
host_npm="$(realpath -e -- "$(command -v npm)")"
[[ -x "$host_node" && -f "$host_npm" ]] || fail "pinned-node-runtime-unavailable"
"$host_node" -e 'if(process.versions.node.split(".")[0]!=="22")process.exit(78)' || fail "node-major-mismatch"
java_home="$(realpath -e -- "${JAVA_HOME:-}")"
[[ "$java_home" == /opt/hostedtoolcache/* || "$java_home" == /usr/lib/jvm/* ]] || fail "verified-hosted-Java-runtime-path-required"
[[ -x "$java_home/bin/java" && -f "$java_home/release" ]] || fail "verified-hosted-Java-runtime-missing"
[[ "$(grep -c '^JAVA_VERSION=' "$java_home/release")" == 1 ]] || fail "Java-release-version-not-unique"
grep -Eq '^JAVA_VERSION="21([.][0-9]+)*([-+][0-9A-Za-z.-]+)?"$' "$java_home/release" || fail "Java-major-mismatch"
cp -- "$host_node" "$stage/node"
cp -a -- "$java_home/." "$stage/java/"
# Check the fresh vendor Java tree before npm/artifact caching. The verifier
# walks staged metadata only and never resolves/follows outside symlink targets.
# The report contains a bounded relative link name/classification, not raw
# absolute destinations or any external file contents.
mkdir -p "$stage/empty-npm"
if ! /usr/bin/python3 "$repo/$SYMLINK_VERIFIER" "$stage/empty-npm" "$stage/java" > "$out/runtime-symlink-diagnostics.json"; then
  /usr/bin/cat "$out/runtime-symlink-diagnostics.json"
  fail "runtime-symlink-escapes-stage"
fi
# Verify the actual staged Java runtime, not just the release metadata. This
# is a local version query only; no emulator or provider operation is invoked.
/usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME="$stage/public-home" LC_ALL=C "$stage/java/bin/java" -version > "$out/java-version.txt" 2>&1 || fail "staged-Java-version-query-failed"
grep -Eq '^(openjdk|java) version "21([.][0-9]+)*([-+][0-9A-Za-z.-]+)?"([[:space:]]|$)' "$out/java-version.txt" || fail "staged-Java-major-mismatch"
# Only public npm tarballs with lockfile integrity; no Git/file/alternate registries.
"$host_node" -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1]));if(l.packages["node_modules/firebase-tools"]?.version!=="15.37.0")process.exit(78);for(const [p,m] of Object.entries(l.packages)){if(p&&(!m.integrity||!m.resolved?.startsWith("https://registry.npmjs.org/")))process.exit(78)}' "$stage/source/functions/package-lock.json" || fail "non-public-or-unpinned-dependency"
(
  cd "$stage/source/functions"
  /usr/bin/env -i PATH="$(dirname "$host_node"):/usr/sbin:/usr/bin" HOME="$stage/public-home" LC_ALL=C NPM_CONFIG_USERCONFIG="$user_npmrc" NPM_CONFIG_GLOBALCONFIG="$global_npmrc" NPM_CONFIG_CACHE="$stage/public-cache" "$host_node" "$host_npm" ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org/
) > "$out/dependency-cache.log" 2>&1 || fail "public-locked-dependency-cache-failed"
# Compiler only: no SDK execution, credential or provider access. The staged
# npm dependencies were installed from the exact integrity-locked public registry.
( cd "$stage/source/functions"; /usr/bin/env -i PATH="$(dirname "$host_node"):/usr/sbin:/usr/bin" HOME="$stage/public-home" LC_ALL=C "$host_node" node_modules/typescript/bin/tsc --project tsconfig.json ) > "$out/business-build.log" 2>&1 || fail "exact-business-source-build-failed"
[[ -f "$stage/source/functions/lib/index.js" && -f "$stage/source/functions/lib/privacy-acknowledgement.js" ]] || fail "compiled-business-entry-missing"
"$host_node" -e 'const fs=require("fs"),r=process.argv[1],p=JSON.parse(fs.readFileSync(r+"/node_modules/firebase-tools/package.json")),j=JSON.parse(fs.readFileSync(r+"/node_modules/firebase-tools/lib/emulator/downloadableEmulatorInfo.json")).firestore;if(p.version!=="15.37.0"||j.version!=="1.22.0"||j.expectedSize!==136707194||j.expectedChecksumSHA256!=="9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c"||j.remoteUrl!=="https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.22.0.jar")process.exit(78)' "$stage/source/functions" || fail "official-pinned-emulator-manifest-mismatch"
/usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME="$stage/public-home" LC_ALL=C /usr/bin/curl --proto '=https' --tlsv1.2 --fail --silent --show-error --max-time 180 --output "$stage/firestore.jar" 'https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.22.0.jar' || fail "public-pinned-jar-cache-failed"
[[ "$(stat -c %s "$stage/firestore.jar")" == 136707194 && "$(sha256sum "$stage/firestore.jar"|cut -d ' ' -f1)" == 9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c ]] || fail "public-jar-integrity"
# Recheck the completed dependency tree and Java tree before restricted mounts.
if ! /usr/bin/python3 "$repo/$SYMLINK_VERIFIER" "$stage/source/functions/node_modules" "$stage/java" > "$out/runtime-symlink-diagnostics.json"; then
  /usr/bin/cat "$out/runtime-symlink-diagnostics.json"
  fail "runtime-symlink-escapes-stage"
fi
# Stage exact source/runtime digest manifest in destination-path format.
: > "$stage/runtime-manifest.sha256"
record_digest() { printf '%s  /%s\n' "$(sha256sum "$1" | cut -d ' ' -f1)" "$2" >> "$stage/runtime-manifest.sha256"; }
record_digest "$SELF" input/proof.sh
record_digest "$stage/node" runtime/node
record_digest "$stage/java/bin/java" runtime/java/bin/java
record_digest "$stage/java/release" runtime/java/release
record_digest "$stage/firestore.jar" runtime/firestore.jar
for relative in firebase.json firestore.rules functions/package.json functions/package-lock.json functions/test/rules/firebase-admin-sdk-firestore.test.js functions/test/integration/guest-privacy.integration.test.js functions/test/integration/premium-profile.integration.test.js functions/test/integration/advertising-intake.integration.test.js functions/test/integration/direct-text-read.integration.test.js functions/test/integration/owner-control-negative.integration.test.js functions/test/integration/push-token.integration.test.js functions/test/integration/room-events.integration.test.js functions/test/integration/wallet-transfer-member.integration.test.js functions/test/integration/direct-call-signaling.integration.test.js functions/test/integration/room-rental-member.integration.test.js functions/scripts/local-emulator-routing.cjs functions/scripts/verified-firebase-admin-sdk-preflight.cjs; do record_digest "$stage/source/$relative" "work/$relative"; done
[[ -z "$(find "$stage/source/functions/lib" ! -type d ! -type f -print -quit)" ]] || fail "compiled-business-nonregular-input"
while IFS= read -r file; do
  relative="${file#"$stage/source/"}"
  [[ "$relative" =~ ^functions/lib/[A-Za-z0-9_./-]+\.js$ && "$relative" != *..* && ! -L "$file" ]] || fail "compiled-business-file-unverified"
  record_digest "$file" "work/$relative"
done < <(find "$stage/source/functions/lib" -type f | LC_ALL=C sort)
record_digest "$stage/source/functions/node_modules/firebase-tools/package.json" work/functions/node_modules/firebase-tools/package.json
record_digest "$stage/source/functions/node_modules/@google-cloud/firestore/package.json" work/functions/node_modules/@google-cloud/firestore/package.json
record_digest "$stage/source/functions/node_modules/@google-cloud/firestore-api/package.json" work/functions/node_modules/@google-cloud/firestore-api/package.json
record_digest "$stage/source/functions/node_modules/google-gax/package.json" work/functions/node_modules/google-gax/package.json
record_digest "$stage/source/functions/node_modules/google-gax/node_modules/google-auth-library/package.json" work/functions/node_modules/google-gax/node_modules/google-auth-library/package.json
record_digest "$stage/source/functions/node_modules/firebase-admin/node_modules/google-auth-library/package.json" work/functions/node_modules/firebase-admin/node_modules/google-auth-library/package.json
record_digest "$stage/source/functions/node_modules/google-auth-library/package.json" work/functions/node_modules/google-auth-library/package.json
record_digest "$stage/source/functions/node_modules/firebase-admin/package.json" work/functions/node_modules/firebase-admin/package.json
record_digest "$stage/source/functions/node_modules/firebase-tools/lib/emulator/downloadableEmulatorInfo.json" work/functions/node_modules/firebase-tools/lib/emulator/downloadableEmulatorInfo.json
cp "$stage/runtime-manifest.sha256" "$out/runtime-manifest.sha256"
chmod -R a-w "$stage/source" "$stage/java" "$stage/node" "$stage/firestore.jar" "$stage/runtime-manifest.sha256"
printf 'locked_cli=15.37.0\nfirestore_jar=1.22.0\nproject=mawda-app-2026\nonly_service=firestore\nactual_business_entries=guest-privacy.integration.test.js,premium-profile.integration.test.js,advertising-intake.integration.test.js,direct-text-read.integration.test.js,owner-control-negative.integration.test.js,push-token.integration.test.js,room-events.integration.test.js,wallet-transfer-member.integration.test.js,direct-call-signaling.integration.test.js,room-rental-member.integration.test.js\n' > "$out/runtime.txt"
rootfs="$(mktemp -d /tmp/xmood-firebase-admin-sdk-root.XXXXXXXX)"
# Independent negative control: supplying the host namespace as if the proof
# were isolated must fail with no success marker, before privileged setup.
if /usr/bin/bash "$SELF" --inside "$expected_sha" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" > "$out/negative-proof.txt" 2>"$out/negative-proof.stderr"; then
  fail "negative-control-incorrectly-passed"
else
  negative_rc=$?
fi
[[ "$negative_rc" == 78 ]] && grep -Fq "ISOLATED_FIREBASE_ADMIN_SDK_FIRESTORE_BLOCKED:namespace-not-fresh" "$out/negative-proof.stderr" && ! grep -Fq "SAME_NAMESPACE_PRESTART_PROOF_PASS" "$out/negative-proof.txt" || fail "negative-control-not-proven"
printf 'runner=%s\nrun_id=%s\nrun_attempt=%s\nobserved_utc=%s\n' "${RUNNER_OS:-unknown}" "${GITHUB_RUN_ID:-unknown}" "${GITHUB_RUN_ATTEMPT:-unknown}" "$(date -u +%FT%TZ)" > "$out/runner.txt"
[[ -x /usr/bin/sudo && -x /usr/bin/unshare && -x /usr/bin/setpriv ]] || fail "host-namespace-tools-unavailable"
if ! /usr/bin/env -i PATH=/usr/sbin:/usr/bin LC_ALL=C /usr/bin/sudo -n -- /usr/bin/unshare --net --mount --pid --ipc --uts --fork --kill-child=SIGKILL -- /usr/bin/bash "$SELF" --setup "$expected_sha" "$source_digest" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" "$rootfs" "$stage" </dev/null > "$out/proof.txt" 2>"$out/proof.stderr"; then
  # Raw stderr remains in the hashed artifact. Print only bounded, classified
  # diagnostics; never dump arbitrary root-setup stderr or environment values.
  /usr/bin/python3 - "$out/proof.stderr" <<'PY'
import re, sys
with open(sys.argv[1], "rb") as f:
    sample = f.read(4096).decode("ascii", errors="replace")
shown = 0
for line in sample.splitlines():
    code = re.fullmatch(r"ISOLATED_FIREBASE_ADMIN_SDK_FIRESTORE_BLOCKED:([A-Za-z0-9_-]{1,80})(?::[^\r\n]*)?", line)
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
[[ "$(grep -Ec '^FIREBASE_ADMIN_SDK_FIRESTORE_SAME_NAMESPACE_PASS_ONLY tests=[1-9][0-9]* release_authorized=false$' "$out/proof.txt")" == 1 ]] || fail "success-proof-marker-missing"
printf 'status=FIREBASE_ADMIN_SDK_FIRESTORE_ONLY_PASS\nsource_sha=%s\nactual_emulator=FIREBASE_ADMIN_SDK_FIRESTORE_ONLY\ncredential_attempts=0
business_handler_injection=GUEST_PRIVACY_PREMIUM_PROFILE_ADVERTISING_INTAKE_DIRECT_TEXT_READ_OWNER_CONTROL_NEGATIVE_PUSH_TOKEN_ROOM_EVENTS_WALLET_TRANSFER_MEMBER_DIRECT_CALL_SIGNALING_AND_ROOM_RENTAL_MEMBER_ONLY\ngeneric_admin_injection=NOT_RUN
auth_storage=BLOCKED_OR_NOT_RUN\nrelease_authorized=false\n' "$expected_sha" > "$out/status.txt"
cat "$out/status.txt"
