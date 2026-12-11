# X-MOOD PLATFORM — Master Feature Dependency Registry

**Status:** Current structural index; does not establish implementation or release acceptance.
**Governing constitution:** `XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`.
**Repository/branch:** `productionhome2022-hash/x-mood-platform` / `main`.
**Protected iOS/Android package identity:** `com.mawdda.platform.app`.
**Firebase Production project:** `mawda-app-2026` — project number `697303475139` (do not mutate during development).

## Cross-feature and subsystem relationships
- `F01-platform-architecture` underpins client and backend configuration across `F02`–`F33`.
- `F09-rented-rooms-lifecycle`, `F10-room-billing-reservations-refunds`, and `F11-wallet-and-coin-ledger` share room-rental and wallet domain contracts and tests.
- `F14-media-uploads-and-processing`, `F15-media-format-and-size-restrictions`, `F16-mawdda-media-saver`, and `F17-retention-expiry-access-blocking-deletion` share media storage, capacity, and retention policies.
- `F25-cicd-and-github-actions`, `F26-dependency-and-supply-chain-security`, and `F27-testing-infrastructure-and-emulator-integration` govern CI, dependencies, and emulator test execution.

## Current governance boundary
Engineering work occurs only in the primary repository on `main`. The lab is documentation-only under Article 76. No 5,000-persona simulation or production/Firebase Live operation is authorized during development. This registry is subordinate to the complete constitution and does not claim current implementation status.
