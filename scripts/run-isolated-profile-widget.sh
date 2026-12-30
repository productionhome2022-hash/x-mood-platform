#!/usr/bin/env bash
# Exact-source widget-only diagnostics. No Firebase SDK initialization,
# emulator, provider request, candidate receipt or release permission.
set -Eeuo pipefail
export LC_ALL=C
prefix=PROFILE_WIDGET
die() { printf '%s_BLOCKED:%s\n' "$prefix" "$*" >&2; exit 78; }
select_suite() {
  case "$1" in
    profile) prefix=PROFILE_WIDGET ;;
    store) prefix=STORE_WIDGET ;;
    advertising) prefix=ADVERTISING_WIDGET ;;
    inbox) prefix=INBOX_WIDGET ;;
    room) prefix=ROOM_WIDGET ;;
    safety) prefix=SAFETY_WIDGET ;;
    direct_chat) prefix=DIRECT_CHAT_STATE ;;
    incoming_call) prefix=INCOMING_CALL_ROUTE ;;
    support_entry) prefix=SUPPORT_ENTRY_WIDGET ;;
    notification_ui) prefix=MEMBER_NOTIFICATION_WIDGET ;;
    discovery_ui) prefix=MEMBER_DISCOVERY_WIDGET ;;
    room_renewal) prefix=ROOM_RENEWAL_WIDGET ;;
    *) die unreviewed-suite ;;
  esac
}

if [[ "${1:-}" == --inside ]]; then
  [[ $# == 7 || $# == 8 ]] || die inside-arguments
  shift
  sha="$1"; uid="$2"; gid="$3"; outer_net="$4"; outer_mnt="$5"; outer_pid="$6"; suite="${7-profile}"
  select_suite "$suite"
  [[ "$sha" =~ ^[0-9a-f]{40}$ && "$uid" =~ ^[1-9][0-9]*$ && "$gid" =~ ^[1-9][0-9]*$ ]] || die identity
  for ns in net mnt pid; do
    case "$ns" in net) outer="$outer_net";; mnt) outer="$outer_mnt";; pid) outer="$outer_pid";; esac
    inner="$(stat -Lc %i "/proc/self/ns/$ns")"
    [[ "$inner" != "$outer" ]] || die namespace-not-fresh
    printf '%s_outer=%s\n%s_inner=%s\n' "$ns" "$outer" "$ns" "$inner"
  done
  [[ "$(id -u)" == "$uid" && "$(id -g)" == "$gid" && "$(id -G)" == "$gid" ]] || die identity
  for field in CapInh CapPrm CapEff CapBnd CapAmb; do
    value="$(/usr/bin/mawk -v field="$field:" '$1==field {print $2}' /proc/self/status)"
    [[ "$value" =~ ^0+$ ]] || die capability
  done
  grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/self/status || die privilege
  [[ "$HOME" == /home/sandbox && -z "$(ls -A "$HOME")" && "$PUB_CACHE" == /pub-cache ]] || die home
  for forbidden in /home/runner /workspace /github /mnt /opt /var /usr/local /run/docker.sock /work/.git /work/firebase.json /work/.firebaserc /work/lib/firebase_options.dart; do
    [[ ! -e "$forbidden" && ! -L "$forbidden" ]] || die host-path-exposed
  done
  while IFS='=' read -r name _; do
    case "$name" in PATH|HOME|PUB_CACHE|LC_ALL|PWD|SHLVL|_|CI|FLUTTER_SUPPRESS_ANALYTICS) ;; *) die unexpected-env;; esac
  done <<< "$(env)"
  mapfile -t links < <(/usr/sbin/ip -o link show)
  [[ "${#links[@]}" == 1 && "${links[0]}" =~ ^[0-9]+:\ lo:\ .*LOOPBACK.*UP ]] || die nonlocal-link
  for family in -4 -6; do
    routes="$(/usr/sbin/ip "$family" route show table all)"
    while IFS= read -r route; do
      [[ -z "$route" || "$route" == *" dev lo "* || "$route" == *" dev lo" ]] || die nonlocal-route
      [[ "$route" != default* && "$route" != *" via "* ]] || die routed-egress
    done <<< "$routes"
  done
  # Reject any unreviewed host mount; only the named system runtime and
  # disposable public dependency trees are available inside this new root.
  while read -r target kind; do
    case "$target:$kind" in
      /:tmpfs|/proc:proc|/usr/bin:*|/usr/sbin:*|/usr/lib:*|/usr/lib64:*|/work:*|/sdk:*|/pub-cache:*|/input/proof.sh:*|/input/source.sha256:*|/input/sdk-tool-source.sha256:*|/dev/null:*|/dev/random:*|/dev/urandom:*|/dev/zero:*) ;;
      *) die unexpected-mount;;
    esac
  done <<< "$(/usr/bin/mawk '{for(i=7;i<=NF;i++) if($i=="-"){print $5,$(i+1);break}}' /proc/self/mountinfo)"
  # Only the disposable project/public SDK/cache and read-only system runtime
  # are mounted. File descriptors can be inherited only from the isolated step.
  for fd in /proc/$$/fd/*; do
    n="${fd##*/}"; [[ "$n" =~ ^[012]$ ]] && continue
    [[ -L "$fd" ]] || continue
    [[ "$(readlink "$fd")" == /input/proof.sh ]] || die unexpected-descriptor
  done
  # Flutter's toolchain probes the Android SDK with the public system
  # executable "which", even for a widget-only run. Verify its exact synthetic
  # alternative is usable in the isolated root before launching Flutter.
  [[ -x /usr/bin/which ]] || die which-runtime-missing
  case "$(readlink -f /usr/bin/which)" in /usr/bin/which|/usr/bin/which.debianutils) ;; *) die which-runtime-identity;; esac
  [[ "$(/usr/bin/which bash)" == /usr/bin/bash ]] || die which-runtime-unusable
  cd /work
  sha256sum -c --strict /input/source.sha256 >/dev/null || die source-integrity
  echo "${prefix}_ISOLATION_PASS source_sha=$sha network=loopback-only credential_env=none production_configuration=absent"
  # Flutter's universal PubDependencies artifact checks the Flutter tool's
  # own package_config roots even when the app test passes --no-pub. The SDK
  # was relocated, so resolve its independently prepared exact lockfile inside
  # the namespace first. Do not fetch advisories during offline execution;
  # both application and Flutter tool dependencies were resolved publicly in
  # credential-free preparation. Verify the same exact SDK lockfile bytes.
  [[ -x /sdk/bin/cache/dart-sdk/bin/dart ]] || die dart-runtime-missing
  (
    cd /sdk
    sha256sum -c --strict /input/sdk-tool-source.sha256 >/dev/null || die sdk-tool-source-integrity
    cd packages/flutter_tools
    FLUTTER_ROOT=/sdk /sdk/bin/cache/dart-sdk/bin/dart pub get --offline --enforce-lockfile
    [[ -f .dart_tool/package_config.json && ! -L .dart_tool/package_config.json ]] || die sdk-tool-package-config-missing
    cd /sdk
    sha256sum -c --strict /input/sdk-tool-source.sha256 >/dev/null || die sdk-tool-source-mutated
  )
  # Resolve the reviewed application lockfile with the actual pinned Dart binary, not
  # Flutter's wrapper (which attempted a pub.dev advisory connection despite
  # --offline in the exact isolated 54ec7611 run). Public dependency and
  # advisory retrieval already ran in preparation. The direct offline Pub
  # invocation keeps all network restrictions and resolves sandbox paths.
  FLUTTER_ROOT=/sdk /sdk/bin/cache/dart-sdk/bin/dart pub get --offline --enforce-lockfile
  [[ -f /work/.dart_tool/package_config.json && ! -L /work/.dart_tool/package_config.json ]] || die package-config-missing
  sha256sum -c --strict /input/source.sha256 >/dev/null || die source-mutated
  /sdk/bin/flutter --version --machine
  # Command is exact, no default suite, no credentials/dart defines or emulator.
  case "$suite" in
    profile) /sdk/bin/flutter test --no-pub --machine test/widgets/profile_member_block_controls_test.dart > /work/widget-events.jsonl ;;
    store) /sdk/bin/flutter test --no-pub --machine test/widgets/store_purchase_recovery_notice_test.dart > /work/widget-events.jsonl ;;
    advertising) /sdk/bin/flutter test --no-pub --machine test/widgets/advertising_intake_submission_test.dart > /work/widget-events.jsonl ;;
    inbox) /sdk/bin/flutter test --no-pub --machine test/widgets/private_inbox_session_test.dart > /work/widget-events.jsonl ;;
    room) /sdk/bin/flutter test --no-pub --machine test/widgets/room_entry_actions_test.dart > /work/widget-events.jsonl ;;
    safety) /sdk/bin/flutter test --no-pub --machine test/widgets/safety_report_submission_test.dart > /work/widget-events.jsonl ;;
    direct_chat) /sdk/bin/flutter test --no-pub --machine test/widgets/direct_chat_block_state_test.dart > /work/widget-events.jsonl ;;
    incoming_call) /sdk/bin/flutter test --no-pub --machine test/widgets/incoming_call_route_guard_test.dart > /work/widget-events.jsonl ;;
    support_entry) /sdk/bin/flutter test --no-pub --machine test/widgets/support_desk_unavailable_entry_test.dart > /work/widget-events.jsonl ;;
    notification_ui) /sdk/bin/flutter test --no-pub --machine test/widgets/member_notification_view_test.dart > /work/widget-events.jsonl ;;
    discovery_ui) /sdk/bin/flutter test --no-pub --machine test/widgets/member_discovery_view_test.dart > /work/widget-events.jsonl ;;
    room_renewal) /sdk/bin/flutter test --no-pub --machine test/widgets/room_renewal_offer_test.dart > /work/widget-events.jsonl ;;
    *) die unreviewed-suite ;;
  esac
  sha256sum -c --strict /input/source.sha256 >/dev/null || die post-test-source-mutated
  (cd /sdk && sha256sum -c --strict /input/sdk-tool-source.sha256 >/dev/null) || die post-test-sdk-tool-source-mutated
  echo "${prefix}_EXECUTION_FINISHED release_authorized=false"
  exit 0
fi

if [[ "${1:-}" == --setup ]]; then
  [[ ( $# == 9 || $# == 10 ) && "$(id -u)" == 0 ]] || die setup
  shift
  sha="$1"; uid="$2"; gid="$3"; outer_net="$4"; outer_mnt="$5"; outer_pid="$6"; stage="$7"; rootfs="$8"; suite="${9-profile}"
  select_suite "$suite"
  [[ "$sha" =~ ^[0-9a-f]{40}$ && "$uid" =~ ^[1-9][0-9]*$ && "$gid" =~ ^[1-9][0-9]*$ ]] || die setup-identity
  [[ "$stage" == /tmp/xmood-profile-widget-stage.* && "$rootfs" == /tmp/xmood-profile-widget-root.* && -d "$stage" && -d "$rootfs" && ! -L "$stage" && ! -L "$rootfs" ]] || die setup-path
  [[ "$(stat -Lc %i /proc/self/ns/net)" != "$outer_net" && "$(stat -Lc %i /proc/self/ns/mnt)" != "$outer_mnt" && "$(stat -Lc %i /proc/self/ns/pid)" != "$outer_pid" ]] || die namespace-not-fresh
  mount --make-rprivate /
  mount -t tmpfs -o mode=0755,nosuid,nodev tmpfs "$rootfs"
  mkdir -p "$rootfs"/{usr/bin,usr/sbin,usr/lib,usr/lib64,proc,tmp,run,home/sandbox,root,work,input,sdk,pub-cache,etc,dev}
  chmod 1777 "$rootfs/tmp"
  chown "$uid:$gid" "$rootfs/home/sandbox"
  for dir in usr/bin usr/sbin usr/lib usr/lib64; do
    mount --bind "/$dir" "$rootfs/$dir"
    mount -o remount,bind,ro,nosuid,nodev "$rootfs/$dir"
  done
  ln -s usr/bin "$rootfs/bin"; ln -s usr/sbin "$rootfs/sbin"
  ln -s usr/lib "$rootfs/lib"; ln -s usr/lib64 "$rootfs/lib64"
  for spec in 'project work' 'sdk sdk' 'pub-cache pub-cache'; do
    read -r from to <<< "$spec"
    [[ -d "$stage/$from" && ! -L "$stage/$from" ]] || die stage
    mount --bind "$stage/$from" "$rootfs/$to"
    mount -o remount,bind,nosuid,nodev "$rootfs/$to"
  done
  for spec in 'proof.sh proof.sh' 'source.sha256 source.sha256' 'sdk-tool-source.sha256 sdk-tool-source.sha256'; do
    read -r from to <<< "$spec"
    : > "$rootfs/input/$to"
    mount --bind "$stage/$from" "$rootfs/input/$to"
    mount -o remount,bind,ro,nosuid,nodev,noexec "$rootfs/input/$to"
  done
  # Ubuntu's public "which" can be a symlink through /etc/alternatives.
  # The host /etc is deliberately NOT mounted; recreate only the verified
  # single standard link in the synthetic /etc. No host configuration copied.
  if [[ -L /usr/bin/which ]]; then
    [[ "$(readlink /usr/bin/which)" == /etc/alternatives/which && "$(readlink -f /usr/bin/which)" == /usr/bin/which.debianutils && -f /usr/bin/which.debianutils && ! -L /usr/bin/which.debianutils && -x /usr/bin/which.debianutils ]] || die which-host-identity
    mkdir -p "$rootfs/etc/alternatives"
    ln -s /usr/bin/which.debianutils "$rootfs/etc/alternatives/which"
  else
    [[ -f /usr/bin/which && -x /usr/bin/which ]] || die which-host-missing
  fi
  # Minimal synthetic OS identity, no host account files, credentials or sockets.
  printf 'sandbox:x:%s:%s:isolated widget runner:/home/sandbox:/bin/bash\n' "$uid" "$gid" > "$rootfs/etc/passwd"
  printf 'sandbox:x:%s:\n' "$gid" > "$rootfs/etc/group"
  for d in null random urandom zero; do
    [[ -c "/dev/$d" ]] || die device
    : > "$rootfs/dev/$d"; mount --bind "/dev/$d" "$rootfs/dev/$d"
    mount -o remount,bind,nosuid,noexec,dev "$rootfs/dev/$d"
  done
  ln -s /proc/self/fd "$rootfs/dev/fd"
  mount -t proc -o nosuid,nodev,noexec proc "$rootfs/proc"
  /usr/sbin/ip link set lo up
  # No host config, no token variables, no network namespace fallback.
  exec /usr/sbin/chroot "$rootfs" /usr/bin/setpriv --reuid "$uid" --regid "$gid" --clear-groups --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs /usr/bin/env -i PATH=/sdk/bin:/usr/sbin:/usr/bin HOME=/home/sandbox PUB_CACHE=/pub-cache LC_ALL=C CI=true FLUTTER_SUPPRESS_ANALYTICS=true /usr/bin/bash /input/proof.sh --inside "$sha" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" "$suite"
fi

[[ ( $# == 2 || $# == 3 ) && "$(id -u)" != 0 ]] || die usage
sha="$1"; out="$2"; suite="${3-profile}"
select_suite "$suite"
[[ "$sha" =~ ^[0-9a-f]{40}$ && "$out" == /* ]] || die arguments
umask 077
mkdir -p "$out"; [[ -z "$(ls -A "$out")" ]] || die evidence-directory
printf 'status=BLOCKED\nsource_sha=%s\nrelease_authorized=false\n' "$sha" > "$out/status.txt"
finalize() { rc=$?; if [[ $rc != 0 ]]; then printf 'exit_code=%s\n' "$rc" >> "$out/status.txt"; fi; (cd "$out"; for f in status.txt source.sha256 sdk-tool-source.sha256 launch-source.sha256 negative-proof.txt negative-proof.stderr proof.txt proof.stderr widget-events.jsonl runner.txt summary.json; do [[ ! -f "$f" ]] || sha256sum "$f"; done) > "$out/evidence.sha256"; }
trap finalize EXIT
repo="$(git rev-parse --show-toplevel)"
[[ "$(git -C "$repo" rev-parse HEAD)" == "$sha" && "${GITHUB_SHA:-}" == "$sha" && "${GITHUB_REF:-}" == refs/heads/main ]] || die exact-source
script=scripts/run-isolated-profile-widget.sh
workflow=.github/workflows/execution-verification-gate.yml
verifier=scripts/verify-profile-widget-events.py
for f in "$script" "$workflow" "$verifier"; do git -C "$repo" show "$sha:$f" | cmp -s - "$repo/$f" || die altered-source; done
stage="$(mktemp -d /tmp/xmood-profile-widget-stage.XXXXXXXX)"
rootfs="$(mktemp -d /tmp/xmood-profile-widget-root.XXXXXXXX)"
mkdir -p "$stage"/{project,dependency-prep,sdk,pub-cache,public-home}
# ONLY these exact committed widget inputs, language service, package files and
# committed assets referenced by pubspec. No app entrypoint/Firebase config.
case "$suite" in
  profile) inputs=(pubspec.yaml pubspec.lock lib/widgets/profile_member_block_controls.dart lib/services/app_language_service.dart test/widgets/profile_member_block_controls_test.dart assets) ;;
  store) inputs=(pubspec.yaml pubspec.lock lib/widgets/store_purchase_recovery_notice.dart lib/services/store_purchase_intent.dart lib/services/app_language_service.dart test/widgets/store_purchase_recovery_notice_test.dart assets) ;;
  advertising) inputs=(pubspec.yaml pubspec.lock lib/screens/advertising_intake_screen.dart lib/services/advertising_intake_submission.dart lib/widgets/language_switcher_button.dart lib/services/app_language_service.dart test/widgets/advertising_intake_submission_test.dart assets) ;;
  inbox) inputs=(pubspec.yaml pubspec.lock lib/widgets/private_inbox_view.dart lib/services/direct_inbox_projection.dart lib/widgets/language_switcher_button.dart lib/services/app_language_service.dart test/widgets/private_inbox_session_test.dart assets) ;;
  room) inputs=(pubspec.yaml pubspec.lock lib/widgets/room_entry_actions.dart lib/services/room_entry_projection.dart lib/services/app_language_service.dart test/widgets/room_entry_actions_test.dart assets) ;;
  safety) inputs=(pubspec.yaml pubspec.lock lib/widgets/safety_report_form.dart lib/services/safety_report_submission.dart lib/services/app_language_service.dart test/widgets/safety_report_submission_test.dart assets) ;;
  direct_chat) inputs=(pubspec.yaml pubspec.lock lib/services/direct_chat_block_state.dart test/widgets/direct_chat_block_state_test.dart assets) ;;
  incoming_call) inputs=(pubspec.yaml pubspec.lock lib/services/incoming_call_route_guard.dart test/widgets/incoming_call_route_guard_test.dart assets) ;;
  support_entry) inputs=(pubspec.yaml pubspec.lock lib/widgets/support_desk_unavailable_entry.dart lib/widgets/service_unavailable_notice.dart lib/services/app_language_service.dart test/widgets/support_desk_unavailable_entry_test.dart assets) ;;
  notification_ui) inputs=(pubspec.yaml pubspec.lock lib/widgets/member_notification_view.dart lib/services/member_notification_projection.dart lib/services/app_language_service.dart test/widgets/member_notification_view_test.dart assets) ;;
  discovery_ui) inputs=(pubspec.yaml pubspec.lock lib/widgets/member_discovery_view.dart lib/services/app_language_service.dart test/widgets/member_discovery_view_test.dart assets) ;;
  room_renewal) inputs=(pubspec.yaml pubspec.lock lib/widgets/room_renewal_offer.dart lib/services/room_renewal_intent.dart lib/services/room_entry_projection.dart lib/services/app_language_service.dart test/widgets/room_renewal_offer_test.dart assets) ;;
  *) die unreviewed-suite ;;
esac
git -C "$repo" archive "$sha" -- "${inputs[@]}" | tar -xf - -C "$stage/project"
(
  cd "$stage/project"
  find . -type f -print0 | sort -z | xargs -0 sha256sum > "$stage/source.sha256"
)
cp "$repo/$script" "$stage/proof.sh"
cp "$stage/source.sha256" "$out/source.sha256"
(cd "$repo" && sha256sum "$script" "$workflow" "$verifier") > "$out/launch-source.sha256"
[[ -z "$(find "$stage/project" -type l -print -quit)" ]] || die source-link
flutter_bin="$(realpath -e "$(command -v flutter)")"
sdk="$(dirname "$(dirname "$flutter_bin")")"
[[ -x "$sdk/bin/flutter" && -f "$sdk/bin/cache/flutter.version.json" ]] || die pinned-sdk
python3 - "$sdk/bin/cache/flutter.version.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
if d.get("frameworkVersion")!="3.47.9": raise SystemExit("Flutter SDK mismatch")
PY
# Prepare only public dependencies with a fresh HOME/cache, no secret env.
# Public package/SDK downloads are setup, not test/provider execution.
cp -a --reflink=auto "$sdk/." "$stage/sdk/"
# Keep generated package configuration from host paths outside /work.
cp -a "$stage/project/." "$stage/dependency-prep/"
(
  cd "$stage/dependency-prep"
  env -i PATH="$stage/sdk/bin:/usr/sbin:/usr/bin" HOME="$stage/public-home" PUB_CACHE="$stage/pub-cache" LC_ALL=C CI=true FLUTTER_SUPPRESS_ANALYTICS=true "$stage/sdk/bin/flutter" precache --linux
  # After official SDK bootstrap, resolve its own dependencies into the same
  # fresh public cache. Refuse missing/changed lockfiles, never fabricate one.
  (
    cd "$stage/sdk"
    for f in packages/flutter_tools/pubspec.yaml packages/flutter_tools/pubspec.lock; do
      [[ -f "$f" && ! -L "$f" ]] || die sdk-tool-lock-missing
    done
    sha256sum packages/flutter_tools/pubspec.yaml packages/flutter_tools/pubspec.lock > "$stage/sdk-tool-source.sha256"
    cd packages/flutter_tools
    env -i PATH="$stage/sdk/bin:/usr/sbin:/usr/bin" HOME="$stage/public-home" PUB_CACHE="$stage/pub-cache" FLUTTER_ROOT="$stage/sdk" LC_ALL=C CI=true "$stage/sdk/bin/cache/dart-sdk/bin/dart" pub get --enforce-lockfile
    cd "$stage/sdk"
    sha256sum -c --strict "$stage/sdk-tool-source.sha256" >/dev/null || die sdk-tool-prep-lock-mutated
  )
  env -i PATH="$stage/sdk/bin:/usr/sbin:/usr/bin" HOME="$stage/public-home" PUB_CACHE="$stage/pub-cache" LC_ALL=C CI=true FLUTTER_SUPPRESS_ANALYTICS=true "$stage/sdk/bin/flutter" pub get --enforce-lockfile
  sha256sum -c --strict "$stage/source.sha256" >/dev/null || die dependency-source-mutated
)
cp "$stage/sdk-tool-source.sha256" "$out/sdk-tool-source.sha256"
# SDK Git configuration is needed by Flutter's own version tool. Reject
# credential helpers, token headers, authenticated URLs, and config includes
# rather than exposing any of those to the isolated runtime.
python3 - "$stage/sdk/.git/config" <<'PYCODE'
import configparser,sys,urllib.parse
from pathlib import Path
p=Path(sys.argv[1])
if not p.is_file(): raise SystemExit("SDK git metadata missing")
c=configparser.ConfigParser(interpolation=None,strict=False)
c.read(p)
for section in c.sections():
    if section.lower().startswith(("credential","http","include","url")):
        raise SystemExit("unexpected SDK Git configuration")
    if section.lower().startswith("remote "):
        for k,v in c.items(section):
            if k in ("url","pushurl"):
                u=urllib.parse.urlsplit(v)
                if u.scheme!="https" or u.hostname!="github.com" or u.username or u.password or u.path not in ("/flutter/flutter","/flutter/flutter.git"):
                    raise SystemExit("unexpected SDK Git remote")
PYCODE
uid="$(id -u)"; gid="$(id -g)"
outer_net="$(stat -Lc %i /proc/self/ns/net)"; outer_mnt="$(stat -Lc %i /proc/self/ns/mnt)"; outer_pid="$(stat -Lc %i /proc/self/ns/pid)"
# Negative control: the host must never qualify as an isolated namespace.
if bash "$stage/proof.sh" --inside "$sha" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" "$suite" > "$out/negative-proof.txt" 2> "$out/negative-proof.stderr"; then
  die negative-control-incorrectly-passed
else
  [[ "$?" == 78 ]] || die negative-control-wrong-exit
fi
grep -Fxq "${prefix}_BLOCKED:namespace-not-fresh" "$out/negative-proof.stderr" || die negative-control-missing
! grep -Fq "${prefix}_ISOLATION_PASS" "$out/negative-proof.txt" || die negative-control-false-proof
printf 'runner=%s\nrun_id=%s\nrun_attempt=%s\n' "${RUNNER_OS:-unknown}" "${GITHUB_RUN_ID:-unknown}" "${GITHUB_RUN_ATTEMPT:-unknown}" > "$out/runner.txt"
if env -i PATH=/usr/sbin:/usr/bin LC_ALL=C sudo -n -- unshare --net --mount --pid --ipc --uts --fork --kill-child=SIGKILL -- /usr/bin/bash "$stage/proof.sh" --setup "$sha" "$uid" "$gid" "$outer_net" "$outer_mnt" "$outer_pid" "$stage" "$rootfs" "$suite" </dev/null > "$out/proof.txt" 2> "$out/proof.stderr"; then
  [[ -f "$stage/project/widget-events.jsonl" ]] || die no-test-events
  cp "$stage/project/widget-events.jsonl" "$out/widget-events.jsonl"
else
  [[ ! -f "$stage/project/widget-events.jsonl" ]] || cp "$stage/project/widget-events.jsonl" "$out/widget-events.jsonl"
  die isolated-execution-failed
fi
grep -Fxq "${prefix}_ISOLATION_PASS source_sha=$sha network=loopback-only credential_env=none production_configuration=absent" "$out/proof.txt" || die proof-missing
grep -Fxq "${prefix}_EXECUTION_FINISHED release_authorized=false" "$out/proof.txt" || die execution-marker-missing
python3 "$repo/$verifier" "$out/widget-events.jsonl" "$suite" > "$out/summary.json"
printf 'status=%s_ONLY_PASS\nsource_sha=%s\nrelease_authorized=false\nactual_emulator=NOT_RUN\nactual_provider=NOT_RUN\nactual_device_acceptance=NOT_RUN\n' "$prefix" "$sha" > "$out/status.txt"
