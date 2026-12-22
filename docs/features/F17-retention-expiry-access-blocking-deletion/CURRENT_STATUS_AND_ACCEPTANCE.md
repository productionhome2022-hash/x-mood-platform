> **RETENTION AUTHORITY AND STATUS OVERRIDE — 22 DECEMBER 2026:** The operative Constitution is `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md`, release `X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05`. The 28 November policy file cited below is historical decision evidence only, not an independent current authority. Current operational behavior is defined in `docs/PHASE2_RETENTION_OPERATIONS.md` under **Binding behavior**. This F17 file is implementation/acceptance evidence; its old development-branch and policy labels are historical. No production retention worker is deployed or enabled.

---

# F17 — Current Status & Acceptance

- **Historical primary status snapshot:** `IMPLEMENTED_NOT_FULLY_VERIFIED` (not revalidated against the current main HEAD).
- **Historical governing-policy source:** `docs/policies/RETENTION_AND_DELETION_GOVERNING_POLICY_2026-11-28.md`; it is not an independent current authority. The non-conflicting no-bilateral-consent decision remains reflected in the current `Binding behavior` section of `docs/PHASE2_RETENTION_OPERATIONS.md`.
- **Owner execution authorization:** `docs/governance/OWNER_EXECUTION_AUTHORIZATION_2026-11-30.md`.
- **Historical source implementation evidence:** The earlier source snapshot recorded mode-aware text retention, fixed first-successful-message expiry for temporary direct chats, a separate full-conversation retention worker/backfill, purpose-scoped media expiry, access-expiry checks, cursor-based reconciliation, retry/legal-hold handling, and corresponding unit/emulator integration tests. These statements do not identify the current branch head or prove current-head acceptance.
- **Verified acceptance:** Existing test source covers immutable mode resolution, exact 7/30-day text boundaries, fixed four-hour temporary expiry, and exclusion of temporary messages from the per-message text worker. These are source-level test definitions; they are not a claim that tests passed on the current branch head.
- **Pending / Unverified:**
  1. Exact-head Cloud Functions build, unit suite, retention emulator suite, media/legal-hold regression suite, and full relevant CI confirmation.
  2. Full proof that every read, download, preview, notification, search, scanner, derivative, and retry path denies expired/blocked content.
  3. Exact-head proof of full temporary-chat deletion, complete pagination, retry/resume, late-callback non-resurrection, and legal-hold behavior.
  4. Non-production real-bucket generation/versioning/soft-delete behavior, backup/PITR/replica/CDN/cache implications, and monitoring/backlog recovery remain unverified.
- **Activation state:** Retention jobs remain disabled by default. No live deletion worker may be enabled and no production deletion is authorized.
- **Acceptance criteria:** All applicable source and tests must match the governing policy; exact-head internal CI/emulator evidence must pass; all expiry/access paths and retry/legal-hold cases must be proven; external storage-layer limitations must be documented without claiming physical erasure that has not been verified. No real-device test or 5,000-persona simulation is required or authorized in this phase.
