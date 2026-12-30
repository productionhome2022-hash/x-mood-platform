#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && ( "$1" == verify || "$1" == publish ) ]]
python3 scripts/verify-scoped-composite-successor-publication.py "$1" \
  --lineage "$RUNNER_TEMP/successor-lineage" --candidate "$RUNNER_TEMP/successor-candidate" \
  --attestation-archive "$RUNNER_TEMP/successor-attestation.zip" --output "$RUNNER_TEMP/composite-live-evidence.json" \
  --source "$SHA" --changes "$(jq -er '.changedFiles|join(",")' "$RUNNER_TEMP/successor-candidate/scope.json")" \
  --manifest "$MANIFEST" --attestation "$ATTESTATION" --candidate-id "$(cat "$RUNNER_TEMP/successor-candidate-id")" \
  --candidate-digest "$(cat "$RUNNER_TEMP/successor-candidate-digest")" --run "$BUILD_RUN" --attempt "$BUILD_ATTEMPT" \
  --owner-evidence "$OWNER_EVIDENCE" --fingerprint "$FINGERPRINT"
