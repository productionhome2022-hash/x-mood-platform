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
