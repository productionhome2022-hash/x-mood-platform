# Firebase & Google Cloud Identifier Register — X-MOOD PLATFORM

**Reconciled:** 13 December 2026 13:34:04 Asia/Damascus (+03:00).  
**Evidence:** Super Owner-approved verbatim terminal output supplied in this conversation on 13 December 2026. Approved final Production Project Number, Firebase App IDs and Firebase Admin service-account Unique ID supersede all earlier values. This register does not authorize live access or mutation.

## Production Firebase / Google Cloud

**Approved verbatim terminal identifiers:** Android App ID `1:697303475139:android:0aad1a52d2276f273ed376`; iOS App ID `1:697303475139:ios:7be58cfe1ac9c4c23ed376`; Web/Hosting App ID `1:697303475139:web:8869603bda6f1a3c3ed376`. Preserve every character exactly.

| Field | Value |
|---|---|
| Firebase Android display name | Mawdda Platform Android |
| Firebase iOS display name | Mawdda Platform iOS |
| Firebase Web display name | Mawda Platform |
| Google Cloud lifecycleState | ACTIVE |
| Google Cloud project name | X-MOOD PLATFORM |
| Project ID / Number | `mawda-app-2026` / `697303475139` |
| Android App ID | `1:697303475139:android:0aad1a52d2276f273ed376` |
| iOS App ID | `1:697303475139:ios:7be58cfe1ac9c4c23ed376` |
| Web App ID | `1:697303475139:web:8869603bda6f1a3c3ed376` |
| Android applicationId / iOS Bundle ID | `com.mawdda.platform.app` |
| Hosting Site ID | `mawda-app-2026` |
| Hosting default URL | `https://mawda-app-2026.web.app` |
| Auth domain in existing Production client config | `mawda-app-2026.firebaseapp.com` |
| Storage bucket | NOT VERIFIED — no bucket identifier confirmed |

## Non-production Firebase

| Field | Value |
|---|---|
| Display name | Mawda Non-Production |
| Project ID / Number | `mawda-platform-nonprod-2026` / `12102454568` |
| Android App ID | `1:12102454568:android:5f8907b71af845cfa2141d` |
| iOS App ID | `1:12102454568:ios:c03ae42bbcfca114a2141d` |
| Web App ID | `1:12102454568:web:e5b292ae20b9a55ca2141d` |
| Android applicationId / iOS Bundle ID | `com.mawdda.platform.app` |
| Storage bucket | NOT PROVIDED — do not infer or reuse Production |

The prior repository value `mawda-app-2026` for project number `12102454568` was incorrect and is superseded by `mawda-platform-nonprod-2026`.

## Other projects in the owner's Firebase account — excluded

The account inventory also listed `al-ghaith-487f3` / `425276776029` and `syriacash-app` / `339855889165`. These are unrelated projects, not X-MOOD environments, and must never be used in X-MOOD app, CI, Firebase or Google Cloud configuration.

## Google Cloud IAM identifiers — Production

| Service account | Unique ID |
|---|---|
| `firebase-adminsdk-fbsvc@mawda-app-2026.iam.gserviceaccount.com` | `114820384974768871442` |
| `github-actions-deployer@mawda-app-2026.iam.gserviceaccount.com` | `109189557268140644928` |

The terminal output reports both service accounts as `Disabled: False`. This does not establish their effective permissions or authorize credential use.

## Observed service status (not proof of absence)

- Cloud Storage listing returned zero items in the supplied check; no bucket name, region, IAM policy or default bucket was confirmed.
- Cloud Run Admin API `run.googleapis.com` was reported as `SERVICE_DISABLED`.
- Firebase Functions listing failed; no Functions inventory or deployment state is confirmed.
- Cloudflare account identity was verified read-only in Termux report Evidence item 99 (HTTP 200): Account ID `69cb2c74e4f02e4b3addb134a5ad3a63`, Account Name `Productionhome2022@gmail.com's Account`, Account Type `standard`. No settings were changed.
- Storj CLI was installed but no access was configured.
- These are observed check outcomes, not proof that resources do not exist.

## Unprovided client registrations and credentials

- The owner report includes Android, iOS and Web registrations only. No desktop Firebase App IDs were supplied; Production desktop initialization is explicitly fail-closed in `lib/firebase_options.dart` until the owner supplies verified desktop registrations.
- The report contains secret-reference names only, not API-key values or signing-key material. Existing redacted client-key placeholders are not treated as verified credentials. Do not invent, rotate, or replace keys; runtime/release paths that require those values remain BLOCKED until they are supplied through the approved secure configuration channel.

## Repository environment boundaries

- Production Dart options: `lib/firebase_options.dart`; must match Production identifiers above.
- Non-production Dart options: `lib/firebase_options_nonprod.dart`; must use project `mawda-platform-nonprod-2026` and the three Non-production App IDs above.
- Current repository snapshot: Android `android/app/google-services.json` targets the verified Production Android registration; iOS `ios/Runner/GoogleService-Info.plist` currently targets Non-production and conflicts with the Production iOS App ID in `lib/firebase_options.dart`. Android Native is deferred to Phase 2 after Phase 1 Web/PWA acceptance; iOS Native is deferred to Phase 3 after Android acceptance and Apple signing identity readiness. This file is an identifier inventory, not an independent phase authorization. Web/PWA testing on both operating systems is required in Phase 1.
- The Non-production Storage bucket was not supplied. Its configuration is intentionally omitted; storage-dependent features remain fail-closed until isolated bucket and IAM evidence are available.
- Production Android release configuration is injected from `MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64`; never place its value in Git or documentation.
- `.firebaserc` retains the `LOCKED_SUPER_OWNER_APPROVAL_REQUIRED` Production guard. Do not add a default live project or run Firebase CLI operations against Production.

## Secret references and environment/configuration names — names only

GitHub Actions references: `MAWDDA_IDENTITY_KEY_B64`, `MAWDDA_KEY_ALIAS`, `MAWDDA_KEY_PASSWORD`, `MAWDDA_PRODUCTION_GOOGLE_SERVICES_JSON_B64`, `MAWDDA_STORE_PASSWORD`.

All reported names: `GCS_TEST`, `XMOOD_FEATURED_AD_PROVIDER_HMAC_SECRET`, `x_mood_ANDROID_DOWNLOAD_ALLOWED_HOSTS`, `x_mood_ANDROID_DOWNLOAD_URL`, `x_mood_APP_CHECK_WEB_SITE_KEY`, `x_mood_AUDIT_ARCHIVE_BUCKET`, `x_mood_AUDIT_ARCHIVE_BUCKET_REQUIRED`, `x_mood_AUDIT_ARCHIVE_ENABLED`, `x_mood_CALL_MEDIA_EVENT_SECRET`, `x_mood_CALL_MEDIA_PROVIDER`, `x_mood_FCM_VAPID_KEY`, `x_mood_FIREBASE_ENV`, `x_mood_LEGAL_HOLD_EXPIRY_ENABLED`, `x_mood_LEGAL_PORTAL_APP_IDS`, `x_mood_MEDIA_BUCKET_NAME`, `x_mood_MEDIA_PLANE_CLOCK_INVALID`, `x_mood_MEDIA_PLANE_CONFIG_INVALID`, `x_mood_MEDIA_SCANNER_API_TOKEN`, `x_mood_MEDIA_SCANNER_CALLBACK_URL`, `x_mood_MEDIA_SCANNER_HMAC_SECRET`, `x_mood_MEDIA_SCANNER_PROVIDER`, `x_mood_MEDIA_SCANNER_URL`, `x_mood_RETENTION_JOBS_ENABLED`, `x_mood_RETENTION_PRODUCTION_PROJECT_ID`, `x_mood_TURN_SHARED_SECRET`, `x_mood_TURN_URLS`, `x_mood_TURN_URLS_INVALID`, `x_mood_WEB_APP_URL`, `x_mood_admin`, `x_mood_app_downloads`, `x_mood_call_screen`, `x_mood_featured_ad_emulator_2026`, `x_mood_language`, `x_mood_media`, `x_mood_media_plane`, `x_mood_messages`, `x_mood_platform_featured_ad_v1`, `x_mood_platform_sfu_v1`, `x_mood_room_media`, `x_mood_sfu_emulator_2026`, `x_mood_sticker_widgets`, `x_mood_theme_mode`.

Only names are recorded. API keys, private signing keys, passwords, access tokens and secret values are excluded.

## Evidence correction

The report-declared SHA `b8ce65ba99e250246320w1f4bfo1939147380da5e` contains invalid characters. The GitHub API returned the actual `main` HEAD `b8ce65ba99e25d24632d1f4bfd1939147380da5e`; this reconciliation uses that verified SHA.

## Restrictions

This register is an identifier inventory and does not itself authorize Firebase/Google Cloud live queries, protected production mutations, billing changes, service enablement, IAM changes, resource creation or key rotation. Web/PWA real-browser and physical-device acceptance on Android and iOS/iPadOS is required and authorized as Phase 1 verification under Article 71, using isolated synthetic accounts and only approved free/non-billable paths. Android Native work/device trials remain Phase 2 gated; iOS Native work/device trials remain Phase 3 gated. Development tests use local emulators or the verified isolated Non-production project where appropriate.

## Historical record supersession

Older sealed reports, dated constitutions, audit logs, patches and repository archives may retain earlier Firebase App IDs or the previously reported `NOT VERIFIED — no authorized Storage bucket identifier` Storage Bucket name. Those values are historical evidence only and are not current executable configuration. Do not rewrite sealed evidence or copy its old values into code. Current Production and Non-production IDs are exclusively the tables above. The latest owner report did not provide a Non-production Storage Bucket; it remains NOT PROVIDED. Production Storage inventory returned no bucket names in the supplied listing. The later Firebase Storage API request returned HTTP 403 SERVICE_DISABLED and Firebase Admin SDK Config returned HTTP 403 PERMISSION_DENIED; these outcomes do not prove that no bucket exists. No bucket name is authorized by inference.


## Cloudflare and local CLI observations — 13 December 2026

Cloudflare Account ID, Account Name and Account Type are confirmed by the authenticated read-only API response in Evidence item 99 (HTTP 200). The Zones request in Evidence item 100 returned HTTP 200 but no Zone IDs or Zone names in the saved output; no Tunnel ID is established. Earlier local `wrangler whoami` failure on Android ARM64 and the absence of local Wrangler authentication files do not override the direct API account evidence. Do not inspect or print `.cloudflare.env`, `secrets/cloudflare.env`, or any credential file. Preserve all existing Cloudflare settings without modification.

The supplied account inventory also lists unrelated Firebase projects `al-ghaith-487f3` and `syriacash-app`; they are excluded from X-MOOD configuration.


## Current constitutional authority and exact report

The complete, verbatim owner-approved identifier report and its constitutional implementation rules are incorporated in `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md` and reproduced byte-for-byte in the root `README.md`. This register is subordinate to that constitution. Production App IDs and IAM Unique IDs are exactly those recorded above. The report contains no signing-key fingerprints, signing-key material, API-key values or tokens; those remain protected and NOT PROVIDED. Do not infer them.


## Current constitutional and environment guard — 14 December 2026

The Firebase project identifiers and settings above are configuration inventory only; this record does not authorize Firebase Live access, production mutation, billing activation or real-member data use. Development and validation remain confined to local Firebase Emulators and demo project IDs.

Article 82 provider identifiers for safe development are:
- Featured Ads: `x_mood_platform_featured_ad_v1`, `x_mood_featured_ad_emulator_2026`, environment `emulator`, signature profile `emulator-hmac-v1`.
- Call Media: `x_mood_platform_sfu_v1`, `x_mood_sfu_emulator_2026`.

These are internal TEST/Emulator identifiers, not production deployment evidence. No external commercial production advertising or calling provider is required for build, development or emulator testing.


## Current Termux inventory reconciliation — 17 December 2026

**Evidence source:** GitHub Issue #102 comment [7809983662](https://github.com/productionhome2022-hash/x-mood-platform/issues/102#issuecomment-7809983662). This snapshot supplements the original owner-verified identifier register; it does not change any technical identifier.

### Display-name reconciliation

| Scope | Google Cloud display name | Firebase display name | Project ID / Number |
|---|---|---|---|
| Production | X-MOOD PLATFORM | mawda-app-2026 | `mawda-app-2026` / `697303475139` |
| Non-Production | X-MOOD PLATFORM NonProd | Mawda Non-Production | `mawda-platform-nonprod-2026` / `12102454568` |

The matching Project ID and Project Number in each row prove that the names refer to the same technical project. Display-name differences do not imply duplicate projects and do not authorize changing IDs.

### Repository file reconciliation

- `lib/firebase_options.dart`: Production identifiers match the verified Production project and app registrations.
- `android/app/google-services.json`: the checked-in file targets Production and its Android App ID matches the Production registration. This file is not Non-Production despite an earlier statement below; Android Native build/sign/release remains blocked during Phase 1 and becomes eligible only in Phase 2 after Phase 1 acceptance.
- `lib/firebase_options_nonprod.dart`: its three app IDs and project ID match the verified Non-Production registrations.
- `ios/Runner/GoogleService-Info.plist`: currently targets Non-Production, while `lib/firebase_options.dart` declares the Production iOS App ID. This is a confirmed iOS configuration mismatch and remains unresolved. Do not modify, build, sign or device-test iOS Native during Phases 1 or 2; reconcile it in Phase 3 after Android acceptance and Apple signing identity readiness. This Native gate does not block required Web/PWA testing on iOS browsers during Phase 1.
- `web/index.html` and `web/manifest.json`: both expose the complete official product name **X-MOOD PLATFORM**.
- `.github/workflows/flutter-ci.yml`: Web CI references `MAWDDA_PRODUCTION_WEB_FIREBASE_API_KEY` and `MAWDA_PRODUCTION_APP_CHECK_WEB_SITE_KEY`, and builds the Production Web target. This confirms reference names, not secret values or live deployment.
- `.firebaserc` retains the `LOCKED_SUPER_OWNER_APPROVAL_REQUIRED` alias for the Production project; do not replace it with a default live project. The active `.github/workflows/firebase-hosting-merge.yml` is the automatic exact-SHA Web/PWA release coordinator. It requires every push/dynamic gate on the same current `main` SHA, classifies changed resources, builds and deploys Hosting only when the resource plan permits it, then verifies the live index and manifest. On inspected head `3a399e1d1b7f8787e585a1eaa730913f47c7001a`, the coordinator's verification job succeeded but resource planning/build/deploy jobs were SKIPPED; this is not a deployment of that head.
- Repository search found no current active-workflow consumer for `GCP_SA_KEY`, `FIREBASE_TOKEN`, or `MAWDDA_PRODUCTION_IOS_GOOGLE_SERVICE_INFO_PLIST_B64`. They are unmapped candidates, not confirmed obsolete secrets; do not read, delete, rotate or replace them without a complete usage and environment review.

### Scope restrictions

Android Native is phase-gated to Phase 2 after Web/PWA acceptance; iOS Native is phase-gated to Phase 3 after Android acceptance and Apple signing readiness. This inventory records mappings and the iOS mismatch but does not authorize native changes before their phases. Web/PWA testing on Android and iOS remains required during Phase 1. No project IDs, app IDs, package/bundle IDs, secrets, IAM roles, billing settings, Cloudflare settings or Storage settings were changed.
