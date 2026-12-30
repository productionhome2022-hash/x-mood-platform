#!/usr/bin/env bash
# Exact-source read-only GitHub evidence; no provider login, mutation or deploy.
set -euo pipefail
[[ $# == 2 && "$1" =~ ^[a-f0-9]{40}$ && "$2" == /* ]]
sha="$1"; out="$2"
component=322a2502654cdb27708609ec826e39d62c45004b
predecessor=81667ff692b516143e5bbcc479301f26b35e57e0
test "$GITHUB_REPOSITORY" = productionhome2022-hash/x-mood-platform
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_ACTOR" = productionhome2022-hash
test "$GITHUB_TRIGGERING_ACTOR" = productionhome2022-hash
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_SHA" = "$sha"
test "$(git rev-parse HEAD)" = "$sha"
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
git merge-base --is-ancestor "$predecessor" "$component"
git merge-base --is-ancestor "$component" "$sha"
# Deliberately conservative closure: entire web/assets and landing source,
# visual/provider/rules and config, verifier and normal build workflow.
closure=(scripts/landing-only web assets .firebaserc firebase.json firestore.rules
  scripts/verify_scoped_landing_release.py scripts/verify_scoped_landing_origin.py
  scripts/scoped-landing-verify-build-run.sh .github/workflows/scoped-landing-build.yml
  tool/landing_only.test.cjs tool/scoped_landing_browser.test.cjs tool/scoped_landing_install_browser.test.cjs)
git diff --quiet "$component" "$sha" -- "${closure[@]}"
git diff --quiet HEAD -- "${closure[@]}"
# Same actual exact-current-source governance prerequisite as landing build.
runs="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/constitution-governance.yml/runs?head_sha=$sha&event=push&per_page=100")"
row="$(jq -ce --arg sha "$sha" '[.workflow_runs[]|select(.head_sha==$sha and .head_branch=="main" and .event=="push")]|sort_by(.run_number)|last' <<< "$runs")"
jq -e '.status=="completed" and .conclusion=="success"' <<< "$row" >/dev/null
gov_id="$(jq -er .id <<< "$row")"; gov_attempt="$(jq -er .run_attempt <<< "$row")"
[[ "$gov_id" =~ ^[1-9][0-9]*$ && "$gov_attempt" =~ ^[1-9][0-9]*$ ]]
gov_jobs="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$gov_id/attempts/$gov_attempt/jobs?per_page=100")"
jq -e --arg sha "$sha" --arg run "$gov_id" --arg attempt "$gov_attempt" '.total_count==3 and (.jobs|length)==3 and ([.jobs[]|select(.head_sha==$sha and (.run_id|tostring)==$run and (.run_attempt|tostring)==$attempt and .status=="completed" and .conclusion=="success")]|length)==3 and ([.jobs[]|select(.name=="Verify supreme constitution and lifecycle alignment")]|length)==1' <<< "$gov_jobs" >/dev/null
python3 scripts/verify_constitution_governance.py --self-test
python3 scripts/verify_constitution_governance.py
mkdir "$out"
for run in 52673648068 52674219911 52746595073; do
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/1" > "$out/$run-run.json"
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/attempts/1/jobs?per_page=100" > "$out/$run-jobs.json"
done
# Existing automatic-origin proof validates actual historical origin, job chronology and exact branch/workflow.
bash scripts/scoped-landing-verify-build-run.sh "$component" 52746595073 1 "$out/component-origin"
for spec in 'base 18208289292' 'live 18209056627' 'candidate 18239116374' 'attestation 18239052244'; do
  read -r role id <<< "$spec"
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id" > "$out/$role.json"
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$out/$role.zip"
done
provider="$(git show "$component:scripts/landing-only/verified-provider-state.json" | sha256sum | cut -d' ' -f1)"
visual="$(git show "$component:scripts/landing-only/verified-visual-acceptance.json" | sha256sum | cut -d' ' -f1)"
python3 scripts/verify-scoped-composite-lineage.py "$out" "$provider" "$visual"
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)" = "$sha"
