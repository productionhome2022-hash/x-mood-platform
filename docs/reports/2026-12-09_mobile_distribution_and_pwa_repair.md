# X-MOOD PLATFORM — Mobile Distribution, Native Icons and PWA Repair Report

**Date:** 9 December 2026  
**Execution branch:** `main`  
**Platform repository:** `productionhome2022-hash/x-mood-platform`  
**Simulation Lab:** `productionhome2022-hash/x-mood-5000-simulation-lab`  
**Final CI run:** `48326010533` — Flutter CI run 674 — `success`  
**Source commit tested:** `72d141b38a632394a63bddf4387a5cebdbc1c47c`  
**Generated icon commit:** `badf6d7cee0caa9996a65b38efff81dbe7f4c51e`

## 1. Scope and governing boundaries

This repair implements the current Super Owner direction for Android sideload distribution, iOS coming-soon behavior, and PWA installation. It does not replace or amend the 9 December 2026 Supreme Governance Constitution.

No application identity, Firebase registration, signing key, Apple credential, production setting or live service was migrated or changed.

## 2. Changes committed on platform `main`

### Native identity and display names

- Android `namespace`, `applicationId`, Kotlin package and iOS Runner `PRODUCT_BUNDLE_IDENTIFIER` remain `com.mawdda.platform.app`.
- Android launcher label and iOS `CFBundleDisplayName` now use the exact official display name `X-MOOD PLATFORM`.
- Android `google-services.json` and iOS `GoogleService-Info.plist` were not modified. Production and non-production Firebase App IDs and project registrations remain separate and unchanged.

### Android distribution policy

- The existing download control continues to require an HTTPS APK URL and exact allow-listed hostnames through `x_mood_ANDROID_DOWNLOAD_URL` and `x_mood_ANDROID_DOWNLOAD_ALLOWED_HOSTS`.
- The canonical download source is the official X-MOOD PLATFORM website. Other sites may refer users to that official download page; they may not distribute independent APK copies, rebuild or re-sign the package, or mirror the binary without separate Super Owner approval.
- The public APK control remains disabled until a signed, verified Release APK and the approved official hostname/URL are provisioned. This avoids exposing an unsigned/debug APK or a guessed download endpoint. The official endpoint must serve the APK directly over HTTPS and must not redirect to an unapproved external host.
- Google Play submission and Play App Signing remain deferred until after the experimental launch and a separate Super Owner decision.

### iOS distribution behavior

- The native iOS project, Runner bundle identity, display name and AppIcon catalog remain prepared in source.
- No Apple Developer enrollment, certificate, provisioning profile, signing key retrieval, App Store submission or native iOS release was performed.
- The iOS download choice displays a localized coming-soon notice. Its action returns the user to the web experience; in a future native build, `x_mood_WEB_APP_URL` may supply the approved HTTPS web fallback. The implementation rejects non-HTTPS URLs, user-info and non-default ports.
- The web hostname is not hardcoded because the approved public domain was not supplied/verified.

### Native and PWA icons

- A reproducible generator, `tool/generate_native_app_icons.py`, creates Android density icons, every PNG referenced by the iOS AppIcon catalog, PWA 192/512 PNG icons, a distinct 512px maskable icon, and the iOS 180px `apple-touch-icon`.
- All generated icon variants derive from the approved `assets/Xmodule platform symbol web.webp` technical symbol source. The source asset is not altered. The generator removes the near-black source matte, scales the symbol to the target canvas, and gives the maskable icon a separate safe-zone composition.
- `web/manifest.json`, `web/index.html`, and `web/firebase-messaging-sw.js` now reference PNG assets rather than SVG-with-external-image references. Safari receives an explicit `apple-touch-icon`.
- The PWA install prompt remains browser-controlled and user-initiated. iOS Safari users are guided to Share → Add to Home Screen; the PWA is not represented as a native iOS app.

### CI and regression protection

- The Flutter CI workflow now regenerates native/PWA icons from the approved source and commits changed generated assets safely to `main`.
- Added native distribution contract coverage for application IDs, display names, Firebase package/bundle IDs, launcher icon catalog completeness, PWA icon references and HTTPS-only iOS web fallback.
- Updated PWA contract tests for PNG manifest icons, iOS home-screen icon metadata and a distinct maskable asset.

## 3. Final verification results

GitHub Actions run `48326010533` completed successfully on 9 December 2026.

| Check | Result |
|---|---:|
| Native/PWA icon generation and persistence | PASS |
| Node contract suite | 35 passed, 0 failed |
| `flutter analyze --no-fatal-infos` | PASS |
| `flutter test --no-pub` | 50 tests passed |
| `flutter build web --release --no-wasm-dry-run` | PASS |

The final CI run does not represent a native Android Release build, native iOS build, physical-device test, PWA live-hosting test or production deployment.

## 4. Failed attempts and corrective record

Failures were retained and corrected rather than hidden:

- Run `48323281284`: stale copy/regex assertions failed in the newly added contract suite; assertions were corrected.
- Runs `48324154152` and `48324504673`: generated icon persistence failed due to concurrent Git updates and unstashed dependency-lock changes; the workflow now rebases with autostash and fast-forward push retries.
- Run `48325220988`: the standard and maskable PWA icons were identical because Pillow's thumbnail operation did not upscale the source; the generator now scales to the requested safe-zone dimensions and the regression suite asserts distinct outputs.
- Run `48326010533`: all configured checks passed.

## 5. Explicitly open release gates

1. **Official domain:** Super Owner must supply/confirm the canonical public hostname and download page. Until then, do not set or guess the APK URL, host allow-list, iOS web fallback URL, Android App Links domain or iOS Universal Links domain.
2. **Android signing:** the owner-controlled keystore, password material and certificate fingerprint must be provisioned and verified through the protected release workflow. No signing key was accessed or changed in this repair.
3. **APK acceptance:** a Release APK must pass signature/fingerprint validation, package/version validation, checksum and malware scanning, then owner-authorized clean-install and update tests on physical Android devices before the website button is enabled.
4. **System warnings:** HTTPS and a valid signature reduce risk but cannot guarantee that Android or Google Play Protect will never show a sideloading or reputation warning. The application must not hide, bypass or misrepresent OS security prompts.
5. **Direct endpoint behavior:** the final official APK endpoint must be checked for redirects and must serve the exact artifact on the allow-listed host; this live behavior is not yet tested.
6. **App Links / Universal Links:** `assetlinks.json`, Android `autoVerify`, iOS Associated Domains and `apple-app-site-association` remain unconfigured until the official domain and platform association values are verified.
7. **iOS native release:** no Apple signing credentials, App Store listing or native iOS distribution is part of this phase.
8. **PWA live acceptance:** browser/OS install flows still require real-browser and owner-authorized device acceptance after an approved website deployment.

No production deployment, Firebase live mutation, billing change, Apple credential operation, Android signing-key operation, Play Store/App Store submission, physical-device test or 5,000-persona simulation was performed.

## 6. Final assessment

The source-level identity, display-name, icon-generation, PWA metadata and iOS coming-soon fallback repairs are implemented and pass the final configured GitHub CI checks. The platform is **not yet authorized or ready to expose a public APK download**: the approved domain, signed Release artifact and physical-device acceptance are outstanding. iOS remains a coming-soon native application with the web/PWA route as its interim experience.
