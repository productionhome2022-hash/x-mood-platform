# Historical snapshot — GitHub Issue #102 body

**Snapshot date:** 21 December 2026.
**Status:** Historical evidence only; non-operative. The current operative control is maintained in GitHub Issue #102 above the historical boundary.
**Preservation rule:** The body content below is preserved as retrieved before replacing the oversized issue body with a concise current-control block. Existing issue comments are not modified.

---

## CURRENT OPERATIVE CONSTITUTIONAL CONTROL — 21 DECEMBER 2026

**Supreme Constitution:** docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md
**Release:** X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-02
**Status:** APPROVED AND OPERATIVE by explicit Super Owner approval on 21 December 2026.
**Effective runtime environment:** the actual Production environment, using verified original identifiers and existing resources.
**Authority:** Super Owner — sole sovereign authority.
**Official identity:** X-MOOD PLATFORM — full name only.
**Repository:** productionhome2022-hash/x-mood-platform
**Branch:** main only. No branches, Pull Requests, merges, history rewrites or force-push.
**Approval/seal timestamp:** 2026-12-21T00:34:12Z (UTC) = 2026-12-21T03:34:12+03:00 (Asia/Damascus).
**Current main Commit SHA:** 7276d67f707087bd46a7109c91f19180bc948fb5
**Constitution/README Git Blob SHA:** 6db17b7100702d5571607c47ab5f8e72224d7751 (identical).
**Constitution structure:** currently 10 chapters and 71 consecutively numbered articles; these counts describe this release and are not a constitutional limit.
**Constitution/README:** byte-identical; current Git Blob SHA is 6db17b7100702d5571607c47ab5f8e72224d7751.

### Binding operative rules
- The Constitution is the sole supreme authority. If any part of a policy conflicts with it, stop applying that entire policy until fully corrected and expressly approved by Super Owner.
- Production runtime uses verified original identifiers: Firebase Project ID mawda-app-2026; Project Number 697303475139; Android App ID 1:697303475139:android:0aad1a52d2276f273ed376; iOS Production App ID 1:697303475139:ios:7be58cfe1ac9c4c23ed376; Web App ID 1:697303475139:web:8869603bda6f1a3c3ed376; package/bundle ID com.mawdda.platform.app.
- **iOS GoogleService-Info.plist:** the committed file is still Non-Production and must not be used for an iOS Production build; the registered Production iOS App ID remains `1:697303475139:ios:7be58cfe1ac9c4c23ed376`.
- The registered Production iOS App ID is correct: `1:697303475139:ios:7be58cfe1ac9c4c23ed376`. The source `iOS GoogleService-Info.plist` is now a non-secret Production template with the correct project, sender, App ID and Bundle ID; the iOS workflow generates the runtime plist from the protected Production project JSON and validates the API key against the registered project. The registered App ID is not being requested again.
- Android Release uses the original protected signing identity, Production identifiers and minSdk API 23. The release workflow validates the production API key against the protected Production google-services.json, verifies APK/AAB metadata and signatures, scans artifacts, and gates on exact-SHA checks.
- The Android Release workflow now checks repository visibility before any APK or evidence upload. The repository is currently public, so the build may complete verification but all private trial artifact uploads are blocked until a separate Super Owner approval makes the repository private. No public artifact upload is permitted.
- Web/PWA, Android Native and iOS Native development, repair, build preparation and testing proceed in parallel. No phase gate may freeze an independent engineering track.
- PWA is a complete web application sharing accounts, UID, sessions, data and services.
- The six engineering tracks, nineteen execution principles, cross-track acceptance gate, multi-resource release requirements and exact-SHA workflow evidence are binding.
- The cloud provider alone decides actual service activation, request acceptance, refusal or stoppage. No Billing/Blaze, paid plan, purchase, spending or protected resource mutation without separate explicit Super Owner approval.
- All test states and exact-SHA workflow evidence are truthful. No PASS without direct evidence.
- **Storage Bucket ID is not verified.** The committed Android `google-services.json` does not provide a verified bucket value. Do not infer or invent the bucket from the Project ID or Hosting URL; confirm it from the official Production Firebase configuration before any Storage deployment or mutation.
- Realtime Database target, Cloudflare Zone ID and Worker ID remain unverified; do not guess them or claim their resources are deployed.

### Current exact-SHA verification
- Current source SHA: 7276d67f707087bd46a7109c91f19180bc948fb5.
- Constitution and README share Git Blob SHA 6db17b7100702d5571607c47ab5f8e72224d7751.
- The private-repository check precedes the universal APK upload, private GitHub Release asset and signed-evidence archive; all are withheld while the repository is public.
- The iOS workflow requires the protected original Production plist secret MAWDDA_PRODUCTION_GOOGLE_SERVICE_INFO_PLIST_B64; the Production App ID is already known and is not requested again. The workflow extracts and masks API_KEY and passes it to Flutter.nerates the runtime Production plist from the protected Production project JSON and the verified registered iOS App ID, then compiles an unsigned Release target. Artifact upload is skipped while the repository is public.
- The current repository is public. Artifact publication is withheld; no repository visibility change has been made.
- The new exact-SHA workflows must complete before any build, artifact or deployment status is marked PASS. No production deployment, billing activation, public app distribution, signed iOS IPA or private APK delivery is claimed until verified.

---

## HISTORICAL EXECUTION RECORD — NON-OPERATIVE
All content below this heading is retained only as historical evidence. Any earlier phase order, freeze, repository/environment boundary, identifier, policy or instruction that conflicts with the approved Constitution above is non-operative and must not be executed. Existing comments are preserved unchanged.

## CURRENT OPERATIVE CONSTITUTIONAL CONTROL — 21 DECEMBER 2026

**Supreme Constitution:** `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md`
**Release:** `X-MOOD-PLATFORM-SUPREME-GOVERNANCE-20261221-FINAL`
**Authority:** Approved and operative by explicit Super Owner direction dated 21 December 2026.
**Official platform identity:** **X-MOOD PLATFORM** — full name only; no abbreviations or alternate identity spellings.
**Repository:** `productionhome2022-hash/x-mood-platform`
**Branch:** `main` only. No branches, Pull Requests or branch merges.
**Current main Commit SHA:** `cbd23a0fc74d24ed4d7356fd456e4b5d27b76e14`.
**Constitution/README Git Blob SHA:** `32d2df7c8968e13f90071bc1cb0baeea89da7789` (identical).
**Exact-SHA verification on `cbd23a0fc74d24ed4d7356fd456e4b5d27b76e14`:**
- **PASS:** Constitution Governance Gate, Web/PWA CI, CodeQL, Dependency Security Audit, media scanner regression, Flutter lockfile validation and economy regression.
- **IN PROGRESS:** domain regression and Full Safe Functions Regression; no aggregate PASS is claimed until both complete.
- **Native build triggers:** Android signed Release and iOS native compile workflows are configured for relevant application-source changes; they were not triggered by this documentation/governance-only commit.
- **Production deployment:** no Hosting/Firestore production resources changed, so no production deployment was performed or claimed.

### Current execution rule
- Web/PWA, Android Native and iOS development, repair, build preparation and testing proceed in parallel; no superseded stage gate may block development or testing.
- Physical-device and real-browser testing is required. Record device, OS, browser/version, result and evidence.
- Android distribution requires a genuine Release APK signed with the original protected signing identity. Public store release remains separately authorized.
- iOS development and testing continue; only formal Apple signing/store publication waits for the required Apple Developer account/signing prerequisites and separate approval.
- All app surfaces share the same accounts, identity, sessions, databases and backend services.
- Preserve production Firebase identity: Project `mawda-app-2026`, Number `697303475139`, Android App ID `1:697303475139:android:0aad1a52d2276f273ed376`, iOS App ID `1:697303475139:ios:7be58cfe1ac9c4c23ed376`, Web App ID `1:697303475139:web:8869603bda6f1a3c3ed376`.
- Free services use their real production identities within provider allowances. No billing, paid plan, purchase, spending or protected production mutation without explicit Super Owner approval. Keep approved features visible if a provider has not enabled them; do not silently delete them.
- Keep `README.md` byte-identical to the Constitution. Align `AGENTS.md`, execution/deployment policies and the governance validator.
- Review every Actions Run/Job/Step/log on the exact pushed SHA. Any failure, pending, skipped, cancelled, not-run or missing result blocks PASS and dependent deployment.
- Preserve this issue's comments and historical records; update only this bounded current-control block.

---

## CURRENT OPERATIVE CONTROL — Issue #102 phase order and precedence (18 December 2026)

**This section is the current operational override for the entire Issue #102 body.** If any later paragraph in this Issue states or implies an unconditioned Android 45-day trial, Android Native work during Phase 1, an indefinite Android/iOS native freeze, or a different platform order, that paragraph is superseded and must be read as historical only. Do not erase historical evidence; do not execute a superseded instruction.

- Phase 1: unified Web/PWA only as a build target, but validate the Web/PWA application on physical Android and iOS/iPadOS devices and their supported browsers, as well as desktop/tablet browsers.
- Phase 2: Android Native only after formal Phase 1 acceptance under Article 71. The Article 33 private 45-day APK trial is deferred until Phase 2 begins; no Android Native build, signing, APK artifact or native device trial is permitted during Phase 1.
- Phase 3: iOS Native only after Android acceptance and Apple registration/signing readiness. iOS Web/PWA browser testing remains required in Phase 1.
- Website and installed PWA are one application with shared code, backend services, accounts/UIDs, authorization, sessions, databases and data contracts. No duplicate account/profile/wallet on switching surfaces.
- CI/governance must fail closed on any native build/sign/release outside its active phase. A queued, skipped, cancelled, failed or unrun check is never PASS.
- This current control supersedes all conflicting active-sounding legacy sections below; historical issue comments and checkpoint outcomes remain unchanged.

---
## Purpose

## Web/PWA Hosting deployment authorization and boundary

- The official Phase 1 Web/PWA release target is the existing Firebase project/site `mawda-app-2026` only. The standing Super Owner authorization in Constitution Article 67 and the current Hosting decision in Article 71 permit automatic deployment of eligible Web/PWA changes to this existing site after every required exact-SHA workflow succeeds, `main` still points to the same SHA, and the artifact/resource plan is verified.
- No repeated manual approval is required for each eligible Web/PWA fix/commit within this standing authorization. The workflow must fail closed on any failed, cancelled, skipped, pending, missing or stale-SHA required check.
- This permission does not authorize Android APK/AAB or iOS IPA/App Store public release, new Firebase/Hosting resources, protected IAM/secrets/signing/DNS/Bucket changes, Billing/Blaze, paid SKUs, real-member data/balance changes, or any action outside the existing approved Hosting scope.
- Phase 1 acceptance requires live verification that the exact deployed SHA is serving the official site and the installed PWA. A Hosting workflow that only skips deployment is not deployment evidence.


> **CURRENT OPERATIVE PHASE ORDER — 18 December 2026:** Phase 1 is the unified Web/PWA application and requires real-browser and physical-device validation on Android and iOS. The earlier Article 33 authorization for a private 45-day Android Production-connected APK trial remains conditional but is **deferred**: no Android Native build, signing, APK artifact or native device trial may start until Phase 1 is formally accepted and Phase 2 begins under Article 71. Phase 3 iOS Native begins only after Android acceptance and Apple registration/signing readiness. All earlier unconditioned 45-day trial wording and older “Android paused/frozen” checkpoints in this Issue are historical and are superseded to the extent of this explicit stage order. Do not rewrite historical comments or results.

Establish one durable execution-continuity and repository-safety control for X-MOOD PLATFORM. This issue is an operational control record, not a declaration that the platform is complete.

## Governing constraints
- Repository: `productionhome2022-hash/x-mood-platform`, branch `main` only.
- Effective constitution: `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.
- Do not modify the constitution or root README merely to satisfy a checker; any required constitutional/document synchronization must be grounded in the governing articles and approved authority.
- Do not access or modify the frozen lab repository.
- Android Release is a real Production-connected application. The previously authorized private 45-day physical-device trial is deferred until Phase 1 Web/PWA acceptance and formal start of Phase 2 under Article 71; no native Android build/signing/device trial is authorized during Phase 1. Android, Web/PWA and (when separately authorized) iOS use authentic Production Firebase/Google Cloud identities for all verified free/non-billable features. TEST/Emulator/Sandbox is restricted to the billable/paid operation only. Public deployment, member-data access, protected production mutations, billing/paid usage, signing-key changes, protected Cloudflare/Storage changes and 5,000-persona simulation remain prohibited unless separately authorized.
- Build and test platform-owned call and advertising providers against their real Production identities/endpoints where verified free and non-billable; use their Article 82 TEST/Emulator identifiers only for any billable/cost-bearing operation or isolated contract simulation. For every other service, use authentic Production identities for verified free features and TEST/Emulator only for cost-bearing operations.

## Mandatory execution protocol for every work cycle
1. Read the complete current constitution from the primary repository and verify its current blob SHA.
2. Read current `main` HEAD; record parent SHA, timestamp, commit message, and changed-file inventory before edits.
3. Establish a recovery checkpoint: record the pre-change HEAD and exact affected paths. Never use force-push, history rewrite, broad delete, or repository-wide replacement.
4. Work in a narrowly scoped change set. Before committing, inspect the complete diff and explicitly verify that no unrelated application, platform, asset, configuration, or workflow paths were removed or overwritten.
5. Run the narrowest relevant tests first, then all safe and applicable CI checks required by Articles 68 and 68 bis. Correlate every run/job/step/log to the exact commit SHA.
6. If any compile/build prerequisite fails, stop downstream suites that depend on it, preserve independent checks, fix the root cause, and rerun. Never describe skipped downstream tests as passing.
7. Do not start a second implementation change while the current commit's critical CI remains unresolved unless it is an isolated, non-conflicting repair with explicit dependency analysis.
8. After each cycle, append a factual checkpoint containing: current HEAD, previous HEAD, changed paths, tests actually run, run/job links and conclusions, open blockers, next exact action, and prohibited actions. Never rewrite historical outcomes.
9. Before ending a work session, leave the repository in a recoverable state and record the next exact action. The next session must resume from the recorded HEAD, not from assumptions or old summaries.

## Required regression safeguards
- Add/maintain tests that detect duplicate exports and TypeScript build failures before emulator suites begin.
- Add/maintain a repository-integrity check that compares the changed-path set against an explicit allowlist for each task and fails on unexpected deletions or broad destructive changes.
- Ensure all destructive operations require an explicit path list and a pre-change snapshot; prohibit wildcard deletion and whole-tree replacement in automated maintenance.
- Maintain an execution-state ledger with immutable historical entries and one clearly identified current checkpoint. A report-only update must not overwrite code/test evidence.

## Verified baseline at issue creation
- Current primary `main` HEAD: `e1f778413a37977fd449b889bdfa2720f8c0ec81`.
- Previous commit `98207d9abe6af29ba394ad29f027b5f432cf3103` failed TypeScript compilation due duplicate declarations of `receiveCallMediaProviderEvent` and `receiveFeaturedAdProviderEvent`; economy and retention-dependent suites were consequently skipped.
- Latest commit `e1f778413a37977fd449b889bdfa2720f8c0ec81` removes the duplicate exports. At inspection time: governance, dependency audit, CodeQL, economy, domain and media scanner runs succeeded; Flutter CI and Full Safe Functions Emulator Regression were still running. These statuses must be refreshed before declaring the baseline stable.

## Acceptance criteria
- Every implementation cycle starts from a verified exact HEAD and ends with an evidence-backed checkpoint.
- No unrelated platform/application files are deleted or replaced.
- All changed paths are reviewed before commit.
- No dependent tests are reported PASS if their build prerequisite failed or they were skipped.
- Current commit's required CI is complete and all failures are fixed or explicitly classified with evidence.
- Call and ads internal providers use their real Production identities/endpoints for verified free/non-billable features; only cost-bearing provider operations and local contract simulations use Article 82 TEST/Emulator identifiers. Settlement, rewards, paid media and financial effects remain isolated from real billing and member balances.
- No completion claim is made without exact-SHA evidence.

---

# SUPREME CONSTITUTIONAL EXECUTION MANDATE — CONSOLIDATED AND BINDING

This section is an operational instruction for all present and future X-MOOD PLATFORM work. It does not amend, summarize, replace, or outrank the Constitution. The Constitution itself remains the supreme, indivisible authority.

## 1. Supreme constitutional authority and literal reading
The sole effective constitutional version is `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`. The Constitution is the highest and supreme governing instrument for the entire platform, its applications, repositories, services, code, interfaces, policies, data and operations.

At the start of every work session, before any command, analysis, audit, proposal, code edit, build, test, documentation change or other action:
- Retrieve and read the complete constitutional file from the primary repository on the current `main`, from the very first character of its complete header through the final character of Article 82.
- Read it as one indivisible text, including all 13 chapters, Articles 1–82, Article 68 bis, every clause, subclause, numbered item, embedded execution policy, decision, amendment, identifier and operative detail. No summary, memory, selected articles, prior chat or extracted excerpt substitutes for the full reading.
- Verify and record the exact path, current commit SHA, Git Blob SHA, byte/line count and effective version identifier.
- Read the complete current text again at task closeout and verify implementation against it.
- If the full text cannot be retrieved and read, disclose the exact limitation and stop only the affected work. Never claim a full literal reading without doing it.

## 2. Constitutional precedence and historical continuity
- Apply every explicit and applicable provision of the current Constitution literally. Where it expressly governs or conflicts with an older constitution, historical policy, prior instruction, implementation convention or reference, the current Constitution prevails.
- Preserve and continue historical policies, prior constitutional provisions, approved decisions, designs, contracts and technical references where the current Constitution is silent and no conflict exists.
- Do not discard historical policy merely because it is historical. Do not revive a superseded provision where the current Constitution expressly replaced it.
- Preserve historical records truthfully; never rewrite history to make a past failure appear successful.
- Where the Constitution and a lower-level checker, workflow, script or repository convention conflict, the Constitution prevails. Correct the nonconforming lower-level tool within authority; never weaken, omit or rewrite constitutional requirements to satisfy it.
- Any genuine ambiguity, missing authority or conflict that cannot be resolved by this precedence rule must be isolated and documented; stop only the affected action while independent authorized work continues.

## 3. Binding product identity, logo and application identity
The platform's official name is exactly `X-MOOD PLATFORM`, in English only. Do not translate, transliterate, abbreviate, shorten, rename or substitute it in product identity.
- Use the exact approved original complete platform logo asset as the platform identity and as the icon for the platform and all its applications, exactly as required by the Constitution.
- Do not generate, redraw, invent, simplify, crop into a different mark, replace, or create another logo, symbol, standalone X, generic infinity mark, application badge or translated identity.
- Only constitutionally permitted technical scaling, proportion-preserving placement, safe-area handling and export of the exact approved source asset are allowed. Preserve original composition and identity.
- Keep the company identity separate in its legally designated contexts; do not substitute the company logo for the platform logo or vice versa.
- Implement the constitutional design, screens, navigation, responsive behavior, assets, themes, cinematic scenes, icons and application/web integration as actual working product surfaces, not as descriptions or mock-only documentation.

## 4. Platform-owned internal providers are mandatory
X-MOOD PLATFORM itself owns and operates its internal voice/video call provider and advertising provider. Do not substitute external provider services, SDKs or networks for these internal providers.
- Build the complete call provider, signaling/control plane, session lifecycle, media transport/SFU/TURN integration, authoritative connection evidence, quality/reconnect handling, security and atomic settlement as required by Article 39 and its embedded policy.
- Build the complete internal advertising provider, campaign lifecycle, eligibility and serving engine, player integration, secure media processing, view evidence, anti-replay controls, budgets, reward and ledger settlement as required by Articles 55–58 and their embedded policies.
- Use the exact Article 82 TEST/Emulator identifiers only for billable/cost-bearing provider operations and local contract simulation. Complete the real Production integration for verified free/non-billable services; emulator evidence does not substitute for a required real free-service integration.
- No external provider-connected fallback may be introduced where the Constitution requires platform ownership.

## 5. Historical product and policy continuity
Retain all prior approved platform rules, specifications, design decisions, technical contracts and operating policies where they are not explicitly contradicted or superseded by the current Constitution. This includes the previously approved platform scope and application behavior. The exact current platform name, original logo identity, platform-owned call provider, platform-owned advertising provider and all explicit constitutional design/integration requirements are mandatory and may not be replaced by historical alternatives.

## 6. Mandatory execution policy — actual engineering, not paperwork
The assistant must apply the Constitution's complete execution policy, especially Article 68 and Article 68 bis, literally to planning, implementation, build, integration, testing, repair, gap closure and acceptance. Work must be executed, not merely reported, documented, proposed or converted into GitHub Issues.

At the beginning of each task:
1. Map all affected product domains, applications, packages, services, interfaces, APIs, data models, permissions, financial transactions, provider dependencies, UI surfaces, assets and test suites.
2. Divide work into explicit engineering tracks with dependencies and acceptance evidence. Run independent tracks in parallel where safe; coordinate dependent tracks in the correct order. Do not abandon independent tracks because one track is blocked.
3. Prioritize and sequence cross-cutting work according to the Constitution, while continuing independent implementation in parallel.
4. Execute the actual code, configuration and integration changes authorized by the Constitution. A plan or report is not completion.
5. Close every discovered gap through implementation, integration and regression evidence. If a gap cannot be closed, state the precise technical or constitutional blocker and continue all independent work.
6. Verify the complete end-to-end lifecycle, not only isolated endpoints, metadata, interfaces or placeholder implementations.
7. Run all safe and applicable automated and manual/dispatch GitHub checks required by Articles 68 and 68 bis. Inspect workflows, runs, jobs, steps and logs, and bind every result to the exact commit SHA.
8. Do not report skipped, queued, in-progress, blocked or unrun tests as PASS. A failed build blocks only its dependent suites; independent safe checks continue.
9. Keep public production deployment, protected production mutations, billing/paid usage, signing-key changes, protected Cloudflare/Storage settings and the 5,000-persona simulation prohibited unless separately authorized. The private Android Production-connected physical-device trial under Article 33 is deferred; it may begin only after Phase 1 Web/PWA is formally accepted and Phase 2 starts under Article 71, using synthetic isolated test data. Use authentic Production identities and endpoints for all verified free/non-billable features; TEST/Emulator is restricted to cost-bearing operations and local contract simulation.

## 7. Engineering workstreams and parallel completion
Maintain a living dependency map and execute these tracks in parallel whenever their dependencies permit:
- Calls: provider ownership, signaling, SFU/TURN/media transport, invitations/consent, lifecycle, evidence, quality, reconnect, limits and settlement.
- Wallet and economy: immutable ledger, idempotency, concurrency/atomicity, payment abstractions permitted for TEST, reconciliation, receipts and entitlements.
- Advertising: internal provider, campaign management, serving/eligibility, player, proof-of-view, anti-fraud, budget and reward settlement.
- Media Workspace and media lifecycle: uploads, quarantine, scanner, processing, derivatives, signed access, retention, legal holds, deletion and retries.
- Stores and entitlements: catalogs, purchases in permitted test modes, gifting, subscriptions, VIP, badges and feature entitlements.
- Identity, roles and security: Super Owner authority, access control, audit chain, privacy, security rules and abuse prevention.
- Product UI and applications: approved logo/identity, login and post-login surfaces, navigation, cinematic scenes, responsive layout, themes, accessibility, PWA and native application integration.
- Governance and delivery: workflow compliance, dependency security, repository integrity, test coverage, evidence and synchronized execution checkpoint.

For each track, record dependencies, implementation state, exact changed paths, tests and acceptance evidence. Do not wait on a blocked track when another is independent and authorized.

## 8. Repository safety and closeout
- Work only in the primary repository `productionhome2022-hash/x-mood-platform`, branch `main`, as directed by the Constitution. Do not engineer in the frozen lab repository.
- Before edits, record exact HEAD, parent, commit metadata, tree inventory and the narrowly scoped paths expected to change.
- Never force-push, rewrite history, perform broad deletion, replace the whole tree or use wildcard destructive operations.
- Review the full diff and verify no unrelated application, source, asset, workflow or configuration paths were deleted or overwritten.
- At each work-cycle closeout, append to this Issue #102: full constitutional version and blob SHA read, current HEAD, previous HEAD, tracks advanced, implementation performed, exact changed paths, CI evidence, open gaps/blockers and the next precise actions.
- This issue is the single operational continuity anchor. At every new session, retrieve it and its latest comments, then refresh repository HEAD, constitution, changed paths and CI evidence before continuing.
- This issue is not an autonomous agent. If it cannot be retrieved in a future session, disclose that fact and do not pretend continuity was restored.

## 9. Acceptance standard
A task is complete only when the constitutionally required implementation exists, all required integrations and lifecycle paths work, the applicable safe tests and GitHub checks have been executed and inspected, exact-SHA evidence is recorded, no unclassified gap is hidden, and the final implementation has been checked against the complete current Constitution. Documentation alone, issue closure, successful compilation alone, or a passing subset of tests does not establish completion.


---

# COMPLETE CONSTITUTIONAL EXECUTION, PROHIBITIONS AND TESTING CONTROL
**Binding operational extraction from the complete Constitution currently on primary `main`.** This control is subordinate to and must never replace or amend the Constitution. In any discrepancy, the exact complete constitutional text controls.

## Source verification for this extraction
- Primary repository: `productionhome2022-hash/x-mood-platform`
- Branch: `main`
- Constitution path: `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`
- Verified Constitution Git Blob SHA at extraction: `89fcff96c847442f92a92bc34865a67be07a46d7`
- File length at extraction: 176,118 bytes; 2,074 lines.
- Effective identifier: `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`
- Read scope: complete file, including header, all 13 chapters, Articles 1–82, Article 68 bis, all 19 detailed execution clauses embedded in Article 68, embedded policies, identifiers, seals and historical evidence records. This issue section is an operational index/extraction; it is not a substitute for re-reading the entire source text at every session and closeout.

## I. Supreme authority, precedence and indivisibility
1. The Constitution is the supreme, indivisible, complete governing instrument. No heading, preamble, chapter, article, clause, subclause, embedded policy, word or operative detail may be omitted, shortened, ignored, separated or weakened.
2. Super Owner retains sovereign and final authority. No assistant, developer, tool, workflow or automation may exceed an explicit instruction, invent an exception or infer approval.
3. At the start of every task/review/change/test/documentation cycle, read the complete current Constitution. Read it again after work and before declaring completion. Verify the current version, commit SHA and Git Blob SHA.
4. Apply the Constitution's explicit current provisions over conflicting historical policies, former constitutional versions, conventions or derivative documents. Preserve historical policies, approved decisions, specifications and references where the current Constitution is silent and no conflict exists. Preserve historical evidence truthfully; never rewrite past failures as successes.
5. If the Constitution expressly supersedes an earlier rule, the earlier rule is historical/non-governing within the superseded scope. If it is silent and there is no conflict, the prior approved rule continues. If an actual material ambiguity/conflict remains unresolved, stop only the affected action, document it and refer it to Super Owner; continue independent authorized work.
6. All tools, scripts, CI gates, validators, documentation and derived records are subordinate to the complete Constitution. Correct a conflicting lower-level checker within authority; never weaken or rewrite a constitutional provision merely to make a checker pass.

## II. Complete execution policy — Articles 68 and 68 bis
The 19 detailed clauses in Article 68 are mandatory and must be applied as a unified execution system:

1. **Comprehensive scope:** cover all authorized platform areas, applications, features, services, systems, code, interfaces, backend components, integrations, tests and operationally relevant components; do not limit work to one feature where other independent/related work is executable.
2. **Interconnected parallel execution:** identify related components and execute their implementation in coordinated parallel groups, ensuring frontend/backend/API/database/authentication/permissions/data/economy/calls/ads/admin/app/test integration.
3. **Independent concurrent tracks:** identify work that can proceed without waiting on another group and execute it concurrently; do not postpone it merely because another track is active.
4. **Dependency map:** before implementation and after material scope changes, map components, direct/indirect dependencies, contracts, interfaces, data flows, shared components, independent work, conflict risks, tests and closure evidence.
5. **No fragmentation:** do not leave disconnected interfaces, inactive backend operations, inconsistent data, unenforced permissions or partial lifecycle flows. Cover the full feature path from UI through API/backend/data/auth/permissions/audit/tests as applicable.
6. **Dependency-aware ordering:** sequence genuinely dependent steps correctly while continuing unaffected independent work. Parallelism never means unsafe out-of-order execution.
7. **Implementation, not paperwork:** perform root-cause analysis, code/UI/service changes, integration and data-flow repairs, feature completion, builds, tests, failure fixes and evidence. Plans, reports, issue creation or documentation do not replace implementation when implementation is authorized and possible.
8. **Functional and integration closure:** a path is not closed because files changed or compilation passed. Verify functionality, UI operations, service connections, authorization, error handling, data/transaction/log consistency, required tests and absence of regressions.
9. **Group closure:** where features share dependencies, interfaces, data or backend operations, track them as one integration group; the group cannot PASS while a core component is incomplete.
10. **All executable tracks per cycle:** enumerate all actionable work and progress connected groups, independent tracks, shared work and ordered dependencies. Do not select only one convenient track.
11. **Continuity:** continue unaffected tracks when another is blocked; isolate the blocker and document its cause and dependency.
12. **No fake parallelism:** multiple task labels, reports or branches are not parallel implementation. Avoid conflicting simultaneous edits, duplicate work and incompatible contracts/data.
13. **Track accountability:** every track has scope, outputs, dependencies, tests, evidence, status, changed paths and exact Commit SHA.
14. **Exact execution states:** `PASS`, `FAIL`, `IN_PROGRESS`, `PENDING`, `BLOCKED`, `NOT RUN`, `SKIPPED`, `CANCELLED`. Never promote a state to PASS without verifiable evidence or hide delayed/failed/stopped tasks.
15. **Continuous coverage review:** refresh the dependency map during execution and after material changes; add newly discovered authorized/executable tracks immediately.
16. **No authority expansion:** parallel execution does not grant new permissions or implied Super Owner approvals.
17. **Environment protection:** repository, branch, production, Firebase Live, deployment, billing, physical device, signing keys, secrets, real data and paid-service restrictions remain in force.
18. **5,000-persona prohibition:** no request, proposal, setup, configuration, launch, restart, resume or approval solicitation during development.
19. **No bypass of gates:** parallelism cannot bypass security review, tests, CI gates, data protection or independent approvals.

### Article 68 — workflow and change-control requirements
- Preserve existing tests and successes; never weaken tests or hide CI failures.
- Review affected code, interfaces, functions, permissions, rules, dependencies, settings, tests, documentation and governance; assess side effects on other features and shared components.
- Any authorized automated write must have a defined task and path scope, least privilege at job level, reviewable commit and exact SHA. No force-push or history rewrite.
- No automatic lockfile updates by workflow; no deployment, production/Firebase Live, protected-setting changes, signing-key changes or real data/balance effects.
- Read-only validation/governance workflows remain `contents: read` when they do not need write access.
- After every change/addition/fix/policy/doc/build/test/push, review all workflows triggered by that change: every Run, Job, Step, status and relevant log; identify root causes; refresh pending results; fix authorized failures and rerun. Governance Gate success alone does not mean the product succeeds.

### Article 68 bis — exhaustive GitHub testing
For every action/change/addition/deletion/fix/feature/documentation/configuration/build/test/push:
- Enumerate and run **all** available, safe, applicable GitHub checks; do not choose a convenient subset.
- Include automatic and manual/dispatch workflows, Unit, Integration, Regression, Build, Static Analysis, Quality, Security, Dependency/Vulnerability, CodeQL, Governance, synchronization/local checks and all relevant GitHub Checks.
- Inspect active workflow definitions and every Run/Job/Step/log, including success, failure, cancellation, skip, pending, inability to run and not-run states.
- Do not omit a safe applicable test because it is slow, lengthy or inconvenient; do not replace it with a weaker check.
- Fix failures within authority, rerun affected tests, then rerun the complete required safe suite for the change.
- Record every check with state, URL, workflow/check name, exact Commit SHA, jobs/steps, logs, root cause and repair.
- Any unavailable/permission-dependent test is `NOT RUN` or `BLOCKED` with exact cause and evidence, never PASS.
- Public production deployment, protected production mutation, member-data/balance testing, paid operations and 5,000-persona simulation remain prohibited. The 45-day private Android Release trial on authorized physical devices is specifically permitted by Article 33 using Production app identity and synthetic isolated test data. Authentic Production identities and real free-service endpoints are required for verified non-billable features under Article 77.

## III. Explicit prohibitions and approval boundaries
The following are hard stops during development, regardless of parallel work, CI success or apparent technical feasibility:

### Production and real services — Articles 67, 70, 71 and 77
- No public production deployment, protected production mutation, or operation requiring a protected production approval. Real Production Firebase/Google Cloud identities and endpoints are required for free/non-billable application features; the Article 33 private Android trial is explicitly authorized.
- No access to real member data, balances, sessions or transactions; no IAM changes or protected Firebase/GCP/Cloudflare/Storage mutations; no paid-service consumption or financial commitments. Synthetic test accounts and records may be created/read/updated/deleted only inside explicitly isolated, tagged test namespaces in the Production project, with server-enforced isolation.
- Authentic official Production identities and credentials must be used by real Android and Web/PWA applications for verified free/non-billable features (and iOS when native work is separately authorized). Real service calls are permitted with synthetic test accounts and isolated tagged test data in the Production project, after verifying plan, SKU, region, quota, permissions and zero-billing eligibility. Use least privilege, server-enforced data isolation, hard spend guards and approved secret stores.
- Do not expose production secrets or credentials in Git, Constitution, README, Issue text or CI logs. This free-service permission does not authorize deployment, protected production changes, member-data access or financial operations.
- The Article 33 private Android Release trial on authorized physical devices is deferred until Phase 1 acceptance and formal Phase 2 start under Article 71; its 45-day duration and original signing/Production identity requirements apply only then. This is not public deployment or public traffic activation. No signing-key changes are authorized.
- No billing/Blaze activation, paid service activation, real payment method or real financial commitment.
- No deletion of production data or changes to live retention policy.
- No changes to iOS identity or signing keys.
- No operation affecting real members, real data or real balances. Authorized genuinely free service operations within the verified scope are not prohibited by this item.
- All other protected production/device/deployment actions require a separate, explicit, prior, operation-specific Super Owner decision; successful CI or build never implies approval.

### 5,000-persona simulation
- Do not request, suggest, schedule, prepare, configure, launch, restart, resume or solicit approval for a 5,000-persona simulation during development.
- It is outside the authorized development test scope and requires a separate explicit prior specific Super Owner approval.

### Repository and branch — Articles 69 and 76
- Engineering, source changes, builds, security repairs, gap closure and engineering tests only in `productionhome2022-hash/x-mood-platform`, on `main`.
- No other branch without prior explicit Super Owner approval.
- The lab repository `productionhome2022-hash/x-mood-5000-simulation-lab` is completely frozen under Article 76: no code, docs, README, constitution, policy, config, settings, branch/tag/commit/push/PR/issue, workflow/dispatch/run/job/step, test/build/audit, automation, scheduled monitoring, review, sync or other manual/automated activity. Only a separate new explicit, specific Super Owner order can authorize a defined limited action; no standing exception is inferred.
- Do not read, inspect or query the frozen lab after the freeze; preserve old evidence as historical only.
- No force-push or history rewrite. No broad deletion or whole-tree replacement. Every destructive action requires exact explicit paths, pre-change checkpoint and reviewed diff.

### Protected settings and identifiers — Article 82
- Do not change IAM, Billing, APIs, Google Cloud/Firebase resources, service accounts, production project settings, Cloudflare settings, Cloud Storage/Firebase Storage settings, buckets, zones or tunnels.
- In particular, existing Cloudflare and Cloud Storage/Firebase Storage settings remain exactly as they are; no modification, reconfiguration, replacement or operational reinspection. Do not invent missing Zone IDs, Tunnel IDs or Storage bucket identifiers.
- Do not use production identities for paid operations or protected resources during development. Use authentic production IDs/credentials only for verified genuinely free services and only within their authorized scope; never infer permission from a service-account status or use it to impersonate, alter IAM or access member data.
- Do not put passwords, API keys, tokens, secrets, signing keys or sensitive credentials in Constitution, README, issues or logs.
- Use the exact internal TEST/Emulator identifiers in Article 82 only for cost-bearing call/advertising operations and isolated contract tests. They must not replace verified free Production integrations or be injected as the application's general runtime identity. These identifiers do not prove live deployment.

## IV. Permitted test environments and mandatory isolation — Article 77
Permitted environments and identities, subject to verification:
- Local development, local tests, CI, Firebase Emulator Suite, Google Cloud/AI emulators, Cloudflare/Workers/API/network/storage emulators, Cloud Storage/database/local storage emulators, and isolated Non-production/Sandbox/Test Projects for test operations.
- For a genuinely free service, use its authentic official Production identity in the real application and in authorized tests after verifying feature/SKU, plan, region, account eligibility, quota, permissions and no Billing/payment requirement. Synthetic test accounts/data may be written only to isolated, tagged test namespaces with server-side isolation; never access member data or mutate protected production resources. Enforce least privilege and a hard spend guard.
- GitHub Actions/CI may use verified free-service identities only for their corresponding free operations; all cost-bearing operations remain TEST/Emulator.
- Mock, Stub, Fake Services and other dependency simulation tools may be used for dependencies that are paid, unavailable or unsafe to contact; they do not replace a real free integration when its use is authorized and safe.

Before a TEST operation, verify endpoints, project/account/container/database identifiers and secret files belong to the isolated test environment. Before using a genuine free-service identity, verify the authoritative provider registration, environment, feature/SKU, region, plan, quota, permissions, expiry and absence of Billing/payment requirement without exposing secrets. If cost, identity, scope or authorization is uncertain, block only that operation until verified; do not disable unrelated confirmed free services.

## V. Mandatory test and evidence matrix
At every relevant change, run all safe, available and applicable checks, including:
- Unit tests.
- Integration tests.
- Widget/component/UI tests.
- Regression tests.
- Build/compile checks for affected packages and applications.
- Static analysis and lint.
- Security and vulnerability checks.
- Dependency audit.
- CodeQL and other enabled security scanners.
- Governance and repository-integrity checks.
- GitHub Actions workflows and all available GitHub Checks.
- Emulator and isolated non-production tests.
- End-to-end lifecycle and cross-component integration tests.
- Manual/dispatch checks when available, safe and relevant.

For every workflow, inspect its run, every job, every step and relevant logs. Link results to the exact commit SHA. A workflow file existing or a run starting is not a pass. A green subset is not a complete pass. Do not report skipped dependent tests as passing after a prerequisite failure. Preserve independent test tracks.

## VI. Constitutional document integrity and conditional governance synchronization — Articles 72, 78, 79 and 80
- The Constitution remains one indivisible document. Do not shorten, omit, paraphrase or rearrange any constitutional content.
- The paired Constitution + root README requirement is triggered only by a Super Owner-approved constitutional or governance change: constitutional text/header/articles, execution or governance policy, authority/delegation/exception rules, mandatory operating instructions, or the governance gate/verifier and its tests.
- For each such approved change, update the complete Constitution and root README together in one primary-repository commit on `main`, with identical complete embedded text, exact Git Blob SHA, Damascus-time seal and a single Constitution Governance Gate run. Update this Issue #102 immediately after that commit with the approval reference, exact commit SHA, blob SHA, gate run URL/conclusion and evidence.
- Routine engineering changes—source fixes, builds, development, tests, CI failure repairs, technical reports and non-governance documentation—do not require the Constitution or root README in their commit. The local governance integrity checks and all other applicable CI/security/test workflows still run and must be reviewed.
- This Issue is a GitHub record outside the Git tree; its body cannot physically be part of a Git commit. Bind the Issue update to the same commit SHA and gate run; do not create a second code commit or a second governance gate solely for the Issue update.
- **Current application of this rule (2026-12-15, Asia/Damascus):** Commit `7d113bd002341d8d12f27a4e8e8656b628584ffe`; Constitution Git Blob SHA `8219a6b43d190302247d52339ea9ded3163499d9`; README Git Blob SHA `567ae862f220d68fa59f9e482c203742861abc57`; Constitution Governance Gate run [49617501520](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/49617501520) = **PASS**. The gate confirmed the full 82-article constitution plus Article 68 bis, exact local Constitution/README parity, current seals and blob SHA, local governance policies, 13 active workflow permission definitions, and the lab cross-repository audit state `SUSPENDED_BY_SUPER_OWNER`. Earlier failed runs [49617148275](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/49617148275) and [49617381058](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/49617381058) remain historical failures and are not rewritten; their root causes were the overly broad Play Store filename detector and its first incorrect self-test implementation. **Routine engineering-push exemption proof (2026-12-15):** Commit `2af676a41ca78a2b9819d3665e2000934e9645ea` changed only `tool/android_pwa_distribution_contract.test.cjs` and did not modify the Constitution or README. Its gate run [49617865063](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/49617865063) passed and logged: `Routine engineering/report push: paired constitution/README commit not required; local governance integrity checks remain active`. The same run verified local Constitution/README parity, current seals/blob SHA and active workflow permissions. Flutter CI and the remaining required workflows for this engineering commit were still pending/in progress at the time of this checkpoint; no overall CI PASS is claimed.
- Article 76's full lab freeze controls: no lab activity or cross-repository audit is permitted during the freeze. Do not access, inspect, query, compare or modify the lab. Record cross-repository parity exactly as suspended where the Constitution requires.
- A lower-level validator that conflicts with the Constitution must be corrected within authority; never weaken constitutional integrity checks or any other security, CI, test or failure-evidence requirement to satisfy it.
- Preserve all historical records and their actual outcomes.

## VII. Brand, design and platform-provider implementation
- Product name: exactly `X-MOOD PLATFORM`, English only; no translation, transliteration, abbreviation or former product name as active identity.
- Use the exact approved complete original platform logo asset as the platform and application identity/icon as required by Article 81. No generated/recreated/reduced/alternate logo, separate symbol, standalone X, generic infinity mark or translated identity. Only non-destructive proportional scaling/placement/export is allowed.
- Implement Article 81 as live product functionality: original approved assets, cinematic scenes, day/night/system adaptation, login and post-login screens, navigation, top/bottom bars, services, responsive behavior, accessibility, language/layout behavior and install-platform action. No mock-only closure; no replacement or alteration of protected reference assets.
- Build X-MOOD-owned voice/video call provider and complete signaling, sessions, SFU/TURN/media lifecycle, authoritative evidence, security, reconnect/quality and settlement per Article 39.
- Build X-MOOD-owned advertising provider and complete campaign lifecycle, eligibility, serving, player, media security/scanning, proof-of-view, anti-replay, budget, rewards and ledger settlement per Articles 55–58.
- Complete internal TEST/Emulator implementation and tests. Do not interpret this as permission to activate production or an external provider.

## VIII. Workstream execution and closeout requirements
Every cycle must have a live dependency map and make actual progress in every independent authorized track. Tracks include:
1. Calls/provider/signaling/SFU/TURN/lifecycle/evidence/settlement.
2. Wallet/ledger/economy/payments test abstractions/reconciliation/entitlements.
3. Internal ads/campaigns/serving/player/proof/rewards/anti-fraud/budget.
4. Media Workspace/uploads/scanner/processing/derivatives/retention/deletion/retry.
5. Stores/subscriptions/VIP/badges/feature entitlements.
6. Identity/authentication/roles/permissions/security/privacy/audit.
7. Product UI/design/logo/assets/navigation and Android/Web/PWA use the real Production application identities for free/non-billable services; iOS Native engineering is phase-gated to Phase 3 after Android acceptance and Apple signing readiness; iOS Web/PWA is active and must be tested during Phase 1. TEST is restricted to billable operations and isolated local contract tests.
8. Governance/repository safety/dependency security/CI/test coverage/evidence.

For each track record scope, dependencies, actual implementation, exact changed paths, tests, evidence, status and blockers. Do not leave an independent track idle because another track is blocked. Do not claim parallelism unless engineering progress is evidenced.

At closeout record: Constitution version and blob SHA read in full; exact HEAD and parent; commit message and changed paths; tracks advanced; implementation performed; every test and exact state; workflow/run/job/step links; root causes and fixes; gaps closed/open; blockers; next exact action; prohibited actions respected. Re-read the complete Constitution before closure. No PASS or completion without evidence.

## IX. Binding status of this control
This extraction is mandatory as the working checklist for the assistant on every X-MOOD PLATFORM task and future conversation. It does not create permissions or override the Constitution. If this checklist ever omits a constitutional rule, the complete Constitution controls and the checklist must be corrected. The assistant must retrieve this issue and its latest comments at every session start, then re-read the complete current Constitution from the repository; this issue is not a substitute for that reading and is not an autonomous background agent.


---

## Mandatory execution gate — implementation must follow the documented mandate

This section is an operative execution condition for every task and work cycle. It is not satisfied by recording, repeating, summarizing, documenting, creating an issue, or announcing the requirement.

1. **Apply before acting:** Convert the applicable constitutional provisions and this issue's requirements into concrete engineering actions, affected paths, dependencies, TEST scenarios and acceptance evidence before beginning the task.
2. **Execute, do not merely document:** Perform the authorized source-code implementation, configuration, integration, repair and gap closure. A documentation-only change, checklist, plan, report, comment or issue update does not satisfy an engineering assignment unless the assignment itself is explicitly documentation-only.
3. **Mandatory identity-correct implementation and lifecycle tests:** For every affected approved provider, service, integration, feature, section or application, implement and run contract and lifecycle coverage using the correct identity class: authentic official identities for verified genuinely free services, and TEST/Emulator for operations requiring Billing, a paid SKU, payment, purchased credits, expenditure or financial commitment. Exercise meaningful contract behavior, state transitions, failures, retries, recovery, authorization, evidence, data effects and economic settlement where applicable. A fixed-success mock, isolated parser, endpoint-only test, UI placeholder or client heartbeat alone is not acceptable evidence.
4. **No silent deferral:** Do not replace implementation with a future-task note or leave an executable gap merely documented. If a specific action cannot proceed, identify its exact technical/constitutional blocker and evidence, classify only that action as blocked, and continue all independent authorized implementation tracks.
5. **Evidence is part of execution:** Run the applicable safe tests and GitHub workflows; inspect runs, jobs, steps and logs; associate every result with the exact commit SHA. Record changed paths, actual code delivered, tests actually executed, exact evidence, remaining gaps and the next concrete engineering action.
6. **Acceptance gate:** A work item may be marked complete only after the required implementation and integrated lifecycle tests exist and their evidence has been inspected. Documentation of a requirement is never proof that the requirement was implemented. A pending, skipped, unrun, failed or blocked check is never PASS.
7. **Session continuity:** At the start of each continuation, resume implementation from the verified current repository state and the latest checkpoint in this issue. Do not treat a prior checkpoint or this added condition as a substitute for doing the work.

**Binding rule:** Every instruction recorded in this issue is to be executed as an operational condition within the Constitution's authority and prohibitions. The issue is an execution control, not a paperwork destination.

---

## X-MOOD PLATFORM — Six-track implementation roadmap and execution matrix

**Purpose:** Turn the governing Constitution and this Issue's execution gate into an executable, continuously advancing engineering programme across the whole platform. This roadmap is an execution control, not a claim that any track is complete. It is subordinate to the complete current Constitution.

**Baseline at roadmap adoption**
- Repository: `productionhome2022-hash/x-mood-platform`, branch: `main`.
- Verified HEAD: `5d7db204e0a3113c3d0fc5db5d6aa8d2c1b48657`.
- Effective Constitution: `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.
- Constitution file: `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`; retrieved in full for this planning cycle (194,508 characters, 2,135 lines). Re-read and verify current Blob SHA at the start and closeout of every implementation cycle.
- Current repository evidence includes dedicated code/test areas for auth and guest sessions, stores/wallet/ledger, profiles, rooms/calls, advertising/Media Workspace/media security, owner controls, Android, web/PWA, and CI. Presence of files/tests is inventory evidence only, not proof of end-to-end completion.
- Exact-SHA workflow refresh for this baseline: Constitution Governance Gate, Dependency Security Audit, CodeQL, Media Scanner Regression, Flutter lockfile validation, Economy Regression and Domain Regression returned success; Full Safe Functions Emulator Regression and Flutter CI were still in progress at the time of this plan. Refresh both before using this baseline for implementation acceptance. No overall CI PASS is claimed.

## A. Execution architecture — parallel tracks, not serial stop/start phases

1. **Foundation and contract map (continuous control):** establish a verified baseline, trace every user journey from screen to route/state to callable/API to authorization to database/ledger/provider to evidence and tests. Create a dependency map and a path-level work ledger. This is not a standalone phase that delays implementation.
2. **Track 1 — Authentication and entry journeys (first critical path):** prioritize and stabilize the common identity/session/authorization contract because every other track depends on it. Complete login, account creation, mandatory email verification, optional biometric verification, guest entry, session restoration/expiry, recovery and logout, including every pre-login/post-login screen and transition.
3. **Tracks 2–4 and 6 advance concurrently as soon as their contracts are defined:** Stores/economy; member profile and user journeys; internal ads/Media Workspace and internal calls; official website/Android/PWA. A dependency in one subtrack must not idle independent work in another.
4. **Track 5 — Super Owner Operations Room:** begin permission model, information architecture, audit requirements and read-only operational surfaces early; integrate complete controls as the governed services and APIs become available. Do not invent capabilities or bypass Article 1/11/13/62/67/82 authorization.
5. Every track is decomposed into small executable work packages. Each package includes implementation, contract tests, lifecycle tests, integration tests, UI tests where applicable, security/negative tests and exact-SHA evidence. Track completion is gated by evidence, not by a calendar or by completion of another unrelated track.

## B. Six engineering tracks and scope

### Track 1 — Identity, authentication, account creation and guest entry (first priority)
**Constitutional coverage:** Articles 3, 13, 23–25, 37, 50–51, 61, 63–65, 68, 68 bis, 77 and 82, plus all applicable embedded policies.

**Implementation scope**
- Reconcile all login, registration, guest, auth-gate, session and route implementations across web/PWA and Android with the constitutional user journeys and exact screen states.
- Complete email/password login, validation, error states, secure session establishment, persistence/restoration, expiry, logout and account recovery.
- Complete registration as a state machine: registration input -> pending email verification -> server-confirmed verification -> permitted account completion -> optional biometric verification. No client-only verified flag.
- Complete Guest Login as a distinct limited principal/session with server-enforced entitlements. Guest must not inherit verified-member or Super Owner permissions.
- Model identity/assurance states separately: guest; registered but email-unverified (restricted/pending); email-verified member; optional biometric-verified member. Biometric status must not silently replace email verification or grant unrelated entitlements.
- Bind every screen and CTA to the actual state machine and route guard; ensure direct/deep links cannot bypass authorization.
- Add abuse controls, rate limits, replay protection, account enumeration safeguards, audit events and privacy-safe error handling.

**Acceptance evidence**
- Automated end-to-end journeys for login success/failure, registration, verification success/expired/replay, optional biometric success/cancel/failure, guest entry, session restore/expiry/revocation, logout and recovery.
- Role/entitlement matrix proves guest, unverified, email-verified, biometric-verified and Super Owner separation on both client and server.
- UI/navigation tests prove each state shows the correct screen and permitted actions; backend/rules tests prove hidden buttons cannot be bypassed.
- No unresolved auth/session/route/permission mismatch across Android and web/PWA.

### Track 2 — Complete platform economy and all stores
**Constitutional coverage:** Articles 41–54, 44–52, 53–54, 45, 68, 68 bis, 77 and 82, plus applicable store, wallet, reward and pricing policies.

**Implementation scope**
- Build and reconcile the complete BetaCoins economy: wallet balance and immutable ledger, credit/debit entries, before/after balances, idempotency, concurrency/atomicity, reversals, reconciliation and audit evidence.
- Complete all store surfaces and catalogs: BetaCoins store/packages; special features store; badges store; titles store; VIP and all approved feature/entitlement categories; bundles and gifting where constitutionally approved.
- Ensure every catalog category has a complete product/feature model, eligibility, price/duration, purchase preview, confirmation, fulfillment, entitlement activation, expiry/renewal, refund/reversal policy where applicable, transaction history and support/error state.
- Integrate gifts: BetaCoins, store items, features and approved bundles; validate sender/recipient eligibility and atomic transfer/fulfillment.
- Integrate rewards: attendance, ordinary and featured ad rewards, email verification, biometric rewards and other approved grants. Enforce server-side limits, UTC timing, eligibility, idempotency and budget controls.
- Keep prices and durations under Super Owner authority. During development, all payment/purchase paths remain TEST/Emulator and create no real payment, billing or member balance effect.

**Acceptance evidence**
- Full purchase/gift/reward lifecycle tests from catalog display through server authorization, ledger mutation, entitlement delivery, history and reconciliation.
- Negative tests for insufficient balance, stale price, expired item, ineligible recipient, duplicate/replayed request, concurrent purchase, partial failure, reversal and unauthorized price changes.
- Every displayed store item maps to a valid backend catalog entry and entitlement; no dead CTA, placeholder-only category or UI-only purchase.
- Ledger invariants and wallet/store/reward/call/ad integration tests pass in isolated TEST/Emulator.

### Track 3 — Member profile and the complete user workspace/journey
**Constitutional coverage:** Articles 19–31, 37–54, 61–65, 68, 68 bis, 77 and 81–82, plus all approved profile, communication, privacy and navigation policies.

**Implementation scope**
- Complete profile view/edit, identity presentation, privacy controls, avatar/cover/gallery/media, profile themes/layouts/colors and all approved entitlements.
- Connect profile and home workspace to top bar, bottom navigation, side services/navigation, notifications, direct messages, rooms, chat, wallet, BetaCoins recharge/purchase requests, gifts, stores, rewards, media and account settings.
- Complete public rooms, public chats, private one-to-one chats and rented private rooms with membership, rental eligibility, capacity, permissions, moderation, entry/exit, expiry and event lifecycle.
- Enforce the constitutional distinction between guest, email-verified member and optional biometric-verified member at every action and data boundary. Show unavailable actions with an accurate reason; never rely only on hiding a control.
- Ensure actions and selected preferences appear immediately and consistently across the profile, home workspace, navigation and relevant application surfaces, with server-confirmed state and safe optimistic UI rollback.
- Preserve privacy, data minimization, user consent and authorized access; no covert privilege or data leakage between profiles, rooms or conversations.

**Acceptance evidence**
- End-to-end member journeys from successful entry -> home -> profile -> edit -> media -> room/chat -> wallet/store/gift -> return navigation.
- Cross-role tests for guest, email-verified and biometric-verified members; cross-account isolation and Firestore/security-rule negative tests.
- Deep-link, refresh, reconnect, responsive layout, navigation history and state synchronization tests.
- No orphaned route, dead action, unauthorized data exposure or divergence between displayed and server-confirmed state.

### Track 4 — Platform-owned advertising, Media Workspace, and platform-owned voice/video calls
This track has two independently executable subtracks. They share integration checkpoints but must not block one another.

**4A — Advertising and Media Workspace**
**Constitutional coverage:** Articles 48–49, 52, 55–60, 65, 68, 68 bis, 77 and 82, plus the embedded advertising provider and media-security policies.

- X-MOOD PLATFORM remains the sole internal advertising provider. Use only the constitutional TEST identifiers: `FEATURED_AD_PROVIDER_ID=x_mood_platform_featured_ad_v1`, `FEATURED_AD_PROVIDER_DEPLOYMENT_ID=x_mood_featured_ad_emulator_2026`, `FEATURED_AD_PROVIDER_ENVIRONMENT=emulator`, `FEATURED_AD_PROVIDER_CREDENTIAL_VERSION=emulator-hmac-v1`.
- Complete advertiser intake, campaign creation/versioning, creative upload/quarantine/scanning, rights and policy review, approval, scheduling, targeting/eligibility, placement, serving, player integration, authoritative proof-of-view, anti-replay/fraud, budgets, reporting, reward/ledger settlement, pause/withdraw/archive and audit.
- Complete Media Workspace as an integrated workspace for advertising, collaboration, contracts and creator proposals, with server-authorized roles and workflow transitions.
- Complete Watch Ads and the player: only genuinely served eligible campaigns; server-bound session/nonce/campaign version; verifiable progress/visibility evidence; secure completion; no reward for preview/open/rotation; idempotent settlement.
- Complete media upload security, MIME/signature/content validation, scanner verdicts, safe derivatives, signed access, quotas, retention, legal holds, deletion, retry and cleanup.
- Do not use an external ad network, external ad-serving provider or external advertising SDK as a substitute.

**4B — Voice/video calls**
**Constitutional coverage:** Articles 38–39, 45, 54, 61, 65, 68, 68 bis, 70, 77 and 82, plus the complete call provider/lifecycle policy.

- X-MOOD PLATFORM remains the owner/operator of signaling, control plane, session lifecycle and media plane; no external call provider substitution.
- Use only constitutional TEST identifiers: `CALL_MEDIA_PROVIDER_ID=x_mood_platform_sfu_v1` and `CALL_MEDIA_EMULATOR_DEPLOYMENT_ID=x_mood_sfu_emulator_2026`.
- Complete one-to-one audio/video calls in eligible private chats; complete group audio and video calls only inside active rented private rooms. Public Rooms/Public Chats do not support calls.
- Enforce participant ceilings including initiator: one-to-one = 2 total; group audio = 5 total; group video = 4 total. Preserve group durations: audio 5 minutes, video 3 minutes. Enforce one active group-call lock per member while preserving the explicit independent one-to-one-call exception.
- Implement signaling, invitations/consent, authorization, room eligibility, session creation, media transport/SFU and TURN/ICE behavior in isolated TEST/Emulator, authoritative connection evidence, quality, reconnect, interruption/recovery, termination, cleanup and atomic settlement.
- Ensure the call UI accurately reflects participant count/layout, connection state, time remaining, failure/reconnect and final settlement; UI must not claim connection or charge without authoritative evidence.

**Acceptance evidence for 4A and 4B**
- Full provider contract and lifecycle emulator tests, not fixed-success mocks.
- End-to-end client -> backend -> internal provider adapter/emulator -> authoritative evidence -> data/permissions -> ledger/reward tests.
- Negative, boundary, concurrency, replay, tampering, network interruption, retry, recovery, cancellation and settlement-idempotency tests.
- Separate acceptance for advertising and calls; one subtrack passing cannot mark the other complete.

### Track 5 — Super Owner full Operations and Control Room
**Constitutional coverage:** Articles 1–3, 11–13, 26–30, 40, 44–45, 59–60, 62, 66–68 bis, 70–82 and all applicable delegated authority policies.

**Implementation scope**
- Build the unified Super Owner operations information architecture and responsive control-room surfaces.
- Integrate authoritative dashboards and controls for members/roles/entitlements, rooms and moderation, economy/pricing/catalogs, wallet/reconciliation, gifts/rewards, advertising/campaigns/Media Workspace, calls/provider health and settlement evidence, media/scanner/retention, contracts/services, applications/download status, security, audit and governance/CI.
- Every control must call a real authorized backend operation with server-side Super Owner authorization, confirmation for consequential actions, reason/context where required, immutable audit event, idempotency and post-action read-back.
- Provide clear operational state and evidence; distinguish TEST/Emulator from production, and never represent a simulated state as a live service.
- Preserve privacy and explicit access constraints for conversations and personal data. No covert access, secret display, privilege escalation or bypass of approval boundaries.
- Start the information architecture, access matrix, audit event contracts and read-only dashboards in parallel with Tracks 1–4. Complete mutating controls only when the corresponding service contracts and constitutional approvals are available.

**Acceptance evidence**
- Permission tests prove only Super Owner and explicitly delegated roles can invoke each control; ordinary members/guests are denied server-side.
- Every operation has audit, idempotency, failure/rollback and read-back tests.
- Dashboard values reconcile to authoritative service/ledger data; no fabricated counters or UI-only controls.
- No production, billing, deployment or protected-setting action is enabled in the development control room.

### Track 6 — Official distribution portal, unified Web/PWA, Android Native Phase 2 and iOS Native Phase 3
**Constitutional coverage:** Articles 9, 16–22, 23–36, 68, 68 bis, 69–71, 77, 81 and 82.

- The official X-MOOD PLATFORM website/domain is the primary official distribution and access portal. Do not invent a domain, download path or third-party source.
- Complete the responsive web application and PWA: manifest, service worker, secure cache strategy, install prompt, standalone launch, deep links, session restoration, update behavior, offline/error states, supported screen sizes and AR/EN/ES/FR RTL/LTR behavior.
- Complete Android integration with all platform journeys and shared authorization/service contracts. Build the real Release APK against the official Production Firebase Android registration and original signing identity; verify package/app identity, key restrictions, spend guards and isolation. Do not substitute Non-production Firebase for the real application.
- The real Production-connected APK is authorized for a private 45-day trial by Super Owner after the complete Release artifact, original signing identity, checksum, package identity and private artifact access are verified. Public download, public deployment or store publication remain disabled until their separate approvals.
- **iOS Native engineering, builds, signing and release are phase-gated to Phase 3** after Android acceptance, availability of the required Apple registration/signing identity/key, and required approvals. During Phases 1 and 2, maintain the complete Web/PWA route and browser-specific installation guidance; do not start iOS Native implementation early.
- Test responsive behavior and functional parity across desktop, laptop, tablet, Android and supported browsers. Treat PWA as the interim iOS access route exactly as the Constitution specifies.

**Acceptance evidence**
- Web/PWA end-to-end user journeys and install/update/session/deep-link tests.
- Android Release build, static analysis, widget/integration tests, backend contract tests, signature and package verification, plus the private Android physical-device trial for 45 days, which remains deferred and may begin only after Phase 1 Web/PWA acceptance and formal Phase 2 start under Article 71, using synthetic isolated accounts/data.
- Distribution portal tests prove HTTPS, official-domain routing, artifact metadata/checksum/signature validation and fail-closed behavior when a valid release artifact is unavailable.
- iOS Native is phase-gated to Phase 3 after Android acceptance and Apple signing readiness; PWA handoff and browser/device tests on iOS are mandatory in Phase 1.

## C. Cross-track execution waves and dependency rules

**Wave 0 — Baseline and contract map (immediate, continuous):**
- Verify Constitution/HEAD/Blob, branch and working tree; inspect active workflows and current exact-SHA CI.
- Inventory actual screens/routes, backend handlers, data models, rules, providers, test suites and known gaps for all six tracks.
- Produce a dependency graph and work packages with exact paths. Start Track 1 as the first critical path while preparing independent work in the other tracks.

**Wave 1 — Authentication contract and parallel foundation:**
- Stabilize auth/session/role/entitlement contracts and route guards first.
- In parallel, prepare store catalog/ledger contracts (Track 2), profile/home/navigation component map (Track 3), provider contract/lifecycle maps for ads/calls/media (Track 4), control-room permission/audit model (Track 5), and web/Android/PWA compatibility baseline (Track 6).
- Do not wait for all Track 1 UI polish to start independent TEST model or contract work; dependent flows must use the approved auth contract and isolated test identities.

**Wave 2 — Concurrent vertical slices:**
- Advance one complete vertical slice in each available track: UI -> route/state -> backend/API -> authorization -> persistence/provider -> evidence -> lifecycle/regression tests.
- Track 4A and 4B proceed independently.
- Track 6 integrates the same journeys as they stabilize; it is not postponed to the end.
- Track 5 builds authorized observability and service-specific controls as real APIs become available.

**Wave 3 — Cross-track integration:**
- Integrate identity/entitlements with stores, profile, rooms, ads, calls, media and applications.
- Verify shared user state, BetaCoins ledger, entitlements, rewards, notifications, audit and navigation consistency.
- Run end-to-end journeys across the platform rather than only package-local tests.

**Wave 4 — Hardening and acceptance:**
- Run complete safe/applicable CI and security/governance checks; inspect each run/job/step/log for the exact SHA.
- Resolve failures at root cause and rerun affected tests plus the complete required safe suite.
- Perform regression, isolation, privacy, abuse, idempotency, concurrency, accessibility, responsive and recovery tests.
- Mark each track PASS only when its acceptance matrix is satisfied. Otherwise retain OPEN/IN_PROGRESS/BLOCKED with exact evidence and continue independent tracks.

**Wave 5 — Super Owner operational integration and controlled readiness:**
- Complete Track 5's integrated control room after all governed service APIs and audit contracts are available.
- Verify end-to-end administration using real Production identities for verified free/non-billable functions and isolated synthetic test data; use TEST/Emulator only for cost-bearing operations and local contract simulation.
- The private Android Production-connected trial under Article 33 is deferred until Phase 1 acceptance and formal Phase 2 start under Article 71; the 45-day duration applies only after that gate. Public deployment, billing, paid usage, protected Production changes and other reserved actions remain prohibited until their separate constitutional approvals.

## D. Mandatory execution record for every work package

Each checkpoint/comment in this Issue must include:
- Track and work-package ID; objective and constitutional article references.
- Exact starting HEAD, parent SHA, Constitution Blob SHA and version read in full.
- User journey and affected components: screen/route, client state, API/callable, authorization/rules, data/ledger, provider, event/evidence and dependent application.
- Exact expected paths and actual changed paths; complete diff review and destructive-change check.
- Actual code/configuration/integration implemented (not just documentation).
- Actual service identity class used for each component (Production free/non-billable or TEST/Emulator billable-only) and lifecycle scenarios covered.
- Commands/workflows actually run; exact SHA, run IDs, job IDs, step/log links and conclusions.
- Defects fixed, unresolved gaps, root causes, blockers and next exact executable action.
- Prohibited boundaries checked and preserved.

## E. Global Definition of Done

A track or work package is complete only if all applicable conditions are true:
1. The constitutional user journey and state/permission matrix are implemented across all relevant screens and applications.
2. Backend enforcement, data model, rules, APIs and provider integration exist; the UI is not the sole enforcement layer.
3. Real Production integrations are exercised for verified free/non-billable features using synthetic isolated test data; TEST/Emulator models reproduce full lifecycle for billable/paid operations and isolated negative/boundary/concurrency/replay/recovery cases.
4. End-to-end tests prove cross-component behavior and economic effects where applicable.
5. All relevant UI, integration, regression, build, static, security, dependency, governance and GitHub checks are inspected on the exact commit SHA.
6. No dead controls, placeholder-only behavior, unhandled route, permission mismatch, data leak, untracked ledger effect or hidden blocker remains in the accepted scope.
7. Complete current Constitution is re-read at closeout and the result is recorded in this Issue.
8. No public production deployment, protected production mutation, member-data access, billing/paid usage, unauthorized iOS-native work, 5,000-persona or frozen-lab boundary is crossed. The private Android Production-connected physical-device trial is deferred until Phase 1 acceptance and formal Phase 2 start under Article 71; the 45-day duration applies only after that gate. Genuine Production identities and endpoints are required for all verified free/non-billable application functions; synthetic test data is confined to server-isolated namespaces.

**Execution priority:** Track 1 is the first critical path. Tracks 2, 3, 4A, 4B and 6 advance concurrently as soon as their contracts permit; Track 5 begins its authorization/audit architecture early and is integrated as service operations become available. No unrelated track is paused merely because another track has a blocker. This roadmap is now the required work breakdown for Issue #102 and must govern implementation checkpoints, not merely be referenced in reports.

---

## Cross-cutting acceptance gate — security, privacy, integrity, accessibility and integration

**Adopted by Super Owner instruction on 2026-12-15. This is a mandatory acceptance condition for every work package in all six tracks, not a seventh sequential phase and not a deferred final hardening stage.**

Before implementation, during implementation, at integration and at acceptance, each affected component must satisfy the following cross-cutting controls:

1. **Information security and privacy:** threat-aware design; data minimization; secure transport and storage; safe handling of credentials and sensitive data; input validation; abuse/rate controls; privacy-preserving logs; retention/deletion/legal-hold behavior; and no unauthorized disclosure or cross-user data leakage.
2. **Identity, roles and authorization:** enforce guest, registered/unverified, email-verified, optional biometric-verified member, delegated roles and Super Owner as distinct server-enforced principals/assurance states. Check authorization at every callable/API, database rule, storage access, event handler and consequential operation. Hiding a button is not authorization.
3. **Data and financial integrity:** validate schemas and invariants; use transactions/atomicity where needed; enforce idempotency and replay resistance; protect against duplicate, conflicting, stale, concurrent, partial and out-of-order operations; reconcile wallet/ledger/entitlements and preserve immutable audit evidence. No client-authoritative balance or settlement.
4. **Accessibility, localization and responsive behavior:** support AR, EN, ES and FR with correct RTL/LTR behavior; keyboard/screen-reader semantics and accessible contrast/focus; adaptable layouts across supported desktop, laptop, tablet, Android and PWA viewport sizes; no clipped or inaccessible controls.
5. **Notifications and navigation:** verify event-to-notification contracts, authorization, delivery state, deduplication and deep-link routing; ensure back/forward navigation, route guards, session changes, refresh and cross-surface transitions preserve correct state without bypassing permissions.
6. **Cross-application and cross-service integration:** verify consistent contracts and state across official web/PWA, Android, backend services, stores, wallet, profile, rooms, ads, media and calls. A change must not silently break dependent surfaces or introduce incompatible versions.
7. **Testing, performance and resilience:** include applicable unit, integration, UI/widget, end-to-end, regression, security, negative, boundary, concurrency, replay, recovery and emulator tests. Measure relevant latency/resource behavior; test failure, retry, reconnect and graceful degradation; do not use fixed-success mocks as proof.
8. **Monitoring, audit and operational evidence:** emit privacy-safe structured telemetry and immutable audit events for consequential actions; provide meaningful error and health states; correlate tests, logs, workflow runs/jobs/steps and outcomes with the exact commit SHA. Never invent metrics or expose secrets/personal data in logs.
9. **No deferred gate:** the above controls are designed and tested in the same work package as the feature or repair. A work package cannot be accepted if any applicable cross-cutting control is absent, even if its screen, API or happy-path test passes.
10. **Scoped exceptions:** where a control is genuinely inapplicable, record the reason and affected scope. Where it is blocked, record exact technical cause and evidence, classify only that control/work package as blocked, and continue independent work. No exception may override the Constitution or Super Owner approval boundaries.

**Mandatory per-package acceptance matrix:** feature behavior; screen/route consistency; server-side authorization; privacy/isolation; data/ledger integrity; localization/accessibility/responsive layout; notifications/navigation; cross-app integration; lifecycle and negative tests; performance/resilience; monitoring/audit; exact-SHA CI evidence. Every applicable row must have a test or inspectable evidence before PASS.

**Binding execution rule:** These controls apply continuously and simultaneously to Tracks 1–6. Security, privacy, permissions, integrity, accessibility, localization, notifications, integration, testing, performance, monitoring and audit are not postponed to the end of the project.

---

## Historical checkpoint — Android TEST Release repair (superseded by the Production-connected Android trial decision in Articles 33, 67, 77 and 82)

**Priority 1: Android Release APK TEST artifact with 45-day retention.** Root cause confirmed: Android TEST Release and Flutter CI were extracting the Non-production Firebase API key from the iOS `GoogleService-Info.plist`, then injecting that key into Android (and Web in CI). This violates platform credential separation.

Implemented in the current repair change:
- Android TEST Release now reads only `MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY`, validates the Non-production Project ID/Number, exact Android Firebase App ID and Android package registration, then injects the value into Android's `google-services.json` transiently on the runner. It does not read the iOS plist.
- Flutter CI uses separate secrets: `MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY` for Android and `MAWDDA_NONPROD_WEB_FIREBASE_API_KEY` for Web. iOS configuration is not repurposed.
- Added contract tests preventing the iOS plist reuse and requiring separate Android/Web secrets.
- Preserved the original signing keystore, alias, passwords and expected certificate fingerprint; preserved apksigner verification, malware scan, private-repository check, and 45-day artifact retention.
- No Firebase/GCP/Cloudflare resources or billing settings were changed; no secret values were read, printed, or committed.

**Required GitHub Actions repository secrets (names only; values must never be sent in chat):**
1. `MAWDDA_NONPROD_ANDROID_FIREBASE_API_KEY` — the actual API key issued for the exact Non-production Android Firebase app registration.
2. `MAWDDA_NONPROD_WEB_FIREBASE_API_KEY` — the actual API key issued for the exact Non-production Web Firebase app registration.

The repository connector cannot inspect whether these secret values exist or validate their provider-side restrictions. Until both are added and verified by workflow execution, Android Release and Flutter CI are fail-closed/BLOCKED; no APK PASS is claimed. Preserve the existing signing secrets; do not rotate them.

---

# X-MOOD PLATFORM — INTEGRATED REPAIR, SECURITY, AND ENVIRONMENT EXECUTION PLAN
**Added: 17 December 2026 — operational plan update.** This section extends the existing Card 102 plan. It does not replace, delete, or rewrite any earlier evidence, checkpoint, failure, decision, or constitutional provision. The complete effective Constitution remains supreme.

## A. Execution objective and order
Deliver the new X-MOOD PLATFORM experience as a working, integrated product—not a visual mock-up—with its approved identity, application surfaces, backend services, authentication, authorization, data lifecycle, integrations, operational controls and acceptance evidence. All user-facing names, branding, navigation, metadata, install prompts and published assets must use X-MOOD PLATFORM only. Do not introduce references to any former platform or legacy product identity in current user-facing surfaces.

Execute in this dependency order while continuing independent safe work in parallel:
1. Security and access-control audit; inventory secrets and sensitive identifiers without printing, deleting, rotating, replacing or changing their values under this instruction.
2. Web application and hosting: inspect current source, build configuration, routing, Firebase Hosting configuration, domain/site mapping, headers, cache behavior, service-worker interaction, runtime initialization and deployment permissions; repair defects with a narrow diff; deploy only authorized verified-free services; verify the actual public URL by HTTP response, browser/runtime load, console/network errors, authentication flow and backend connectivity.
3. PWA: validate manifest, exact approved icons, service-worker registration and lifecycle, offline/fallback behavior, installability criteria, update behavior, deep links, responsive layouts, RTL/LTR and AR/EN/ES/FR; verify installation and launch on a supported Android browser/device. A manifest file alone is not PWA acceptance.
4. Android: after Web/PWA acceptance, repair the Android application against the same approved product contracts; validate package/application identity, Firebase registration, permissions, signing certificate continuity, build output, APK integrity, install and runtime flows. Do not change signing keys, certificates, passwords or service identifiers.
5. Platform-wide integration and closure: exercise identity/session/roles, profile/settings/notifications/navigation, wallet/economy/ledger, stores/entitlements/gifts/rewards, rooms/chat, internal advertising, internal calls, media workspace, Super Owner operations, monitoring/audit and distribution. Features are accepted only with end-to-end evidence across relevant UI, API, backend, persistence, authorization, security and lifecycle—not merely a screen or button.

## B. Secret and sensitive-configuration handling — preserve values
- Preserve existing secret values, signing materials, service identifiers and configuration values exactly as they are; do not delete, regenerate, rotate, replace, rename or alter them as part of this plan.
- Prevent unauthorized access through access-control boundaries: keep private credentials in their existing authorized secret stores or protected runtime configuration; ensure public source files, generated bundles, logs, artifacts, issue comments and release assets do not expose private values; use least-privilege permissions and redact all diagnostic output.
- Treat Android signing keystores/passwords, iOS certificates/private keys/provisioning material, web/backend credentials, service-account keys, access/refresh tokens, database credentials and CI/CD tokens as confidential.
- Distinguish public client configuration (for example, Firebase client identifiers/API keys designed for client distribution and appropriately restricted) from private credentials. Validate API restrictions, package/bundle/domain restrictions, quotas and allowed services without publishing secret values.
- Audit current files, all reachable Git history, branches, tags, release assets, workflow artifacts, logs and deployment configuration. Record only secret type, location, commit/blob reference, exposure status and remediation decision; never copy the value into Card 102.
- Critical limitation: access controls on the current file do not hide a credential already committed in Git history if the repository becomes public. If a historical private credential is found, stop the public-exposure step for that finding and document the exact containment constraint. Do not claim it is protected merely because the current file was changed or the value was placed in Actions Secrets. Preserve the user's no-delete/no-value-change instruction; any action that would require history rewriting or credential rotation must be separately identified as incompatible with that instruction and left unperformed.
- iOS Native build/sign/release is phase-gated to Phase 3 after Android acceptance and Apple signing identity/authorization. iOS Web/PWA browser/device testing remains required in Phase 1. Protect existing iOS signing material; do not display it in reports, commits, logs or public files.

## C. Service and environment policy
Use service identity and environment according to actual billing/cost characteristics—not by convenience:
- Production: use the existing authentic Production project, app registrations, identifiers and credentials unchanged for services/features verified to be free and non-billable within the provider's current plan and quota. Record the service, free-tier evidence, quota/limits, billing dependency and exact environment.
- TEST / Emulator / Sandbox: use test identifiers and test credentials for every paid, billable, metered, credit-consuming or cost-bearing operation, and for isolated contract simulations. Do not route real member funds, real ad spend, paid media, paid call minutes or other financial effects through tests or production accounts.
- Internal advertising provider: preserve platform ownership. Production identity may be used only for verified free/non-billable configuration and non-cost-bearing flows. Campaign spend, paid inventory, paid delivery, chargeable analytics or any cost-bearing operation must remain TEST/Sandbox until separately authorized.
- Internal calls provider: preserve platform ownership. Verify free/non-billable signaling or service components individually. Paid minutes, paid TURN/SFU/media capacity, metered egress or other cost-bearing paths must use TEST/Sandbox; no real chargeable calls.
- Firebase, Google Cloud, Cloudflare, storage, messaging, analytics and other linked services: classify each feature by current plan, quota, billing requirement and whether a billing account/SKU is activated. Use Production only for confirmed free/non-billable use within quota; isolate paid or uncertain cost-bearing paths in TEST. Do not enable billing, upgrade plans, purchase credits or incur charges.
- Unknown or ambiguous billing status is treated as cost-bearing until verified. No paid fallback, trial conversion, automatic upgrade or billing activation.
- Preserve the exact existing Production and TEST identifiers unless a separate authorized configuration decision is recorded. Do not substitute identifiers merely to make a test pass.

## D. Required engineering scope
The repair inventory must cover, where present and constitutionally required:
1. Product identity, approved logo/assets, design system, responsive web surfaces, navigation, accessibility and AR/EN/ES/FR with RTL/LTR.
2. Registration, login, mandatory email verification, session restore/revocation, logout, guest access rules, account recovery, optional biometrics and server-enforced role/verification permissions.
3. Profile, settings, notifications, routing/deep links and user journey.
4. Wallet, BetaCoins/economy, immutable ledger, idempotency, atomic transactions, reconciliation, stores, gifts, badges, VIP, rewards and entitlements; no real financial effects during TEST.
5. Rooms, public/private/rented rooms, chat, invitations, participant limits, moderation and access control.
6. Platform-owned advertising: advertiser/campaign management, creative assets, review/approval, eligibility/serving, media player, proof-of-view, anti-fraud/replay protection, budgets and reward/settlement isolation.
7. Platform-owned calls: signaling, session lifecycle, media transport, SFU/TURN/ICE where applicable, join/leave, interruption/reconnect, quality, participant limits, cleanup and settlement isolation.
8. Media Workspace: upload, quarantine, scanning, processing, derivatives, signed access, retention, retry and audit.
9. Super Owner operations: members, roles, rooms, economy, stores, ads/media, calls, contracts, security, applications, audit and monitoring.
10. Web hosting, PWA, Android packaging/distribution and platform integration. iOS Native work is phase-gated to Phase 3 after Android acceptance and Apple-signing readiness; iOS Web/PWA browser testing is required in Phase 1.

## E. Per-cycle execution and acceptance gates
- Record exact starting main HEAD, parent, tree and affected paths; create a recoverable checkpoint.
- Map dependencies and make the smallest safe change. Never delete unrelated files, overwrite broad directories, force-push or rewrite history.
- Review the full diff and verify secrets/identifiers have not been changed and no sensitive values appear in output.
- Run relevant unit, component/widget, integration, emulator, E2E, regression, static analysis, lint, dependency/security and build checks that are safe and applicable. Do not trigger unnecessary GitHub Actions runs while quota is exhausted; use local/read-only checks where feasible and schedule CI only when authorized capacity is available.
- Correlate each result to exact commit SHA, workflow run, job, step and logs. A skipped, queued, cancelled, unrun or failed check is never PASS.
- Web acceptance requires successful deployment evidence and live URL checks. PWA acceptance requires installability and actual install/launch/update checks. Android acceptance requires successful build, package/version/minSdk verification, signature verification against the unchanged approved certificate, malware scan, artifact integrity, installation and runtime checks.
- Record failures and historical results truthfully. Do not change earlier checkpoint outcomes.
- Update this issue after each cycle with timestamp in Asia/Damascus, exact HEAD and parent, changed paths, service/environment classification, tests/evidence, unresolved blockers and next exact action.

## F. Current execution status at insertion
This plan is now recorded as the intended scope and sequence only. It is not evidence that the security audit, web repair, deployment, PWA acceptance or Android repair has been completed. Current repository/CI evidence must be refreshed before each implementation cycle. Public visibility must not be treated as proof that historical secrets are inaccessible; apply Section B before any exposure decision.

---

# HISTORICAL — superseded scope directive (17 December 2026): Web Hosting/PWA only; Android paused

**Super Owner directive received: 2026-12-17 (Asia/Damascus).**

## Active scope
1. Stop all Android application engineering, repair, build, signing, packaging, distribution and device-test work. Do not trigger Android workflows or alter Android files.
2. iOS native development remains frozen under the Constitution. Do not modify iOS files, signing materials or workflows.
3. The only active implementation scope is the X-MOOD PLATFORM website, its hosting/deployment path, and PWA installability, standalone launch, service-worker lifecycle, cache/update behavior and responsive/accessibility verification.
4. Keep all work on the primary repository `productionhome2022-hash/x-mood-platform`, branch `main` only. Do not access the frozen lab repository.

## Current web/PWA baseline
- `web/manifest.json` exists and declares `standalone`, root scope/start URL, and 192/512/maskable icons. Its presence alone does not establish installability.
- `web/index.html` links the manifest and loads `install-prompt.js` and Flutter bootstrap.
- `web/install-prompt.js` contains AR/EN/ES/FR install guidance and a `beforeinstallprompt` flow.
- `web/firebase-messaging-sw.js` is a Firebase Messaging service worker, not proof that the PWA lifecycle service worker is correctly registered, versioned or controlling the app.
- Current `web/` tree does not contain a dedicated PWA application service worker such as `flutter_service_worker.js`; Flutter build output may generate one, but no built output or deployed artifact has been verified.
- `firebase.json` points Hosting at `build/web` and rewrites routes to `/index.html`.
- `.firebaserc` currently contains the governance lock marker `LOCKED_SUPER_OWNER_APPROVAL_REQUIRED` mapped to the existing Production project. Do not change project IDs or protected Firebase settings.
- The only Hosting deployment workflow found is `.github/workflows/firebase-hosting-merge.yml.locked-super-owner-only`. It is deliberately non-deploying and exits after printing that production deployment is frozen. No active Firebase Hosting deployment workflow was found.
- No successful deployment, live-domain check, PWA install/launch/update test or current build artifact is evidenced by this inspection.

## Deployment authorization and blockers
- The Super Owner has now explicitly directed: repair the platform website, deployment, and PWA installation. Record this as the specific deployment request; do not infer authorization for Billing, paid SKUs, protected IAM/Cloudflare/Storage changes, real-member data, or unrelated production mutations.
- The current locked Hosting workflow and `.firebaserc` marker require a narrowly scoped governance/configuration reconciliation before deployment can be attempted. Preserve existing Firebase project/site identifiers and all protected settings.
- GitHub Actions free minutes were previously reported exhausted. Do not dispatch or rerun workflows. Before any code push that would trigger required workflows, account for Article 68/68 bis mandatory same-commit checks and verify a safe available execution path; never label unrun checks PASS.
- No deploy has been executed in this checkpoint. The site is not claimed repaired or live. PWA installation is not claimed accepted.

## Acceptance gate for this scope
- Website build succeeds from exact `main` SHA; output and routes are verified.
- Hosting target is confirmed to be the existing approved site/domain; HTTPS and live HTTP behavior are verified after an authorized deployment.
- No paid billing, plan upgrade, payment method, paid fallback or protected-resource mutation is introduced.
- PWA manifest, icon files and MIME/HTTP responses are valid; a PWA service worker is registered with safe cache versioning/update/rollback; install prompt and manual install guidance behave correctly on supported browsers.
- Verify install, standalone launch, session/navigation continuity, update, offline/error behavior, and AR/EN/ES/FR RTL/LTR behavior on supported device/browser targets.
- Android and iOS are excluded from this execution cycle.
- Every result is bound to the exact commit SHA and evidence. No PASS for missing, skipped, queued or unrun checks.

**Checkpoint status:** scope changed to Web/Hosting/PWA only; Android explicitly paused; iOS remains frozen. Implementation and deployment remain NOT RUN pending resolution of the locked Hosting path and CI execution constraint.


---

# SUPER OWNER — superseding platform-unification and staged-delivery directive (18 December 2026, Asia/Damascus)

This directive supersedes earlier scope/checkpoint text in this issue that says Android and iOS are frozen indefinitely or that each phase requires a new discretionary reactivation order. Historical comments and earlier results remain unchanged as historical evidence.

## Binding product architecture

- The official website and installed PWA are two entry/runtime surfaces of one X-MOOD PLATFORM application, not separate products.

- They must use the same application source/codebase, domain contracts, backend services, APIs, identity/authentication, account IDs/UIDs, authorization model, central databases and data model. Switching between browser website and installed PWA must not require creating another account, profile, wallet or member record. Security-driven reauthentication may occur, but it must authenticate the same account.

- All authorized product sections and services must be available from both Web and PWA through the same business logic and server-enforced permissions. Local browser storage/cache is not a second source-of-truth database.

- PWA installation does not grant every native Android/iOS capability. Maintain a per-feature capability matrix: use supported Web APIs; implement unavailable device capabilities through platform-specific native bridges in later phases; show accurate fallback/unsupported states rather than fake success.

## Browser and device compatibility

- Phase 1 must run the full Web/PWA product on Android and iOS/iPadOS devices, desktop and tablets, using supported browsers and actual engines (Chromium, WebKit, Gecko) and supported versions.

- Test responsive layouts, portrait/landscape, RTL/LTR, AR/EN/ES/FR, authentication/session continuity, navigation/deep links, notifications, permissions, offline/reconnect/update and all authorized feature journeys.

- Do not claim universal support for an untested device/browser/version. Maintain an evidence-backed compatibility matrix and document platform limitations.

- Installation cannot be forced automatically by a website. On iOS, the install route depends on the system/browser; Safari commonly uses Share → Add to Home Screen, while Chrome/other browsers may expose different or no equivalent install prompt. The Web App must remain fully usable without installation.

## Mandatory delivery sequence

1. **Phase 1 — Web + PWA:** complete and accept the unified application, deployed website and real PWA installation/standalone behavior where supported, with same-account/data/service continuity and cross-browser/device evidence. This includes Web/PWA operation inside Android and iOS browsers; it does not mean native app builds.

2. **Phase 2 — Android Native:** after Phase 1 acceptance, repair/complete/build/test the native Android application and required native capabilities, preserving the approved package identity, signing certificate, Firebase identifiers and shared account/backend/data contracts. No public release, paid services or billing without separate constitutional approvals.

3. **Phase 3 — iOS Native:** after Android acceptance and availability of official Apple registration/signing identity and required approvals, complete the native iOS application and native capabilities using the same platform accounts/services/data.

## Governance and execution gates

- CI must fail closed if an Android native build/sign/release runs before Phase 1 acceptance, or an iOS native build/sign/release runs before Phase 2 acceptance and Apple identity readiness.

- Web/PWA browser/device tests on Android and iOS are explicitly allowed and required during Phase 1; do not confuse them with native Android/iOS builds.

- The constitutional documentation gate must validate the current 82-article identifier, unit-application clauses, browser/capability clauses, exact stage order, and byte-identical root README + Constitution in the same governance commit. Historical freeze comments must not silently override this current directive.

- Keep all work on the primary repository productionhome2022-hash/x-mood-platform, branch main; the simulation lab remains frozen under Article 76. Preserve historical issue comments and CI outcomes; do not rewrite them to imply later success.

**Acceptance status:** This entry records binding scope and requirements. It is not proof that implementation, browser/device matrix, native bridges, or any phase has passed. Each phase remains OPEN until exact-SHA CI, deployment/build artifacts, real-browser/device evidence, and end-to-end account/data continuity are reviewed.

## Execution record — Web/PWA unification and staged native delivery (18 December 2026)

**Latest repository head at this record:** 100a89d5151ca9119b7f3b1b63d8eba8b64a1a2f (`main`).

- Governance architecture and stage order were committed through `3758445faf30cc6a666023712ade7dc45c9ba90f`, `6b111bac0de0a59fe81efb0915a33b2b8b8f1011`, `18de8589a4ccef35cc81917ac64a9d1b191f7052`, and `2673c7fbb0c3de91e31fbeb0c2f2d23a4b643ea1`.
- Exact byte-for-byte constitution/README parity was reverified at the latest governance seal: both Git Blob SHA values are `c6f0cc7ded7d6fa2871d08b860f64f97db050dda`; the constitution still has exactly 82 numbered articles and the active release identifier remains `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.
- Article 33 now uses phase-gated native work rather than a blanket Android freeze; Article 34 defines the single Web/PWA application, same account/session/backend/database, browser matrix and capability boundary; Article 35 separates iOS Web/PWA from iOS Native; Article 36 requires cross-device/browser and same-account parity evidence; Articles 68, 71, 81 and 82 carry the same policy and stage sequence.
- The old Article 36 wording that appeared to prohibit Web/PWA testing on Android/iOS browsers was replaced. The execution policy and current executive baseline were aligned to the new sequence. The quality contract test was updated so it no longer requires the superseded Android full-freeze phrase.
- PWA install guidance now detects iOS Safari separately from other iOS browsers. For non-Safari iOS browsers it gives the browser-share/Add to Home Screen path and Safari fallback in Arabic, English, Spanish and French. The Dart install widget has the matching localized branch. Code/test commit: `ff53acc120d7a0767926fa077dba803b905d58c4`; policy/widget/test alignment commit: `944f8bd32d472f7475a95ce04fbd34c5a6406dc0`.

### Exact-SHA CI evidence

- Governance Gate on `100a89d5151ca9119b7f3b1b63d8eba8b64a1a2f`: **PASS**, run [50273459857](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50273459857). The earlier gate failure on `18de8589a4ccef35cc81917ac64a9d1b191f7052` was caused by the validator still looking for the old Article 71 heading; the validator was corrected and the later exact-head gate passed.
- Flutter Web/PWA CI on code commit `944f8bd32d472f7475a95ce04fbd34c5a6406dc0`: **PASS**, run [50273248966](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50273248966). The Web/PWA contract suite, Flutter analyze, Flutter tests, Production Web configuration validation, Web release build and post-build PWA output contract all passed.
- On current head `100a89d5151ca9119b7f3b1b63d8eba8b64a1a2f`, the governance gate passed; lockfile validation, media scanner regression and dependency security audit passed. The Flutter Web/PWA workflow's contract tests passed and analyze was still running at this record. Domain regression, economy regression, Functions emulator regression and CodeQL were still pending/in progress. These are not marked PASS until their exact-head runs finish.
- Hosting workflows on this documentation-only head skipped their build/deploy stages; no new Hosting deployment is claimed from these commits.

**Acceptance remains OPEN:** these changes establish the governing policy and correct the browser-specific installation guidance. They do not prove that every product feature is complete, that all browsers/devices have passed physical acceptance, or that every Android/iOS native capability has been implemented. Phase 1 remains open until all exact-head workflows finish and real-browser/device, session continuity, full-feature parity, install/update/offline and accessibility evidence is reviewed. Phase 2 and Phase 3 remain gated by their prior-phase acceptance as specified above.

## Phase 1 — mandatory real-browser and physical-device acceptance matrix

**Evidence register:** `docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md` is the canonical row-by-row evidence ledger. Its initial state is `OPEN — NOT RUN`; it must be updated with exact Commit SHA, actual device/browser/engine versions, test timestamp, evidence links and result for each row. Simulated browser tests do not satisfy physical-device rows. Phase 2 remains blocked until all required supported rows are PASS.

**Status: OPEN / NOT RUN until actual device/browser evidence is attached.** GitHub CI, Flutter tests, a Web build, a manifest check, or a Playwright/WebKit simulation cannot substitute for physical Android/iPhone/iPad acceptance.

### Required execution matrix

| Target | Required browser coverage | Required installation/runtime checks |
|---|---|---|
| Physical Android phone/tablet | Chrome stable; Firefox Android; Edge Android; Samsung Internet on a Samsung device where included in supported scope. Record actual engine/version. | Browser Web App, install eligibility, Add to Home Screen/Install app path, standalone launch, update/relaunch, offline/reconnect, permissions, camera/microphone/media, notifications where supported. |
| Physical iPhone/iPad | Safari; Chrome iOS; Firefox iOS; Edge iOS where available. Record OS/browser versions and actual engine; do not assume a browser exposes Safari's install API. | Web App full operation; browser-specific Share/Add to Home Screen route; standalone launch after install; update/relaunch; session continuity; camera/microphone/files/notifications where supported and truthful fallbacks where not. |
| Desktop/laptop | Chrome, Edge, Firefox; Safari on macOS; additional supported browsers only when tested. | Responsive layouts, desktop install/Add to Dock where supported, keyboard navigation, focus, screen reader, zoom, multi-window/session continuity, offline/reconnect/update. |
| Tablet and display sizes | At least one real tablet class and representative narrow/wide viewports in portrait and landscape. | Safe areas, virtual keyboard, scroll/overflow, dialogs, navigation, cinema stage, install controls and all feature screens. |

### Common acceptance assertions for every matrix row

1. Same account UID, profile, roles, permissions, wallet and data when switching browser Web App ↔ installed PWA; no duplicate account/profile/wallet creation.
2. Authentication, registration, verification, guest restrictions, password recovery, logout/session expiry, deep links and reauthentication behave consistently.
3. All authorized platform sections and workflows are reachable and functional through the same server services and rules; no dead controls or mock-only success states.
4. AR/EN/ES/FR and RTL/LTR, responsive breakpoints, orientation, accessibility, loading/error/empty states and network interruption/recovery are checked.
5. PWA manifest, icons, start URL, scope, display mode, service-worker lifecycle, cache privacy/isolation, update and offline behavior are verified from the built/deployed artifact.
6. Each device-dependent capability is recorded in the Capability Matrix as Web-supported, Native-only (deferred to the appropriate phase), or Unsupported with an honest fallback. Missing native capability must not disable unrelated Web/PWA functions.
7. Attach device model, OS version, browser/version, engine/version, viewport, orientation, language, test timestamp, exact tested SHA, test result, screenshots/video and sanitized console/network diagnostics. No secrets, tokens, private member data or real balances in evidence.

**Phase 2 remains BLOCKED** until Phase 1 automated exact-SHA workflows are complete and successful, the full matrix above is PASS with actual-device evidence, and the same-account/session/data continuity checks are verified. A skipped, queued, cancelled, failed, simulated-only or unrun row is not PASS. The current CI result is tracked separately from physical-device acceptance.

## Latest exact-SHA governance and CI checkpoint — 18 December 2026

**Current primary `main` SHA:** `3a399e1d1b7f8787e585a1eaa730913f47c7001a`.
**Constitution / README Git Blob SHA:** `190613cd254f15fbd0651c203a37b2a930f07b21` for both files; fetched contents are byte-identical. Numbered article headings: 82; active release identifier remains `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.

### Exact-head CI
- Constitution Governance Gate: **PASS** — [run 50278434733](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434733). The phase-gate validator self-test and enforcement both completed successfully.
- Phase 1 Web/PWA CI: **PASS** — [run 50278434670](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434670). Contract tests, Flutter analyze, Flutter tests, production Web configuration validation, Web release build and post-build PWA output contract all passed.
- X-MOOD Platform domain regression: **PASS** — [run 50278434650](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434650). Both domain emulator regression and Flutter UI/widget test jobs passed.
- X-MOOD Platform economy regression: **PASS** — [run 50278434732](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434732).
- X-MOOD media scanner regression: **PASS** — [run 50278434686](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434686).
- Dependency Security Audit: **PASS** — [run 50278434738](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434738).
- Flutter lockfile validation: **PASS** — [run 50278434692](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434692).
- CodeQL Static Security Analysis: **PASS** — [run 50278434743](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434743).
- Push on main: **PASS** — [run 50278434729](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434729).
- Full Safe Functions Emulator Regression: **PENDING / NOT PASS** — [run 50278434734](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434734) has not started its job yet. A prior run [50276865255](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50276865255) passed on ancestor SHA `ed9156471aac79349178be6411c552d89c18b7aa`; that result is useful context but does not replace the pending exact-head run.
- Firebase Hosting orchestrator runs for this documentation/governance-only SHA report success with build/deploy jobs skipped; no new Hosting deployment is claimed.

### Governance failure history and disposition
- Earlier gate failures are preserved as failures on their original SHAs. They exposed: a missing Article 68 phase clause; a validator that did not recognize the new `PHASE_2_NOT_ACTIVE` marker; a malformed self-test fixture; and a governance-affecting documentation push that omitted the paired Constitution/README. The Article 68 rule, validator branch/self-test, and same-commit document-pair requirement were corrected in subsequent commits. The current exact-head Governance Gate is PASS; historical failures are not reclassified.

### Acceptance boundary
- Automated CI success does not prove actual Safari/Chrome/Firefox/Edge installation behavior or physical-device operation. The Phase 1 real-browser/physical-device matrix above remains **OPEN / NOT RUN** until device/browser evidence is attached.
- Phase 2 Android Native remains **BLOCKED** until every exact-head required workflow is complete and successful and the real-device/browser matrix passes. iOS Native remains Phase 3 after Android acceptance and Apple signing readiness.
- Permanent native `if: false` guards are still a Phase 2 readiness item: before Phase 2 is entered, the disabled Android workflows must be converted to an acceptance-backed phase gate and their production release safeguards revalidated. They remain safely non-runnable during Phase 1.

## Phase 1 — Web/PWA cross-device acceptance matrix and evidence protocol

### Browser and operating-system matrix
- **Android physical devices:** actual phone and tablet hardware, including the Super Owner's Infinix Android device where available; current stable Chrome and at least one additional supported browser (Firefox/Gecko or a Chromium-based alternative). Test both portrait and landscape, touch, keyboard, safe areas, permission prompts, background/foreground and reconnect.
- **iOS/iPadOS physical devices:** actual iPhone and iPad hardware; Safari and Chrome app behavior on the same supported iOS release. Record that third-party iOS browsers may use WebKit and may expose different install affordances; do not assume independent rendering engines where the OS mandates WebKit.
- **Desktop/tablet:** supported current Chrome, Edge, Firefox and Safari where available, covering Chromium, Gecko and WebKit engines; Windows, macOS and Linux/ChromeOS only where the corresponding browser/device is in the declared support matrix.
- **Responsive surfaces:** small and large phone viewports, tablet, laptop and desktop; portrait/landscape; keyboard-only, touch, screen-reader, zoom/text scaling, RTL/LTR and AR/EN/ES/FR. Record exact viewport and OS/browser versions.

### PWA install and lifecycle tests
- Android: eligibility/install prompt behavior, manual install path when no prompt is available, installed icon/name, standalone launch, app links/deep links, update prompt, service-worker/cache update, rollback and uninstall/reinstall.
- iOS/iPadOS: Safari Share → Add to Home Screen path, standalone launch, icon/name/splash behavior where supported, update/reload and removal/reinstallation. In Chrome or other iOS browsers, record the actual Share/Add to Home Screen options exposed by that browser; never claim that the website can force installation.
- In every browser, verify that the website remains fully usable when PWA installation is unavailable or declined. Installation is not evidence that native Android/iOS APIs are available.

### Same-application, account and feature parity
- Sign in on the website, open the installed PWA, then reverse the sequence. Confirm the same account UID, roles, permissions, profile, wallet, BetaCoins ledger, notifications, room membership and server-side data. Reauthentication is allowed but must authenticate the same account. No duplicate member, profile, wallet, entitlement or ledger record may be created.
- Exercise all authorized feature journeys: registration/email verification/password recovery/guest and session restore; profile/settings/notifications/navigation; private/public rooms and chat; wallet/store/gifts/rewards/entitlements; media upload and playback; advertising and proof-of-view; calls and reconnect/lifecycle; Super Owner tools according to role. Record any feature whose required device API is not exposed by Web/PWA as Native Integration Required, with an honest fallback and a Phase 2/3 owner.
- Verify offline/error/retry behavior, session expiry/revocation, account switching, cross-device synchronization, permission denial/regrant, push notifications where supported, deep links, accessibility, security and privacy behavior.

### Evidence record required for every test
Record exact source/deployed SHA, test date/time (Asia/Damascus), device manufacturer/model, OS version/build, browser name/version and engine, viewport, orientation, language/direction, route/feature, synthetic test account reference (never credentials or secrets), expected result, actual result, pass/fail/not-run, screenshot/video/log reference, and defect ID. Separate physical-device evidence from emulator/simulator and desktop browser evidence. Never mark an unrun browser/device or unsupported API as PASS.

### Phase 1 acceptance gate
Phase 1 remains OPEN until all required automated exact-SHA workflows pass, the exact SHA is deployed and live Web/PWA behavior is checked, the declared browser/device matrix has actual-device evidence on Android and iOS/iPadOS plus desktop/tablet, PWA installation/lifecycle is verified where supported, and same-account/data continuity plus full authorized feature parity is evidenced. Any failed or unrun mandatory test blocks Phase 1 acceptance. Phase 2 Android Native cannot start before that acceptance; Phase 3 iOS Native cannot start before Android acceptance and Apple identity readiness.

## Latest exact-SHA governance and acceptance audit — 18 December 2026

**Current primary `main` head reviewed:** `3a399e1d1b7f8787e585a1eaa730913f47c7001a`.

### Constitutional and documentary integrity
- Constitution and root README were fetched from this exact SHA and their contents are byte-identical; both resolve to Git Blob SHA `190613cd254f15fbd0651c203a37b2a930f07b21`.
- The current release identifier remains `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`; the numbered article headings count is 82 and Article 68 bis is present.
- Current stage order remains Phase 1 unified Web/PWA, Phase 2 Android Native only after Phase 1 acceptance, and Phase 3 iOS Native only after Android acceptance and Apple signing identity readiness.
- AGENTS.md and the execution policy distinguish Web/PWA testing on physical Android/iOS devices from Native Android/iOS build, signing, and device trials. The Native phase gates remain active.
- Historical 81- and 75-article references in dated records are historical evidence, not current authority; preserve their original facts and timestamps.

### Exact-SHA CI evidence
- Phase 1 Web/PWA CI: **PASS**, run [50278434670](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434670). Its contract tests, Flutter analyze, Flutter tests, production Web configuration validation, Web release build, and post-build PWA output contract all completed successfully.
- X-MOOD Platform domain regression: **PASS**, run [50278434650](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434650).
- X-MOOD Platform economy regression: **PASS**, run [50278434732](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434732).
- Constitution Governance Gate: **PASS**, run [50278434733](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434733).
- Dependency Security Audit: **PASS**, run [50278434738](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434738).
- CodeQL Static Security Analysis: **PASS**, run [50278434743](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434743).
- Media scanner regression: **PASS**, run [50278434686](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434686).
- Flutter lockfile validation: **PASS**, run [50278434692](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434692).
- Push on main: **PASS**, run [50278434729](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434729).
- Full Safe Functions Emulator Regression: **IN_PROGRESS**, run [50278434734](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278434734). It is not PASS until all emulator suites and steps complete successfully.
- Hosting workflow run [50278795203](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50278795203) completed its gate but skipped build/deploy because the change set had no eligible Hosting/Firestore resource changes. No new deployment is claimed.

### Explicit physical Web/PWA test authorization and current acceptance
- The Super Owner's latest instruction explicitly authorizes and requires real-browser and physical-device validation of **Web/PWA only** during Phase 1 on supported Android and iOS/iPadOS devices, plus desktop/tablet browsers. This is not authorization for Android Native or iOS Native builds, signing, native device trials, public release, protected Production mutations, Billing, paid services, or real-member data/balance operations.
- Use synthetic, isolated test accounts/data; attach sanitized evidence only. No secrets, session tokens, real member data, or real balances may appear in evidence.
- The physical-device/browser matrix remains **OPEN / NOT RUN** until actual device/browser evidence is attached. GitHub CI, Flutter tests, Web build, manifest validation, or simulated WebKit/Chromium do not substitute for physical-device acceptance.
- Required evidence includes device model, OS version, browser and engine versions, viewport, orientation, language, tested SHA, test timestamp, install/standalone/update/offline/reconnect checks, same-account browser↔PWA continuity, capability outcomes, screenshots/video, and sanitized console/network diagnostics.
- Phase 2 remains BLOCKED until all exact-SHA required workflows pass and the full Phase 1 browser/device matrix plus same-account/session/data parity is accepted. Phase 3 remains gated behind Android acceptance and Apple signing readiness.

### Security and repository visibility observation
- GitHub repository metadata currently reports `productionhome2022-hash/x-mood-platform` as `private: false` (public). This conflicts with the recorded private-repository requirement. The available GitHub connector exposes no repository-visibility mutation action; do not claim this has been corrected. Super Owner must change visibility to Private in repository Settings → General → Danger Zone → Change repository visibility, then verify the API reports `private: true`.

**Acceptance decision:** Phase 1 remains OPEN. No Phase 2 activation is authorized by these CI results alone.

## Superseding clarification — Phase 1 device tests and Article 76 lab freeze (18 December 2026)

- The Super Owner's current order expressly authorizes and requires real-browser and physical-device acceptance of **Web/PWA only** during Phase 1 on supported Android and iOS/iPadOS devices, plus desktop/tablet browser coverage. Use synthetic isolated accounts and verified free/non-billable services only; this is not a Native Android or iOS test.
- Android Native build/signing/release/device tests remain prohibited until formal Phase 1 acceptance and Phase 2. iOS Native tests/build/signing remain prohibited until Phase 3 after Android acceptance and Apple signing readiness.
- No public deployment, protected Production mutation, paid/Billing operation, real-member data/balance access, or 5,000-persona simulation is authorized by this device-test exception.
- Article 1 and Article 68 must not be read as a blanket ban on the specifically required Phase 1 Web/PWA physical-device tests. Article 68 bis must not require any access, tests, documentation or synchronization in the frozen lab repository. Article 76 remains absolute; cross-repository parity remains suspended.
- The governance validator now checks these scope boundaries so that a blanket physical-device ban, an unqualified lab-test requirement, or a documentation/synchronization exception for the frozen lab fails the gate.

**Corrective governance commit:** `5c7ecf3b09ea20f7caa359cfc658153867d70d3d`. The paired Constitution/README Git Blob SHA is `4c295329c497a61bef6ffa5f4aa11a2c8923388c`. Exact-SHA CI and deployment evidence are pending; no phase acceptance is inferred from this record.

## Phase 1 physical-device and browser acceptance register

Acceptance matrix and evidence requirements are maintained in [the Phase 1 browser/device register](https://github.com/productionhome2022-hash/x-mood-platform/blob/main/docs/features/F23-pwa-application/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md).

All listed real-browser/physical-device cases begin as NOT RUN. They must be tested on actual devices with synthetic isolated accounts, free/non-billable services and exact-SHA evidence. The register explicitly distinguishes Web/PWA browser testing from Native Android/iOS testing and preserves Article 76's full lab freeze.

Register commit: `79fdb86becca7aba8b1f2b6df0a1f21896d28b1b`.

## Governance synchronization — Phase 1 device-test scope and validator repair (18 December 2026)

The Super Owner's instruction expressly authorizes and requires Phase 1 real-browser and physical-device testing of Web/PWA on supported Android and iOS/iPadOS devices, using synthetic isolated accounts/data and verified free/non-billable services only. It does not authorize Android Native testing before Phase 2 or iOS Native testing before Phase 3. Article 77 is clarified so the TEST-isolation clause cannot be misread as a blanket prohibition on Phase 1 Web/PWA tests. The governance validator now checks the context preceding the Android APK preparation clause, validates historical Article 82 snapshot labels, requires the explicit baseline and Article 77 device-test scope, and reads Issue #102 to verify the operative stage order. Phase 1 remains OPEN pending exact-SHA CI and real-device evidence.


Current governance commit: a555bc8a73b0837fc0082822e6c9873761cc0dca


## Article 36 acceptance register and iOS Web/PWA clarification

- Article 36 now explicitly authorizes and requires Phase 1 Web/PWA physical-device and real-browser testing under the current Super Owner order; this is not Native testing and does not require a repeated per-device approval.
- The phrase “iOS coming soon” applies only to iOS Native. iOS Web/PWA must operate fully in Phase 1.
- The canonical browser/device matrix is `docs/features/F23-pwa-application/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md`. Each test starts NOT RUN and requires actual evidence before PASS.
- Updated paired Constitution/README commit: `f0361ad0c23a1815f71a5792236ba8f23791e409`; shared Git Blob SHA: `39acb77c09ef204aba116cff01b6676233651fb7`. CI pending.

## Latest governance reconciliation and Phase 1 evidence register — 18 December 2026

**Current primary HEAD:** `dd49db03d6ecc06627cf511d3eec1b32cbb3c754` (`main`).

- The complete Constitution and root README are byte-identical at Git Blob SHA `0a6d280a796d5d5209a9ad053079b500bd4bf5c0`; the active Constitution retains 82 numbered articles, Article 68 bis, and exactly one active Damascus governance seal. Older seals are explicitly labeled historical without changing their recorded timestamps.
- The execution policy now expressly binds the website and installed PWA as one application sharing code, backend/API, identity/UID, sessions, authorization, databases and data contracts. It requires a Capability Matrix, Chromium/WebKit/Gecko browser coverage, physical Android/iOS Web/PWA testing, exact-SHA evidence and browser-specific install guidance.
- Reconciled active supporting records: Firebase identifier register now distinguishes Phase 1 Web/PWA device acceptance from Phase 2 Android Native and Phase 3 iOS Native, records the iOS plist mismatch as a Phase 3 blocker, and accurately describes the active exact-SHA Hosting workflow. The development/simulation boundary now reflects the current Hosting-only auto-release path and Article 76's complete lab freeze.
- Added [Phase 1 Browser and Physical-Device Acceptance Register](../blob/main/docs/features/F23-pwa-application/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md). Its browser/device rows and same-account journeys start at `NOT RUN`; no physical-device acceptance is claimed.
- The Governance Gate on this exact HEAD passed: run [50280362802](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362802). Dependency Security Audit also passed: [50280362801](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362801).
- The other exact-HEAD runs are still in progress or queued at this checkpoint: Phase 1 Web/PWA CI [50280362979](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362979), Economy [50280362995](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362995), Domain [50280362879](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362879), Full Safe Functions Emulator [50280362799](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362799), Media Scanner [50280362869](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362869), Flutter lockfile [50280362808](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362808), and CodeQL [50280362846](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50280362846). None is PASS until completed successfully on this exact SHA.
- Historical governance failures were preserved and corrected: `b8aef...` failed because the APK-preparation assertion sliced off its preceding phase gate; `38a960...` exposed an undefined Article 82 variable in the self-test; `d0bff...` failed because a governance-affecting script-only push omitted the Constitution/README pair. The current validator correction and paired-document commit are `dd49db...`; only the new exact-HEAD results count.

**Acceptance remains OPEN.** The new register is a test plan, not test evidence. Phase 1 cannot be accepted until all exact-HEAD workflows succeed, the live Web/PWA deployment is verified if eligible changes require it, and the browser/device matrix plus same-account browser↔PWA journeys are executed on actual devices. Android Native remains closed until that formal acceptance; iOS Native remains Phase 3 gated.

## Article 35 wording correction — iOS Native only

- The Article 36 governance run on the prior SHA failed closed because Article 35 used a semantically correct but validator-unmatched phrase for iOS Native coming-soon. The Article 35 wording is now explicit: **iOS Native only** is coming soon; iOS Web/PWA is fully available in Phase 1.
- Corrective Constitution/README commit: `4d7f90f293db7c630deae348d127df12d85ba147`; shared Blob SHA: `9b596c2e18e837c6a4babb285b51f281f219624c`. The prior failed run remains historical; the new SHA must pass its own complete CI.

## Latest governance consistency seal — 18 December 2026

This amendment resolves the Article 35 validator wording so it distinguishes iOS Native (Phase 3) from iOS Web/PWA (Phase 1), clarifies Article 77's TEST isolation rule so it does not contradict the explicit Phase 1 Web/PWA physical-device testing authorization, and extends the governance validator to verify the current executive baseline and operative Issue #102 phase order. The Constitution and root README are updated as one byte-identical pair. The governance workflow receives read-only Issues permission solely to verify Issue #102. Phase 1 remains OPEN until all exact-SHA workflows and physical-device evidence are accepted.

Current governance commit: 363856984b99844de6d26d55d1454cf295104850


## Governance seal reconciliation

- The Governance Gate on the preceding SHA failed because the constitution header contained three active-seal labels. The earlier two seals have now been preserved verbatim as historical records, and one new active Damascus seal is recorded.
- Corrective Constitution/README commit: `752763dfe1f34d2d369bac2a5aa5a00dad1224c4`; shared Git Blob SHA: `fee91f89b7cc286005c2c1754d4a8425e532e669`.
- This is a metadata correction only; it does not change article numbering, constitutional release identifier, platform phase order, or the physical-device test authorization.

## Governance consistency amendment — 18 December 2026

This paired Constitution/README amendment clarifies Article 77 so the TEST-isolation rule cannot be misread as a ban on Phase 1 Web/PWA physical-device testing. It preserves the three-stage sequence: Web/PWA Phase 1, Android Native Phase 2, iOS Native Phase 3. The governance validator now checks Article 77, the current executive baseline, and the operative Issue #102 phase order; its workflow receives read-only Issues permission for this verification. Phase 1 remains OPEN until all exact-SHA CI and physical-device evidence are accepted.

Current governance commit: fdbca28dcf87c020cc6f8d126ffd3eedee10051b


## Current executive baseline authority correction — 18 December 2026

The current executive baseline now explicitly identifies the 10 December 2026 82-article Constitution plus Article 68 bis as the sole current authority, marks its 9 December baseline and 81/75 references as historical, corrects the canonical constitution link, identifies the primary `main` repository as the only active engineering repository, and states the full Article 76 lab freeze. It repeats the current Phase 1 Web/PWA → Phase 2 Android Native → Phase 3 iOS Native sequence. This is a subordinate baseline correction; the complete Constitution remains supreme. Phase 1 acceptance remains OPEN.

Current governance commit: e4f0c0a36b52b42bd943e2600fa5f051ef29af9a


## Current executive baseline synchronization

- The Governance Gate had required `CURRENT_EXECUTIVE_BASELINE.md` to cite the current 82-article identifier and the Phase 1/2/3 device-test sequence. The baseline was updated with a superseding 18 December 2026 control while preserving the 9 December snapshot as historical evidence.
- The latest Governance Gate on `e4f0c0a36b52b42bd943e2600fa5f051ef29af9a` passed. The paired Constitution/README Blob SHA is `0c6ee1fcaac958412a61ed123e17e0a0d1cd5473`.
- The rest of the exact-SHA workflow set remains pending/in progress and is not yet a Phase 1 acceptance decision.

## Baseline hierarchy correction — 18 December 2026

The subordinate `CURRENT_EXECUTIVE_BASELINE.md` now links its authority-order entry to the current 10 December 2026 82-article Constitution and its current identifier; its prior 9 December constitution link is removed from the operative hierarchy. Its dated 9 December content remains clearly identified as a historical snapshot. The governance validator now fails if this baseline points back to the superseded file. Constitution and root README remain a byte-identical pair.

Current governance commit: a659501c148dc49b248e2fbc0fb884a3558435d0


## Governance validator repair — 18 December 2026

The governance gate's self-test found an indentation error in the new current-baseline checks. The baseline checks have been reordered and correctly indented: required Phase 1 physical Web/PWA authorization and Native phase limits are checked first, followed by the current 10 December Constitution link and rejection of the superseded 9 December link. Constitution and README are updated as an exact pair with the validator repair. The prior gate failure is retained as evidence; the new SHA must pass its own gate.

Current governance commit: 247cd5121c9d370722657a1a89803b1cc0a1e9f6


## Canonical Phase 1 device/browser evidence register

The single canonical register is [the governance Phase 1 browser/device acceptance register](https://github.com/productionhome2022-hash/x-mood-platform/blob/main/docs/governance/PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18.md). The older feature-level path is now a pointer only and must not be used as a second evidence ledger.

Every test remains NOT RUN until actual evidence is attached. Physical Android/iOS device testing is Web/PWA-only in Phase 1; Native Android and iOS remain phase-gated.

## PWA persistent service-worker implementation and build-contract correction

- The code change on `dfda5c4e501d0894341e8fcd5085f44b329694f7` adds a persistent combined PWA/Firebase service worker, static-only caching, network-only private/dynamic requests, and a localized offline fallback. The custom Flutter bootstrap disables the legacy self-unregistering worker path.
- The first post-build contract test on that SHA failed because it treated any occurrence of `serviceWorkerSettings` in generated bootstrap metadata as an active Flutter loader option. The test has been narrowed to inspect only the arguments passed to `_flutter.loader.load()` and to detect an actual legacy worker registration.
- The correction is on `ef031d7a6e72e938088dfe6a6f14140ab89b4f98`. Its Governance Gate, Phase 1 Web/PWA CI, Functions/domain/economy regressions, security checks and exact-SHA Hosting gate are queued/pending; no PASS is claimed yet.
- The PWA worker and offline behavior remain subject to real browser/device acceptance in the canonical register. No physical-device result is inferred from CI.

## Follow-up correction — eliminate remaining assistant-directed isolation wording (18 December 2026)

The operative cloud-provider rule was further reconciled in the constitutional free-service policy and Article 70. Actual activation, connection and request acceptance remain subject to the provider's decision; TEST/Emulator is for contract/simulation scenarios that could incur cost without a real financial transaction, not an application-created switch to disable a real service. No assistant/application-created isolation or request/job blocker may be imposed merely because Billing, a payment method or free quota is required. The provider's actual refusal is recorded as evidence; financial upgrades or spend still require separate explicit Super Owner authorization. Paired Constitution/README commit: `64fb1a4f1867cc11d1a1e529daedfd6ed43aa4a7`; shared Git Blob SHA: `1c6c5aa3e14a5ce94f3ad3da5d9e78694e69166e`. Historical Issue #102 entries remain preserved.


## Current documentation and exact-SHA governance checkpoint — 18 December 2026

- Current `main` HEAD: `dbf941a536384ded9dac97b3f4f005b7f9dc72fc` — “Clarify deployment-action billing status versus provider service state”.
- Constitution and root `README.md` are byte-identical at Git Blob SHA `8631ea1d6cc0b073976bc7b35b533bd7cb73e006`.
- Article 76 documentation-only lab parity is synchronized: lab `main` currently contains the same complete Constitution and README at that same blob SHA; no lab engineering, source, tests, workflows, configuration or simulation was touched.
- The Constitution Governance Gate on exact SHA `dbf941a536384ded9dac97b3f4f005b7f9dc72fc` completed **PASS** (run [50295237424](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50295237424)).
- At this checkpoint, the remaining exact-SHA workflows are not all complete: Flutter lockfile validation, media scanner, Phase 1 Web/PWA CI, economy regression, domain regression and Dependency Security Audit are in progress; CodeQL is queued; Full Safe Functions Emulator Regression is pending. No global CI PASS, phase acceptance, deployment or provider activation is inferred from the Governance Gate alone.
- The policy now distinguishes provider service state from a proposed deployment action: `BLOCKED_COST_OR_BILLING` applies only to a new deployment/provisioning action that itself creates an unauthorized financial commitment. It is not a service state and must never be used to stop, isolate or disconnect a cloud service. Provider service states are recorded only from the provider's actual response.

This checkpoint supplements the superseding provider-authority rule above. Historical entries remain unchanged.


## Latest constitutional synchronization checkpoint — 18 December 2026

- Latest `main` SHA at this checkpoint: `df3eee5eaf4bc98e0ab002bb0e3c2d955bcdec6c`.
- Constitution and root README remain byte-identical at blob `87a547928398a9828dc73b1572ae4a5f41deed64`; the lab's two Article 76 documentation-only paths now match this exact content. No lab engineering or runtime activity was performed.
- The current amendment removes remaining wording that could be read as isolating a paid service or its financial component. TEST/Emulator is used to simulate/test cost-bearing scenarios without a real financial transaction or application-created service shutdown. The provider alone determines actual service provisioning, activation, request acceptance, refusal or stoppage.
- Governance Gate first attempt failed because the lab parity sync had not yet reached the lab branch when that runner queried it. After verifying exact parity, the failed job was re-run; attempt 2 is currently IN_PROGRESS (run [50295344739](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/50295344739)).
- Other exact-SHA workflows are still pending/in progress. No complete CI PASS, deployment or Phase 1 acceptance is claimed at this checkpoint.

Historical entries above remain unchanged.


## Final wording reconciliation checkpoint — 18 December 2026

- Current `main` SHA: `541028b3b80db5c5a004100b1e76a32128364020`; paired Constitution/README Git Blob SHA: `1d8f3b6980676e330288b5873c6ab199e34d14db`.
- Removed the remaining constitutional phrases that described paid operations/services as being “isolated” into TEST/Emulator. The Constitution now consistently states that TEST/Emulator is for contract/simulation scenarios without real financial transactions or application-created service shutdown; actual service activation, request acceptance, refusal or stoppage is the cloud provider's decision.
- Article 76 documentation-only lab parity is synchronized to the same Constitution/README content. Only the two expressly permitted documentation paths were updated in the lab.
- Governance Gate first attempt queried the lab before the latest documentation-only sync had propagated and failed on the old blob. After verifying exact parity, the failed job was re-run; the retry is pending/in progress. Other exact-SHA workflows remain pending/in progress. No complete CI PASS or deployment is claimed.

Historical evidence remains preserved.

