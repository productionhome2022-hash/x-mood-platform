# X-MOOD PLATFORM — Decision Register

**Register ID:** XMP-DECISION-REGISTER-2026-12-09-01  
**Authority:** Super Owner  
**Canonical branch:** `main`  
**Scope:** Both official repositories and all platform applications.

This register is the concise index of currently controlling decisions. It is not a substitute for the full decision text. Future decisions must be added here only after an explicit Super Owner decision is recorded in a dated decision document.

| Decision ID | Date | Status | Scope | Controlling record | Supersedes / resolves |
|---|---|---|---|---|---|
| XMP-CONST-2026-12-09 | 2026-12-09 | Supreme and effective | Platform-wide governance, identity, policy, authority, security, operations and approvals | [Supreme Governance Constitution](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md) | Replaces conflicting prior governance references within its scope; preserves historical evidence |
| XMP-OWNER-2026-12-09-LOGO-DISTRIBUTION-INSTALL | 2026-12-09 | Approved and binding | Complete original logo for all icons; login distribution order; independent install button; native prompt/fallback behavior; protected identifiers and no-deploy boundary | [Complete Logo Icons and Login Install Control](OWNER_DECISION_2026-12-09_COMPLETE_LOGO_ICONS_AND_LOGIN_INSTALL_BUTTON.md) | Supersedes earlier conflicting symbol-only icon instructions; clarifies the implementation requirements for login distribution and install behavior |

## Current rulings by subject

- **Identity artwork:** use the complete original logo and full wordmark for every icon. The standalone symbol is not an alternate icon master. Technical fit adaptations only.
- **Distribution origin:** official website only for Android APK and PWA access. Do not invent a URL.
- **Android APK:** use the existing original signing identity supplied/approved by Super Owner, through protected secure configuration. Do not request it again, rotate it, regenerate it or expose it. Public download remains gated on verified signed release artifact, identity/integrity/update checks and an official website URL.
- **PWA option:** direct navigation to the web app, not an install-help dialog.
- **iOS:** concise “coming soon” notice; guide to PWA/browser installation, including Safari Share → Add to Home Screen on iPhone/iPad.
- **Separate install control:** immediately below the three platform options; user click triggers the browser-native install prompt when available; otherwise accurate platform-specific instructions. No unsolicited automatic install panel.
- **Screen design:** preserve all unrelated login-screen content and styling.
- **Protected settings:** no changes to native IDs, Firebase IDs/configuration, signing identities or deployment configuration.
- **Branch:** `main` only.
- **Independent approvals:** production/deployment, live Firebase, billing, physical devices, signing operations, real-member/real-balance effects and 5,000-persona/equivalent load tests remain separately gated.

## Change-control protocol

A future decision entry must include: unique decision ID, exact date, authority, approval evidence/reference, scope, explicit current ruling, affected paths, exact older decision/document clauses superseded, effective point, implementation status and verification evidence. Do not infer supersession from file modification time or commit order alone. A decision supersedes only the clauses within its declared scope. Preserve the superseded document and its historical record.

If a genuine conflict remains between current approved decisions, stop only the affected work and request a narrowly scoped Super Owner ruling. Do not resolve it by choosing the oldest or newest text mechanically.


## 9 December 2026 implementation clarification

The PWA option attempts the native browser install prompt directly on the user's click when a valid `beforeinstallprompt` event is available; otherwise it opens the official web app and provides localized browser guidance when relevant. The independent install button remains separate and also invokes the prompt only after an explicit click. No automatic install banner/panel is permitted. iOS remains “coming soon” and directs users to PWA/browser-specific installation guidance. This clarification narrows the prior PWA option wording and does not create a second or competing decision.

## Current official distribution ruling (constitution articles 66–70)

- One origin only: the official X-MOOD PLATFORM website/domain for Android APK, PWA and iOS fallback.
- Android: direct complete signed APK download from the official domain. Existing owner-approved signing identity only; no re-request, rotation or replacement. Verify certificate, package ID, SHA-256, integrity and update compatibility. No debug APK.
- PWA: open official web app directly and prompt native installation from user gesture when supported. The separate install button remains below all three app choices and enables standalone desktop/home-screen access. No auto-prompt banner.
- iOS: concise “coming soon” notice, then official PWA and browser-specific install guidance.
- Do not claim zero OS warnings; remediate controllable causes and disclose remaining system notices.
- APK operational status remains blocked pending verified official-domain configuration and signed release artifact. Do not invent domain, endpoint or artifact.
