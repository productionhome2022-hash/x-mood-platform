> **CURRENT OWNER DIRECTIVE — 20 DECEMBER 2026:** All work, including engineering, documentation, review, testing and governance synchronization, is restricted to the primary repository `productionhome2022-hash/x-mood-platform` on `main` and the approved production environment. No branch, Pull Request, lab repository, alternate repository, lab read, lab query, lab synchronization or lab modification is authorized. All prior `DOCS_ONLY_STANDING_EXCEPTION` language is historical and superseded. Current status: `PRIMARY_MAIN_ONLY_NO_LAB_ACCESS`.

---

# XMODE PLATFORM — Phase 1 Web/PWA Browser and Physical-Device Acceptance Register

**Register ID:** `PHASE1_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-18`
**Governing authority:** `XMODE-SUPREME-GOVERNANCE-20261220-82ARTICLES-FINAL` — Articles 34, 35, 36, 68, 70 and 71.
**Repository / branch:** `productionhome2022-hash/x-mood-platform` / `main`.
**Current state:** `OPEN — NOT RUN` until actual browser/device evidence is recorded. This register is an evidence ledger, not an assertion of compatibility.

## Binding rules

1. The website and installed PWA are the same XMODE PLATFORM application: same source code, backend services, APIs, identity/UID, authorization, sessions, databases and data contracts. No new account, profile or wallet may be created when switching browser ↔ installed PWA. The same canonical account UID must be observable on both surfaces; record a redacted UID correlation proof.
2. Phase 1 validates Web/PWA on real Android and iOS/iPadOS devices, desktop and tablets. These are Web/PWA tests, not Android Native or iOS Native builds.
3. Android Native remains Phase 2 only after formal Phase 1 acceptance. iOS Native remains Phase 3 only after Android acceptance and Apple signing readiness.
4. A CI build, emulator, simulator, responsive viewport emulation or Playwright/WebKit automation is not a substitute for a physical-device row. Record simulated results separately and never upgrade them to physical PASS.
5. PWA installation is OS/browser-dependent and cannot be forced by the website. Record the actual browser-supported install route, standalone launch and limitations. The complete Web App must remain usable without installation.
6. A feature that requires a native API unavailable in the tested browser must be marked `NATIVE-ONLY / DEFERRED` or `UNSUPPORTED WITH FALLBACK`, not PASS. Missing native capability must not disable unrelated Web/PWA functionality.
7. Use synthetic isolated accounts and non-sensitive test data only. Do not include passwords, tokens, secrets, real member data, private balances or personal identifiers in evidence.

## Owner visual evidence — reviewed 18 December 2026

**Evidence state:** `VIDEO_EVIDENCE_AVAILABLE`; frame review completed. The four runtime screenshots are not the four approved multilingual design-reference images.

- `350497.mp4`: 346 frames reviewed.
- `350496.mp4`: 216 frames reviewed.
- `350435.jpg`, `350493.jpg`, `350494.jpg`, `350495.jpg`: four runtime screenshots of the Arabic state.
- Total video frames reviewed: 562.

**Confirmed findings:** a large solid grey rectangle repeatedly occupies the login-card body below its heading and obscures/replaces the expected visible authentication controls. The automatic PWA notice appears at the bottom and may overlap lower login/navigation content on short viewports. Branding and the cinematic hero remain visible and must be preserved. The grey region's rendered owner/root cause is `NOT IDENTIFIED`; no source-only review closes it.

### Required reproducible visual regression cases

| Case | Reproduction / assertion | Initial status |
|---|---|---|
| VIS-LOGIN-001 | On the exact deployed SHA in a physical Android browser, verify email/password fields, labels, focus, keyboard and submit render inside the login card; no solid grey occluding region. | NOT RUN |
| VIS-LOGIN-002 | Repeat in registration, guest, password reset and privacy states; verify expected controls are visible and interactive. | NOT RUN |
| VIS-PWA-003 | Wait for the automatic PWA notice on a short viewport; verify it never overlaps login fields, sign-in, registration, guest, reset, app choices, legal/support links or bottom navigation. | NOT RUN |
| VIS-PWA-004 | Dismiss the notice, open the keyboard, scroll and rotate; verify layout, safe areas, focus and all actions remain reachable. | NOT RUN |
| VIS-REF-005 | Compare the four approved AR/EN/FR/ES design references separately against actual rendered states in their corresponding language/direction. | NOT RUN |
| VIS-RUNTIME-006 | Correlate browser console/network/DOM or Flutter-renderer diagnostics with exact SHA to identify the grey region's owning element/integration; preserve sanitized evidence. | NOT RUN |

Preserve the approved brand, cinematic hero, layout and login flow. Diagnose and correct only the proven cause with the smallest safe change. Every result must include exact SHA, device/OS/browser/version, viewport/orientation, language/direction and sanitized evidence. Grey-region root cause and real-device visual acceptance remain `OPEN`.

## Required execution matrix

| Target | Browser coverage to record | Required runtime evidence | Initial status |
|---|---|---|---|
| Physical Android phone | Chrome stable, Firefox Android, Edge Android; Samsung Internet where device/scope supports it | Browser Web App, PWA install/Add to Home Screen, standalone launch, relaunch/update, session continuity, offline/reconnect, permissions and supported media APIs | NOT RUN |
| Physical Android tablet | Chrome and at least one alternate supported browser | Responsive layout, portrait/landscape, virtual keyboard, dialogs, navigation, session continuity, install and update | NOT RUN |
| Physical iPhone | Safari, Chrome iOS, Firefox iOS, Edge iOS where available; record actual engine/version | Full Web App, browser-specific Share/Add to Home Screen route, standalone launch, same-account continuity, permissions and accurate fallbacks | NOT RUN |
| Physical iPad | Safari and at least one additional available browser | Tablet layouts, split/resize behavior where applicable, orientation, keyboard, install/standalone and same-account continuity | NOT RUN |
| Desktop/laptop | Chrome, Edge, Firefox; Safari on macOS | Responsive breakpoints, install/Add to Dock where supported, keyboard/focus, screen reader, zoom, multi-window/session continuity and offline/reconnect | NOT RUN |

Do not claim support for a browser, OS release, device family or engine version not actually tested. If a browser is unavailable on a target OS, record `NOT AVAILABLE ON TARGET OS` rather than silently omitting it.

## Common assertions for every physical-device row

- Same account UID, profile, roles, permissions, wallet and server-side data when switching browser Web App ↔ installed PWA; no duplicate account/profile/wallet.
- Registration, email verification, guest restrictions, sign-in, password recovery, logout, session expiry/restore, deep links and reauthentication.
- All authorized platform sections and services use the same backend and server-enforced rules; no dead controls or mock-only success states.
- AR/EN/ES/FR, RTL/LTR, viewport, orientation, safe areas, virtual keyboard, accessibility, loading/error/empty states and network interruption/recovery.
- Manifest, icons, start URL, scope, display mode, service-worker registration/lifecycle, cache privacy/isolation, update and offline behavior from the exact built/deployed artifact.
- Capability Matrix classification for camera, microphone, notifications, file access, location, background operation, Bluetooth/NFC and other device APIs.

## Evidence record — one entry per device/browser combination

| Field | Required value |
|---|---|
| Exact tested Commit SHA | NOT RUN |
| Test timestamp (Asia/Damascus) | NOT RUN |
| Device model / hardware | NOT RUN |
| OS name and exact version/build | NOT RUN |
| Browser name and exact version | NOT RUN |
| Browser engine and exact version | NOT RUN |
| Viewport / pixel ratio / orientation | NOT RUN |
| Language and direction | NOT RUN |
| Synthetic test account UID (redacted or test-only ID) | NOT RUN |
| Web ↔ PWA same-account/session/data assertions | NOT RUN |
| Feature journeys and service results | NOT RUN |
| Install route / standalone / update / offline | NOT RUN |
| Capability Matrix and fallback classification | NOT RUN |
| Accessibility / keyboard / screen-reader evidence | NOT RUN |
| Screenshots/video and sanitized console/network diagnostics | NOT RUN |
| Result (`PASS`, `FAIL`, `BLOCKED`, `NOT RUN`) | NOT RUN |
| Reviewer and evidence location | NOT RUN |

## Phase 1 acceptance rule

Phase 1 remains `OPEN` until every required supported target has a real physical-device/browser result, every authorized feature journey passes, same-account continuity is proven, unsupported native capabilities are explicitly classified, and all exact-SHA automated workflows succeed. Any missing, skipped, queued, cancelled, simulated-only or unrun required row is not PASS. Do not open Phase 2 while this register is incomplete or any required row is not PASS.

**Current acceptance decision:** `OPEN — NOT RUN`. No physical-device compatibility or Phase 1 acceptance is claimed by this register's creation.

## PWA install and startup acceptance additions — 18 December 2026

| ID | Required evidence | Status |
|---|---|---|
| PWA-INSTALL-006 | On Android Chrome with the PWA already installed, getInstalledRelatedApps identifies the same manifest app; UI reports already installed and does not send the user to the browser menu. | NOT RUN — physical device |
| PWA-INSTALL-007 | On a supported, not-yet-installed browser, beforeinstallprompt is captured before Flutter startup; the in-flow notice appears inside the distribution card; the separate install button invokes prompt() synchronously from the click; no floating/fixed overlay appears. | NOT RUN — physical device |
| PWA-INSTALL-008 | PWA access option opens the official web app directly; the separate install action is the only control that requests installation. | NOT RUN — physical device |
| PWA-STARTUP-001 | After install/reopen/update, the dark branded HTML bootstrap shell appears before Flutter's first frame and is removed only after flutter-first-frame; no white flash is visible. | NOT RUN — physical device |
| AUTH-VIS-001 | The gray rectangle in the supplied recordings is identified by its live DOM owner/source and removed; email/password fields, login, registration and guest actions are visible and usable. | OPEN — root cause not yet identified |



## Cloud provider acceptance and service-availability evidence — 18 December 2026

For every required cloud provider/service used by Web/PWA, record the actual provider decision; do not infer availability from configuration presence or impose assistant/application-created isolation solely from billing/card/free-quota classification.

| Evidence field | Required record |
|---|---|
| Provider / service / project / resource ID / region | Exact verified identifiers |
| Account plan and applicable entitlement/quota | Provider dashboard/API evidence |
| Activation or connection attempt | Exact operation and timestamp |
| Provider response | Exact status/code/message or official status evidence |
| Result | PROVIDER_ENABLED / PROVIDER_REQUIRES_BILLING / PROVIDER_REQUIRES_PAYMENT_METHOD / PROVIDER_NO_FREE_TIER / PROVIDER_QUOTA_EXHAUSTED / PROVIDER_REJECTED / NOT_VERIFIED |
| Feature impact | Actual dependent capability unavailable/available; no invented isolation state |
| Test evidence | Exact-SHA integration result and sanitized logs |

A successful provider response must be followed by integration testing. A provider refusal is recorded as such and is not PASS for the affected feature. Do not bypass the provider, enable Billing/Blaze, add a payment method, purchase a paid plan/SKU or incur spending without separate explicit Super Owner authorization. Free services available within quota must be tested with their correct original identities. Other providers/services continue according to their own actual responses. Initial status for new evidence rows: NOT RUN.
