# X-MOOD PLATFORM — Verification Reward Policy

**Effective date:** 8 December 2026  
**Authority:** Super Owner  
**Status:** Approved policy and canonical implementation contract  
**Policy version:** `2026-12-08-v1`

This policy is part of the platform's reward system. It is not merely explanatory UI copy. The canonical server constants are maintained in `functions/src/verification-reward-policy.ts` and must be used by all reward callables, lifecycle handlers, tests and projections.

## 1. Email verification rewards

- The first successful verification establishes the server-authoritative start of the member's first 90-day eligibility cycle; it does **not** grant an immediate reward.
- After a complete eligible 90-day cycle has elapsed, a fresh successful email re-verification grants **500 BetaCoins**.
- Each subsequent reward requires another complete 90-day cycle from the preceding successful verification and a fresh successful re-verification.
- The cycle clock is based only on server timestamps, never profile-screen visits or client device time.
- Each eligible verification cycle has a unique server-generated cycle ID and exactly one immutable wallet-ledger credit.
- A failed, pending, expired, replayed, duplicate or premature verification grants zero additional BetaCoins.
- Email verification is independent of biometric verification.

## 2. Biometric verification rewards and badge

- A biometric verification reward of **1,500 BetaCoins** may be credited only after the member submits the required evidence and the Super Owner personally reviews and accepts it.
- A biometric renewal requires a new evidence submission and Super Owner review. No submission, local device prompt, client boolean or unreviewed evidence grants the reward, badge or benefits.
- Every accepted request has a distinct request ID and exactly one immutable wallet-ledger credit. Replaying an acceptance or retrying the same request cannot issue another credit.
- On acceptance, the server sets the member's biometric verification record and biometric verification badge entitlement.
- The badge and biometric-gated free benefits are available only while the server-authoritative biometric verification is active. When its 30-day lease expires, the badge/benefits must no longer be represented as active until the next accepted renewal.
- Only the Super Owner can accept or reject the biometric evidence, under the existing server-side owner authorization, fresh MFA, audit and private-evidence controls.
- Existing three-attempt and one-calendar-month retry-after-rejection rules remain governed by the approved biometric lifecycle policy. They do not replace the 30-day renewal interval.

## 3. Wallet and anti-replay requirements

All credits are BetaCoins, never local currency. The balance update and ledger entry must be committed atomically. The ledger must include the source, unique request/cycle ID, amount, balance before and after, timestamp, status and counterparty/source context. Idempotency is mandatory. Client-side balances are never authoritative.

## 4. Independent tracks

Email verification uses its own 90-day clock, cycle IDs, status, renewal workflow and ledger entries. Biometric verification uses its own 30-day clock, request IDs, review state, badge entitlement and ledger entries. Neither track may start, complete, renew, extend, revoke or reset the other.

## 5. Safety and release boundary

This policy authorizes implementation and non-production testing only. It does not authorize deployment, live Firebase mutations, production wallet credits, billing changes, device testing or the 5,000-persona simulation. Those actions retain their separate approval requirements under the 8 December 2026 constitution.
