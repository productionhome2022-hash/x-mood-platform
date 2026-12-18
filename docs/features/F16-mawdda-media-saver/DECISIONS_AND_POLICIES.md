> **LEGACY PATH NOTICE — 11 DECEMBER 2026:** The directory name `F16-mawdda-media-saver` is retained only for path compatibility. It is not the product brand or current feature label. The feature name is `X-MOOD PLATFORM Media Saver`; the platform name is `X-MOOD PLATFORM` and the original complete logo is governed by Article 81.

---

# F16 — X-MOOD PLATFORM Media Saver — Decisions and Policies

**Current governing baseline:** 14 December 2026  
**Constitution:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL` — Articles 1–82 and Article 68 bis.

## Binding repository and engineering scope
- The authorized branch is `main` only. Do not create or use another branch; do not force-push or rewrite history.
- All engineering, code, build, repair, security remediation and engineering tests occur only in `productionhome2022-hash/x-mood-platform`.
- `productionhome2022-hash/x-mood-5000-simulation-lab` is fully frozen under Article 76: no read, inspection, query, API access, code, build, test, Workflow, configuration, documentation, report, synchronization, commit, push or automated/manual activity.
- GitHub Actions/CI permissions are scoped per Workflow and Job under Article 68. There is no blanket prohibition on authorized automated writes, commits or pushes: a Workflow may write to `main` only when its approved task requires it, with predefined paths and least-privilege permissions at the Job level. Governance and validation gates, CodeQL and checks that do not need writes remain `contents: read`. No Force Push or history rewrite; no automatic Lockfile updates, deployment, production/Firebase Live, protected-setting changes or real-member/real-balance effects. Review every triggered run, job, step and log against the exact commit SHA.

## Protected technical identity and environments
- Preserve Android/iOS package and bundle identity exactly as `com.mawdda.platform.app`; iOS test target: `com.mawdda.platform.app.RunnerTests`.
- `com.X-MOOD PLATFORM.platform.app` is prohibited in effective configuration.
- Do not change Firebase project/app identifiers, protected configuration, signing identities or keys.
- Use the platform-owned TEST/Emulator provider identifiers in Article 82 for safe development and tests; no external commercial production provider is required.
- During development, use only local, emulator and verified isolated non-production environments. No production resource access, Firebase Live, billing, physical-device testing, deployment or real-member/real-balance impact.
- Do not request, suggest, prepare, configure, start, restart or resume the 5,000-persona simulation during development.

## Feature-policy precedence
Feature-specific decisions remain applicable only to the extent that they are compatible with the complete constitution and current explicit Super Owner orders. This file does not independently authorize a permission, price, role, production operation, simulation, or implementation status. Server-side authorization and evidence-based verification remain mandatory.

## Identity and terminology
The product name is exactly `X-MOOD PLATFORM`, English only. Use the original complete platform logo and protected cinematic assets under Article 81. `Production Home Company` is a separate company identity. The only internal currency is `BetaCoins`.

## Status
This record replaces earlier branch and package-identity wording in this feature policy. It does not claim that the feature is implemented, tested, deployed or production-ready.
