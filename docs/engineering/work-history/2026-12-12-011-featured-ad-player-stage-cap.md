# Engineering Work Record — Featured-ad player stage cap

**Record ID:** XMOOD-ENG-2026-12-011  
**Status:** IMPLEMENTED — exact-SHA validation pending  
**Updated:** 2026-12-12 16:03:43 Asia/Damascus (+03:00)  
**Repository:** `productionhome2022-hash/x-mood-platform` — `main`  
**Baseline SHA:** `a48cbbd7225a119a3cabae37e6015249d6d956f0`

## Owner mandate and acceptance
Article 57 limits the advertisement player to no more than 60% of the central stage. The current featured-ad player used an unconstrained `Expanded` creative region. Acceptance requires a layout constraint capped at 60% of the available player-stage height and a regression test that fails if the constraint is removed.

## Dependency map and file ownership
- Track A owns `lib/screens/featured_ads_screen.dart` and `test/featured_ads_screen_test.dart` for the creative viewport and widget contract.
- Track C supplies the selected campaign/session and trusted heartbeat/completion callables; this change does not alter those contracts, authorization, evidence or wallet settlement.
- Track B wallet settlement remains server-side and unchanged.
- Track D Flutter build/test consumes the shared screen and widget test; no signing, distribution or device work is performed.
- Track E synchronizes constitution/README and records this work. No signed contracts or protected identifiers are changed.
- No concurrent code edits or in-progress workflow runs were found on the baseline head before this change. Lab engineering remains frozen.

## Root cause and implementation
The player creative was placed directly in an `Expanded` child without a maximum height. Large media could therefore consume the entire remaining player region instead of respecting the 60% stage ceiling. The updated widget uses `LayoutBuilder` and a `ConstrainedBox` whose maximum height is 0.6 of the available player-stage height. A stable key exposes the constraint to the widget regression.

## Changed files
- `lib/screens/featured_ads_screen.dart` — constrain video/image/text creative viewport to 60% of available player-stage height.
- `test/featured_ads_screen_test.dart` — assert the keyed player constraint exists and stays within the 60%-of-viewport upper bound.
- `docs/ENGINEERING_WORK_HISTORY_AND_MERGE_LEDGER_2026.md` — correct the authorized branch reference and index this task.
- `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md` and root `README.md` — update Damascus execution seal and exact constitution Git Blob SHA as required by repository governance.

## Validation
- Local Flutter test/analyze/build: NOT RUN — no local Shell/Flutter runtime is exposed in this execution environment.
- Exact-SHA GitHub Flutter CI, widget tests, web build, backend emulator regressions, scanner, dependency audit, CodeQL and governance gate: PENDING until post-commit runs are inspected.
- Physical-device visual acceptance: BLOCKED by constitutional development restrictions; no request or device test is made.
- Production/Firebase Live, billing, signing and deployment: NOT RUN; prohibited.

## Rollback and risk
Revert only this commit through a normal forward commit if the new widget test exposes a layout regression. No API, schema, wallet, security rule, callable or protected configuration changes.
