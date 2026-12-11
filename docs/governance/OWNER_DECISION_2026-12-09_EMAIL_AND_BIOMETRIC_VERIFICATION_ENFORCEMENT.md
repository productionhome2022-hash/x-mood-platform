> **HISTORICAL OWNER DECISION — EMAIL / BIOMETRIC CLAUSE-SPECIFIC RETENTION — 11 DECEMBER 2026:** This 9 December decision is subordinate to the current Constitution, especially Articles 50 and 51. Its approved email and biometric requirements remain supplemental where the Constitution is silent, have not been withdrawn or superseded, and do not conflict with the Constitution. Any cycle, amount, deadline or enforcement clause changed by the Constitution is superseded only within that scope. Current server-authoritative timing and rewards must follow the exact current constitutional text.

---

# X-MOOD PLATFORM — Super Owner Decision: Email and Biometric Verification Cycles

**Decision ID:** XMP-OWNER-2026-12-09-EMAIL-BIOMETRIC-CYCLES-AND-EMAIL-ENFORCEMENT  
**Date:** 9 December 2026  
**Authority:** Super Owner  
**Status:** Approved, binding and effective  
**Canonical branch:** `main`  
**Scope:** Initial and recurring email verification, email-renewal enforcement, verification rewards, and confirmation of the existing biometric renewal/reward rule.

## 1. Mandatory email verification and recurring reward

1. Every member must verify ownership of the registered email address as part of initial account creation/onboarding. An account must not be treated as email-verified until the trusted backend confirms successful verification.
2. Immediately after the first successful server-confirmed email verification, credit **500 BetaCoins** to the member's wallet.
3. Email ownership must be re-verified after every **90 complete days** measured from the timestamp of the latest successful server-confirmed email verification. This is a fixed 90-day duration, not three calendar months, and never uses the member's device clock.
4. Immediately after each successful server-confirmed renewal, credit a further **500 BetaCoins**. This reward recurs for every eligible 90-day cycle, including the first verification at account creation.
5. Each initial or renewal cycle has its own server-generated unique cycle ID and exactly one immutable ledger credit. Failed, pending, replayed, duplicated, merely initiated or client-asserted attempts earn nothing.
6. After each successful renewal, the next 90-day period starts from that new server-recorded success timestamp. A changed email address must first be verified successfully; the new address's cycle begins at its server-confirmed verification time.
7. Email and biometric verification cycles remain independent. Neither changes the other's due date, status or reward eligibility.

## 2. Warning, three-day grace period and account block

1. When the 90-day email-verification period expires without a successful renewal, the backend must immediately issue a clear warning that the account will be blocked if email verification is not completed within **three days (72 complete hours)**.
2. The 72-hour grace period is measured from the server-recorded expiry instant. It is not measured from the time a notification is opened or read, and cannot be extended or reset by client time or repeated notification delivery.
3. If no successful server-confirmed renewal has been recorded by the end of those 72 hours, the backend must automatically place the account in a blocked/suspended state. The block is mandatory and must be enforced server-side across protected platform access; hiding UI controls is insufficient.
4. While blocked, the member may access only the minimum flows needed to complete email verification, recover/authenticate the account, and contact support or use an approved appeal path. Other protected member actions remain denied.
5. A successful server-confirmed email renewal lifts this email-expiry block and restores the account to its otherwise valid status. The successful renewal earns the applicable **500 BetaCoins exactly once** and starts the next 90-day cycle.
6. This rule is an account-access block, not an instruction to delete the account or erase member data. No account deletion is authorized by this decision.
7. The backend owns the expiry timestamp, warning event, 72-hour deadline, block state, reactivation, notifications, audit trail and race-safe transitions. A delayed job, retry, replay or concurrent verification must not create duplicate warnings, blocks, rewards or state transitions.

## 3. Biometric verification — reaffirmation without change

The existing constitutional rule in **Article 39** remains fully in force and is expressly reaffirmed:

- Biometric verification is optional and may be initiated only after successful email verification and explicit consent.
- Super Owner alone manually reviews and accepts or rejects the evidence.
- The evidence requirements remain a voice recording of no more than 20 seconds and a live video of 3–5 seconds, with the approved verification phrase matching the selected application language.
- A new biometric renewal becomes eligible every **30 days** from the latest server-recorded Super Owner acceptance.
- Immediately after **every** successful Super Owner acceptance, whether the initial biometric verification or a later eligible renewal, credit **1,500 BetaCoins**.
- Each accepted biometric request/cycle receives exactly one 1,500 BetaCoins credit. Replaying the same decision does not pay twice. A separately eligible renewal that is separately accepted is a new reward-bearing cycle.
- If biometric status expires without an accepted renewal, disable only the badge and entitlements that require active biometric verification. Do not block the basic account for biometric expiry.
- Biometric evidence remains protected and must not be used to train models.

No clause in this decision changes, reduces, defers or converts the 1,500 BetaCoins reward into a one-time-only reward.

## 4. Enforcement and verification requirements

- Use trusted server timestamps and server-authoritative state for all cycles, deadlines, warnings, blocks and rewards.
- Apply atomic wallet-ledger writes with unique idempotency keys for each eligible cycle/accepted biometric request.
- Enforce blocked-account status in every relevant backend authorization path, including direct messaging, room entry, message sending, wallet mutations, purchases and other protected member actions.
- Provide localized notices in Arabic, English, French and Spanish.
- Add regression tests for initial email verification, exact 90-day expiry, 500 BetaCoins once per cycle, 72-hour warning/grace boundary, block at the deadline, verification-before-deadline, verification-after-block and reactivation, concurrent/replayed requests, and independent biometric 30-day renewals with 1,500 BetaCoins for every separately accepted cycle.
- A policy entry or passing documentation check does not prove runtime implementation. Record source, exact commit, tests and CI evidence separately. Do not enable or claim the live behavior until the backend and release gates are actually implemented and verified.

## 5. Supersession and precedence

This decision adds the three-day warning/block enforcement to Article 38 and clarifies its operational consequences. It does not replace the 90-day email reward rule or Article 39. Article 39's repeated 1,500 BetaCoins reward at every separately accepted 30-day biometric cycle is reaffirmed unchanged.

If a historical or helper document describes email renewal as three calendar months, omits the 72-hour block, or describes biometric reward as first-acceptance-only, it is not the current policy. The controlling references are this decision and Articles 38–39 of the 9 December 2026 supreme constitution.

