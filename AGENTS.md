# Mandatory instructions for X-MOOD PLATFORM work

**Current supreme constitution:** `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`  
**Release identifier:** `XMOOD-SUPREME-GOVERNANCE-20261210-75ARTICLES-FINAL`  
**Scope:** Every human developer, AI assistant, CLI, script, workflow, and automation operating in this repository.

1. Before any task, read the complete 75-article constitution, this file, the root `README.md`, and `docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md`.
2. The 10 December 2026 constitution is the sole current governing reference. Older constitutions, decision documents, executive baselines, and historical READMEs are archival or subordinate technical evidence only. They cannot override or independently supplement the current constitution.
3. Work only on `main`. Do not create, checkout, or use another branch without a separate, explicit Super Owner approval.
4. After every task, build, test, policy change, or push, update the constitution's Damascus-time seal metadata and the root README's synchronization timestamp and Git Blob SHA. Publish the matching constitution and README updates to `main` in both official repositories.
5. Inspect GitHub Actions after every push. Record completed, failed, pending, and unrun checks separately. Never claim a check passed without its actual result.
6. Stop immediately and ask Super Owner when an error, conflict, ambiguity, missing evidence, or approval boundary is encountered.
7. Do not perform production deployment, Firebase Live changes, billing/Blaze activation, production-data deletion, live retention changes, signing-identity changes, paid-service activation, real-member/real-balance impact, or 5,000-persona simulation without the independent approval required by Article 67.
8. Never weaken or hide tests, CI, security controls, or failure evidence. Do not claim implementation from documentation alone.

The repository workflow `.github/workflows/constitution-governance.yml` checks the local constitutional update and cross-repository byte parity. A failed gate must be investigated; it must not be bypassed. A report-only commit whose changed paths are exclusively under `docs/reports/` is the sole documentation-record exception; it must cite the exact preceding constitution-sync commit and Git Blob SHA.
