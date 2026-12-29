# Firebase & Google Cloud Identifier Register — X-MOOD PLATFORM

**المرجعية الدستورية الوحيدة:** [X-MOOD PLATFORM — الدستور الأعلى للحوكمة](governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-APPROVED-005.md)، الإصدار `X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-APPROVED-005`، بعد نشره ونفاذه.
**آخر مطابقة للمستودع:** 29 ديسمبر 2026 — معاينة ثابتة للمعرفات والملفات، وليست اختبار تشغيل أو نشر.
**الغرض:** سجل المعرفات غير السرية وحالة مطابقتها. وجود معرف في ملف لا يثبت وحده نجاح الاتصال أو النشر.

## Production — المعرفات المثبتة

| Field | Verified value |
|---|---|
| Firebase / Google Cloud Project ID | mawda-app-2026 |
| Project Number | 697303475139 |
| Android Firebase App ID | 1:697303475139:android:0aad1a52d2276f273ed376 |
| iOS Production Firebase App ID (registered) | 1:697303475139:ios:7be58cfe1ac9c4c23ed376 |
| Web Firebase App ID | 1:697303475139:web:8869603bda6f1a3c3ed376 |
| Android applicationId | com.mawdda.platform.app |
| iOS Bundle ID | com.mawdda.platform.app |
| Hosting Site ID — DEFAULT_SITE (technical identity retained) | mawda-app-2026 |
| Hosting URL — DEFAULT_SITE (technical/transition only; not the official public product address) | https://mawda-app-2026.web.app |
| Hosting Site ID — USER_SITE (official branded target within the same Production project) | x-mood-platform |
| Official public address — USER_SITE | https://x-mood-platform.web.app |
| Production Auth domain | mawda-app-2026.firebaseapp.com |

**Hosting reconciliation — 29 December 2026:** the new USER_SITE was reserved inside the existing Production project; the `live` channel had no release (`release=null`) at verification time. The existing Web App ID was retained; there is no second app registration. Presence of the site and its authorized Authentication domain does not prove deployment or successful authentication. The DEFAULT_SITE remains a technical record and is not a parallel public product address. The reconciliation below separates current repository metadata from historical evidence and live service readiness.

## Configuration reconciliation — current static metadata (29 December 2026)

| Configuration | Verified static status |
|---|---|
| Android configuration | MATCHED; FROZEN; API_KEY_INJECTION_MARKER |
| iOS configuration | MATCHED; FROZEN; API_KEY_INJECTION_MARKER |
| Flutter Web/Android/iOS API keys | BUILD_TIME_INJECTION; VALUES_NOT_VERIFIED |
| Production Storage Bucket | BLOCKED; ID_NOT_VERIFIED |
| Production Realtime Database | BLOCKED; TARGET_NOT_VERIFIED |

- Android: `android/app/google-services.json` matches the registered Production project, project number, app ID and package in the table above. Its committed API-key field contains only a build-time injection marker, not a verified Production key or release credential. Android remains frozen under the approved phase gates.
- Web: `lib/firebase_options.dart` matches the registered Production Web app ID, project ID, sender number and Auth domain. The platform-specific API key is injected at build time; its value, provider binding and live operation have not been verified by this static reconciliation.
- iOS: `ios/Runner/GoogleService-Info.plist` matches the registered Production PROJECT_ID, GCM_SENDER_ID, GOOGLE_APP_ID and BUNDLE_ID in the table above; `lib/firebase_options.dart` matches the corresponding iOS registration. The committed plist contains an API-key injection marker, not verified Production credentials. iOS remains frozen under the approved phase gates. Obtain and verify the exact official Production configuration only when that independent phase is explicitly opened; do not guess or manually alter identifiers.
- Storage: the official read on 29 December found no existing verified Production Storage Bucket. Storage Rules deployment remains blocked until the actual Bucket identifier is proven by the provider; do not derive a resource ID from the project.
- Realtime Database: no instance or deployment target was verified in the official read on 29 December; `firebase.json` has no Realtime Database deployment target. Do not invent a target or identifier.
- Desktop: no Production Firebase App IDs are verified; do not claim desktop Firebase support or create another registration.

## Historical record — NON-OPERATIVE (21 December 2026)

The 21 December reconciliation reported that the iOS plist pointed to a non-production project `mawda-platform-nonprod-2026`, project number `12102454568` and iOS App ID `1:12102454568:ios:c03ae42bbcfca114a2141d`. This historical mismatch is not the current repository state and is not authority for implementation, configuration or release. The current production identities above control; native phase freezes and the absence of verified build credentials remain in force.

## Provider and billing rule

The cloud provider alone decides whether a service is accepted, enabled, refused or stopped under its actual account, plan, region, quota and terms. The application must not impose a local isolation or circuit breaker solely because Billing, a card or paid quota may be required. Do not activate Billing/Blaze, paid SKUs, payment methods, purchases or spending without separate explicit Super Owner approval.

## Security

Never place API-key values, OAuth tokens, passwords, signing keys or private credentials in this register, README, source control or CI logs. Keep secret references and actual secret values separate.
