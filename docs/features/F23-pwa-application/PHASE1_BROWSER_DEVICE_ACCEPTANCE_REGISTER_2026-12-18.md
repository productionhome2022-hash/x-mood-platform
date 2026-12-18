# X-MOOD PLATFORM — Phase 1 Web/PWA Browser and Physical-Device Acceptance Register

**Governing authority:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`, Articles 1, 33–36, 68, 68 bis, 70, 71, 81 and 82.  
**Operational record:** GitHub Issue #102.  
**Phase:** `PHASE_1_WEB_PWA_ACTIVE`.  
**Status:** `OPEN — REAL-BROWSER / PHYSICAL-DEVICE ACCEPTANCE NOT YET EVIDENCED`.  
**Baseline source HEAD before this register:** `b8aefdf94c26adbbe4d20d05912d93087f0ef898`.

## 1. Scope and non-negotiable boundaries

The browser website and installed PWA are the same X-MOOD PLATFORM application. They must use the same application code, backend services, APIs, identity, account/UID, authorization, session model, databases and data contracts. Switching between browser and installed PWA must not create a second account, profile, wallet or member record.

Phase 1 requires the Web/PWA application to be tested in real browsers and on physical Android and iOS/iPadOS devices, in addition to desktop and tablet browsers. This is Web/PWA acceptance, not native Android or iOS testing.

- Android Native build, signing, APK artifact creation and native device tests are prohibited until formal Phase 1 acceptance and Phase 2.
- iOS Native build, signing and native device tests are prohibited until Phase 3, after Android acceptance and Apple signing identity readiness.
- Use synthetic isolated test accounts and verified free/non-billable services only. Do not access real member data, balances or sessions.
- No public deployment, protected Production mutation, Billing/Blaze activation, paid SKU, paid service, or 5,000-persona simulation is authorized by this test register.
- The simulation lab remains fully frozen under Article 76. No inspection, query, test, documentation or synchronization is permitted there.
- A CI build, manifest check, emulator, desktop browser simulation or screenshot is not physical-device acceptance.

## 2. Required browser/device matrix

Every row begins as `NOT RUN`. A row may become `PASS` only after the evidence fields in section 5 are completed and reviewed. Record the exact browser, OS and device versions tested; do not infer universal compatibility from one device.

| Test ID | Target | Required checks | Initial status |
|---|---|---|---|
| AND-PHYS-01 | Physical Android phone; Chrome stable | Responsive layout, login/session, PWA install eligibility, install, standalone launch, icon, update, logout/cache isolation, core journeys | NOT RUN |
| AND-PHYS-02 | Physical Android tablet; Chrome stable | Tablet breakpoints, portrait/landscape, touch, keyboard, install and standalone launch | NOT RUN |
| AND-BR-03 | Physical Android device; Edge stable | Web app runtime, browser-specific install guidance, routing and session continuity | NOT RUN |
| AND-BR-04 | Physical Android device; Firefox stable | Web app runtime, responsive behavior, supported API fallbacks and session continuity | NOT RUN |
| IOS-PHYS-01 | Physical iPhone; Safari stable | Web runtime, Share → Add to Home Screen, installed PWA launch, standalone behavior, safe areas, session continuity | NOT RUN |
| IOS-PHYS-02 | Physical iPad; Safari stable | Tablet layout, orientation, home-screen installation, standalone launch and session continuity | NOT RUN |
| IOS-BR-03 | Physical iPhone/iPad; Chrome stable | Web runtime under iOS WebKit, accurate install guidance/fallback, navigation and session continuity | NOT RUN |
| IOS-BR-04 | Physical iPhone/iPad; Firefox stable | Web runtime under iOS WebKit, accurate install guidance/fallback, navigation and session continuity | NOT RUN |
| DESK-WIN-01 | Physical Windows desktop; Chrome stable | Install prompt/menu, standalone launch, keyboard, screen reader, update and offline/error handling | NOT RUN |
| DESK-WIN-02 | Physical Windows desktop; Edge stable | Install prompt/menu, standalone launch, keyboard, screen reader, update and offline/error handling | NOT RUN |
| DESK-WIN-03 | Physical Windows desktop; Firefox stable | Browser runtime, responsive layout, supported API fallbacks and session continuity | NOT RUN |
| DESK-MAC-04 | Physical macOS device; Safari stable | Browser runtime, Add to Dock where supported, standalone launch and session continuity | NOT RUN |
| DESK-MAC-05 | Physical macOS device; Chrome/Edge stable | Browser install behavior, standalone launch and update | NOT RUN |
| DESK-LINUX-06 | Physical Linux desktop; Chrome/Firefox stable | Browser runtime, responsive layout, keyboard and supported API fallbacks | NOT RUN |
| TABLET-07 | Physical tablet in supported OS/browser | Responsive layout, orientation, safe areas, touch and virtual keyboard | NOT RUN |

For iOS, browser brands may use the system WebKit engine. Record the actual engine and OS version; do not claim independent engine coverage where the OS enforces a shared engine. Installation is user-initiated and browser/system-dependent; a website cannot force installation.

## 3. Functional acceptance journeys

Run the same synthetic account through the browser website and installed PWA, in both directions. Record the same Firebase Auth UID (or canonical account identifier) and prove that no duplicate member, profile, wallet or entitlement record is created.

| Journey ID | Journey | Required evidence | Initial status |
|---|---|---|---|
| ID-01 | Register, email verification, login, logout, restore and session refresh | Same UID, server authorization and session behavior | NOT RUN |
| ID-02 | Guest entry and transition to authenticated account | No duplicate identity or privilege escalation | NOT RUN |
| ID-03 | Profile, settings, language and theme | State persists and synchronizes across website/PWA | NOT RUN |
| NAV-01 | Main navigation, deep links, back/forward and reload | No broken routes or lost authorized state | NOT RUN |
| NOTIF-01 | Notification permission and delivery where supported | Accurate permission/fallback behavior and correct routing | NOT RUN |
| ROOM-01 | Public/private/rented-room journeys according to account permissions | Same backend state and server-side authorization | NOT RUN |
| CHAT-01 | Conversations and media attachments according to permissions | Upload/download, retry, privacy and cache isolation | NOT RUN |
| ECON-01 | Wallet, store, gifts and rewards using approved synthetic test data | No duplicate or client-authored ledger effects | NOT RUN |
| ADS-01 | Ads and Media Workspace journeys available to the test role | Campaign/creative permissions, media lifecycle and proof handling | NOT RUN |
| CALL-01 | Browser-supported call journeys where implemented and permitted | Microphone/camera permissions, reconnect, lifecycle and graceful unsupported states | NOT RUN |
| OWNER-01 | Super Owner operations visible only to authorized test identity | Server-enforced role checks and audit evidence | NOT RUN |

A feature that is not implemented or is blocked must be recorded as `FAIL`, `BLOCKED` or `NOT RUN` with the exact reason; it must not be marked PASS because its screen or button exists.

## 4. PWA lifecycle, privacy and capability checks

- Confirm HTTPS, manifest name/short name, `start_url`, `scope`, `display: standalone`, icons and maskable icon behavior.
- Confirm install prompt behavior only where the browser exposes the relevant API; verify accurate browser-specific fallback guidance otherwise.
- Confirm installed launch opens the same X-MOOD PLATFORM application, not a bookmark that merely opens a normal browser tab.
- Verify service-worker registration/control, cache versioning, update notification, activation, recovery and rollback behavior.
- Verify offline behavior only for features designed to work offline; network-dependent actions must show accurate unavailable/retry states.
- Verify logout, account switching and session revocation invalidate private cached state. Cache Storage/IndexedDB must not become a second source of truth or retain private chat, wallet, credentials or authenticated API responses.
- Test file upload/download, camera, microphone, notifications, location and other Web APIs only where the browser supports them and permission is granted. Record unavailable native capabilities as platform limitations; do not simulate success.
- Verify Arabic/English/French/Spanish, RTL/LTR, portrait/landscape, keyboard, touch, virtual keyboard, screen reader, contrast, focus, safe areas and responsive breakpoints.
- Capture console errors, network failures, HTTP headers, performance measurements and accessibility findings.

## 5. Mandatory evidence record for each test

Each test result in Issue #102 must include:

1. Test ID and exact result: `PASS`, `FAIL`, `BLOCKED` or `NOT RUN`.
2. Commit SHA and deployed/build artifact identity actually tested.
3. Device manufacturer/model, OS version/build, browser name/version and rendering engine/version.
4. Screen dimensions, pixel ratio, orientation, locale, network conditions and install mode (browser tab or installed standalone).
5. Synthetic account identifier/UID in redacted form; never record credentials, tokens, secrets or personal member data.
6. Reproducible steps, expected/actual result, timestamps and any limitation.
7. Screenshots/video or other evidence with sensitive data removed.
8. Linked CI Run ID/Job/Step where applicable; CI evidence does not replace the physical-device evidence.

## 6. Current acceptance decision

- Automated repository checks are tracked separately against the latest exact `main` SHA in Issue #102.
- No physical-device or real-browser acceptance is inferred from this register's creation, a Flutter Web build, manifest validation, emulator tests or CI success.
- Phase 1 remains `OPEN` until the required matrix and same-account website/PWA journeys have evidence reviewed against one exact source SHA.
- Phase 2 Android Native must remain closed until the formal Phase 1 acceptance record exists. Phase 3 iOS Native remains closed until Android acceptance and Apple signing readiness.

