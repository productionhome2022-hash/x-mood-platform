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


## Mandatory eight-step execution governance for every agent and tool

### دورة التنفيذ العليا — ثماني خطوات ملزمة

تسري هذه الدورة على كل مهمة تخص X-MOOD PLATFORM وتطبيقاتها ومستودعاتها وأعمال GitHub، وعلى المساعدين البشريين والآليين والوكلاء والأدوات والبرامج النصية وGitHub Actions التي تشارك في التخطيط أو التطوير أو البناء أو الإصلاح أو الاختبار أو التدقيق أو النشر. وهي دورة الإدارة العليا؛ وتبقى مراحل النشر التفصيلية ذات التسع مراحل أدناه تفصيلاً تنفيذياً لبواباتها ولا تلغيها.

1. **الاستلام والفحص الدستوري:** تسجيل الطلب والهدف والنطاق، وجلب أحدث `main` والدستور النافذ والسياسة وREADME وكتلة التحكم الحالية في Issue #102، وتحديد الصلاحيات والقيود. لا يبدأ التنفيذ من ذاكرة قديمة أو SHA متقادم.
2. **تحليل الأثر وخطة التنفيذ:** تحديد الملفات والتطبيقات والخدمات والموارد والاعتماديات المتأثرة، والسبب الجذري إن كان إصلاحاً، والمخاطر ومعايير القبول والاختبارات وخطة التراجع، وتحديد الموافقات المستقلة المطلوبة. لا يُفترض أن الطلب يجيز إنفاقاً أو تغيير مورد محمي أو نشراً إنتاجياً.
3. **اعتماد النطاق وفتح البوابات:** التحقق من أن كل خطوة مأذون بها دستورياً، وأن الموافقات اللازمة موجودة وصريحة ومحددة النطاق. عند الغموض أو التعارض أو غياب موافقة لازمة، يتوقف الجزء المتأثر ويُسجل BLOCKED قبل أي تغيير.
4. **التنفيذ على المصدر الوحيد:** تنفيذ التغيير الأدنى اللازم مباشرة على المستودع الأساسي وفرع `main` فقط، مع حفظ الهوية والمعرفات والبيانات والعقود القائمة، وعدم إنشاء فروع أو Pull Requests أو دمج أو إعادة كتابة للتاريخ.
5. **التحقق الساكن والحوكمي والأمني:** تشغيل مدققات الدستور والسياسات والمزامنة، وفحوص التنسيق والتحليل الثابت والاعتماديات والأمن والإعدادات والعقود، على SHA واحد. أي تعارض أو مرجع تابع قديم أو إخفاق يمنع الانتقال.
6. **الاختبارات والقبول:** تشغيل الاختبارات الوحدوية والتكاملية والانحدارية والأمنية والمحاكيات واختبارات المتصفحات والأجهزة الفعلية المطلوبة بحسب المرحلة. لا تحل المحاكاة محل اختبار الجهاز الفعلي، ولا يُنسب نجاح اختبار إلى SHA آخر.
7. **البناء وجاهزية الإصدار والنشر المصرح:** بناء المخرجات من SHA نفسه وبعد اجتياز جميع الاختبارات المطلوبة، والتحقق من بصمات ومصدر المخرجات، ثم إعادة فحص أن SHA ما زال HEAD لـ`main` وأن كل بوابات الإصدار نجحت وأن موافقة النشر المستقلة موجودة حيث تلزم. يُنشر فقط المورد المتأثر والمحدد والمصرح به، وبترتيب اعتمادياته.
8. **التحقق اللاحق والتوثيق والإغلاق:** التحقق الحي من الموقع والخدمات والموارد والمسارات المتأثرة، ومقارنة النسخة المنشورة بـSHA وبصمة المخرج، والتحقق من التراجع عند الفشل، ثم تحديث Issue #102 والوثائق التابعة بالأدلة والحالة النهائية. لا يغلق بند ولا يعلن اكتمال قبل هذا التحقق.

### الضوابط الثمانية الحاكمة لكل خطوة

1. **سيادة الدستور:** الدستور النافذ هو المرجع الأعلى؛ لا تتجاوزه سياسة أو أداة أو Workflow. أي تعارض أو غموض أو نقص تفويض يوقف الجزء المتأثر ويحال إلى Super Owner.
2. **مصدر ومستودع وفرع واحد:** المستودع الأساسي و`main` فقط؛ لا فروع ولا Pull Requests ولا دمج فروع ولا نقل للعمل إلى مستودع بديل.
3. **إلزام جميع المشاركين:** تسري الدورة على كل مساعد ووكيل وأداة وتكامل وScript وWorkflow مشارك، لا على المنفذ الذي يكتب الكود فقط. يجب أن تعكس تعليمات الوكلاء والاختبارات والـWorkflows هذه القاعدة.
4. **عزل الأدلة بالـSHA:** كل فحص وبناء ومخرج ونشر مرتبط بالـCommit SHA الذي اختبره؛ لا تستخدم نتائج SHA قديم أو تشغيل متقادم لإثبات نجاح HEAD الحالي، ولا يسمح لتشغيل متقادم بالنشر.
5. **صدق الحالات والإثبات:** تستخدم الحالات PASS وFAIL وPENDING وBLOCKED وNOT RUN وSKIPPED وCANCELLED وIN_PROGRESS بحسب الواقع. لا PASS ولا اكتمال بلا دليل مباشر قابل للتحقق على SHA المطابق؛ وSKIPPED ليس نجاحاً.
6. **ترتيب البوابات ومنع السباق:** لا تبدأ مرحلة لاحقة قبل اجتياز السابقة؛ يسمح بالتوازي فقط للفحوص المستقلة داخل المرحلة نفسها. تُحترم الاعتماديات والتوقيت ومصدر الحدث، وتُمنع نتائج stale-SHA وrace conditions من فتح البوابات أو النشر.
7. **حماية الإنتاج والسلطة المالية:** لا Billing أو إنفاق أو خطة مدفوعة أو شراء أو تغيير IAM/Secrets/Signing/DNS/Bucket أو مورد محمي أو نشر عام أو تعديل بيانات حقيقية دون الموافقة المستقلة الصريحة المطلوبة دستورياً.
8. **سجل موحد ومزامنة قابلة للتدقيق:** Issue #102 هو سجل الاستمرارية والتحكم؛ تُحفظ تعليقاته التاريخية، وتُحدّث كتلة التحكم الحالية والأدلة وSHA وRun/Job/Step والنتائج. تُزامن السياسات وAGENTS والمدققات والاختبارات والـWorkflows المتأثرة، ولا يُمحى تاريخ أو يُعاد وصف إخفاق قديم على أنه نجاح حالي.



## Mandatory constitutional version identity lifecycle

Before every commit that changes the constitutional draft or, after adoption, the operative Constitution, run python3 scripts/refresh_constitutional_version.py --refresh on main. This refreshes the current version's creation date, last-modified date, revision identifier, date-bearing filename/path and active references. It must not rewrite the substantive constitutional text or historical records. The same rule applies after the draft is expressly adopted as the Constitution.

The push-triggered Constitutional Version Identity Gate must pass --self-test and --check. It validates the current path/header date against the actual commit date in Asia/Damascus and requires a new revision identifier whenever the document changes. Git history, prior blobs and prior commits remain immutable historical evidence. Never backdate, fabricate a commit timestamp, or treat a draft refresh as constitutional approval. Keep the existing operative Constitution and byte-identical README relationship unchanged until the new draft is explicitly adopted and a separately authorized transition is performed.
