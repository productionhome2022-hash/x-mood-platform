#!/usr/bin/env bash
# Exact-source GitHub reads only. No provider credential or deployment.
set -euo pipefail
[[ $# == 6 && "$1" =~ ^[a-f0-9]{40}$ && "$2" =~ ^[1-9][0-9]*$ && "$3" =~ ^[1-9][0-9]*$ && "$4" =~ ^[a-f0-9]{64}$ && "$5" =~ ^[a-f0-9]{64}$ && "$6" == /* ]]
sha="$1"; component_run="$2"; component_attempt="$3"; manifest="$4"; attestation="$5"; out="$6"
test "$GITHUB_REPOSITORY" = productionhome2022-hash/x-mood-platform
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_ACTOR" = productionhome2022-hash
test "$GITHUB_TRIGGERING_ACTOR" = productionhome2022-hash
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_SHA" = "$sha"
test "$(git rev-parse HEAD)" = "$sha"
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
python3 scripts/verify_constitution_governance.py
mkdir "$out"
python3 - "$out/prior.json" <<'PY'
import json,sys
sys.path.insert(0,"scripts")
from scoped_composite_live_record import validate_composite_record
with open(sys.argv[1],"x") as f:json.dump(validate_composite_record(json.load(open("scripts/landing-only/verified-provider-state.json"))),f)
PY
prior="$out/prior.json"
prior_source="$(jq -er .sourceSha "$prior")"
git merge-base --is-ancestor "$prior_source" "$sha"
test "$prior_source" != "$sha"
# Verify actual immutable historical build and publication jobs, not just stored digests.
prior_build="$(jq -er .buildRunId "$prior")"; prior_build_attempt="$(jq -er .buildRunAttempt "$prior")"
prior_release="$(jq -er .releaseRunId "$prior")"; prior_release_attempt="$(jq -er .releaseRunAttempt "$prior")"
for role in build release; do
  if [[ "$role" == build ]]; then run="$prior_build"; attempt="$prior_build_attempt"; else run="$prior_release"; attempt="$prior_release_attempt"; fi
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/$attempt" > "$out/prior-$role-run.json"
  jq -e --arg sha "$prior_source" --arg run "$run" --arg attempt "$attempt" --arg repo "$GITHUB_REPOSITORY" '(.id|tostring)==$run and (.run_attempt|tostring)==$attempt and .head_sha==$sha and .head_branch=="main" and .event=="workflow_dispatch" and .repository.full_name==$repo and .actor.login=="productionhome2022-hash" and .status=="completed" and .conclusion=="success"' "$out/prior-$role-run.json" >/dev/null
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/$attempt/jobs?per_page=100" > "$out/prior-$role-jobs.json"
done
build_path="$(jq -er .path "$out/prior-build-run.json")"
release_path="$(jq -er .path "$out/prior-release-run.json")"
case "$build_path:$release_path" in
  .github/workflows/scoped-landing-composite-build.yml:.github/workflows/scoped-landing-composite-hosting.yml) prefix=scoped-landing-composite;;
  .github/workflows/scoped-landing-composite-successor-build.yml:.github/workflows/scoped-landing-composite-successor-hosting.yml) prefix=scoped-landing-composite-successor;;
  *) echo "UNREVIEWED_PREDECESSOR_WORKFLOW_SCOPE"; exit 1;;
esac
jq -e --arg sha "$prior_source" --arg run "$prior_build" --arg attempt "$prior_build_attempt" '.total_count==2 and (.jobs|length)==2 and ([.jobs[]|select(.head_sha==$sha and (.run_id|tostring)==$run and (.run_attempt|tostring)==$attempt and .status=="completed" and .conclusion=="success")]|length)==2 and ([.jobs[]|select(.name=="Build exact scoped landing composite")]|length)==1 and ([.jobs[]|select(.name=="Independent scoped landing composite verification")|.steps[]|select(.name=="Independently re-download exact lineage and verify composite determinism; no release authority" and .conclusion=="success")]|length)==1' "$out/prior-build-jobs.json" >/dev/null
jq -e --arg sha "$prior_source" --arg run "$prior_release" --arg attempt "$prior_release_attempt" '.total_count==1 and (.jobs|length)==1 and .jobs[0].head_sha==$sha and (.jobs[0].run_id|tostring)==$run and (.jobs[0].run_attempt|tostring)==$attempt and .jobs[0].name=="Verify accepted composite, publish only branded Hosting, verify every live file" and .jobs[0].status=="completed" and .jobs[0].conclusion=="success" and ([.jobs[0].steps[]|select(.name=="Exact predecessor and current main interlock, publish only accepted composite and verify all live bytes" and .conclusion=="success")]|length)==1' "$out/prior-release-jobs.json" >/dev/null
fetch_exact() {
  local id="$1" digest="$2" run="$3" source="$4" name="$5" target="$6"
  [[ "$id" =~ ^[1-9][0-9]*$ && "$digest" =~ ^[a-f0-9]{64}$ ]]
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id" > "$target.meta"
  jq -e --arg id "$id" --arg run "$run" --arg source "$source" --arg digest "sha256:$digest" --arg name "$name" '(.id|tostring)==$id and .name==$name and .expired==false and .digest==$digest and (.workflow_run.id|tostring)==$run and .workflow_run.head_sha==$source and .workflow_run.head_branch=="main" and .workflow_run.repository_id==1446343181' "$target.meta" >/dev/null
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$target"
  test "$(sha256sum "$target"|cut -d' ' -f1)" = "$digest"
}
fetch_exact "$(jq -er .candidateArtifactId "$prior")" "$(jq -er .candidateArtifactSha256 "$prior")" "$prior_build" "$prior_source" "$prefix-candidate-$prior_source-$prior_build-$prior_build_attempt" "$out/base.zip"
fetch_exact "$(jq -er .attestationArtifactId "$prior")" "$(jq -er .attestationArtifactSha256 "$prior")" "$prior_build" "$prior_source" "$prefix-attestation-$prior_source-$prior_build-$prior_build_attempt" "$out/base-attestation.zip"
fetch_exact "$(jq -er .liveEvidenceArtifactId "$prior")" "$(jq -er .liveEvidenceArtifactSha256 "$prior")" "$prior_release" "$prior_source" "$prefix-live-evidence-$prior_source-$prior_release-$prior_release_attempt" "$out/base-live.zip"
# Current replacement must be the actual successful MANUAL static build on this exact source.
bash scripts/scoped-landing-verify-build-run.sh "$sha" "$component_run" "$component_attempt" "$out/component-origin"
jq -e '.event=="workflow_dispatch" and .actor.login=="productionhome2022-hash"' "$out/component-origin/run.json" >/dev/null
jq -e '([.jobs[]|select(.name=="Independent scoped landing verification")|.steps[]|select(.name=="Render and exercise desktop and mobile in actual isolated Chromium" and .conclusion=="success")]|length)==1 and ([.jobs[]|select(.name=="Independent scoped landing verification")|.steps[]|select(.name=="Independent final constitutional and provider-state review; no release authority" and .conclusion=="success")]|length)==1' "$out/component-origin/jobs.json" >/dev/null
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/actions/runs/$component_run/artifacts?per_page=100" > "$out/component-list.json"
for role in candidate attestation; do
  name="scoped-landing-$role-$sha-$component_run-$component_attempt"
  row="$(jq -ce --arg name "$name" --arg sha "$sha" --arg run "$component_run" '[.[]|.artifacts[]|select(.name==$name and .expired==false and .workflow_run.head_sha==$sha and (.workflow_run.id|tostring)==$run)]|if length==1 then .[0] else error("component artifact missing or duplicate") end' "$out/component-list.json")"
  id="$(jq -er .id <<< "$row")"; digest="$(jq -er .digest <<< "$row")"
  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
  if [[ "$role" == attestation ]]; then test "${digest#sha256:}" = "$attestation"; fi
  fetch_exact "$id" "${digest#sha256:}" "$component_run" "$sha" "$name" "$out/$role.zip"
  printf '%s\n' "$id" > "$out/$role-id"
  printf '%s\n' "${digest#sha256:}" > "$out/$role-digest"
  python3 scripts/verify_scoped_landing_release.py unpack "$out/$role.zip" "$out/$role" "${digest#sha256:}"
done
test "$(find "$out/attestation" -type f | wc -l)" = 1
python3 scripts/verify_scoped_landing_release.py verify "$sha" "$out/candidate" "$component_run" "$component_attempt" "$manifest" "$out/attestation/scoped-landing-attestation.json"
jq -n --arg sha "$sha" --arg run "$component_run" --arg attempt "$component_attempt" --arg manifest "$manifest" --arg candId "$(cat "$out/candidate-id")" --arg candDigest "$(cat "$out/candidate-digest")" --arg attId "$(cat "$out/attestation-id")" --arg attDigest "$attestation" '{sourceSha:$sha,buildRunId:$run,buildAttempt:$attempt,candidateArtifactId:$candId,candidateArchiveSha256:$candDigest,manifestSha256:$manifest,attestationArtifactId:$attId,attestationArchiveSha256:$attDigest}' > "$out/component.json"
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
