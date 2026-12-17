> **HISTORICAL / SUPERSEDED — CLAUSE-SPECIFIC RETENTION — 11 DECEMBER 2026:** This 8 December helper policy is subordinate to the current Constitution, especially Articles 44, 50 and 51. Only clauses that conflict with or are changed by the Constitution are superseded; earlier approved implementation details remain supplemental where the Constitution is silent, have not been withdrawn or superseded, and do not conflict. Current reward amounts, cycles, deadlines, eligibility and enforcement follow the exact constitutional text.

---


> **CURRENT IMPLEMENTATION OVERRIDE — 12 December 2026, 11:00:09 Asia/Damascus:** The controlling email-verification renewal interval is **90 complete days** from the last successful server-recorded verification, not three calendar months. On expiry, the server issues the required warning and enforces the **72-hour** grace/block lifecycle. The biometric track remains optional, renews every **30 days**, and grants **1,500 BetaCoins** only after Super Owner acceptance. The historical three-calendar-month and month-clamping statements below are superseded and must not be used as implementation requirements. The current controlling sources are the complete 10 December Constitution and the approved 9 December Super Owner decision, as retained where consistent with the Constitution. This notice does not change policy, amounts, authority, or eligibility; it corrects this helper document's conflicting implementation guidance.

---

# X-MOOD PLATFORM — Verification Reward Policy

**Effective date:** 8 December 2026; clarified 9 December 2026  
**Authority:** Super Owner  
**Status:** Historical helper document; superseded by the 9 December 2026 constitution and owner decision  
**Policy version:** `2026-12-08-v2`

This policy is part of the platform's reward system. It is not merely explanatory UI copy. Reward amounts, cycle eligibility, approvals and ledger grants must be enforced by trusted server code and reflected consistently in member/owner interfaces, lifecycle handlers, tests and audit records.

## 1. Email verification rewards

- On account creation, the member verifies ownership of the registered email address. Immediately after the first successful server-confirmed email verification, credit **500 BetaCoins**.
- After the initial verification, email ownership must be renewed every **three calendar months**. Immediately after each successful server-confirmed renewal, credit another **500 BetaCoins**.
- The next due date is calculated from the server timestamp of the preceding successful verification using UTC calendar-month arithmetic with month-end clamping. It is not a fixed 90-day approximation and never uses the client device clock.
- Every successful verification cycle has a unique server-generated cycle ID and exactly one immutable wallet-ledger credit.
- Failed, pending, expired, replayed or duplicate verification attempts grant no additional BetaCoins. A changed email address must be verified as the new address before it is treated as verified.
- Email verification is independent of biometric verification. Neither track starts, renews, extends, expires, resets or grants rewards for the other.

## 2. Optional biometric verification and rewards

Biometric verification is an **optional member-initiated stage**. It is not required to create or use a basic account and does not replace email verification.

### Evidence submitted by the member

After email verification, the member may choose to open the biometric-verification stage from their own account interface and submit:

- A voice recording of **20 seconds maximum**, speaking the exact pre-established Arabic challenge phrase stored in the platform code. The phrase must be displayed in the member's biometric-verification interface; do not invent or substitute a phrase.
- A live video clip of **3 to 5 seconds**, captured through the in-app flow.

The server must bind the evidence to the authenticated member and a unique request. Client-supplied identity fields cannot override the canonical server-side account snapshot. Evidence remains private and accessible for review only under the approved Super Owner authorization controls.

### Super Owner decision and reward

- Only the **Super Owner** personally reviews the submitted voice recording and video clip and explicitly accepts or rejects the request. No Admin or other reviewer may make this decision.
- On acceptance, credit **1,500 BetaCoins immediately** through the central wallet ledger, exactly once for that accepted request.
- On rejection, grant no biometric reward. Existing attempt limits and rejection waiting rules remain separate lifecycle controls and do not alter the normal 30-day renewal interval.
- A pending request, evidence upload, local device prompt, client-side boolean or unreviewed submission never grants the reward, badge or biometric-gated benefits.
- The accepted request creates/renews the server-authoritative biometric verification lease, publishes the biometric verification badge and activates the approved free biometric benefits while that lease remains active.

## 3. Biometric renewal and recurring reward

- The biometric renewal cycle is **every 30 days**, counted from the server timestamp of the preceding Super Owner-approved biometric verification.
- At each eligible 30-day renewal, the member must submit a new voice recording (maximum 20 seconds) and a new 3–5 second video clip.
- The Super Owner must personally review and accept the new request. Immediately after each accepted renewal, grant another **1,500 BetaCoins** exactly once for that new accepted cycle.
- Merely reaching day 30, opening the interface, submitting evidence, or leaving a request pending does not grant BetaCoins.
- The biometric badge and biometric-gated free benefits remain active only while the server-authoritative biometric lease is valid. On expiry or revocation, they must no longer be represented as active until a new biometric review is accepted.
- A duplicate/replayed decision for the same request must never create another reward. A later, separately eligible 30-day cycle is a new request and can earn its own reward after Super Owner acceptance.

## 4. Wallet integrity and independent cycles

All rewards are BetaCoins, never local currency. The balance update and immutable ledger entry must be committed atomically. Each entry must identify its source, unique cycle/request ID, amount, before/after balance, server timestamp and relevant decision context. Idempotency and replay protection are mandatory. Client-side balances are never authoritative.

Email and biometric verification maintain separate statuses, timestamps, expiry rules, renewal eligibility, request/cycle IDs, workflows, audit records and reward ledger entries. Email renewal is three calendar months; biometric renewal is 30 days. Neither track may modify the other's state or due date.

## 5. Privacy, release and implementation boundary

Biometric evidence is sensitive temporary evidence. Keep it private, encrypted, request-bound and access-audited; do not place recordings, transcripts, biometric templates or private media URLs in logs, analytics, notifications or crash reports. Revoke review access and execute the approved auditable deletion lifecycle after the decision.

This policy authorizes implementation and non-production testing only. It does not authorize production deployment, live Firebase mutations, production wallet credits, billing changes, physical-device testing or the 5,000-persona simulation. Keep biometric rewards and entitlements fail-closed until the complete server authorization, private evidence, manual review, atomic ledger, idempotency, expiry, deletion and exact-head test gates pass and the separate release approval is granted.

## 6. Required canonical implementation alignment

The server implementation must use:
- Email reward: **500 BetaCoins** on first successful verification and every successful three-calendar-month renewal.
- Biometric reward: **1,500 BetaCoins** after each Super Owner-accepted initial verification and each separately eligible 30-day renewal.
- Voice maximum: **20 seconds**, using the exact code-defined challenge phrase.
- Video duration: **3–5 seconds**.
- Server timestamps, UTC calendar-month arithmetic for email, fixed 30-day biometric cycles, unique cycle/request identifiers, atomic ledger writes and exactly-once reward semantics.

Any existing fixed-90-day email implementation is a discrepancy to remediate; it must not redefine the approved three-calendar-month policy.
