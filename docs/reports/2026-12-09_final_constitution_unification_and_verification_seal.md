> **HISTORICAL ARCHIVE — SUPERSEDED 10 DECEMBER 2026.** The current and sole governing reference is [`docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`](X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md) (81 articles; `XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`). This document is retained to preserve the historical record of the 9 December 2026 state. It is not an active constitution, executive baseline, decision authority, or implementation instruction where it conflicts with the 10 December constitution.

---

# X-MOOD PLATFORM — Final Constitution Unification, Policy Alignment and Cross-Repository Seal

**Record ID:** `XMOOD-SUPREME-GOVERNANCE-20261209-FINAL-01`  
**Governing edition date:** 9 December 2026  
**Final read-only verification timestamp after retiring the superseded active path (UTC):** `2026-12-09T14:07:46Z`  
**Authority:** Explicit Super Owner decision in the 2026-12-09 conversation  
**Branch:** `main` in both repositories

## 1. Governing reference

The sole current governing document is:

`docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-09.md`

The active README in each repository points to this exact file. The former path ending in `2026-12-08.md` is retired from the current branch after this replacement; its prior contents remain available in Git history as historical evidence and are not a parallel active constitution.

The operative title/date is **X-MOOD PLATFORM — Constitution dated 9 December 2026**. The current constitution text does not refer to 8 December 2026 as a competing edition date.

## 2. Approved policy alignment

### Email verification and reward

- First successful server-confirmed email verification earns **500 BetaCoins**.
- Each subsequent renewal is due after **90 complete days** from the timestamp of the latest successful server-recorded verification.
- A completed and successful renewal earns **500 BetaCoins**, exactly once per completed cycle.
- The next 90-day cycle begins from the timestamp of the new successful server-recorded verification.
- No reward is due for starting, opening, sending, pending, or failed verification.
- A unique cycle identifier and server-side idempotency prevent duplicate reward claims.

### Optional biometric verification

- Biometric verification remains optional and requires the member's explicit consent.
- The spoken challenge is localized to the active app language selected by the member: Arabic, English, French, or Spanish.
- Each locale must have an approved semantically equivalent challenge string in the application's localization/challenge resources. The UI-displayed text, challenge identifier/version, and verifier must match exactly.
- The locale is fixed for the duration of an active attempt. A language change before a new attempt selects the approved challenge for the new locale.
- Voice evidence remains at most **20 seconds**; live video evidence remains **3–5 seconds**.
- **Super Owner alone** performs the human review and decides acceptance or rejection.
- Each accepted initial biometric verification earns **1,500 BetaCoins**. Each accepted eligible renewal after **30 days** from the last server-recorded acceptance earns another **1,500 BetaCoins**.
- Submission, pending review, or rejection does not earn a reward. Rewards remain server-side, atomic, auditable, and exactly once per accepted request/cycle.

## 3. Cross-repository document parity

| Item | Primary repository | Simulation Lab |
|---|---|---|
| Repository | `productionhome2022-hash/x-mood-platform` | `productionhome2022-hash/x-mood-5000-simulation-lab` |
| Branch | `main` | `main` |
| Constitution commit | `9b6e090c78662e56e17284890b8f02d96231ca16` | `c02df5534b3f45beeb4a2cce04fc29c450b027f6` |
| Constitution Git Blob SHA | `c49b1d903658e7bce5dab7edd069b3f172665676` | `c49b1d903658e7bce5dab7edd069b3f172665676` |
| README Git Blob SHA | `fff746931485e9e9b8e850b1975bd69c1794066b` | `107c4393ef06974263ce6b662276500fd8198d7c` |

The constitution Git Blob SHA is identical in both repositories, establishing byte-identical document content. Both READMEs point to the same dated constitution path and summarize the email and biometric reward rules.

## 4. Verification performed

Read-only fetches from both `main` branches confirmed:

- The new constitution exists in both repositories.
- Both constitution files have the same Git Blob SHA and content length.
- The current constitution header and operative reference date are 9 December 2026.
- The 90-day email renewal rule, 500 BetaCoins reward, once-per-cycle rule, and server-anchored next-cycle start are present.
- The localized biometric challenge policy for Arabic, English, French, and Spanish is present.
- The 20-second voice limit, 3–5-second video interval, Super Owner human acceptance, 30-day biometric renewal, and 1,500 BetaCoins acceptance reward are present.
- Both READMEs link to the new constitution and contain the aligned policy summary.
- Neither current README points to the retired 8 December constitution path.
- The current constitution contains no 8 December 2026 edition-date reference.

## 5. Verification boundaries

This operation changed governance documentation only. It did **not** implement or test the corresponding application/backend behavior. No local tests, CI workflows, Android/iOS builds, Firebase Emulator tests, physical-device tests, live Firebase changes, production deployment, billing, or 5,000-persona simulation were run. The localized challenge strings themselves must still be supplied and verified in the application localization/challenge resources; this document establishes the governing requirement, not proof of completed code implementation.

## 6. Historical records

The earlier integration/seal report `docs/reports/2026-12-09T134434Z_cross-repo_supreme-constitution-integration-and-seal.md` remains a historical record of the earlier documentation integration. It does not supersede this final record or the current 9 December 2026 constitution.

The former constitution file's prior revision remains in Git history. No historical commit or audit record was rewritten.

**Final governing reference: X-MOOD PLATFORM — Constitution dated 9 December 2026.**

<!-- XMOOD_SEALED_PUSH_REPORT_START -->
# X-Mood Platform — Sealed Sync & GitHub Push Record (mawda-app-2026)

- **Repository & Branch:** `x-mood-platform` (`main`)
- **Project ID / Number:** `mawda-app-2026` / `697303675139`
- **Android App ID:** `1:697303675139:android:0aa6a5262272f273ed376` (`com.mawdda.platform.app`)
- **iOS App ID:** `1:697303675139:ios:7be58cfetac9cac29ed576`
- **Web App ID:** `1:697303675139:web:88d96d3bda6f3a2c3ed376`
- **Storage / Auth Domains:** `mawda-app-2026.firebasestorage.app` / `mawda-app-2026.firebaseapp.com`
- **Scope Covered:** Termux & Ubuntu checks, Firebase/GCP/IAM/Storage/Cloudflare checks, repo & test/emulator sync, sealed report, and `main` push
- **HEAD Commit:** `30e501c0` | **origin/main:** `30e501c`
- **Constitution Files Located:** 51
- **Secrets Policy:** Raw API keys, private signing keys, and sensitive tokens are excluded and masked.
- **Governance:** Primary repo `main` focus; lab repo frozen; no 5,000-persona simulation; production/device/release actions require explicit prior Super Owner approval.

## Seal
- **SEAL_STATUS:** SEALED_SYNC_AND_PUSH_RECORDED
- **SEAL_SHA256:** `9caa1c6e806a55a83dd0e07ade5ed7ee40fda2c0a9db4619155cfa7585bbd094`
<!-- XMOOD_SEALED_PUSH_REPORT_END -->
