> **CURRENT OWNER DIRECTIVE — 20 DECEMBER 2026:** All work, including engineering, documentation, review, testing and governance synchronization, is restricted to the primary repository `productionhome2022-hash/x-mood-platform` on `main` and the approved production environment. No branch, Pull Request, lab repository, alternate repository, lab read, lab query, lab synchronization or lab modification is authorized. All prior `DOCS_ONLY_STANDING_EXCEPTION` language is historical and superseded. Current status: `PRIMARY_MAIN_ONLY_NO_LAB_ACCESS`.

---

# XMODE PLATFORM — Deployment, Repair and Execution Policy

**Status:** Current subordinate policy — operative 18 December 2026.  
**Supreme authority:** `XMODE-SUPREME-GOVERNANCE-20261220-82ARTICLES-FINAL`.  
**Operational record:** GitHub Issue #102.  
**Primary repository:** `productionhome2022-hash/x-mood-platform`, branch `main`.

## 1. Authority and scope

This policy implements, and never overrides, Articles 67, 68, 68 bis, 76, 77, 79 and 82. Where any older clause in this file or another subordinate document requires repeated manual deployment approval, prohibits authorized Phase 1 Web/PWA physical-device testing, or suspends the Article 76 documentation-only exception, the current Constitution and this operative policy prevail.

All engineering, code changes, repairs, builds, tests, security remediation and engineering documentation occur only in the primary repository on `main`.

The lab repository `productionhome2022-hash/x-mood-5000-simulation-lab` remains frozen for all engineering, builds, tests, workflows, configuration, simulation and all files other than the exact two Article 76 documentation paths: the complete Constitution file and root README. Only those two paths and the Git metadata needed to verify/synchronize their identical Git Blob SHA may be read or updated. No other lab path or resource may be accessed.

## 2. Continuous repair-to-release lifecycle

For each repair or implementation cycle:

1. Read the complete current Constitution from primary `main`; verify version, commit SHA, Git Blob SHA, byte count and current Damascus seal.
2. Record current HEAD, parent SHA, timestamp, commit message, exact changed-path inventory and pre-change recovery point.
3. Identify root cause and all affected components, dependencies, interfaces and data contracts. Do not stop at the visible symptom.
4. Implement the correction through every affected layer: UI/client, API, Functions/backend, data models, rules/permissions, storage, lifecycle, integrations, economy/settlement, monitoring and tests as applicable.
5. Run narrow unit/contract tests first, then all safe and applicable integration, emulator, security, regression, governance, dependency, CodeQL, build and artifact checks. Preserve independent tracks in parallel; block only dependent work.
6. Review every workflow triggered by every Push to primary `main`, correlating Run, Job, Step, logs and conclusion to the exact same Commit SHA. A queued, pending, skipped, cancelled, failed, missing or stale-SHA check is never PASS.
7. After all required gates on the exact SHA complete successfully, automatically deploy only changed/dependency-affected existing resources that have authoritative identity, verified environment, confirmed free/non-billable cost status, safe resource plan and rollback evidence, under the standing Article 67 authorization. No repeated manual approval is required for each eligible repair batch. The explicit rule is: no repeated manual approval per eligible repair batch, provided every exact-SHA gate and Article 67 eligibility condition is satisfied.
8. Immediately verify live health, routes, authentication, rules, schemas, integrations and deployed artifact identity; bind evidence to SHA, workflow/job/step and deployment ID.
9. Record the factual checkpoint in Issue #102: previous/current SHA, changed paths, tests and exact results, deployment plan and result, open blockers, next action and prohibited operations. Never rewrite historical outcomes.

## 3. Complete resource inventory and dependency-aware release

Every release planner must inventory changed and dependency-affected resources, where configured and existing:

- Firebase Hosting and Web/PWA.
- Cloud Functions.
- Firestore rules and indexes.
- Realtime Database rules/migrations where an existing configured target is verified.
- Firebase Storage rules and existing bucket configuration.
- Authentication providers and templates.
- App Check and reCAPTCHA.
- Firebase Cloud Messaging.
- Scheduled jobs and task queues.
- Cloud Run and other configured Google Cloud APIs/services.
- Cloudflare Worker code and integrations where an existing target is authoritatively verified.
- Platform-owned advertising/call providers and all application/data contracts they affect.

For every resource, record exact resource ID, project, environment, source path, dependency, cost class, tests, deployment action, rollback/migration plan and authorization. Deploy only the changed/dependency-affected existing target. Do not invent IDs, create substitute resources or deploy unchanged/unrelated targets. Unknown IDs are `BLOCKED_UNKNOWN_RESOURCE_ID`.

Deploy in dependency-safe order, with compatibility and rollback evidence. A failed prerequisite blocks only its dependent resource set; independent eligible free resources continue. If an atomic dependent release cannot be guaranteed, fail closed for that set rather than partially deploying it.

## 4. Cost, identity and protected-operation controls

Preserve the existing Production project and identifiers, including `mawda-app-2026`. Use authentic Production identities for free services available within the provider's actual plan and quota. Use TEST/Emulator for contract and simulation tests without real financial transactions; do not substitute TEST for a free live integration that the provider permits.

The cloud provider alone decides whether a service may be provisioned, activated, accept requests, be refused or be stopped under the account plan, billing state, payment-method requirements, region and quota. Do not impose an assistant/application-created service isolation, circuit breaker, request/job blocker or disconnection solely because billing, card or free-quota requirements are detected. Record the provider's actual response and status. `BLOCKED_COST_OR_BILLING` applies only to a proposed new deployment/provisioning action that would itself create financial spend or commitment and lacks separate authorization; it is not a runtime service state and must never shut down or disconnect an existing cloud service.

Do not bypass provider terms or enable Billing/Blaze, add a payment method, purchase paid SKUs/plans, incur charges or exceed quotas without separate explicit Super Owner authorization. Absence of a payment card does not prove billing is disabled. If a proposed deployment would create a financial commitment without that authorization, do not initiate that financial operation; record the deployment-action blocker separately from the provider's actual service state.

The standing Article 67 authorization covers automatic deployment to verified existing eligible resources after all exact-SHA gates succeed. It does not authorize:
- IAM, secrets, signing-key or certificate changes.
- Billing/Blaze, paid services, paid SKUs, purchases, charges or quota overruns.
- Destructive or irreversible production data/schema migrations.
- Real-member data, account, wallet or balance changes.
- Protected Bucket, DNS, Zone, Routes, Tunnel or Cloudflare account settings.
- New resource creation, unknown targets, public Android/iOS native releases or store publication.
These operations remain blocked or require the precise independent authority specified by the Constitution. Do not stop unrelated free/non-billable work because one operation is blocked.

## 5. Phase order and device testing

- **Phase 1:** unified Web/PWA only as a build target. Real-browser and physical-device acceptance on Android and iOS/iPadOS, plus desktop/tablet browsers, is required and authorized using synthetic isolated accounts and verified free/non-billable services. This is Web/PWA testing, not Native testing.
- **Phase 2:** Android Native build/sign/release and the deferred private 45-day APK trial only after formal Phase 1 acceptance under Article 71.
- **Phase 3:** iOS Native only after Android acceptance and Apple registration/signing readiness.

The website and installed PWA are one application sharing source, APIs, backend, identity/UID, sessions, databases, authorization and data contracts. Switching surfaces must not create duplicate accounts, profiles or wallets. CI success does not replace physical-device/browser evidence.

## 6. Visual and functional acceptance of the owner references

The four approved AR/EN/FR/ES visual references define the landing/login composition: top identity/navigation/language/theme strip; full original logo and exact tagline; cinematic city/people/globe scene; distinct visible authentication panel and actions; platform options; legal/support links; bottom feature strip. Preserve RTL/LTR and responsive hierarchy.

The automatic PWA notice must be compact, non-modal and dismissible and must never obscure login fields, submit/register/guest/reset actions, distribution controls or legal/support links. A widget existing in source does not prove that it is visible or usable.

Terms and Support are not complete until an approved legal source and a real permissioned support/contact journey exist. Do not invent legal text, contact addresses or fake buttons. Owner-provided screen recordings must be reviewed frame-by-frame and converted into reproducible regression cases. If video files are not accessible, record `VIDEO_EVIDENCE_NOT_AVAILABLE`; do not claim they were reviewed.

**حالة دليل Super Owner الحالي — 18 ديسمبر 2026:** `VIDEO_EVIDENCE_AVAILABLE`. ملفات الأدلة متاحة ومراجعة: أربع لقطات تشغيلية `350435.jpg`, `350493.jpg`, `350494.jpg`, `350495.jpg`، وتسجيلان `350497.mp4` (346 frames) و`350496.mp4` (216 frames)، بإجمالي 562 إطاراً تمت مراجعتها بصرياً. المساحة الرمادية الكبيرة داخل لوحة الدخول مؤكدة في الصور والتسجيلين؛ سببها الجذري لم يُثبت بعد، وتظل `OPEN / NOT PASS`. لا تُستخدم حالة `VIDEO_EVIDENCE_NOT_AVAILABLE` لهذه المرفقات الحالية، مع بقاء الشرط العام صالحاً لأي ملف آخر يتعذر الوصول إليه.

## 7. Repository, documentation and history integrity

Constitution and root README in the primary repository must remain byte-identical, with the same Git Blob SHA. Every approved constitutional/governance change must update both in one commit, update the Damascus seal, and update Issue #102 with exact evidence.

Under Article 76, the lab's only standing exception is the exact Constitution path and root README plus Git metadata necessary to verify identical blob/content. No other lab files, code, tests, workflows, configuration or reports may be accessed or changed.

Preserve all historical failures, cancellations, old seals and prior evidence exactly as they occurred. Add supersession/current-control banners rather than rewriting dated historical bodies. Never report PASS without the evidence specified by the Constitution.

## 8. Required status vocabulary

Use `PASS`, `FAIL`, `PENDING`, `CANCELLED`, `SKIPPED`, `NOT RUN`, `BLOCKED`, `BLOCKED_COST_OR_BILLING`, `BLOCKED_UNKNOWN_RESOURCE_ID` and `VIDEO_EVIDENCE_NOT_AVAILABLE` precisely. Never collapse these states or infer success from source presence, a queued workflow, a skipped deployment job or a successful build alone.
