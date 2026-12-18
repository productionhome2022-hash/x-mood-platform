> **CURRENT CONSTITUTIONAL PHASE ORDER — 18 December 2026:** The complete current Constitution `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL` controls. Phase 1 is the unified Web/PWA application and requires real-browser and physical-device testing on supported Android and iOS/iPadOS devices, plus desktop/tablet browser coverage. Android Native build/signing/device tests and the private 45-day APK trial are deferred until formal Phase 1 acceptance and Phase 2. iOS Native is Phase 3 after Android acceptance and Apple signing identity readiness. Historical instructions in this file that prohibit all physical-device testing, freeze Android indefinitely, or permit an early Android APK trial are superseded. This does not authorize public release, protected production changes, billing, paid services, real-member data access, or 5,000-persona simulation.

# Historical Baseline Reference & Arbitration Cutoff — superseded by the current Constitution

- **Governing Baseline ID:** `SUPREME-BASELINE-20261204T205354Z`
- **Documentation Date (UTC):** `2026-12-04`
- **Exact Documentation Timestamp (UTC):** `2026-12-04T20:53:54Z`
- **GitHub Push & Arbitration Moment:** The date and timestamp when this baseline commit is pushed (`git push origin main`) to the primary repository is established as the **Supreme Arbitration Moment and Cutoff Reference**.
- **Primary Repository (current governing source):** `productionhome2022-hash/x-mood-platform` (branch `main`)
- **Simulation Lab Repository (Test Mirror):** `productionhome2022-hash/x-mood-5000-simulation-lab` (branch `main`)
- **Preceding Reference Commit:** `7da5cff5 Document full milestone verification and CI/CodeQL success (20261204T202251Z)`

## 1. Historical cutoff and constitutional precedence
- This file records a historical technical snapshot as of 4 December 2026. It is not the supreme governing instrument and does not override later constitutional decisions, amendments or Super Owner directives.
- The sole current governing source is the complete Constitution `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL` on the primary repository `main`, including Articles 1–82 and Article 68 bis. The current Constitution and Article 71 control the platform order and supersede any inconsistent wording in this historical snapshot.
- The current platform sequence is Phase 1 unified Web/PWA with physical-device/browser acceptance on supported Android and iOS/iPadOS; Phase 2 Android Native after Phase 1 acceptance; Phase 3 iOS Native after Android acceptance and Apple signing readiness. The 4 December baseline is preserved as evidence only.

## 2. Main-Branch-Only Rule & Prohibition of Parallel or Test Branches
- Any build, development, modification, execution, or testing outside the `main` branch of the primary repository is strictly prohibited.
- Creating, maintaining, or using parallel branches, test branches, or split development/testing tracks is strictly forbidden.
- All work must remain on this platform itself as a **single, unified, complete, and interconnected build** on `main`.

## 3. Paid Cloud Billing, Subscription & Release Lock Prior to Physical-Device Testing
- Enabling, upgrading, or binding any paid service requiring subscription, billing, or monetary payment—including **Firebase Blaze**, **Google Cloud**, **Cloud IAM**, **Cloud Storage**, **Cloudflare**, or any other cloud provider—is strictly prohibited until **all build, development, internal testing, and physical-device testing phases are completed**.
- Any production deployment, release rollout, or activation of production/billing steps—even after physical-device testing—is strictly prohibited without explicit, direct approval from the **Platform Owner / Super Owner / Supreme Authority / Account Holder**.
- During all build, development, and testing stages, work must remain strictly within free, local, and non-billed test boundaries.

## 4. Phase Boundary & Next-Stage Transition
- **Completed & Locked Phase (Cutoff & Arbitration Point):** Core build completed, import conflicts in `lib/screens/chat_room_screen.dart` resolved (adopting `x_mood_sticker_widgets.dart` and removing the conflicting legacy import), prior gaps closed, all required GitHub Actions checks passing, and full state documented and synchronized.
- **Upcoming Phase (Post-Arbitration):** Completing remaining features, expanding build and development across additional modules, and executing upcoming test stages including **internal tests** and **physical-device tests** prior to beta/trial release.

## 5. Verified GitHub Actions & Checks as of Arbitration Moment
- `Flutter CI`: completed (`success`).
- `CodeQL`: completed (`success`).
- `X-MOOD media scanner regression`: completed (`success`).
- `X-MOOD Platform domain regression`: completed (`success`).
- `Flutter lockfile validation`: completed (`success`).
- `Dependency Security Audit`: completed (`success`).
- `Functions Dependency Override Candidate (read-only)`: completed (`success`).
- `Retired Flutter lockfile writer (read-only guard)`: completed (`success`).

## 6. Recent Reference Commits in Primary Repository
- `7da5cff5 Document full milestone verification and CI/CodeQL success (20261204T202251Z)`
- `5c09fd88 Record full GitHub Actions verification success (20261204T202103Z)`
- `95b841dd Trigger full CI, CodeQL, security and dependency checks on main`
- `12a4ec3c Record Flutter CI success run 47413353097 (20261204T200335Z)`
- `2eeabcff Remove stale mawdda_sticker_widgets.dart import in chat_room_screen.dart`
- `06017934 Restore clean chat_room_screen.dart and fix x_mood_sticker_widgets.dart import`
- `b0daa3b3 Record Flutter CI success (20261204T193920Z)`
- `eb904377 Use x_mood_sticker_widgets.dart and define sticker helpers inside _ChatRoomScreenState`
- `a3b9b213 Resolve remaining sticker import and helpers in chat_room_screen.dart`
- `f1300872 Fix x_mood widget/screen imports and _xMoodCallScreen helper`
