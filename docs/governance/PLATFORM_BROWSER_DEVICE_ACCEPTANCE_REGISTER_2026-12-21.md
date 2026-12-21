# X-MOOD PLATFORM — Browser and Physical-Device Acceptance Register

**Register ID:** PLATFORM_BROWSER_DEVICE_ACCEPTANCE_REGISTER_2026-12-21
**Governing Constitution:** X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-01
**Repository / branch:** productionhome2022-hash/x-mood-platform / main
**State:** OPEN — NOT RUN unless a row contains direct, reviewed evidence.

## Binding rules

1. Web/PWA, Android Native and iOS Native are parallel development and test tracks. This register does not create phase gates.
2. CI, emulators, simulators and viewport emulation do not substitute for physical-device evidence. Record them separately.
3. Use synthetic isolated accounts and non-sensitive data. Never include passwords, tokens, secrets, real member data, private balances or personal identifiers in evidence.
4. Record the exact tested Commit SHA, device model, OS/build, browser/version/engine, viewport, orientation, language/direction, test path, result and sanitized evidence.
5. Do not claim compatibility for an untested device, browser, OS or engine.
6. PWA installation is browser/OS-dependent. Record the actual install route, standalone launch, update and limitations; the complete Web App must remain usable without installation.
7. Any missing test remains NOT RUN. Failure is FAIL. A blocker is BLOCKED with reason. No inferred PASS.

## Required physical-device targets

| Target | Required coverage |
|---|---|
| Infinix X6852 | Android 15, Chrome, portrait/landscape, Web/PWA, installed PWA |
| Samsung A10s | Android version/build recorded, Chrome and available alternate browser, portrait/landscape |
| Redmi Note 8 | OS/build and browser/version recorded, portrait/landscape |
| Redmi Note 10 | OS/build and browser/version recorded, portrait/landscape |
| Redmi Note 11 | OS/build and browser/version recorded, portrait/landscape |
| Tecno devices | Exact model/OS/browser recorded for each physical device |
| iPhone X and later supported models | Exact iOS version, Safari and other available browsers, portrait/landscape |
| Tablets | Android tablet and iPad where available; orientation, keyboard and responsive layout |
| Desktop/laptop | Chrome, Safari on macOS, Opera and other declared supported browsers |

## Common assertions

- Same account UID, profile, roles, permissions, wallet and server data across browser Web App and installed PWA.
- Registration, email verification, optional biometric verification, guest restrictions, sign-in, recovery, logout, session expiry and restoration.
- All authorized services call real backends and enforce server-side authorization; no dead controls or mock-only success.
- Arabic/English/French/Spanish, RTL/LTR, responsive layout, safe areas, keyboard, accessibility and loading/error/empty states.
- Manifest, icons, start URL, scope, standalone display, Service Worker lifecycle, cache privacy, update, rollback, offline/reconnect and deep links.
- Camera, microphone, notifications, file access, location and other device APIs are tested or explicitly classified with a supported fallback.

## Visual regression

Compare the four approved AR/EN/FR/ES references with the actual rendered state in the matching language and direction. Preserve the approved logo, cinematic hero, login flow and layout. The previously observed grey login-card body and possible PWA notice overlap remain OPEN until the exact runtime owner is identified, repaired and verified on a physical device/browser.

## Evidence row template

| Field | Value |
|---|---|
| Commit SHA | NOT RUN |
| Timestamp UTC / Asia-Damascus | NOT RUN |
| Device model and hardware | NOT RUN |
| OS version/build | NOT RUN |
| Browser/version/engine | NOT RUN |
| Viewport/pixel ratio/orientation | NOT RUN |
| Language/direction | NOT RUN |
| Synthetic account reference | NOT RUN |
| Web ↔ PWA continuity | NOT RUN |
| Feature journeys | NOT RUN |
| Install/standalone/update/offline | NOT RUN |
| Accessibility/performance/security | NOT RUN |
| Evidence links and reviewer | NOT RUN |
| Result | NOT RUN |

No row becomes PASS without direct evidence tied to the exact Commit SHA.
