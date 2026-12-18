# دليل الحوكمة — X-MOOD PLATFORM

**المرجع الأعلى الحالي:** [الدستور الكامل — 10 ديسمبر 2026](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md)  
**معرف الإصدار:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`  
**الحالة:** دليل تنقل وتوضيح؛ ليس دستوراً موازياً ولا يضيف أو يغير أي مادة.

## الترويسة الدستورية الخاصة والتزامات القراءة والتحديث والصيانة

تتضمن الترويسة أحكام التطوير والبناء والاختبار على `main` والفصل بين التطوير والإنتاج وضوابط CI والاختبارات ومراحل العمل. وتضيف الأحكام 14 و15 التزاماً حاكماً بمطابقة جميع أعمال وسياسات ووثائق وأقسام وميزات المنصة للدستور كاملاً، وواجب الصيانة المستمرة والوقائية والتصحيحية للأكواد في المستودع الأساسي وحده، مع التجميد الكامل للمختبر، بما في ذلك التوثيق والمزامنة والقراءة والفحص والمراجعة والتشغيل. كما تم تعزيز المواد 8 و68 و69 و73 بنطاق الدستور والصيانة الهندسية ومراجعة المستودع الأساسي فقط، مع تعليق تدقيق المزامنة العابرة للمستودعين والمراجعة الدورية. تتكون النسخة النافذة من المواد المرقمة 1–82 والمادة 68 مكرر، وتُحفظ جميع المواد بنصوصها وترتيبها دون إعادة ترقيم أو حذف.

**آخر ختم دستوري محلي موثق:** 2026-12-14 14:06:45 Asia/Damascus (+03:00)
**حالة المزامنة العابرة للمستودعين:** `SUSPENDED_BY_SUPER_OWNER` — لا تُثبت المطابقة ولا تُستعلم عن المختبر.
**Git Blob SHA الحالي:** يُقرأ من ختم README الجذري عند كل Commit؛ لا تُكرر البصمة في هذا الفهرس لتجنب القيم القديمة.


## نقطة البدء الوحيدة

يجب على كل مطور بشري أو مساعد ذكاء اصطناعي أو CLI أو سكربت أو Workflow قراءة الدستور الكامل ذي المواد 1–82 والمادة 68 مكرر قبل أي عمل. ثم تُقرأ تعليمات [AGENTS.md](../../AGENTS.md)، وملف [README.md](../../README.md)، وسياسة [الحوكمة التنفيذية والمزامنة](EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md).

## المرجعيات التاريخية

الملفات التالية تحفظ كسجلات تاريخية أو أدلة مصدرية فقط، ولا تملك سلطة حاكمة مستقلة بعد دستور 10 ديسمبر 2026:
- دستور 9 ديسمبر 2026: `X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md`.
- قرارات Super Owner بتاريخ 9 ديسمبر المتعلقة بالبريد والبيومتري والشعار والتثبيت.
- سياسات وختم 8 ديسمبر المتعلقة بالهوية والمكافآت.
- `CURRENT_EXECUTIVE_BASELINE.md` و`DECISION_REGISTER.md` السابقان.
- الدساتير والرؤى والسجلات الأقدم الموجودة في `docs/` أو مجلدات `history/` و`_archive/`.

لا تُحذف السجلات التاريخية لمجرد قدمها؛ لكنها لا تُستخدم كتعليمات تنفيذية حالية عند تعارضها مع الدستور المعتمد.

## حالة المزامنة والحوكمة الحالية

- المستودع الأساسي وحده هو نطاق العمل على `main`؛ المختبر مجمّد بالكامل، ولا يُقرأ أو يُفحص أو يُحدّث أو تُزامن إليه وثائق أو تقارير.
- تدقيق المزامنة العابرة للمستودعين والمواضع الأربعة معلق بالحالة `SUSPENDED_BY_SUPER_OWNER`؛ لا يُحتسب PASS أو FAIL ولا تُصدر شهادة تطابق بين المستودعين.
- بعد كل Push إلى المستودع الأساسي، تُراجع جميع Workflows وJobs وSteps وLogs الناتجة عن Commit نفسه. تستمر فحوص الحوكمة المحلية ومطابقة الدستور وREADME بايتياً داخل المستودع الأساسي.
- فحص `.github/workflows/constitution-governance.yml` يتحقق من المواد 1–82 والمادة 68 مكرر، وترتيب أقسام المادة 79، وREADME المحلي وبصمة Git Blob وصلاحيات Workflows؛ ولا يستعلم عن المختبر.
- أي خطأ أو تعارض أو غموض أو موافقة ناقصة يوجب التوقف والرجوع إلى Super Owner.

## أدلة التنفيذ

التوثيق لا يثبت تنفيذ الميزة. يجب تسجيل نتائج Local وCI وEmulators وFirebase Emulator وLoad وPhysical وProduction بصورة منفصلة. لا يُعلن PASS دون دليل فعلي.


## Current documentation and legal alignment — 11 December 2026

- [Constitutional documentation and legal alignment audit](CONSTITUTIONAL_DOCUMENTATION_AND_LEGAL_ALIGNMENT_2026-12-11.md).
- [Canonical nomenclature and role catalog](../MAWADDA_CANONICAL_NOMENCLATURE_AND_ROLE_CATALOG_2026.md).
- [Contracts and governance register](../MAWADDA_CONTRACTS_AND_GOVERNANCE_REGISTER_2026.md).
- [Contract access and lifecycle governance](../LEGAL_CONTRACT_ACCESS_AND_LIFECYCLE_GOVERNANCE_2026.md).

Legacy filenames and archived report wording are evidence/path identifiers only, not current product identity or governing policy. The full constitution controls.


## Call provider and lifecycle policy

- [Call provider, participant limits, group/direct lock separation and lifecycle policy](../CALLS_PROVIDER_AND_LIFECYCLE_POLICY_2026.md). Article 39 embeds the exact current text; this historical policy is subordinate and must remain byte-identical to the embedded policy body.
- [Group-call engineering audit and remaining blockers](../GROUP_CALL_P0_ENGINEERING_AUDIT_2026-11-25.md).

## Current repository and approval policies

- [Deployment Approval and Repository Scope Policy](DEPLOYMENT_APPROVAL_POLICY.md).
- [Repository Scope, Documentation and Evidence Policy](DUAL_REPOSITORY_REPORTING_POLICY.md).
- [Platform Identity and Service Guide](VISION_AND_PLATFORM_GUIDE.md).

These policies are subordinate summaries. Article 76 keeps the lab fully frozen, including documentation and synchronization; Articles 67, 70 and 77 govern protected operations and non-production test boundaries.
