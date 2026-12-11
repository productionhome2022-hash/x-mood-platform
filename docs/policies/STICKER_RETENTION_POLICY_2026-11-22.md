> **HISTORICAL / SUPERSEDED — 11 DECEMBER 2026:** This technical policy is subordinate to Articles 61, 65, 67 and 77. It does not authorize production deletion, live retention changes or production resource access. It is not an independent current authority. The sole governing source is [the complete X-MOOD PLATFORM constitution](../governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md), identifier `XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`. Any conflict is resolved by the complete constitution and the latest explicit Super Owner order.

---

# Super Owner:

- : 2026-11-22
- : X-MOOD PLATFORM . .

1. (60 ) .
2. / .
3. (UTC). `retentionExpiresAt <= serverNow` .
4. . `retentionExpiresAt` .
5. .

- `createdAt` `retentionExpiresAt = createdAt + 60 minutes` .
- generation .
- tombstone callback .
- retry.

- Firebase Firebase .
- : / / 60 callback/ idempotency direct/room .
- emulator/CI .

. / / Firebase. E522.
