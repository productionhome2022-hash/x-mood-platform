# X-MOOD PLATFORM — Deployment Approval and Repository Scope Policy

**Status:** Current subordinate execution policy.
**Constitution:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.
**Effective reference:** 11 December 2026.

## 1. Repository authority
- Primary engineering repository: `productionhome2022-hash/x-mood-platform`.
- Authorized branch: `main` only.
- All code, build, repair, security remediation and engineering tests are confined to the primary repository.
- `productionhome2022-hash/x-mood-5000-simulation-lab` is fully frozen under Article 76. No reading, inspection, query, API access, code, build, test, Workflow, configuration, documentation, report, synchronization or other activity is permitted there.

## 2. Development-stage restrictions
During development, do not request or suggest physical-device tests, deployment, production execution, Firebase Live, live-resource access, billing/Blaze activation, production-data deletion, live retention changes, signing-identity changes, or real-member/real-balance effects.
Do not request, suggest, prepare, configure, start, restart, resume or seek approval for a 5,000-persona simulation during development.

## 3. Independent approval gates
The following require a separate, explicit, prior and operation-specific Super Owner approval after development, and are not authorized by CI success or this policy: production deployment; Firebase Live changes; billing/Blaze; deletion of production data; live retention changes; iOS identity/signing changes; paid services or payment commitments; and any effect on real members, data or balances. The physical-device and production stages remain under Super Owner control.

## 4. Verification and evidence
All safe, available, applicable local, emulator and CI checks must be run and reviewed under Articles 68, 68 bis and 77. Every result is tied to a commit SHA and classified honestly. A passing test does not grant deployment approval.

## 5. Precedence
This policy is subordinate to the complete constitution. Historical statements in the earlier 1 December version about the lab as a verification/test repository or branch-protection evidence are not current authority. Article 76 controls the lab scope.
