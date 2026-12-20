> **CURRENT OWNER DIRECTIVE — 20 DECEMBER 2026:** All work, including engineering, documentation, review, testing and governance synchronization, is restricted to the primary repository `productionhome2022-hash/x-mood-platform` on `main` and the approved production environment. No branch, Pull Request, lab repository, alternate repository, lab read, lab query, lab synchronization or lab modification is authorized. All prior `DOCS_ONLY_STANDING_EXCEPTION` language is historical and superseded. Current status: `PRIMARY_MAIN_ONLY_NO_LAB_ACCESS`.

---

# XMODE PLATFORM — Article-by-Article Implementation Traceability

**Governing constitution:** `XMODE-SUPREME-GOVERNANCE-20261220-82ARTICLES-FINAL`  
**Scope:** Complete header, preliminary provisions, Articles 1–82, Article 68 bis, all integrated decisions and the approval record.  
**Review baseline:** 2026-12-14 17:41:00 Asia/Damascus (+03:00)  
**Primary:** `productionhome2022-hash/x-mood-platform` — `main`. **Lab:** engineering, testing, builds, workflows, configuration and all non-exempt files remain frozen under Article 76. **Standing documentation-only exception:** read/synchronize only the complete Constitution file and root `README.md`, plus Git Blob/Commit/Branch metadata needed to verify parity. **Cross-repository status:** `DOCS_ONLY_STANDING_EXCEPTION`.

This register tracks evidence; it does not replace or shorten the Constitution. Every article must be mapped to current code, data contracts, permissions, user-facing behavior, policies, documents and tests. A source reference or unrelated green Workflow is not proof. PASS requires exact paths, Commit SHA, test/run evidence and relevant logs. Owner-only decisions and protected operations remain BLOCKED without approval.

## Article coverage register

**Current Article 72/76/79 synchronization rule — 18 December 2026:** The four constitutional positions are the primary Constitution, primary root README, lab Constitution and lab root README only. No additional lab README or file is included in the Article 76 exception. The two-file lab check is active as `DOCS_ONLY_STANDING_EXCEPTION` and is verified by byte equality and Git Blob SHA.

| Article | Constitutional heading | Current state |
|---|---|---|
| 1 | المادة 1 — السلطة السيادية المطلقة لـ Super Owner | OPEN — article-by-article implementation and evidence review pending |
| 2 | المادة 2 — التوقف الفوري والرجوع إلى Super Owner عند أي خطأ أو تعارض أو عدم رضا | OPEN — article-by-article implementation and evidence review pending |
| 3 | المادة 3 — إلزام Gemini وChatGPT وCodex وجميع الأدوات والمطورين وكيفية التنفيذ | OPEN — article-by-article implementation and evidence review pending |
| 4 | المادة 4 — قاعدة التوقيت الحاكمة (توقيت دمشق للتحديث والتوثيق وUTC للخادم الداخلي) | OPEN — article-by-article implementation and evidence review pending |
| 5 | المادة 5 — الدستور الحي والتحديث اليومي والساعي واللحظي لمنع التراجع وعدم التعارض | OPEN — article-by-article implementation and evidence review pending |
| 6 | المادة 6 — الارتباط المباشر والختم المرفق لكل عمل أو أمر على المستودعين | OPEN — article-by-article implementation and evidence review pending |
| 7 | المادة 7 — تحديث وتوافق جميع الوثائق والسياسات والدساتير والمواد التوثيقية السابقة | OPEN — article-by-article implementation and evidence review pending |
| 8 | المادة 8 — الغرض من الدستور ونطاقه | OPEN — article-by-article implementation and evidence review pending |
| 9 | المادة 9 — الاسم الرسمي والهوية الاسمية | OPEN — article-by-article implementation and evidence review pending |
| 10 | المادة 10 — المرجعية العليا وترتيب الأولوية | OPEN — article-by-article implementation and evidence review pending |
| 11 | المادة 11 — صلاحيات Super Owner التفصيلية | OPEN — article-by-article implementation and evidence review pending |
| 12 | المادة 12 — المحظورات والالتزام بأوامر Super Owner | OPEN — article-by-article implementation and evidence review pending |
| 13 | المادة 13 — الأدوار والصلاحيات | OPEN — `platform-role-identities.ts` defines canonical IDs and capacities, and the Media Admin specialized-grant path exists; no owner-only formal Admin (`platform_admin`) assignment/revocation lifecycle or server-enforced Admin permission catalogue was found. Legal-supervisor grants are not yet bound to a verified formal Admin/Media Admin identity. |
| 14 | المادة 14 — المرجع التاريخي المؤسس بتاريخ 4 ديسمبر 2026 | OPEN — article-by-article implementation and evidence review pending |
| 15 | المادة 15 — معالجة وثائق 6 و7 ديسمبر 2026 | OPEN — article-by-article implementation and evidence review pending |
| 16 | المادة 16 — وحدة الاسم والشعار | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 17 | المادة 17 — تكوين حرفي OO | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 18 | المادة 18 — تطبيق الهوية | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 19 | المادة 19 — المشهد السينمائي الأصلي | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 20 | المادة 20 — أنظمة المظهر ومراجع الملفات | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 21 | المادة 21 — سجل أصول الهوية والمرفقات | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 22 | المادة 22 — الخطوط والألوان والمؤثرات | PARTIAL — source/assets and selected regressions reviewed; full visual proof open |
| 23 | المادة 23 — شاشة الدخول الخارجية | IN_PROGRESS — current source includes the pre-auth top-navigation strip, distribution controls within the login Form, and five bottom feature labels. The horizontal feature strip was changed on `f6804f3476a78a4015afd2e6c667fca88ff2c589` from a lazy `ListView.separated` to a horizontally scrollable `Row` so all five labels are built and test-discoverable; exact-SHA CI is pending. The recorded runtime grey login-card region remains OPEN with root cause NOT IDENTIFIED; Terms and verified pre-auth Support/Admin journey remain OPEN. No visual/device acceptance is claimed. |
| 24 | المادة 24 — إنشاء الحساب والتحقق من البريد | OPEN — article-by-article implementation and evidence review pending |
| 25 | المادة 25 — الانتقال بعد الدخول | IN_PROGRESS — authenticated shell retains the central stage while bottom-tab and side-navigation destinations are switched into that stage; end-to-end member/guest route proof remains open |
| 26 | المادة 26 — الشريط العلوي Top Bar | IN_PROGRESS — notification and safety actions route into the authenticated central stage; complete icon-by-icon reference matching and permission matrix remain open |
| 27 | المادة 27 — الشريط السفلي Bottom Bar | IN_PROGRESS — existing four functional destinations now select content in the persistent central stage instead of pushing replacement routes; reference visual proof remains open |
| 28 | المادة 28 — القائمة الجانبية Side Navigation | IN_PROGRESS — side-navigation selections now load into the central stage and the drawer closes; full role/guest permission verification remains open |
| 29 | المادة 29 — المسرح المركزي والتوزيع | IN_PROGRESS — central stage now hosts selected tab and side-navigation screens inside the authenticated shell; full cinematic-frame and device-matrix validation remains open |
| 30 | المادة 30 — اللغات والاتجاهات | OPEN — article-by-article implementation and evidence review pending |
| 31 | المادة 31 — الأجهزة والتجاوب والتكيف الشامل | OPEN — article-by-article implementation and evidence review pending |
| 32 | المادة 32 — النطاق الرسمي بوابة التوزيع المركزية | OPEN — article-by-article implementation and evidence review pending |
| 33 | المادة 33 — Android APK: قمة الحرفية في البناء والتوقيع والتنزيل وتأجيل Google Play | OPEN — article-by-article implementation and evidence review pending |
| 34 | المادة 34 — PWA والتثبيت كتطبيق مستقل والنافذة التلقائية على جميع الأجهزة | PARTIAL — automatic accessible localized panel implemented; PWA contract, Flutter Analyze/tests and Web build passed on SHA 2881919ec70274a0bd204237163f429ca9adbcb2; browser runtime matrix NOT RUN |
| 35 | المادة 35 — iOS: قريباً ثم الإحالة الذكية إلى PWA والتثبيت على سطح المكتب أو الشاشة الرئيسية | OPEN — article-by-article implementation and evidence review pending |
| 36 | المادة 36 — بوابة الجودة وتجربة التنزيل والتثبيت والتكيف الشامل | PARTIAL — exact-SHA Web/PWA CI/build contracts pass on recorded SHAs; four runtime captures and both owner videos (562 frames) reviewed; grey login region confirmed but runtime owner/root cause, fix and regression remain OPEN; fixed-bottom PWA notice may overlap short viewports; real browser/device matrix and four-language visual acceptance remain NOT RUN/OPEN |
| 37 | المادة 37 — Guest Login | OPEN — article-by-article implementation and evidence review pending |
| 38 | المادة 38 — أنواع المحادثات والغرف | OPEN — article-by-article implementation and evidence review pending |
| 39 | المادة 39 — المكالمات الصوتية والمرئية | OPEN — Flutter currently creates one RTCPeerConnection per remote UID (peer-to-peer mesh); getCallIceConfiguration returns public Google STUN plus optional TURN, while the SFU media-plane readiness contract is not wired into the client call transport. The emulator provider callback records signed usage events but is not an SFU transport. Provider-backed SFU integration remains open. Group-call settlement helper is not connected to the active lifecycle and billing remains disabled. |
| 40 | المادة 40 — التواصل مع الإدارة والدعم | OPEN — article-by-article implementation and evidence review pending |
| 41 | المادة 41 — العملة الداخلية | OPEN — article-by-article implementation and evidence review pending |
| 42 | المادة 42 — العملات المحلية للدول | OPEN — article-by-article implementation and evidence review pending |
| 43 | المادة 43 — جدول الدول والعملات | OPEN — article-by-article implementation and evidence review pending |
| 44 | المادة 44 — الأسعار والقيم والمدد | OPEN — article-by-article implementation and evidence review pending |
| 45 | المادة 45 — المحفظة والسجلات | OPEN — article-by-article implementation and evidence review pending |
| 46 | المادة 46 — المبادئ العامة | OPEN — article-by-article implementation and evidence review pending |
| 47 | المادة 47 — مكافآت الحضور الساعي واليومي والأسبوعي | OPEN — article-by-article implementation and evidence review pending |
| 48 | المادة 48 — مكافآت مشاهدة الإعلانات التجارية العادية | OPEN — article-by-article implementation and evidence review pending |
| 49 | المادة 49 — مكافآت مشاهدة الإعلانات المميزة | OPEN — article-by-article implementation and evidence review pending |
| 50 | المادة 50 — التحقق الإلزامي من البريد الإلكتروني وتجديده ومكافآته وإنفاذ انتهاء الصلاحية | OPEN — article-by-article implementation and evidence review pending |
| 51 | المادة 51 — التوثيق البيومتري الاختياري وتجديده ومكافآته | BLOCKED — backend currently exposes only the Arabic phrase; approved EN/FR/ES equivalents and locale-bound phrase versions are missing; requires Super Owner-approved text/versioning |
| 52 | المادة 52 — المنح والهدايا والمكافآت الأخرى | OPEN — article-by-article implementation and evidence review pending |
| 53 | المادة 53 — المتاجر | OPEN — article-by-article implementation and evidence review pending |
| 54 | المادة 54 — الهدايا | OPEN — article-by-article implementation and evidence review pending |
| 55 | المادة 55 — Media Workspace | OPEN — article-by-article implementation and evidence review pending |
| 56 | المادة 56 — Watch Ads | OPEN — article-by-article implementation and evidence review pending |
| 57 | المادة 57 — مشغل الإعلان | OPEN — article-by-article implementation and evidence review pending |
| 58 | المادة 58 — أمن الوسائط والإعلانات المرفوعة | OPEN — article-by-article implementation and evidence review pending |
| 59 | المادة 59 — مركز العقود | BLOCKED — four-seat legal-supervisor grant vocabulary/capacity exists, but contract access remains owner-only; no delegated view/download/send callables or formal Admin/Media Admin identity proof are wired. |
| 60 | المادة 60 — Digital Technology & Software Services | OPEN — article-by-article implementation and evidence review pending |
| 61 | المادة 61 — حماية البيانات والخصوصية | OPEN — article-by-article implementation and evidence review pending |
| 62 | المادة 62 — صلاحيات Super Owner والاطلاع على المحادثات | OPEN — article-by-article implementation and evidence review pending |
| 63 | المادة 63 — استعادة الحساب وكلمات المرور | OPEN — article-by-article implementation and evidence review pending |
| 64 | المادة 64 — العقوبات والحظر | OPEN — graduated warning/ban enforcement, identity-evidence thresholds, appeal/review and audit coverage require exact-source implementation review; capacity telemetry is not an Article 64 requirement. |
| 65 | المادة 65 — أمن الملفات والوسائط والوظائف الحقيقية | OPEN — file/media isolation, validation, server-side financial operations and real-function coverage require full path-by-path proof; sticker lifecycle is a separate feature gap subject to Article 65 security controls. |
| 66 | المادة 66 — حدود الإنفاق والتنبيهات | OPEN — article-by-article implementation and evidence review pending |
| 67 | المادة 67 — الموافقات المستقلة للنشر والإنتاج والفوترة | PARTIAL — standing automatic release authorization is embedded; only verified existing non-billable changed resources may deploy after all exact-SHA gates; paid/unknown/protected resources remain BLOCKED; resource-by-resource deployment coverage remains OPEN |
| 68 | المادة 68 — قواعد التنفيذ الهندسي ومراجعة Workflows | IN_PROGRESS — parallel repair/build/test/release and exact-SHA evidence requirements are embedded; subordinate policy reconciliation and end-to-end resource deployment coverage are being corrected |
| 68 مكرر | المادة 68 مكرر — الإلزام الشامل بتشغيل جميع اختبارات وفحوص GitHub المتاحة دون استثناء اختياري | OPEN — push-triggered evidence for `558236825d49fa2d0e19b238dfd50a44e4309870` reviewed: 8 workflow runs, 11 jobs and all reported steps succeeded; a complete inventory and execution review of every available manual/dispatch workflow and check remains pending. |
| 68مكرر | المادة 68 مكرر — الإلزام الشامل بتشغيل جميع اختبارات وفحوص GitHub المتاحة دون استثناء اختياري | OPEN — article-by-article implementation and evidence review pending |
| 69 | المادة 69 — سياسة الفروع والمستودعات | OPEN — article-by-article implementation and evidence review pending |
| 70 | المادة 70 — الاختبارات والمحاكاة والحظر أثناء التطوير | OPEN — article-by-article implementation and evidence review pending |
| 71 | المادة 71 — ترتيب المراحل قبل الإنتاج | OPEN — article-by-article implementation and evidence review pending |
| 72 | المادة 72 — توحيد الوثيقة في المواضع الأربعة | OPEN — article-by-article implementation and evidence review pending |
| 73 | المادة 73 — مراجعة الأعمال والوثائق السابقة | OPEN — article-by-article implementation and evidence review pending |
| 74 | المادة 74 — الختم المرجعي وتاريخ النشر | OPEN — article-by-article implementation and evidence review pending |
| 75 | المادة 75 — البيان الختامي والاعتماد النهائي | OPEN — article-by-article implementation and evidence review pending |
| 76 | المادة 76 — حصر التطوير والإصلاح في المستودع الأساسي وتجميد التطوير في المختبر | ENGINEERING_FROZEN; DOCS_ONLY_STANDING_EXCEPTION — only the complete Constitution and root README plus Git metadata may be read/synchronized in the lab; all other lab activity remains prohibited |
| 77 | المادة 77 — مادة دستورية أصيلة وملزمة وجزء لا يتجزأ من الدستور الأعلى: حوكمة الاختبارات وفصل بيئات الإنتاج عن بيئات التطوير والمحاكاة | OPEN — article-by-article implementation and evidence review pending |
| 78 | المادة 78 — الشمولية الدستورية وآلية إدماج السياسات والتعديلات | OPEN — article-by-article implementation and evidence review pending |
| 79 | المادة 79 — المزامنة الدستورية اللحظية الإلزامية في المواضع الأربعة | DOCS_ONLY_STANDING_EXCEPTION — cross-repository parity is required for exactly the Constitution and root README; verify both Git Blob SHAs and byte equality; no other lab path may be read or changed |
| 80 | المادة 80 — وحدة الجسم الدستوري وحظر الانتقاص أو التجزئة أو الإسقاط | OPEN — article-by-article implementation and evidence review pending |
| 81 | المادة 81 — السيادة الموحدة للهوية البصرية والشعار والأصول السينمائية ومسرح العمليات ونظام الواجهات والتنقل والتكيف الشامل والتوحيد المؤسسي | IN_PROGRESS — original assets retained and post-auth central-stage navigation exists; pre-auth landing navigation is missing, the landing feature strip has four items instead of the five in the approved references, and the four-language responsive visual comparison remains open |
| 82 | المادة 82 — المرجع الدستوري الملزم لمعرفات المنصة والبيئات والتطبيقات والخدمات والمطابقة | OPEN — internal TEST/Emulator provider identifiers are present; complete path-by-path validation of active configuration and service bindings remains pending |

## Initial verified identity/design evidence
- Full logo: `assets/Xmodule platform logo web.webp` — `18d4df6c72c1f9a4c8fc6bf3ebdf74d3abffff33`.
- Day scene: `assets/landing_cinematic_hero.webp` — `d6e1cbc99cc54cdcbc27ae6f6291d5d1c1640f15`.
- Night scene: `assets/file_000000006c9c8210a6de5d8d15df75c3.png` — `0dde9d0b4ac663b7e31853804b0d3573333dff94`.
- Shared lockup: `lib/widgets/platform_brand_lockup.dart`; name metadata checked in HTML, manifest, Android, iOS and Flutter.
- Icon generator sources the complete logo. System appearance resolves to dark ThemeData; explicit Light remains Light.
- Design/identity articles 16–22 and 81 are PARTIAL; all-route visual proof remains OPEN. Articles 1–15, 23–80 and 68 bis remain OPEN pending individual evidence mapping. There are 83 article headings: Articles 1–82 plus Article 68 bis.
- This is an initial control ledger, not a declaration of full constitutional or repository-wide completion.

 
## Current-cycle evidence — 2026-12-12 02:41:44 Asia/Damascus (+03:00)
- PWA implementation commit: 80ef13873861de686bd1656b6c13c70aa27bba12; exact-commit Flutter CI initially FAIL due one spacing-sensitive assertion.
- PWA correction commit: 2881919ec70274a0bd204237163f429ca9adbcb2; Flutter CI run 48899567389 PASS including contract tests, Dart analysis, Flutter tests and Web release build. Governance Gate run 48899567381 PASS; dependency audit 48899567406 PASS; economy regression 48899567250 PASS; media scanner regression 48899567421 PASS.
- Domain regression run 48899567433 and CodeQL run 48899567308 remained IN_PROGRESS at record time; Full Safe Functions Emulator Regression run 48899567366 remained PENDING. Do not infer completion.
- Selected UI source inspection confirmed original day/night cinematic assets, canonical brand lockup and fixed top/bottom navigation in the authenticated shell. Full visual and cross-device proof remains NOT RUN.


## Current execution-cycle evidence — 2026-12-12 02:59:30 Asia/Damascus (+03:00)

### Repository heads and CI
- Primary `main`: `5b918ac8ce058c3c81a850a3691bb7ce17224ce2`; lab `main`: `efcf9a053197133da02d3e982a3b5dabeb9ab628`. Both are the live heads re-read in this cycle; no source or workflow settings were changed.
- Primary: 9 push-triggered workflow runs on the exact primary SHA reviewed. All 9 completed with conclusion `success`; all 9 run job sets and every listed step were completed successfully. This includes Flutter CI, Constitution Governance Gate, Dependency Security Audit, media scanner, domain regression, economy regression, CodeQL (two language jobs), and Full Safe Functions Emulator Regression. Full Functions run `48900014680` completed successfully; its job and all steps were reviewed.
- Lab: 5 push-triggered runs on the exact lab SHA reviewed; all 5 completed successfully, and all jobs/steps were completed successfully. The lab runs include Flutter, Email Verification, Media/Emulator and dependency checks automatically triggered by a documentation-only sync. No lab source, workflow, build or test configuration was changed or manually executed. The automatic engineering workflows despite the Article 76 freeze remain a governance concern for Super Owner review; do not alter lab workflows without separate authority.
- Primary CI evidence: [Flutter CI](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014661), [Constitution Gate](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014619), [Dependency Audit](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014672), [Media Scanner](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014643), [Domain Regression](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014682), [Economy Regression](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014650), [CodeQL](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014685), [Full Functions Emulator](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014680), [CodeQL default workflow](https://github.com/productionhome2022-hash/x-mood-platform/actions/runs/48900014689).
- Lab CI evidence: [Media/Emulator](https://github.com/productionhome2022-hash/x-mood-5000-simulation-lab/actions/runs/48900053120), [Constitution Gate](https://github.com/productionhome2022-hash/x-mood-5000-simulation-lab/actions/runs/48900053060), [Dependency Audit](https://github.com/productionhome2022-hash/x-mood-5000-simulation-lab/actions/runs/48900053080), [Email Verification](https://github.com/productionhome2022-hash/x-mood-5000-simulation-lab/actions/runs/48900053131), [Flutter Safe Regression](https://github.com/productionhome2022-hash/x-mood-5000-simulation-lab/actions/runs/48900053125).

### Gmail notification reconciliation
- Reviewed the GitHub notification thread for the Flutter CI failure on commit `80ef138` (run `48899353225`). It is historical and superseded by the corrective commit `2881919ec70274a0bd204237163f429ca9adbcb2`, whose subsequent exact-SHA checks passed, and by the current primary head where all 9 runs pass. No retry or remediation of the historical run is required.
- Reviewed the lab Constitution Gate failure notification for commit `2ce1294` (run `48537746363`). It is historical and superseded by the later lab head `efcf9a053197133da02d3e982a3b5dabeb9ab628`, whose current 5 workflows all pass. No lab engineering action is authorized.
- Gmail search returned additional older failure notifications for older SHAs; they are not current-head failures and must be individually correlated before any action. No email was sent or altered.

### Current blockers and next execution
- Article 51 remains BLOCKED pending Super Owner-approved EN/FR/ES biometric phrase variants and locale-bound version identifiers. Do not invent translations.
- Article 59 remains BLOCKED pending formal legal-supervisor role proof, delegated view/download/send callables, secure download and verified delivery; keep fail-closed.
- Articles 23/27 remain OPEN pending approved Terms content and verified Support/Admin destinations; do not invent URLs or contact details.
- Article 33 remains OPEN pending a verifiably signed APK and approved official-origin download URL; do not touch signing identities.
- Article 34 remains PARTIAL: source contract, Flutter checks and Web release build passed on the corrective commit; browser runtime matrix NOT RUN. Physical-device checks remain BLOCKED.
- Article 81 and Articles 16–22 remain PARTIAL; all-route visual proof and cross-device acceptance NOT RUN/BLOCKED as applicable.
- A–E next steps: A, continue shared shell/brand-lockup coverage audit before any broad navigation refactor; B, continue server-side wallet/email/attendance/biometric review while preserving protected phrase dependency; C, continue fail-closed contract and featured-ad evidence analysis; D, verify PWA/browser contracts and Android packaging without signing-key changes; E, continue document/legal classification and article-by-article evidence mapping.
- No code, workflow, lockfile, Firebase, production, signing, or lab configuration changes were made in this cycle. This record updates evidence only; it does not mark the platform or any article complete.


## Current execution-cycle evidence — 2026-12-12

- **Call media provider callback:** the signed `receiveCallMediaProviderEvent` endpoint remains server-only. Call sessions now bind the emulator provider identity and deployment ID only when both `FIRESTORE_EMULATOR_HOST` and `GROUP_CALL_MEDIA_PLANE_EMULATOR_ENABLED=true` are present. Production sessions receive no emulator binding and the callback fails closed without an exact provider/deployment match.
- **Trusted event lifecycle:** the callback now persists provider event receipts and connection intervals transactionally, rejects conflicting event-ID replay, and permits a departed participant's signed disconnect only when it is bounded by the server-recorded leave time. Client signaling cannot write these records.
- **Verification boundary:** unit tests cover raw-body HMAC, freshness, schema, deployment binding and replay. A dedicated Firestore Emulator integration test covers event persistence, disconnect after participant departure, idempotent replay and conflict rejection. This does not deploy an SFU/TURN media plane or enable production calls/billing.
- **Repository scope:** primary `main` only. The lab was not accessed or changed. The current governance gate remains blocked by cross-repository README/constitution parity; no bypass or workflow weakening is authorized.
- **Active-work duration:** a continuous 20-minute execution window is NOT VERIFIED; no elapsed-time evidence is recorded.


## Current execution-cycle evidence — 2026-12-14 14:06:45 Asia/Damascus (+03:00)

- **Reviewed exact baseline:** primary `main` commit `47521bc9f93e1e7c28c9f3cd1abc0c468857027d`. No lab repository was queried, read, inspected or modified. Cross-repository Constitution/README parity is actively verified only under the exact two-file Article 76 exception, status `DOCS_ONLY_STANDING_EXCEPTION`.
- **All eight push-triggered Workflows on that exact SHA:** Constitution Governance Gate run `49270075604`, Flutter CI `49270075488`, Dependency Security Audit `49270075661`, Media Scanner Regression `49270075629`, Economy Regression `49270075635`, Domain Regression `49270075609`, CodeQL Static Security Analysis `49270075605`, and Full Safe Functions Emulator Regression `49270075568` — all completed SUCCESS. Their Jobs and Steps were reviewed.
- **Domain regression:** backend/emulator and Flutter jobs completed successfully; the emulator test log reported 687 tests, 686 passed, 0 failed, 1 skipped.
- **Full Safe Functions Emulator Regression:** 36 safe scripts passed, 0 failed. Four cloud-dependent suites remained protected and were not run: `test:media-signed-urls-http`, `test:signed-urls-http`, `test:retention-gcs`, `test:media-scanner-live-e2e`. No 5,000-persona simulation ran.
- **Dependency audit:** primary and candidate npm audit JSON reported 0 critical, 0 high, 0 moderate and 0 low vulnerabilities; candidate preview made no package/lockfile changes.
- **CodeQL:** JavaScript/TypeScript and Actions analyses completed; SARIF was retained as workflow artifacts with upload disabled by the read-only workflow policy. API-permission warnings are expected from `upload: never`, not a failed analysis.
- **Non-failing log noise:** emulator suites emitted repeated Admin SDK `MetadataLookupWarning` (401/ENOTFOUND) messages and Node dependency deprecation warnings. Expected negative-path logs (e.g. retention fail-closed and permission-denied assertions) occurred within passing tests. These warnings are recorded for test-harness cleanup; they did not fail the jobs.
- **Article 39:** the current call UI uses peer-to-peer mesh, public Google STUN and optional TURN; the SFU media-plane contract is not connected to runtime call transport. Signed emulator event ingestion exists but is not an SFU. Group-call settlement calculation is not invoked by the active lifecycle; the production collection gate remains disabled. These are open implementation gaps, not production-provider prerequisites.
- **Article 59:** the legal-administrative supervisor capacity of four and specialized grant vocabulary exist, but the contract access helper deliberately denies `contracts.*` until a dedicated, role-verified callable is wired. Current delegated full-view/download/send capability remains open; current fail-closed owner access is preserved.
- **Article 64:** finalized upload bytes/count are measured transactionally; active-member, download, retained-storage and processing dimensions remain unconnected/unknown. Enforcement remains observe-only.
- **Article 65:** sticker catalog/publication/send remains disabled by explicit safety gates. The complete upload, scan, publish, delivery, render and retention lifecycle is not implemented; do not enable it.
- **Article 82:** internal Featured Ads and Call Media TEST/Emulator identifiers are present. They permit safe development and testing and do not imply production deployment or require an external commercial provider. Full identifier-to-runtime/config/test traceability remains open.
- **No release or production claims:** no production, Firebase Live, billing, physical-device, signing, paid-resource or lab operation was performed or authorized. This ledger records evidence and open engineering work; it does not certify platform completion.

## Verified CI evidence — commit e7f41f28c7257aa20ecc64fb4da2ed93b646bb00

All eight push-triggered workflows for this exact primary `main` commit completed SUCCESS; all Jobs and Steps were reviewed:

- Constitution Governance Gate: run `49274460542` — SUCCESS.
- Flutter CI: run `49274460359` — SUCCESS.
- Dependency Security Audit: run `49274460493` — SUCCESS; 8 tests passed; primary and remediation-preview npm audits reported zero vulnerabilities; preview install/audit exited 0 and did not change package.json or package-lock.json.
- Media Scanner Regression: run `49274460931` — SUCCESS; 24 tests passed.
- Economy Regression: run `49274460399` — SUCCESS; 42 tests passed.
- Domain Regression: run `49274460564` — SUCCESS; 687 tests, 686 passed, zero failed, one skipped. The specialized-role capacity integration passed, including the legal-supervisor four-seat cap and accurate limit message.
- CodeQL Static Security Analysis (read-only): run `49274460549` — SUCCESS; scanned 158 JavaScript, 85 TypeScript, 12 GitHub Actions and 2 HTML files. SARIF remains an artifact; upload is disabled by policy.
- Full Safe Functions Emulator Regression: run `49274460514` — SUCCESS; 36 safe scripts passed, zero failed. Four cloud-dependent suites were protected and not run: `test:media-signed-urls-http`, `test:signed-urls-http`, `test:retention-gcs`, `test:media-scanner-live-e2e`. No 5,000-persona simulation ran.

Non-failing log noise: 36 Firebase Admin `MetadataLookupWarning` entries (404/ENOTFOUND), two Node `punycode` deprecation warnings and one `url.parse()` deprecation warning. The expected negative-path retention and permission-denied logs occurred inside passing tests. CodeQL's read-only workflow produced API/cache warnings; analysis itself completed successfully. These warnings remain test/workflow hygiene items, not failed tests.


## Historical checkpoint — initial video attachment discovery (superseded by later evidence retrieval on 18 December 2026)

The current execution authority is the full Constitution `XMODE-SUPREME-GOVERNANCE-20261220-82ARTICLES-FINAL`, especially Articles 23, 34, 36, 67, 68, 68 bis, 76, 79, 80, 81 and 82, together with the operative execution directive in Issue #102.

### Visual reference and owner-supplied evidence
- Four approved language references (AR/EN/FR/ES) define the landing/login visual acceptance: top identity/navigation/language/theme strip; complete original logo and exact tagline; cinematic city/people/globe scene; distinct sign-in panel with visible primary and secondary actions; platform choices; legal/support links; bottom feature strip.
- The automatic PWA notice must remain compact, non-modal, dismissible and must never cover the authentication fields or actions. Presence in widget/source code is not proof of visibility or usability.
- Terms and Support are not considered complete until a canonical legal source and a real permissioned support journey are implemented; no legal copy, contact address or fake action may be invented.
- **Current owner-supplied runtime evidence — 18 December 2026:** `VIDEO_EVIDENCE_AVAILABLE`. Four Arabic runtime captures: `350435.jpg`, `350493.jpg`, `350494.jpg`, `350495.jpg`. Two screen recordings reviewed in contact-sheet sequences: `350497.mp4` (346 frames) and `350496.mp4` (216 frames), 562 frames total. These are defect evidence, not design references or device-acceptance evidence.
- Confirmed sequence: both recordings show a large solid grey rectangle replacing/obscuring the expected login-card body and authentication controls. Recording 350497 additionally shows browser-menu/install-notice interaction, a blank white transition, the platform loading screen, then return to the same grey login region; 350496 shows the grey region persisting. Runtime owner/root cause remains **NOT IDENTIFIED**; defect remains **OPEN / NOT PASS**. No source-only claim closes it.
- **Approved design-reference manifest:** AR `assets/file_000000001550821080eca8fe229147e4.png` / Git Blob `2084da176c943d20dbbc20702b26e4bdb05cd552`; EN `assets/file_00000000486c81f4ba958e2680be09f5.png` / Git Blob `f16871fc7598c290440b23cf26814bb396c4f870`; FR `assets/file_00000000998c81f48f948d5803869d65.png` / Git Blob `a3a9af3f7a547a9511bcfc5fdbfbf79da1899119`; ES `assets/file_00000000de4081f4bac59d87252204d4.png` / Git Blob `a74ab599766d7001571908ee209708d2148014e2`. These four design references are distinct from the four runtime defect captures.
- Source comparison: the current pre-authentication `LoginScreen` does not yet implement the complete top-navigation strip shown in the approved references; the distribution card remains outside/below the login card; the bottom feature strip contains four items while the references show five; Terms and Support remain open pending approved legal content and a real permissioned support journey. The fixed-bottom PWA notice has not passed non-obstruction testing.

### Release and execution policy
- All independent engineering tracks continue in parallel on primary `main`; no report or issue alone closes a requirement.
- Every repair follows root-cause analysis, complete affected-layer implementation, relevant unit/contract/integration/emulator/security/regression tests, build, resource/cost/identity checks, exact-SHA gate review, automatic deployment of eligible existing resources, then live verification and Card #102 evidence.
- The release inventory includes Hosting/Web/PWA, Functions, Firestore rules/indexes, Realtime Database, Storage Rules, Authentication, App Check, Messaging, scheduled jobs, Cloud Run, Cloudflare and provider integrations. Unknown IDs, paid/cost-bearing operations and protected changes remain blocked; free independent work continues.
- The lab engineering freeze remains absolute. Only the two Article 76 documentation paths and Git metadata are in the standing parity exception.

This register is evidence tracking only; it does not mark the platform or Phase 1 accepted.

## Current execution and evidence reconciliation — 18 December 2026 (superseding evidence status)

The earlier checkpoint above records the attachment-discovery state at that time only. It is not the current evidence status and must not be used to mark the supplied recordings unavailable.

### Visual reference and owner-supplied runtime evidence
- The four approved AR/EN/FR/ES references remain the design baseline for the multilingual landing/login composition.
- Separate Arabic runtime captures: `350435.jpg`, `350493.jpg`, `350494.jpg`, and `350495.jpg`.
- Supplied screen recordings: `350497.mp4` (346 decoded frames) and `350496.mp4` (216 decoded frames). All 562 frames were reviewed; current evidence status is `VIDEO_EVIDENCE_AVAILABLE`.
- Confirmed finding: the same large solid grey region repeatedly occupies the login-card body below the heading and replaces/obscures the expected authentication fields in both recordings and all four runtime captures. Its runtime owner/cause remains `NOT IDENTIFIED` / OPEN / NOT PASS. Source presence of Flutter email/password widgets is not evidence that the fields render.
- Recording 350497 also captures Chrome's native “Install and create shortcut” sheet reporting the app already installed, followed by open/launch/loading and return to the same grey login region. This is evidence of Chrome's installed-app recognition on that device only; it is not proof of offline capability, universal PWA installation, or full Phase 1 acceptance.
- The blank white transition, app loading state, grey region, PWA notice/overlay and bottom feature strip must be reproduced in a runtime regression sequence and checked at short viewport heights and with the virtual keyboard.
- Required implementation: identify the actual rendered element/iframe/platform view/overlay and owning code or runtime integration; correct the root cause without redesigning or deleting the approved login flow; prove visibility and operation of email/password, registration, guest, reset, privacy and every visible control. Add a regression test derived from the recorded sequence and verify the exact deployed SHA on physical devices/browsers.
- The PWA notice remains compact, non-modal and dismissible and must not obscure authentication controls, app options or legal/support links. Terms and Support remain OPEN until approved legal content and a real permissioned server-backed journey exist.

### Release and execution policy
- The operative execution policy is `EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md`, subordinate to the complete current Constitution and tracked by Issue #102.
- Every repair follows root-cause analysis, complete affected-layer implementation, regression coverage, all safe/available relevant checks, exact-SHA Run/Job/Step/log review, automatic deployment of eligible existing non-billable resources under Article 67, then live verification and Card #102 evidence.
- The lab remains `DOCS_ONLY_STANDING_EXCEPTION`: only the full Constitution and root README plus required Git metadata are accessible; all other lab paths and all engineering/operations remain frozen.
- This register is evidence tracking only; it does not mark the grey-region fix, live deployment, device/browser acceptance, or Phase 1 as PASS.



## Superseding constitutional clarification — cloud-provider authority and service activation (18 December 2026)

The current binding rule is the Article 68 cloud-provider decision clause. All required XMODE PLATFORM services and integrations, free and non-free, remain in implementation scope. The cloud provider—not the assistant or an application-invented isolation layer—decides whether a service may be provisioned, activated, receive requests, or is refused/stopped under the account's plan, billing state, payment-method requirements, region and quota. Do not add a blanket circuit breaker, request/job blocker, or integration disconnection merely because billing/card/free-quota requirements are detected. If the provider accepts, complete and test the integration. If it refuses or requires unavailable billing/payment entitlement, preserve the provider's actual response and record the affected feature as unavailable due to that provider response; do not claim success or invent an isolation decision. Never bypass provider restrictions or enable Billing/Blaze, add a payment method, purchase a paid SKU/plan, or incur spend without a separate explicit Super Owner authorization. Free services available within quota must use their correct original identities and be connected/tested, not replaced with TEST/mock. Status labels are descriptive evidence only, not disable commands. No implementation PASS is inferred from this policy entry.
