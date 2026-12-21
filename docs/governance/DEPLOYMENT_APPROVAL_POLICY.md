# X-MOOD PLATFORM — سياسة النشر والإصلاح والتنفيذ

**المرجع الدستوري الأعلى:** docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md
**معرّف الإصدار المعتمد:** X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05
**المستودع الأساسي:** productionhome2022-hash/x-mood-platform
**الفرع الوحيد:** main
**سجل التنفيذ:** GitHub Issue #102
**بيئة التشغيل:** Production الفعلية ومعرفاتها ومواردها الأصلية.

## 1. السلطة والنطاق
الدستور المعتمد والنافذ هو المرجعية العليا. تنفذ هذه السياسة أحكامه ولا تتقدم عليه. جميع التغييرات والبناء والاختبارات والإصلاحات والوثائق في المستودع الأساسي وعلى main فقط؛ لا فروع أو Pull Requests أو دمج فروع.

## 2. الإصلاح والبناء المتوازي
تُعطى الأولوية لإصلاح Web/PWA والواجهات وموقع الويب واختبار القبول المتجاوب. تؤجل تعديلات ملفات Android Native وiOS Native وأعمال الإصلاح والبناء والاختبار والتوقيع وإنتاج APK/AAB وiOS إلى ما بعد توثيق القبول وموافقة Super Owner الصريحة. يظل XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED غير مضبوط أو false حتى ذلك الحين. تستمر اختبارات Web/PWA على الأجهزة والمتصفحات الفعلية، ولا يستخدم ملف iOS غير الإنتاجي لأي بناء Production.

## 3. الهوية والإنتاج
تُحفظ المعرفات المثبتة: mawda-app-2026، 697303475139، Android 1:697303475139:android:0aad1a52d2276f273ed376، iOS registered 1:697303475139:ios:7be58cfe1ac9c4c23ed376، Web 1:697303475139:web:8869603bda6f1a3c3ed376، package/bundle com.mawdda.platform.app. معرف iOS الإنتاجي مثبت ولا يطلب مجدداً. ملف iOS plist المحلي الحالي يشير إلى Non-Production؛ يؤجل استبداله وإعادة بناء iOS Production إلى ما بعد قبول Web/PWA وموافقة Super Owner. Storage Bucket ID غير مثبت.

## 4. بوابات النشر
اربط كل فحص بالـCommit SHA الجاري. يجب اكتمال كل Workflows الإلزامية بنتيجة success؛ أي failure أو cancelled أو pending أو skipped غير مبرر أو not run أو نتيجة مفقودة تمنع نشر المورد التابع. لا تنشر موارد غير متأثرة ولا تخمن معرف مورد. بعد النشر نفذ تحققاً حياً للموارد والمسارات المتأثرة وخطة رجوع مناسبة.

## 5. قرار المزود والإنفاق
قرار قبول الخدمة أو تفعيلها أو رفضها أو إيقافها يعود للمزود وفق شروطه. لا يفرض التطبيق عزلاً أو تعطيلًا لمجرد Billing أو بطاقة أو عدم توفر حصة مجانية. لا تحذف الميزة. لا تفعّل Billing أو خطة مدفوعة أو شراء أو إنفاق أو تغيير مورد محمي دون موافقة مستقلة صريحة من Super Owner.

## 6. سجل الإثبات
سجل في Issue #102: SHA وRun ID وJobs/Steps والسجلات وArtifact hashes وهوية المورد المنشور ونتائج التحقق الحي. احتفظ بالتعليقات والسجل التاريخي. لا تعلن PASS أو نشر أو قبول جهاز فعلي دون دليل مباشر.


## 7. Latest-source constitutional synchronization gate
Before every deployment or release decision, fetch the latest `main` commit and derive the approved release identifier, approval seal, chapter/article structure, and article sequence from the canonical Constitution. Do not hard-code a release identifier, chapter count, article count, or approval-article number in deployment logic or tests. Any constitutional change requires same-commit synchronization of the root README byte-for-byte, this policy, AGENTS instructions, governance guide, execution policy, validators, release-contract tests, relevant GitHub Actions workflows, and the current operative-control block in Issue #102. A missing, stale, mismatched, or unverified dependent reference is FAIL/BLOCKED and must prevent release; it cannot be treated as a warning, skipped check, or historical exception. Historical records must be explicitly separated from the current operative-control block. Verify all required Actions runs on the exact SHA after the Issue #102 control block is updated.

## 8. Ordered execution lifecycle — mandatory stage gates

All routine engineering and release work follows one immutable order on the exact triggering commit SHA. Independent checks may run concurrently only inside the same stage after the preceding stage has passed. A later stage must never start while a required earlier stage is pending, failed, cancelled, missing, or tied to another SHA.

1. **Intake and scope review:** identify the request, affected platform surfaces/resources, constitutional constraints, acceptance criteria, rollback needs, and whether a separate Super Owner approval is required. No code, production, billing, or external mutation is implied by intake.
2. **Source and change review:** fetch latest `main`; inspect the exact diff, current Constitution, README parity, Issue #102 operative control block, dependent governance references, repository rules, and resource ownership. Reject work against stale source or a non-`main` branch.
3. **Preflight verification:** verify exact SHA, clean/consistent source inputs, lockfiles, toolchain pins, workflow syntax/contracts, required secrets/variables are present without printing their values, production identifiers, deployment target, resource dependency plan, and explicit approvals. Missing prerequisites are BLOCKED, not a test failure and never PASS.
4. **Static and policy verification:** run constitutional/governance validators, formatting/lint, type/static analysis, dependency/security checks, configuration/schema validation, and generated-artifact contract checks against the same immutable SHA.
5. **Test stage:** run unit, widget, integration, emulator, security-rules, economy, media, and domain regression suites. Independent suites may execute in parallel after Stage 4. Tests must use local/emulator/non-production fixtures and must not mutate live production data. A failed suite blocks every later stage.
6. **Build stage:** build only after all required verification and test suites succeed. Build from the same SHA and locked dependencies. Produce immutable, checksummed artifacts and retain provenance linking each artifact to its source SHA. Web/PWA acceptance is the priority; Native build/release remains behind its separate constitutional acceptance and Super Owner gate.
7. **Release readiness and authorization:** re-check that the candidate SHA is still the current `main` head, all required named workflows have completed successfully on that exact SHA, the resource plan contains only verified targets, rollback evidence exists, and any operation-specific Super Owner approval is current and scoped. Optional, scheduled, manual, native-deferred, or unrelated workflows do not silently become release prerequisites.
8. **Production deployment:** deploy only changed, approved, verified resources. Deploy dependent resources in dependency order; do not deploy Firestore/other resources while a required application build is still running. Hosting is the final production deployment step for the Web/PWA release. Never deploy a stale SHA or an artifact without a matching provenance/checksum.
9. **Post-deployment verification and closure:** verify live health, expected entry points, manifest, critical routes and affected service behavior; compare deployed source/artifact identity; execute rollback if acceptance fails. Record exact SHA, workflow/run/job IDs, artifact hashes, resource targets, approval evidence, live checks, rollback status and final classification in Issue #102.

### Execution coordination and retry rules

- Every CI workflow must test the immutable event SHA (`github.sha` or the originating `workflow_run.head_sha`), never a floating `main` checkout when reporting a result for a specific commit.
- Required validation workflows must use `cancel-in-progress: false`. A new commit may make an older run stale for release, but must not manufacture a cancellation result for an otherwise valid in-flight test. Release eligibility is independently restricted to the current `main` SHA.
- The release gate must use an explicit, version-controlled allowlist of required workflow names and inspect the latest run for each required name on the exact SHA. Missing, queued, in-progress, cancelled, skipped, timed-out, or failed required runs block release. Unrelated and optional workflows are excluded from the allowlist.
- Run independent tests in parallel only after the common preflight/static-verification stage. Build begins only after the required tests pass. Production deployment begins only after the build and release-readiness gates pass.
- A transient provider/runner/network failure may be retried on the same SHA after classifying the failure. Deterministic test, policy, source, configuration, or security failures must be fixed at their cause before rerun. Never auto-retry indefinitely, suppress logs, convert a failed result to success, or create a new commit merely to clear a red status.
- Workflow timeouts must be sized to the real suite; emulator setup and dependency installation should be bounded and cached where safe. A timeout is BLOCKED/FAIL with evidence, not a pass.
- Superseded SHA runs may finish and preserve evidence. They cannot publish, and their result cannot be substituted for the current `main` SHA.
- A skipped job is acceptable only when the resource plan proves that its stage/resource is genuinely unaffected. The release gate evaluates only the explicit required workflow list; deployment jobs separately enforce resource-specific dependencies.
- No workflow may combine source mutation, validation, artifact creation and production deployment in an uncontrolled single step. CI defaults to read-only; production mutation remains isolated in the final authorized deployment jobs.

## 9. GitHub Actions stage wiring

The operational workflow graph implements the lifecycle above as follows:

- `Constitution Governance Gate` is the single push-triggered entry point for `main`. It validates the constitutional source, repository parity, current operative Issue #102 control block and exact commit.
- `Dependency Security Audit`, `Flutter lockfile validation`, and `CodeQL Static Security Analysis (read-only)` are triggered only after that governance workflow completes. Each checks out the originating `workflow_run.head_sha`.
- `Execution Verification Gate` waits for all three static-verification workflows started after the triggering Governance Gate event to finish successfully. It scopes evidence by the triggering gate timestamp, checks actual jobs, and fails closed on missing, failed, cancelled, skipped or timed-out checks. It does not start downstream tests for a superseded SHA.
- Web/PWA, economy, domain, media-scanner and full Functions emulator tests are triggered only after `Execution Verification Gate` succeeds. They may run concurrently because they are independent, read-only/emulator test suites and share one immutable source SHA.
- `Test Verification Gate` is the single handoff after the test stage. It scopes its evidence to test runs started after the triggering Execution Verification Gate event, waits for all five suites, verifies actual successful jobs, and rechecks that the SHA remains current `main` before it succeeds.
- The Firebase Hosting release workflow is triggered only by `Test Verification Gate`, not by every prerequisite completion. It verifies the exact triggering Test Verification Gate run directly by run ID and checks that run's actual jobs; its compact prerequisite allowlist separately checks the direct-push Constitution Governance Gate. The Test Verification Gate attests that static verification and all five test suites passed on the current SHA. This avoids ambiguous lookup of workflow-run event source SHAs, repeated release-gate executions and noisy skipped/cancelled notifications while retaining fail-closed release authorization.
- Only after the complete test stage passes does the release workflow build the immutable Web/PWA artifact. Changed Firestore rules/indexes deploy only after the Web/PWA build succeeds when that build is affected; Hosting deploy follows the Firestore stage and is the final Web/PWA production mutation.
- Manual and scheduled workflow runs are diagnostic evidence only; they cannot substitute for the exact push-triggered release pipeline. Native Android/iOS workflows remain separately gated by the constitutional Web/PWA acceptance and Super Owner approval.
