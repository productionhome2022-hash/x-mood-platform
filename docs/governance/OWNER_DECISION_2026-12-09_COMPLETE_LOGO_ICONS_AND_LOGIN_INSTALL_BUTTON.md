> **HISTORICAL OWNER DECISION — CLAUSE-SPECIFIC RETENTION — 11 DECEMBER 2026:** This 9 December owner decision is subordinate to the 10 December Constitution and is not a parallel identity authority. Its complete-logo requirement and any login distribution/install requirements remain supplemental where Article 81 or Articles 32–36 are silent, have not been withdrawn or superseded by a later explicit Super Owner decision, and do not conflict with the current Constitution. Any conflicting icon, symbol, role, package, branch or simulation wording is superseded only within the changed scope. The current identity is `X-MOOD PLATFORM` and the original complete logo under Article 81.

---

> **HISTORICAL / SUPERSEDED — 10 DECEMBER 2026:** This prior decision, policy, or seal is retained for historical traceability and evidence only. It is not current policy and has no independent governing authority. The sole current reference is [the complete 81-article X-MOOD PLATFORM constitution](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md), identifier `XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`. Any conflicting earlier wording is superseded by the current constitution.

---

# X-MOOD PLATFORM — Owner Decision Addendum: Complete Logo Icons and Login Install Control

**Decision date:** 9 December 2026  
**Authority:** Super Owner  
**Status:** Approved binding implementation direction  
**Applies to:** Both official repositories, all applications, all interfaces and all platform assets.

## 1. Complete original logo as the universal icon artwork

The complete original X-MOOD PLATFORM logo supplied and approved by Super Owner is the canonical artwork for application icons and branded interface placements. Use the complete logo itself, including its X/infinity artwork and the complete wordmark/name, rather than substituting the standalone symbol.

For each Android, iOS, PWA, web, desktop, tablet and other application/icon target, adapt only the technical presentation required by that target: canvas dimensions, scale, safe margins, background/canvas treatment, file format and resolution. Preserve the complete logo's composition, proportions, typography, infinity construction, colors and effects. Do not redraw, simplify, crop essential content, extract only the symbol, abbreviate the wordmark, or create an alternate logo.

The logo must be scaled responsively to maximize legibility within each icon's actual display area. Validate that the complete name remains as legible as the target's physical pixel dimensions permit. If a target's smallest icon slot cannot render the full wordmark legibly, document the limitation and preserve the complete artwork in the source/master asset; do not silently replace it with a symbol-only design.

The complete logo remains the required identity artwork throughout login, registration, home, navigation, profile, settings, support, application chrome, documentation and other branded interfaces. No other identity element is redesigned by this decision.

This is the latest explicit Super Owner decision and supersedes any conflicting earlier icon-specific wording in prior logo policies, including any instruction that would require a symbol-only app icon.

## 2. Login-screen application distribution and install button

Preserve the existing approved login/registration screen design, layout, spacing, background, typography and all unrelated elements. Within the existing application distribution group, show three distinct options in this order:

1. Android APK.
2. iOS — iPhone and iPad availability/instructions.
3. PWA — open/use the web application and its installation guidance.

Immediately below those three options, show a fourth, separate button with the Arabic label **«تثبيت المنصة على جهازي»** and equivalent localized labels in English, French and Spanish.

The install button must:
- Be visually and functionally separate from the three distribution options.
- Request the browser's native PWA installation prompt on the current device when the browser has exposed a valid `beforeinstallprompt` event.
- Invoke that prompt only following the user's explicit click.
- When native prompting is unavailable (including iOS Safari), present accurate device/browser-specific instructions, including Safari Share → Add to Home Screen for iPhone/iPad.
- Detect already-installed/standalone state and avoid claiming a new installation.
- Never imply that a web shortcut is a native Android or iOS application.
- Preserve the existing signed-APK release gate and iOS native-app availability notice.

The three distribution options must remain above the install button. Do not move, replace, merge, remove or redesign any other login-screen element. All four labels and instructions must support Arabic, English, French and Spanish and respect RTL/LTR.

## 3. Safety and implementation boundaries

Do not change Android namespace/applicationId, iOS bundle identifier, Firebase project/app identifiers, protected Firebase configuration, signing identities, release secrets or deployment settings. Do not publish or deploy. Physical-device acceptance, production operations and other separately gated actions remain subject to their independent Super Owner approvals.

## 4. Verification and evidence

Documentation of this decision does not prove implementation. Record separately:
- source changes and exact commit/blob identifiers;
- automated tests and their actual results;
- CI results on the exact source commit;
- browser/device installation checks, clearly distinguishing unrun checks;
- any rendering limitations for the complete logo at small icon sizes.

Do not claim completion or success without evidence. Keep work on `main` only and preserve historical records.


## 5. Super Owner clarification — direct PWA installation and existing Android signing identity (9 December 2026)

This clarification is binding and must be read with sections 1–4 above:

- The already supplied and approved original Android signing key is the canonical signing identity. Its existence is not to be questioned and the owner must not be asked to provide it again. Use only the existing protected signing configuration/secrets; do not expose, regenerate, rotate, replace or copy key material into source or logs.
- The Android APK option is intended to download the complete signed Android application from the official X-MOOD PLATFORM website. The final release artifact must be built and checked against the existing owner-approved signing certificate, package identity, integrity/checksum and update compatibility before its official download link is activated. Do not substitute an unsigned/debug APK.
- Pressing the PWA option must attempt the browser-native PWA installation prompt immediately from that user gesture when the browser exposes a valid `beforeinstallprompt` event. If that prompt is unavailable, route directly to the official web application and give accurate browser-specific guidance where needed. PWA is not a downloadable APK file.
- The separate “Install the platform on my device” button remains directly below the three options and invokes the same native browser prompt only after the user's explicit click. There must be no unsolicited automatic install banner/panel.
- The iOS option displays a short “coming soon” notice. It then routes the user to PWA or browser-appropriate installation guidance; for iPhone/iPad Safari this is Share → Add to Home Screen. Do not offer a native iOS download until the native app exists and is approved for distribution.
- The complete original logo with its accompanying wordmark/name is the source artwork for Android, iOS, PWA and all other application icons. Adapt canvas, scale, safe margins, background, format and resolution only. Do not use the standalone symbol as a substitute.

This clarification does not authorize publication, production deployment, physical-device testing, Firebase live changes, or any other separately gated operation. If the approved official domain or a required protected release artifact is not available to the implementation, stop at the fail-closed state and report the exact missing evidence; do not invent a domain or ask for a replacement signing key.
