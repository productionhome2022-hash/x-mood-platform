# Mandatory instructions for X-MOOD PLATFORM

**Supreme Constitution:** docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md
**Release:** X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05
**Execution record:** GitHub Issue #102
**Repository:** productionhome2022-hash/x-mood-platform
**Branch:** main only
**Runtime environment:** the actual Production environment using its verified original identifiers and existing resources.

The 21 December 2026 Supreme Constitution is approved and operative. It is the supreme authority for X-MOOD PLATFORM, its applications, services, policies and documentation. Use the complete official name X-MOOD PLATFORM in all current identity-bearing text. Super Owner retains exclusive sovereign authority.

Perform engineering, governance, testing, repair, build and documentation work only in the primary repository on main. Do not create branches, use alternate branches, open Pull Requests, merge branches, move work to another repository, rewrite Git history or force-push.

Repair the platform UI, website and PWA first. Defer Android Native/iOS Native source-file repairs, platform-specific configuration changes, native builds, tests, signing and artifacts until responsive Web/PWA acceptance is documented on Issue #102 and the Super Owner explicitly approves opening the native gate. The GitHub Repository Variable XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED must remain unset/false until then. Web/PWA must still be tested on real Android and iOS devices and supported browsers; these are Web/PWA tests, not Native tests. Record model, OS, browser/version, viewport, orientation, language, theme, result and reproducible evidence. Preserve the registered Production Firebase identities; the current iOS plist is non-production and must not be modified until the native gate opens.

Preserve verified Production Firebase identity: Project mawda-app-2026, Number 697303475139, Android App ID 1:697303475139:android:0aad1a52d2276f273ed376, registered Production iOS App ID 1:697303475139:ios:7be58cfe1ac9c4c23ed376, Web App ID 1:697303475139:web:8869603bda6f1a3c3ed376, package/bundle ID com.mawdda.platform.app. Never guess a Storage Bucket ID or other unverified resource identifier. Never expose secrets or signing keys.

The provider alone determines whether its service is accepted, enabled, refused, or stopped under its actual plan, quota, region and terms. Do not impose an application-side isolation layer or disable/delete a feature merely because billing or a payment card may be required. Do not activate Billing, paid plans, purchases, spending or protected resource changes without separate explicit Super Owner approval.

If any part of an existing policy conflicts with the Constitution, stop applying that entire policy until it is fully corrected and expressly approved by Super Owner. Keep README.md byte-identical to the Constitution in the same governance commit. Align execution/deployment policies, the governance validator and Issue #102. Review every Actions run, job, step and log on the exact commit SHA. Never report PASS, deployment, device acceptance or completion without direct evidence on that SHA.


## Mandatory latest-source governance preflight
Before every task, agent action, repository edit, test, build or deployment, fetch the current `main` head and the complete operative Constitution from its canonical path. Derive the current release identifier, chapter/article counts, article sequence, titles, cross-references and approval-seal article from that source at runtime. Never carry forward remembered counts or hard-code an article number as the location of a rule.

After any constitutional change, scan all dependent governance documents, AGENTS instructions, scripts, tests and GitHub Actions workflows, then synchronize the current-control block of Issue #102. A stale dependent reference is FAIL/BLOCKED, never PASS. Run negative tests for article renumbering and additions/removals. Do not claim that external agents or tools were updated unless their repository configuration or tool settings were actually changed and verified.
