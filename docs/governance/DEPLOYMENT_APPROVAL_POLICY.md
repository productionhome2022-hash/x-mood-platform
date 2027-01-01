# X-MOOD PLATFORM — سياسة النشر والإصلاح والتنفيذ

**المرجع الدستوري الأعلى:** docs/governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2027-01-01-APPROVED-001.md
**معرّف الإصدار المعتمد:** X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20270101-APPROVED-001
**المستودع الأساسي:** productionhome2022-hash/x-mood-platform
**الفرع الوحيد:** main
**سجل التنفيذ:** GitHub Issue #102
**بيئة التشغيل:** Production الفعلية ومعرفاتها ومواردها الأصلية.
**مرجع الانتقال:** الاعتماد الدستوري مستقل عن الإذن بالتنفيذ والنشر والتفعيل والفوترة؛ يظل النشر BLOCKED إلى تحقق بوابات SHA نفسه والموافقات والتجميد وفق 21.1.17 و21.1.20. لا يفتح اعتماد الدستور وحده بوابة نشر أو بناء Native.

## 1. السلطة والنطاق
الدستور المعتمد والنافذ هو المرجعية العليا. تنفذ هذه السياسة أحكامه ولا تتقدم عليه. جميع التغييرات والبناء والاختبارات والإصلاحات والوثائق في المستودع الأساسي وعلى main فقط؛ لا فروع أو Pull Requests أو دمج فروع، ولا أعمال أو نقل أو مزامنة إلى مستودع بديل وفق الفقرة 1.5.15.

## 2. الإصلاح والبناء المتوازي
تُعطى الأولوية لإصلاح Web/PWA والواجهات وموقع الويب واختبار القبول المتجاوب. تؤجل تعديلات ملفات Android Native وiOS Native وأعمال الإصلاح والبناء والاختبار والتوقيع وإنتاج APK/AAB وiOS إلى ما بعد توثيق القبول وموافقة Super Owner الصريحة. يظل XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED غير مضبوط أو false حتى ذلك الحين. تستمر اختبارات Web/PWA على الأجهزة والمتصفحات الفعلية، ولا يستخدم ملف iOS المحلي غير المطابق للإعداد الرسمي لأي بناء Production.

تفتح أعمال Android Native في المرحلة الثانية فقط بعد القبول النهائي لـ Web/PWA والموافقة الصريحة؛ وتبقى iOS Native مجمدة إلى فتح المرحلة الثالثة وفق شروط الدستور وموافقة Super Owner. لا يعد التسجيل أو اعتماد النص أو تغيير سياسة إذناً للبدء أو التوزيع.

## 3. الهوية والإنتاج
تُحفظ المعرفات المثبتة: mawda-app-2026، 697303475139، Android 1:697303475139:android:0aad1a52d2276f273ed376، iOS registered 1:697303475139:ios:7be58cfe1ac9c4c23ed376، Web 1:697303475139:web:8869603bda6f1a3c3ed376، package/bundle com.mawdda.platform.app. معرف iOS الإنتاجي مثبت ولا يطلب مجدداً. ملف iOS plist المحلي الحالي يطابق معرفات التسجيل الإنتاجي غير السرية، لكن مفتاحه غير صالح للتشغيل؛ حالته BLOCKED ولا يستبدل بالإعداد الرسمي المحمي أو يعاد بناء iOS Production قبل فتح المرحلة الثالثة صراحةً وفق 15.8.3 و15.8.4. Storage Bucket ID غير مثبت. العنوان الرسمي العام الوحيد المستهدف هو `https://x-mood-platform.web.app`؛ حجز USER_SITE داخل مشروع الإنتاج لا يثبت النشر أو التشغيل، ولا يفعّل التحويل من الموقع الافتراضي قبل نجاح التحقق الحي والموافقة الصريحة وفق 15.2.3 و15.6.9.

## 4. بوابات النشر
اربط كل فحص بالـCommit SHA الجاري. يجب اكتمال كل Workflows الإلزامية بنتيجة success؛ أي failure أو cancelled أو pending أو skipped غير مبرر أو not run أو نتيجة مفقودة تمنع نشر المورد التابع. لا تنشر موارد غير متأثرة ولا تخمن معرف مورد. بعد النشر نفذ تحققاً حياً للموارد والمسارات المتأثرة وخطة رجوع مناسبة.

## 5. قرار المزود والإنفاق
قرار قبول الخدمة أو تفعيلها أو رفضها أو إيقافها يعود للمزود وفق شروطه. لا يفرض التطبيق عزلاً أو تعطيلًا لمجرد Billing أو بطاقة أو عدم توفر حصة مجانية. لا تحذف الميزة. لا تفعّل Billing أو خطة مدفوعة أو شراء أو إنفاق أو تغيير مورد محمي دون موافقة مستقلة صريحة من Super Owner.

## 6. سجل الإثبات
سجل في Issue #102: SHA وRun ID وJobs/Steps والسجلات وArtifact hashes وهوية المورد المنشور ونتائج التحقق الحي. احتفظ بالتعليقات والسجل التاريخي. لا تعلن PASS أو نشر أو قبول جهاز فعلي دون دليل مباشر.


## 7. Latest-source constitutional synchronization gate
Before every deployment or release decision, fetch the latest `main` commit and derive the approved release identifier, approval seal, chapter/article structure, and article sequence from the canonical Constitution. Do not hard-code a release identifier, chapter count, article count, or approval-article number in deployment logic or tests. Any constitutional change requires same-commit synchronization of this policy, AGENTS instructions, governance guide, execution policy, validators, release-contract tests, relevant GitHub Actions workflows, and the current operative-control block in Issue #102. A missing, stale, mismatched, or unverified dependent reference is FAIL/BLOCKED and must prevent release; it cannot be treated as a warning, skipped check, or historical exception. README.md is a product overview only and is excluded from constitutional synchronization (21.1.39–21.1.43). Historical records must be explicitly separated from the current operative-control block. Verify all required Actions runs on the exact SHA after the Issue #102 control block is updated.

## 8. Ordered execution lifecycle — mandatory stage gates

All routine engineering and release work follows one immutable order on the exact triggering commit SHA. Independent checks may run concurrently only inside the same stage after the preceding stage has passed. A later stage must never start while a required earlier stage is pending, failed, cancelled, missing, or tied to another SHA.

1. **Intake and scope review:** identify the request, affected platform surfaces/resources, constitutional constraints, acceptance criteria, rollback needs, and whether a separate Super Owner approval is required. No code, production, billing, or external mutation is implied by intake.
2. **Source and change review:** fetch latest `main`; inspect the exact diff, current Constitution, Issue #102 operative control block, dependent governance references, repository rules, and resource ownership. Reject work against stale source or a non-`main` branch.
3. **Preflight verification:** verify exact SHA, clean/consistent source inputs, lockfiles, toolchain pins, workflow syntax/contracts, required secrets/variables are present without printing their values, production identifiers, deployment target, resource dependency plan, and explicit approvals. Missing prerequisites are BLOCKED, not a test failure and never PASS.
4. **Static and policy verification:** run constitutional/governance validators, formatting/lint, type/static analysis, dependency/security checks, configuration/schema validation, and artifact contract definitions (generated-output checks occur after build) against the same immutable SHA.
5. **Build stage:** after required preliminary/static checks pass, build candidate outputs from the same SHA and locked dependencies, record immutable artifact checksums and provenance; Native remains frozen.
6. **Test stage:** run all required unit, widget, integration, emulator, security-rules, economy, media, and domain regression suites using the candidate outputs and exact SHA. Local isolated emulators use only verified production identifiers, never connect to live production, and do not replace real-device or live acceptance under 1.5.14. A failed suite blocks every later stage.
7. **Final governance, release readiness and authorization:** after all required tests pass, verify the tested artifact hashes, final constitutional compliance and acceptance evidence; re-check current main, exact named successful workflows, verified resource plan, rollback evidence and applicable explicit approvals. Any changed artifact requires repeated affected tests, final governance and readiness acceptance.
8. **Production deployment:** deploy only changed, approved, verified resources after readiness acceptance, respecting the freeze and dependency order. Hosting is the final production deployment step for Web/PWA. Disable emulator routing in the production artifact and connect only verified production resources. Never deploy a stale SHA or untested artifact.
9. **Post-deployment verification and closure:** verify live health, entry points, manifest, critical routes, affected service behavior and actual connection to every required live production resource; compare deployed source/artifact identity, execute authorized rollback if acceptance fails and record evidence in Issue #102. Final acceptance requires actual successful live verification, not merely readiness acceptance or deployment success.

### Execution coordination and retry rules

- Every CI workflow must test the immutable event SHA (`github.sha` or the originating `workflow_run.head_sha`), never a floating `main` checkout when reporting a result for a specific commit.
- Required validation workflows must use `cancel-in-progress: false`. A new commit may make an older run stale for release, but must not manufacture a cancellation result for an otherwise valid in-flight test. Release eligibility is independently restricted to the current `main` SHA.
- The release gate must use an explicit, version-controlled allowlist of required workflow names and inspect the latest run for each required name on the exact SHA. Missing, queued, in-progress, cancelled, skipped, timed-out, or failed required runs block release. Unrelated and optional workflows are excluded from the allowlist.
- Build begins only after the common preliminary/static-verification stage. Independent tests may run concurrently on the exact candidate outputs and SHA after the build; final governance, artifact acceptance and release authorization must pass before production deployment.
- A transient provider/runner/network failure may be retried on the same SHA after classifying the failure. Deterministic test, policy, source, configuration, or security failures must be fixed at their cause before rerun. Never auto-retry indefinitely, suppress logs, convert a failed result to success, or create a new commit merely to clear a red status.
- Workflow timeouts must be sized to the real suite; emulator setup and dependency installation should be bounded and cached where safe. A timeout is BLOCKED/FAIL with evidence, not a pass.
- Superseded SHA runs may finish and preserve evidence. They cannot publish, and their result cannot be substituted for the current `main` SHA.
- A skipped job is acceptable only when the resource plan proves that its stage/resource is genuinely unaffected. The release gate evaluates only the explicit required workflow list; deployment jobs separately enforce resource-specific dependencies.
- No workflow may combine source mutation, validation, artifact creation and production deployment in an uncontrolled single step. CI defaults to read-only; production mutation remains isolated in the final authorized deployment jobs.

## 9. GitHub Actions stage wiring

The workflow graph must implement the sequential lifecycle above (2.3.9 and 5.7). Existing named workflow evidence remains traceable; the legacy test-before-build graph is not compliant and must not authorize release until amended and verified on the exact SHA.

- Constitution Governance Gate remains the preliminary push-triggered entry point for main; it validates the canonical Constitution, active dependent references and Issue #102 current operative control.
- Dependency Security Audit, Flutter lockfile validation, CodeQL Static Security Analysis (read-only) and Execution Verification Gate must complete successfully on the originating exact SHA before candidate build.
- Build immutable candidate outputs from that SHA before the test stage. Web/PWA, economy, domain, media-scanner and full Functions emulator tests must verify the same source and applicable candidate outputs; Test Verification Gate must attest the named required suites and actual successful jobs.
- A mandatory final governance gate after the test stage validates constitutional alignment, exact tested artifact checksums, scope, current main, current Issue #102 control and required acceptance/approval evidence. The Firebase Hosting release workflow must consume that evidence and the tested artifacts, not an untested rebuild. Missing or stale evidence is BLOCKED.
- Deploy changed Firestore rules/indexes only after tested build, final governance and readiness authorization when affected; Hosting is the final Web/PWA production mutation. The only general product target is USER_SITE x-mood-platform (same production project/app), with https://x-mood-platform.web.app as the official URL. Legacy default-site redirect requires verified branded live operation and its own explicit approval; preserve required auth handlers. See 15.2.3 and 15.6.9.
- Manual and scheduled workflow runs are diagnostic evidence only; they cannot replace the exact push-triggered release pipeline. Native Android/iOS remain separately frozen until constitutional acceptance and explicit Super Owner approval.

## 10. الدورة التنفيذية العليا — ثماني خطوات وثمانية ضوابط

### دورة التنفيذ العليا — ثماني خطوات ملزمة

تسري هذه الدورة على كل مهمة تخص X-MOOD PLATFORM وتطبيقاتها ومستودعاتها وأعمال GitHub، وعلى المساعدين البشريين والآليين والوكلاء والأدوات والبرامج النصية وGitHub Actions التي تشارك في التخطيط أو التطوير أو البناء أو الإصلاح أو الاختبار أو التدقيق أو النشر. وهي دورة الإدارة العليا؛ وتبقى مراحل النشر التفصيلية ذات التسع مراحل أدناه تفصيلاً تنفيذياً لبواباتها ولا تلغيها.

1. **الاستلام والفحص الدستوري:** تسجيل الطلب والهدف والنطاق، وجلب أحدث `main` والدستور النافذ والسياسة وكتلة التحكم الحالية في Issue #102، وتحديد الصلاحيات والقيود. لا يبدأ التنفيذ من ذاكرة قديمة أو SHA متقادم.
2. **تحليل الأثر وخطة التنفيذ:** تحديد الملفات والتطبيقات والخدمات والموارد والاعتماديات المتأثرة، والسبب الجذري إن كان إصلاحاً، والمخاطر ومعايير القبول والاختبارات وخطة التراجع، وتحديد الموافقات المستقلة المطلوبة. لا يُفترض أن الطلب يجيز إنفاقاً أو تغيير مورد محمي أو نشراً إنتاجياً.
3. **اعتماد النطاق وفتح البوابات:** التحقق من أن كل خطوة مأذون بها دستورياً، وأن الموافقات اللازمة موجودة وصريحة ومحددة النطاق. عند الغموض أو التعارض أو غياب موافقة لازمة، يتوقف الجزء المتأثر ويُسجل BLOCKED قبل أي تغيير.
4. **التنفيذ على المصدر الوحيد:** تنفيذ التغيير الأدنى اللازم مباشرة على المستودع الأساسي وفرع `main` فقط، مع حفظ الهوية والمعرفات والبيانات والعقود القائمة، وعدم إنشاء فروع أو Pull Requests أو دمج أو إعادة كتابة للتاريخ.
5. **التحقق الساكن والحوكمي الأولي والأمني قبل البناء:** تشغيل مدققات الدستور والسياسات والمزامنة، وفحوص التنسيق والتحليل الثابت والاعتماديات والأمن والإعدادات والعقود على Commit SHA واحد. وأي تعارض أو مرجع تابع قديم أو إخفاق يمنع الانتقال إلى المرحلة التالية.
6. **البناء والاختبارات:** بناء المخرجات المرشحة للإصدار من Commit SHA نفسه بعد اجتياز بوابة التحقق الأولي، وتثبيت بصماتها ومصدرها؛ ثم تشغيل الاختبارات الوحدوية والتكاملية والانحدارية والأمنية والمحاكيات واختبارات المتصفحات والأجهزة الفعلية المطلوبة بحسب المرحلة. ولا تحل المحاكاة محل اختبار الجهاز الفعلي، ولا ينسب نجاح اختبار إلى SHA آخر. وتخضع جميع الاختبارات والمحاكيات المحلية حصراً للفقرة 1.5.14، باستخدام معرفات الإنتاج الحقيقية المعتمدة الخاصة بالمنصة وتطبيقاتها وخدماتها دون أي معرف بديل، مع عزل نقاط الاتصال المحلية ومنع الاتصال بموارد الإنتاج الحية أثناء المحاكاة. وتطبق دورة المحاكاة المحلية أثناء البناء والتطوير والإصلاح، ثم إنهاء توجيه المحاكاة عند النشر والاتصال بموارد الإنتاج الحية والتحقق من تشغيلها بعد النشر والقبول النهائي، وفق الفقرة 1.5.14 والمادة 5.7.
7. **التدقيق الحوكمي النهائي وجاهزية الإصدار والقبول والنشر الآلي المصرح:** بعد اجتياز جميع الاختبارات المطلوبة يُجرى التدقيق الحوكمي النهائي على SHA نفسه، ويُتحقق من بصمات المخرجات التي اختبرت ومصدرها ومعايير قبولها، ثم يعاد فحص أن SHA ما زال رأس `main` وأن كل بوابات الإصدار نجحت وأن موافقة النشر المستقلة موجودة حيث تلزم. ولا يعد أي بناء تحضيري قبولاً؛ وإذا تغيرت المخرجات أو بصماتها وجبت إعادة الاختبارات المتأثرة والتدقيق والقبول على المخرجات الفعلية قبل النشر. وينشر آلياً فقط المورد المتأثر والمحدد والمصرح به، وبترتيب اعتمادياته، دون تجاوز التجميد أو الموافقات أو البوابات المقررة. ويقتصر القبول في هذه المرحلة على قبول جاهزية الإصدار للنشر وفق أدلة الفحوص المطلوبة قبل النشر، دون ادعاء تحقق التشغيل الحي أو القبول النهائي الذي لا يتم إلا في المرحلة التالية وفق الفقرة 2.3.9.8 والمادة 5.7.
8. **التحقق اللاحق والتوثيق والإغلاق:** التحقق الحي من الموقع والخدمات والموارد والمسارات المتأثرة، ومقارنة النسخة المنشورة بـSHA وبصمة المخرج، والتحقق من التراجع عند الفشل، ثم تحديث منظومة التتبع التنفيذي والوثائق التابعة بالأدلة والحالة النهائية. ولا يغلق بند ولا يعلن اكتماله قبل هذا التحقق. ولا يثبت القبول النهائي للإصدار إلا بعد نجاح التحقق الحي اللاحق للنشر وإثبات عمل الموارد والخدمات والميزات المشمولة على النسخة المنشورة ذاتها وفق الفقرة 5.7.6، ولا يغني قبول جاهزية الإصدار السابق للنشر عن هذا التحقق.

### الضوابط الثمانية الحاكمة لكل خطوة

1. **سيادة الدستور:** الدستور النافذ هو المرجع الأعلى؛ لا تتجاوزه سياسة أو أداة أو Workflow. أي تعارض أو غموض أو نقص تفويض يوقف الجزء المتأثر ويحال إلى Super Owner.
2. **مصدر ومستودع وفرع واحد:** المستودع الأساسي و`main` فقط؛ لا فروع ولا Pull Requests ولا دمج فروع ولا نقل للعمل إلى مستودع بديل.
3. **إلزام جميع المشاركين:** تسري الدورة على كل مساعد ووكيل وأداة وتكامل وScript وWorkflow مشارك، لا على المنفذ الذي يكتب الكود فقط. يجب أن تعكس تعليمات الوكلاء والاختبارات والـWorkflows هذه القاعدة.
4. **عزل الأدلة بالـSHA:** كل فحص وبناء ومخرج ونشر مرتبط بالـCommit SHA الذي اختبره؛ لا تستخدم نتائج SHA قديم أو تشغيل متقادم لإثبات نجاح HEAD الحالي، ولا يسمح لتشغيل متقادم بالنشر.
5. **صدق الحالات والإثبات:** تستخدم الحالات PASS وFAIL وPENDING وBLOCKED وNOT RUN وSKIPPED وCANCELLED وIN_PROGRESS بحسب الواقع. لا PASS ولا اكتمال بلا دليل مباشر قابل للتحقق على SHA المطابق؛ وSKIPPED ليس نجاحاً.
6. **ترتيب البوابات ومنع السباق:** لا تبدأ مرحلة لاحقة قبل اجتياز السابقة؛ يسمح بالتوازي فقط للفحوص المستقلة داخل المرحلة نفسها. تُحترم الاعتماديات والتوقيت ومصدر الحدث، وتُمنع نتائج stale-SHA وrace conditions من فتح البوابات أو النشر.
7. **حماية الإنتاج والسلطة المالية:** لا Billing أو إنفاق أو خطة مدفوعة أو شراء أو تغيير IAM/Secrets/Signing/DNS/Bucket أو مورد محمي أو نشر عام أو تعديل بيانات حقيقية دون الموافقة المستقلة الصريحة المطلوبة دستورياً.
8. **سجل موحد ومزامنة قابلة للتدقيق:** Issue #102 هو سجل الاستمرارية والتحكم؛ تُحفظ تعليقاته التاريخية، وتُحدّث كتلة التحكم الحالية والأدلة وSHA وRun/Job/Step والنتائج. تُزامن السياسات وAGENTS والمدققات والاختبارات والـWorkflows المتأثرة، ولا يُمحى تاريخ أو يُعاد وصف إخفاق قديم على أنه نجاح حالي.


**التوافق مع بوابات النشر التفصيلية:** تبقى المراحل التسع الواردة في القسم 8 والربط الآلي في القسم 9 تفصيلاً تقنياً لبوابات الدورة العليا، ولا تنشئ مساراً موازياً أو تتجاوز أي خطوة من الخطوات الثماني. يجب أن يثبت كل Workflow وJob وStep المرحلة التي ينفذها، وSHA المصدر، وشرط النجاح السابق، وحالة الإيقاف عند فشل الشرط.


### نطاق الإصدار APPROVED-004

تخضع أهلية نشر الدفعات القابلة للفصل واستقلال نتائج فحوصها والتحقق الحي والقبول الفعلي للفقرات 2.3.9.7.1 و2.3.9.8.1 و5.2.3.1.1 و5.5.7 إلى 5.5.13 و5.7؛ لا يعطل إخفاق مستقل دفعة مستوفية لشروطها ولا تُسقط الاعتماديات أو البوابات المشتركة، ولا يفتح اعتماد الدستور في ذاته أي نشر برمجي أو فوترة أو مرحلة Native. وتطبق ضوابط Super Owner الخاصة في 17.3 خادمياً قبل الوصول السيادي.
