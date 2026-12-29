# Firebase & Google Cloud Identifier Register — X-MOOD PLATFORM

**المرجعية الدستورية الوحيدة:** [X-MOOD PLATFORM — الدستور الأعلى للحوكمة](governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-APPROVED-004.md)، الإصدار `X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-APPROVED-004`، بعد نشره ونفاذه.
**آخر مطابقة للمستودع:** 21 ديسمبر 2026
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

**Hosting reconciliation — 29 December 2026:** the new USER_SITE was reserved inside the existing Production project; the `live` channel had no release (`release=null`) at verification time. The existing Web App ID was retained; there is no second app registration. Presence of the site and its authorized Authentication domain does not prove deployment or successful authentication. The DEFAULT_SITE remains a technical record and is not a parallel public product address. The 21 December reconciliation below is retained as a dated historical snapshot and must not be taken as a current configuration claim where it differs from the new approved Constitution.

## Configuration reconciliation — historical snapshot (21 December 2026)

- Android: android/app/google-services.json targets Production project mawda-app-2026, project number 697303475139, Android App ID 1:697303475139:android:0aad1a52d2276f273ed376 and package com.mawdda.platform.app.
- Web: lib/firebase_options.dart contains the verified Production Web App ID, project ID and sender number.
- iOS: lib/firebase_options.dart contains the registered Production iOS App ID and Bundle ID. However, ios/Runner/GoogleService-Info.plist currently targets mawda-platform-nonprod-2026, project number 12102454568 and non-production iOS App ID 1:12102454568:ios:c03ae42bbcfca114a2141d. **Status: BLOCKED.** This file is not a valid Production iOS configuration. Obtain the exact Production plist from Firebase Console and verify PROJECT_ID, GCM_SENDER_ID, GOOGLE_APP_ID and BUNDLE_ID before any Production iOS native build. Do not guess or edit identifiers manually.
- Storage: no verified Production Storage Bucket ID is available in the current register. Do not infer it from Project ID or Hosting Site ID. Storage Rules deployment remains blocked until the actual existing Bucket ID is proven from an authoritative source.
- Realtime Database: firebase.json currently has no Realtime Database deployment target. Do not invent a target or identifier.
- Desktop: no Production Firebase App IDs are verified for desktop platforms; do not claim desktop Firebase support until official registrations are supplied.

## Provider and billing rule

The cloud provider alone decides whether a service is accepted, enabled, refused or stopped under its actual account, plan, region, quota and terms. The application must not impose a local isolation or circuit breaker solely because Billing, a card or paid quota may be required. Do not activate Billing/Blaze, paid SKUs, payment methods, purchases or spending without separate explicit Super Owner approval.

## Security

Never place API-key values, OAuth tokens, passwords, signing keys or private credentials in this register, README, source control or CI logs. Keep secret references and actual secret values separate.
