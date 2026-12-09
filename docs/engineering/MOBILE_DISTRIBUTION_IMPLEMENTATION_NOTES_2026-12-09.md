# X-MOOD PLATFORM — Mobile Distribution and PWA Implementation Notes

**Date:** 9 December 2026  
**Branch:** `main`  
**Authority:** subordinate implementation record; the 9 December 2026 Supreme Governance Constitution remains the sole governing reference.

## 1. Distribution decisions implemented in source

### Android

- Native application identity remains `com.mawdda.platform.app`; the namespace, application ID, Kotlin package and Firebase package registration are not migrated.
- The launcher display name is `X-MOOD PLATFORM`.
- Public APK distribution is restricted to a verified Release APK signed with the existing owner-controlled X-MOOD PLATFORM key and matching the recorded certificate fingerprint.
- The official X-MOOD PLATFORM website is the canonical download source. Other websites may link to the canonical official download page. They must not host, rebuild, re-sign or mirror APK binaries unless separately approved and allow-listed by Super Owner.
- The current download widget accepts only an HTTPS APK URL on an exact hostname supplied through `x_mood_ANDROID_DOWNLOAD_ALLOWED_HOSTS`. The URL is supplied through `x_mood_ANDROID_DOWNLOAD_URL`. Neither value is guessed or hardcoded in this change set. Until a verified signed artifact and approved official hostname are supplied, the public APK button remains disabled.
- The existing signed-release workflow is manual and creates review artifacts only. It does not publish to the website, Firebase Hosting, a mirror or Google Play.
- Google Play submission and Play App Signing remain deferred until after the experimental launch and a separate Super Owner decision.

### iOS

- The native iOS project, bundle identifier, display name and app icon catalog are maintained in source.
- No Apple Developer enrollment, Apple signing certificate, provisioning profile, signing key retrieval, App Store submission or native iOS distribution is performed in this phase.
- The iOS download choice remains an informational “coming soon” notice. It directs users to the web experience and explains Safari's Share → Add to Home Screen path.
- A native iOS build can receive the web fallback URL through `--dart-define=x_mood_WEB_APP_URL=https://<approved-official-host>/`. The implementation rejects non-HTTPS URLs, user-info and non-default ports. The official hostname is not set here because the approved public domain has not been supplied/verified. On the web portal itself, the user is already on the web experience; the iOS notice closes back to that experience.

### PWA

- The manifest, browser favicon, iOS `apple-touch-icon`, and push-notification icon now reference generated PNG icon assets.
- PNG icons are generated from the approved `assets/Xmodule platform symbol web.webp` derivative. The original source asset is not modified.
- Android and iOS native launcher PNGs are generated from the same approved symbol derivative, using a dark brand background and contain-fit composition.
- The web install prompt remains user-initiated when the browser exposes `beforeinstallprompt`; it does not force a browser/OS prompt. iOS Safari guidance uses Add to Home Screen.
- A PWA install experience is not represented as a native iOS app or a native Android APK.

## 2. Security and user-warning handling

A valid signature, HTTPS delivery, reproducible release metadata, SHA-256 publication, malware scanning and update compatibility reduce distribution risk. They do not guarantee that Android or Google Play Protect will never display a warning for a sideloaded APK. Android controls unknown-source installation permission and Play Protect reputation/scanning independently of application UI. The platform must not hide, bypass or misrepresent those system warnings.

Before enabling the public APK button, all of the following must be evidenced:

1. The existing owner-controlled keystore and passwords are securely provisioned to the protected release workflow by the owner; they are never pasted into chat or committed.
2. The Release APK signature matches the preserved certificate SHA-256.
3. The APK package ID, version metadata, checksum and malware scan pass.
4. The official download hostname and exact HTTPS APK URL are approved and configured.
5. Clean-install and in-place-update acceptance passes on owner-authorized physical Android devices.
6. The official website serves the exact verified artifact. Any external referring website links to that official page rather than distributing a separate binary.

## 3. Protected configuration

This change set does not modify:

- Android `applicationId` or namespace.
- iOS `PRODUCT_BUNDLE_IDENTIFIER`.
- Android `google-services.json`.
- iOS `GoogleService-Info.plist`.
- Production or non-production Firebase App IDs, API keys, project IDs, sender IDs, storage buckets or Firebase Console state.
- Android signing key material, Apple signing credentials or provisioning profiles.

The Android and iOS display names and icon resources are presentation assets; they do not alter application identity or Firebase registration.

## 4. Verification scope and limitations

The new GitHub Actions contract suite checks native application identity, display names, Firebase package/bundle registration, icon catalog file references, PWA manifest/PNG metadata, iOS web-fallback URL validation and existing PWA install contracts.

The workflow also runs Flutter analysis, Flutter tests and a Web release build. These results are recorded separately from native Android/iOS builds and device acceptance.

Not established by repository-only checks:

- Visual pixel-by-pixel comparison of generated icons against the approved original artwork on every launcher.
- A signed Android Release APK or physical-device install/update acceptance.
- Android Play Protect reputation or warning-free installation.
- iOS native signing, App Store readiness or physical-device acceptance.
- Real browser install acceptance on current Android Chrome, iOS Safari, desktop Safari, Chrome or Edge.
- The official public website hostname, DNS, TLS, Hosting state or live APK endpoint.
- App Links/Universal Links association with a verified official domain.

No production deployment, Firebase live mutation, signing-key operation, Apple credential operation, Play Store submission, App Store submission or 5,000-persona simulation is authorized or performed by this record.
