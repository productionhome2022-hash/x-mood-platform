# X-MOOD PLATFORM — Current Executive Baseline

**Baseline ID:** XMP-EXEC-BASELINE-2026-12-09-01  
**Authority:** Super Owner  
**Effective:** 9 December 2026  
**Status:** Binding operational index; subordinate only to newer explicit Super Owner decisions and the supreme constitution.  
**Canonical branch:** `main`  
**Repositories:** `productionhome2022-hash/x-mood-platform` and `productionhome2022-hash/x-mood-5000-simulation-lab`

> This file is the first stop for every future implementation, audit, or maintenance task. Do not reconstruct current policy from old conversations, commit chronology, or historical documents. Read this baseline, then the linked current decision(s), then the supreme constitution. Historical sources are evidence, not competing instructions.

## 1. Authority and resolution order

1. Newer explicit, documented Super Owner decision, within its stated scope.
2. Supreme constitution: [X-MOOD PLATFORM Supreme Governance Constitution — 9 December 2026](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md).
3. This current executive baseline and its [Decision Register](DECISION_REGISTER.md), which index and operationalize the current decisions but do not amend the constitution.
4. Historical baselines, policies, code comments, old READMEs, commits and test records only as historical evidence, unless a current decision expressly retains them.

A newer decision supersedes an older one only within the newer decision's explicitly stated scope. It does not silently repeal unrelated constitutional rules. Never revive a superseded rule. If two current approved decisions genuinely conflict and scope cannot resolve the conflict, stop the affected change and request a specific Super Owner decision; do not guess.

## 2. Current binding product decisions

### 2.1 Complete original logo and all icons
The complete original X-MOOD PLATFORM logo, including its full wordmark/name and original X/Infinity composition, is the master artwork for every application icon and branded placement. Adapt only technical canvas, scaling, safe margins, background treatment, file format and resolution. Preserve the full artwork and accompanying name; do not extract a symbol-only substitute, redraw, simplify, crop essential content or invent alternate marks. If a very small icon cannot display the name legibly, retain the complete master artwork and record the target-size limitation.  
Controlling decision: [Super Owner decision — complete logo icons and login install control, 9 December 2026](OWNER_DECISION_2026-12-09_COMPLETE_LOGO_ICONS_AND_LOGIN_INSTALL_BUTTON.md).

### 2.2 Official website is the single distribution/access origin
The official X-MOOD PLATFORM website is the sole user-facing distribution and access origin for Android APK and PWA. Never invent or hardcode an unverified production domain or URL.

- **Android APK:** the login-screen Android option initiates download of the approved, complete Android release from the official website. The original Android signing identity/key supplied and approved by Super Owner is the canonical signing identity. Preserve and use the existing protected signing configuration; never ask for a replacement merely because a workflow or local environment cannot read a protected secret. Never generate a new signing identity, change the application ID, expose key material, or silently fall back to debug/unsigned APK. Verify release artifact signature/certificate identity, integrity/checksum, package identity and update compatibility before enabling the public download link. If any required artifact or verification is absent, keep the link safely unavailable and report the exact missing evidence; do not describe the product policy as requiring the owner to supply the key again.
- **iOS native app:** show a short localized notice that the native application will be available soon. Do not offer a nonexistent native download.
- **PWA option:** open the live web application directly from its official origin; do not replace this option with an installation-help dialog.
- **Separate install button:** immediately below Android, iOS and PWA, show the independent localized “Install the platform on my device” button. On browsers exposing a valid `beforeinstallprompt`, call the native browser prompt only after this explicit user click. If unavailable, provide accurate browser/OS instructions. On iPhone/iPad Safari, use Share → Add to Home Screen. Detect standalone/already-installed state and never claim a native app was installed when only a web shortcut/PWA was added.

Keep the existing approved login screen and unrelated elements unchanged. Preserve the option order: Android APK, iOS, PWA, then the separate install button. All labels and guidance support Arabic, English, French and Spanish with correct RTL/LTR.

### 2.3 Protected technical identities
Do not change Android namespace/applicationId, Kotlin package, iOS Runner bundle identifier, Firebase project/app IDs, protected Firebase configuration, signing identities, release secrets, deployment settings or production domains. The canonical native package/bundle ID remains `com.mawdda.platform.app`. Existing protected signing material is used only through its approved secure configuration; never print or copy secrets into source, logs, documentation or chat.

### 2.4 Branch and safety controls
All development, tests, fixes and documentation changes use `main` only in both repositories. No additional branch without explicit prior Super Owner approval. No production deploy, live Firebase mutation, billing/Blaze change, real-member/real-balance operation, retention change, physical-device test, iOS signing identity operation, or 5,000-persona/equivalent load test without its own explicit, specific, prior approval. Development authorization is not approval for these gated actions.

## 3. Implementation evidence is separate from policy approval

A policy being approved does not prove a feature is implemented. For every item record source paths, commit SHA, blob SHA, automated test command/result, CI run tied to the exact commit, and any unrun or blocked validation.

Current audit observations at baseline creation:
- The controlling 9 December decision exists in both repositories.
- The supreme constitution exists at the path linked above in both repositories.
- The previous `lib/widgets/x_mood_app_downloads.dart` implementation still contains an Android URL/host readiness gate, PWA help-dialog behavior, and an install button that opens help rather than invoking the retained native prompt. Therefore the required interaction is **not yet verified complete**.
- `web/install-prompt.js` currently creates an automatic install panel and owns a private deferred prompt; it does not expose a safe user-initiated bridge for the separate Flutter login button. The automatic panel conflicts with the approved no-extra-banner experience and requires reconciliation.
- A PWA contract test exists, but it currently asserts the old panel implementation. It must be updated to test the approved behavior rather than weakening or deleting coverage.
- APK public availability is not proven by the existence of a signing key alone. The approved signed release artifact, certificate match, integrity evidence, package identity and official-origin URL must be verified before the link is enabled. This is an artifact/release verification obligation, not a request for the owner to resupply the already-approved key.
- Native iOS availability remains “coming soon”; do not initiate Apple signing or store publication.

Do not mark any item complete until source and test evidence support it. Separate automated/static tests, CI, emulators, browser testing, physical devices and production checks.

## 4. Historical document handling

Do not delete historical policies, baseline documents, successful test reports or commits. Where an old document contains a superseded instruction, add a clear historical/superseded notice and link to the controlling decision when editing it is necessary. Do not cite an old document as current authority when this baseline or a newer decision governs the subject.

## 5. Mandatory start-of-task procedure

Every future agent/developer must:
1. Read this file first.
2. Read [Decision Register](DECISION_REGISTER.md) and the exact current decision relevant to the requested work.
3. Read the supreme constitution only for the relevant constitutional rules or where the decision register directs; do not search the entire historical archive by default.
4. Confirm repository and branch are the approved repository and `main`.
5. Inspect current source and tests before changing anything.
6. Implement only within the approved scope; preserve protected IDs, Firebase settings and signing identity.
7. Run available tests without suppressing failures; record pass/fail/blocked/skipped separately.
8. Update this baseline/register only when a new explicit Super Owner decision changes current policy. Update implementation evidence after actual verification.
9. Never infer approval, invent a URL, report a test not run, or claim deployment/device acceptance without evidence.

This indexed baseline is designed to prevent historical drift. It does not override the constitution or grant permission for separately gated operations.
