#!/usr/bin/env bash
# Read-only API evidence helper. Does not dispatch, mutate providers or deploy.
set -euo pipefail
[[ $# == 4 ]] || exit 78
sha="$1"; run="$2"; attempt="$3"; temp="$4"
[[ "$sha" =~ ^[a-f0-9]{40}$ && "$run" =~ ^[1-9][0-9]*$ && "$attempt" =~ ^[1-9][0-9]*$ && "$temp" == /* && "$GITHUB_REPOSITORY" == productionhome2022-hash/x-mood-platform ]]
mkdir "$temp"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/$attempt" > "$temp/run.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/$attempt/jobs?per_page=100" > "$temp/jobs.json"
event="$(jq -er .event "$temp/run.json")"
case "$event" in
  workflow_dispatch)
    python3 scripts/verify_scoped_landing_release.py run "$temp/run.json" "$temp/jobs.json" "$sha" "$run" "$attempt"
    ;;
  workflow_run)
    name="scoped-landing-origin-$sha-$run-$attempt"
    gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts?per_page=100" > "$temp/artifacts.json"
    row="$(jq -ce --arg name "$name" --arg sha "$sha" --arg run "$run" '[.[]|.artifacts[]|select(.name==$name and .expired==false and .workflow_run.head_sha==$sha and (.workflow_run.id|tostring)==$run)]|if length==1 then .[0] else error("missing or duplicate exact origin artifact") end' "$temp/artifacts.json")"
    id="$(jq -er .id <<< "$row")"
    digest="$(jq -er .digest <<< "$row")"
    [[ "$id" =~ ^[1-9][0-9]*$ && "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
    gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$temp/origin.zip"
    python3 scripts/verify_scoped_landing_release.py unpack "$temp/origin.zip" "$temp/origin" "${digest#sha256:}"
    proof="$temp/origin/scoped-landing-origin.json"
    test "$(find "$temp/origin" -type f | wc -l)" = 1
    test -f "$proof"
    origin="$(jq -er .governanceRunId "$proof")"; origin_attempt="$(jq -er .governanceAttempt "$proof")"
    [[ "$origin" =~ ^[1-9][0-9]*$ && "$origin_attempt" =~ ^[1-9][0-9]*$ ]]
    gh api "repos/$GITHUB_REPOSITORY/actions/runs/$origin/attempts/$origin_attempt" > "$temp/gov.json"
    gh api "repos/$GITHUB_REPOSITORY/actions/runs/$origin/attempts/$origin_attempt/jobs?per_page=100" > "$temp/gov-jobs.json"
    python3 scripts/verify_scoped_landing_origin.py verify "$proof" "$temp/gov.json" "$temp/gov-jobs.json" "$temp/run.json" "$sha" "$run" "$attempt" "$temp/jobs.json"
    ;;
  *) echo 'BLOCKED_UNREVIEWED_BUILD_EVENT'; exit 78;;
esac
