> **HISTORICAL DECISION REGISTER SNAPSHOT — 11 DECEMBER 2026.** This is an archived 9 December snapshot, not the current controlling-decision index and not a parallel constitution. The 10 December 2026 Constitution (`XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`, Articles 1–81 and Article 68 bis) controls every subject it expressly changes or contradicts. A previously approved decision recorded here remains supplemental only where the Constitution is silent, it has not been withdrawn or superseded by a later explicit Super Owner order, and it does not conflict with current authority. Its historical entries and dates are retained as evidence; current brand identity in all present use is `X-MOOD PLATFORM` with the original complete platform logo under Article 81.

---

# X-MOOD PLATFORM — Decision Register

**Register ID:** XMP-DECISION-REGISTER-2026-12-09-01  
**Authority:** Super Owner  
**Canonical branch:** `main`  
**Scope:** Both official repositories and all platform applications.

This snapshot records decisions known on 9 December 2026. It is not the current index of controlling decisions. Use it only as historical traceability and apply the clause-specific retention rule in the banner above. Do not infer that every listed decision remains current without checking it against the 10 December Constitution and later explicit Super Owner orders.

| Decision ID | Date | Status | Scope | Controlling record | Supersedes / resolves |
|---|---|---|---|---|---|
| XMP-CONST-2026-12-09 | 2026-12-09 | Supreme and effective | Platform-wide governance, identity, policy, authority, security, operations and approvals | [Supreme Governance Constitution](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md) | Replaces conflicting prior governance references within its scope; preserves historical evidence |
| XMP-OWNER-2026-12-09-EMAIL-BIOMETRIC-CYCLES-AND-EMAIL-ENFORCEMENT | 2026-12-09 | Approved and binding | Mandatory email verification; 90-day recurring 500 BetaCoins reward; warning and 72-hour grace followed by server-side account block; reaffirmation of 1,500 BetaCoins for every separately accepted 30-day biometric cycle | [Email and Biometric Verification Decision](OWNER_DECISION_2026-12-09_EMAIL_AND_BIOMETRIC_VERIFICATION_ENFORCEMENT.md) and Constitution Articles 38–39 | Adds email-expiry enforcement; expressly preserves recurring biometric rewards and existing email reward cadence |
| XMP-OWNER-2026-12-09-LOGO-DISTRIBUTION-INSTALL | 2026-12-09 | Approved and binding | Complete original logo for all icons; login distribution order; independent install button; native prompt/fallback behavior; protected identifiers and no-deploy boundary | [Complete Logo Icons and Login Install Control](OWNER_DECISION_2026-12-09_COMPLETE_LOGO_ICONS_AND_LOGIN_INSTALL_BUTTON.md) | Supersedes earlier conflicting symbol-only icon instructions; clarifies the implementation requirements for login distribution and install behavior |

## Current rulings by subject

- **Identity artwork:** use the complete original logo and full wordmark for every icon. The standalone symbol is not an alternate icon master. Technical fit adaptations only.
- **Distribution origin:** official website only for Android APK and PWA access. Do not invent a URL.
- **Android APK:** use the existing original signing identity supplied/approved by Super Owner, through protected secure configuration. Do not request it again, rotate it, regenerate it or expose it. Public download remains gated on verified signed release artifact, identity/integrity/update checks and an official website URL.
- **PWA option:** direct navigation to the web app, not an install-help dialog.
- **iOS:** concise “coming soon” notice; guide to PWA/browser installation, including Safari Share → Add to Home Screen on iPhone/iPad.
- **Separate install control:** immediately below the three platform options; user click triggers the browser-native install prompt when available; otherwise accurate platform-specific instructions. Automatic browser install prompt/banner is approved alongside the dedicated install button.
- **Screen design:** preserve all unrelated login-screen content and styling.
- **Protected settings:** no changes to native IDs, Firebase IDs/configuration, signing identities or deployment configuration.
- **Branch:** `main` only.
- **Independent approvals:** production/deployment, live Firebase, billing, physical devices, signing operations, real-member/real-balance effects and 5,000-persona/equivalent load tests remain separately gated.

## Change-control protocol

A future decision entry must include: unique decision ID, exact date, authority, approval evidence/reference, scope, explicit current ruling, affected paths, exact older decision/document clauses superseded, effective point, implementation status and verification evidence. Do not infer supersession from file modification time or commit order alone. A decision supersedes only the clauses within its declared scope. Preserve the superseded document and its historical record.

If a genuine conflict remains between current approved decisions, stop only the affected work and request a narrowly scoped Super Owner ruling. Do not resolve it by choosing the oldest or newest text mechanically.


## 9 December 2026 implementation clarification

The PWA option attempts the native browser install prompt directly on the user's click when a valid `beforeinstallprompt` event is available; otherwise it opens the official web app and provides localized browser guidance when relevant. The independent install button remains separate and also invokes the prompt only after an explicit click. Automatic browser install prompt/banner is approved alongside the dedicated install button. iOS remains “coming soon” and directs users to PWA/browser-specific installation guidance. This clarification narrows the prior PWA option wording and does not create a second or competing decision.

## Current official distribution ruling (constitution articles 66–70)

- One origin only: the official X-MOOD PLATFORM website/domain for Android APK, PWA and iOS fallback.
- Android: direct complete signed APK download from the official domain. Existing owner-approved signing identity only; no re-request, rotation or replacement. Verify certificate, package ID, SHA-256, integrity and update compatibility. No debug APK.
- PWA: open official web app directly and prompt native installation from user gesture when supported. The separate install button remains below all three app choices and enables standalone desktop/home-screen access. No auto-prompt banner.
- iOS: concise “coming soon” notice, then official PWA and browser-specific install guidance.
- Do not claim zero OS warnings; remediate controllable causes and disclose remaining system notices.
- APK operational status remains blocked pending verified official-domain configuration and signed release artifact. Do not invent domain, endpoint or artifact.


## Verification and account-enforcement ruling — 9 December 2026

- Initial email verification at account creation is mandatory. First successful server-confirmed verification grants **500 BetaCoins**.
- Email verification renews every **90 complete days** from the latest server-confirmed success. Every successful renewal grants a further **500 BetaCoins**, once per unique cycle.
- At the 90-day expiry without renewal, the backend issues a warning and starts a **72-hour** grace period. If no successful renewal is recorded by its end, the account is blocked server-side. Successful verification lifts this email-expiry block. This is not account deletion.
- Biometric verification remains optional. Super Owner reviews every initial or renewal submission. Every separately accepted biometric cycle, including each eligible **30-day** renewal, grants **1,500 BetaCoins** exactly once. Article 39 is reaffirmed unchanged.
- Runtime behavior remains unverified until implementation and exact-head tests/CI demonstrate it; policy documentation is not proof of deployment.


## Verified implementation status for the verification decision

The backend implementation is now present on `main`: email renewal uses a fixed 90-day duration; the next cycle is anchored to the successful server verification timestamp; a 15-minute scheduled enforcement task issues idempotent expiry and suspension notifications, applies the 72-hour grace period, and advances through paginated batches; and the shared member-access gate blocks protected actions after the grace deadline while leaving renewal and notification access available. Successful renewal restores access, clears enforcement state, resolves prior notifications, and grants 500 BetaCoins once per cycle. The profile and onboarding copy and the four-language notification payloads have also been aligned to the constitutional 90-day rule. This is source implementation only, not a deployment. Current-head CI and emulator revalidation are pending; the preceding implementation revision `490d4928fd426b5c987d3a0f904057422392eff5` passed Functions compilation and the email-renewal integration workflow, but those results do not replace verification of the current head.


---

## الحكم الدستوري المحدّث من Super Owner — 9 ديسمبر 2026 (OWNER_DECISION_2026-12-09_AUTO_INSTALL_PROMPT_AND_UNIFIED_DISTRIBUTION)

- **المصدر الرسمي الموحد للتنزيل والتوزيع:** موقع **X-MOOD PLATFORM** الرسمي ونطاقه المعتمد هما المصدر الأساسي والرسمي لتنزيل **Android APK** والوصول إلى **PWA** ومسار **iOS**، مع السماح بالتحميل عبر الموقع الرسمي للمنصة وأي مصادر موثوقة يعتمدها ويسمح بها **Super Owner** من خلال الموقع الرسمي للمنصة.
- **Android APK وتأجيل Google Play:** تجهيز ملف **Android APK Release** موقعاً بالهوية الأصلية المحمية (عبر الأسرار المحمية دون طلبها أو كشفها أو تدويرها) ليكون جاهزاً للتنزيل والتنصيب المباشر على أجهزة المستخدمين بلا مشاكل، وتأجيل خطوة النشر على **Google Play** لما بعد الإطلاق الرسمي والاستخدام الفعلي.
- **النافذة التلقائية للتثبيت وزر التثبيت المستقل وتجربة PWA:** تفعيل **النافذة التلقائية المنبثقة للتثبيت** عند دخول المستخدم إلى موقع المنصة في المتصفح (على الهاتف أو سطح المكتب) جنباً إلى جنب مع **زر التثبيت المستقل (`تثبيت المنصة على جهازي` / `Install the platform on my device`)** لتنصيب المنصة كاملة بوضع `Standalone` دون الحاجة لإعادة فتح المتصفح وكتابة العنوان وتحميل الموقع في كل مرة. يُلغى أي حظر سابق على النافذة التلقائية للتثبيت.
- **مسار iOS والتوجيه الذكي إلى PWA:** تجهيز مسار **iOS** برمجياً وعرض إشعار «قريباً» مع التحويل التلقائي إلى **PWA** وإرشادات التثبيت المناسبة لمتصفح وجهاز المستخدم (`Safari -> Share -> Add to Home Screen`) لحين التسجيل الرسمي لدى Apple والحصول على مفتاح التوقيع.
- **بروتوكول منع الرجوع للماضي:** إلزامية قراءة هذه الوثائق المحدّثة على فرع `main` قبل أي عمل أو تعديل.
