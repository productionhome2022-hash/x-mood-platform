# X-MOOD PLATFORM — Dual-Repository Documentation and Evidence Policy

**Status:** Current subordinate reporting policy.
**Constitution:** `XMOOD-SUPREME-GOVERNANCE-20261210-81ARTICLES-FINAL`.
**Repositories:** `productionhome2022-hash/x-mood-platform` and `productionhome2022-hash/x-mood-5000-simulation-lab`.

## 1. Reporting destinations
- Primary repository reports: `docs/reports/`.
- Lab repository reports: `docs/reports/`, documentation/synchronization only.
- Cross-repository documentation may be mirrored byte-for-byte where it is a governing record or shared report, and the report must state its scope and both relevant HEAD SHAs.

## 2. Repository order and scope
The primary repository is the only engineering repository and uses `main` only. Complete the primary-repository work and review its workflows before applying the documentation-only mirror to the lab. Article 76 prohibits lab code, build, engineering-test, Workflow and operational-configuration changes while the freeze is active.

## 3. Required report evidence
Each report should identify:
- exact repository and branch;
- primary and lab HEAD SHAs where relevant;
- affected commit SHA(s);
- scope, objective, files and decisions reviewed;
- tests/checks and their exact PASS/FAIL/PENDING/CANCELLED/SKIPPED/NOT RUN/BLOCKED states;
- workflow names, run URLs, jobs, steps, failure logs and root causes;
- repairs, remaining blockers and owner decisions required.

Use `Asia/Damascus` for documentation seals and `UTC` for server-side cycles and ledger events.

## 4. Evidence integrity
A report is not proof of implementation, execution, signature, deployment or production readiness unless the relevant evidence exists. Historical reports preserve their original result and timestamp. Do not rewrite them to imply current status. The lab is not a simulation or engineering-test execution environment under the current Article 76 freeze.

## 5. Precedence
This policy is subordinate to the complete constitution, particularly Articles 68, 68 bis, 72–79. On any conflict, the constitution and latest explicit Super Owner order control.
