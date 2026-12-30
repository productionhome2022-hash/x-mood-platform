#!/usr/bin/env bash
# Exact previous accepted bytes from recorded GitHub artifacts, not provider access.
set -euo pipefail
[[ $# == 2 && "$GITHUB_REPOSITORY" == productionhome2022-hash/x-mood-platform ]]
sha="$1"; temp="$2"
[[ "$sha" =~ ^[a-f0-9]{40}$ && "$temp" == /* ]]
mkdir "$temp"
record=scripts/landing-only/verified-provider-state.json
python3 - "$sha" <<'PY'
import sys
from pathlib import Path
sys.path.insert(0,"scripts")
from verify_scoped_landing_release import provider_state
provider_state(Path.cwd(), sys.argv[1])
PY
jq -e '.newSiteState=="SCOPED_LANDING_LIVE_VERIFIED" and (has("scopedCompositeLiveReleaseEvidence")|not)' "$record" >/dev/null
prior_sha="$(jq -er .scopedLiveReleaseEvidence.sourceSha "$record")"
prior_manifest="$(jq -er .scopedLiveReleaseEvidence.manifestSha256 "$record")"
prior_release="$(jq -er .scopedLiveReleaseEvidence.releaseRunId "$record")"
prior_build="$(jq -er .scopedLiveReleaseEvidence.buildRunId "$record")"
[[ "$prior_release" =~ ^[1-9][0-9]*$ && "$prior_build" =~ ^[1-9][0-9]*$ && "$prior_sha" =~ ^[a-f0-9]{40}$ && "$prior_manifest" =~ ^[a-f0-9]{64}$ ]]
git merge-base --is-ancestor "$prior_sha" "$sha"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$prior_release" > "$temp/hosting-run.json"
jq -e --arg sha "$prior_sha" --arg run "$prior_release" --arg repo "$GITHUB_REPOSITORY" '(.id|tostring)==$run and .head_sha==$sha and .head_branch=="main" and .event=="workflow_dispatch" and .path==".github/workflows/scoped-landing-hosting.yml" and .repository.full_name==$repo and .status=="completed" and .conclusion=="success"' "$temp/hosting-run.json" >/dev/null
release_attempt="$(jq -er .run_attempt "$temp/hosting-run.json")"
[[ "$release_attempt" =~ ^[1-9][0-9]*$ ]]
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$prior_release/attempts/$release_attempt/jobs?per_page=100" > "$temp/hosting-jobs.json"
jq -e --arg sha "$prior_sha" --arg run "$prior_release" --arg attempt "$release_attempt" '.total_count==1 and (.jobs[0].run_id|tostring)==$run and (.jobs[0].run_attempt|tostring)==$attempt and .jobs[0].head_sha==$sha and .jobs[0].status=="completed" and .jobs[0].conclusion=="success" and ([.jobs[0].steps[]|select(.name=="Verify exact live bytes and deny protected paths; final device acceptance is separate" and .conclusion=="success")]|length)==1' "$temp/hosting-jobs.json" >/dev/null
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$prior_build" > "$temp/build-run.json"
build_attempt="$(jq -er .run_attempt "$temp/build-run.json")"
[[ "$build_attempt" =~ ^[1-9][0-9]*$ ]]
bash scripts/scoped-landing-verify-build-run.sh "$prior_sha" "$prior_build" "$build_attempt" "$temp/build-proof"
download() {
  local run="$1" name="$2" target="$3" row id digest
  gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts?per_page=100" > "$temp/list.json"
  row="$(jq -ce --arg name "$name" --arg sha "$prior_sha" --arg run "$run" '[.[]|.artifacts[]|select(.name==$name and .expired==false and .workflow_run.head_sha==$sha and (.workflow_run.id|tostring)==$run)]|if length==1 then .[0] else error("missing exact predecessor evidence") end' "$temp/list.json")"
  id="$(jq -er .id <<< "$row")"; digest="$(jq -er .digest <<< "$row")"
  [[ "$id" =~ ^[1-9][0-9]*$ && "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
  if [[ "$name" == scoped-landing-live-evidence-* ]]; then
    jq -e --arg id "$id" --arg digest "${digest#sha256:}" '.scopedLiveReleaseEvidence.liveEvidenceArtifactId==$id and .scopedLiveReleaseEvidence.liveEvidenceArtifactSha256==$digest' "$record" >/dev/null
  fi
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$temp/previous.zip"
  python3 scripts/verify_scoped_landing_release.py unpack "$temp/previous.zip" "$target" "${digest#sha256:}"
}
download "$prior_release" "scoped-landing-live-evidence-$prior_sha-$prior_release-$release_attempt" "$temp/live"
download "$prior_build" "scoped-landing-candidate-$prior_sha-$prior_build-$build_attempt" "$temp/candidate"
python3 scripts/verify_scoped_landing_successor.py "$temp/live/evidence.json" "$temp/candidate" "$prior_sha" "$prior_manifest"
jq -e --slurpfile provider "$record" '.hostingReleaseIdentity==$provider[0].scopedLiveReleaseEvidence.hostingReleaseIdentity' "$temp/live/evidence.json" >/dev/null
