#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && "$GITHUB_EVENT_NAME" == workflow_run && "$GITHUB_REPOSITORY" == productionhome2022-hash/x-mood-platform ]]
sha="$1"; temp="$2"
[[ "$sha" =~ ^[a-f0-9]{40}$ && "$temp" == /* ]]
test "$GITHUB_SHA" = "$sha"
mkdir "$temp"
proof="$temp/scoped-landing-origin.json"
python3 scripts/verify_scoped_landing_origin.py event "$GITHUB_EVENT_PATH" "$sha" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT" "$proof"
origin="$(jq -er .governanceRunId "$proof")"; attempt="$(jq -er .governanceAttempt "$proof")"
[[ "$origin" =~ ^[1-9][0-9]*$ && "$attempt" =~ ^[1-9][0-9]*$ ]]
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$origin/attempts/$attempt" > "$temp/gov.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$origin/attempts/$attempt/jobs?per_page=100" > "$temp/gov-jobs.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT" > "$temp/build.json"
python3 scripts/verify_scoped_landing_origin.py verify "$proof" "$temp/gov.json" "$temp/gov-jobs.json" "$temp/build.json" "$sha" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT"

# Refuse a stale completed origin when a newer exact-SHA governance run/attempt exists.
runs="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/constitution-governance.yml/runs?head_sha=$sha&event=push&per_page=100")"
jq -e --arg sha "$sha" --arg id "$origin" --arg attempt "$attempt" '[.workflow_runs[]|select(.head_sha==$sha and .head_branch=="main" and .event=="push")]|sort_by(.run_number)|last|(.id|tostring)==$id and (.run_attempt|tostring)==$attempt and .status=="completed" and .conclusion=="success"' <<< "$runs" >/dev/null
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
