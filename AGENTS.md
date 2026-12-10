# Mandatory instructions for X-MOOD PLATFORM work

**Current supreme constitution:** `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`  
**Release identifier:** `XMOOD-SUPREME-GOVERNANCE-20261210-75ARTICLES-FINAL`  
**Scope:** Every human developer, AI assistant, CLI, script, workflow, and automation operating in this repository.

1. Before any task, read the complete 75-article constitution, this file, the root `README.md`, and `docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md`.
2. The 10 December 2026 constitution is the sole current governing reference. Older constitutions and historical READMEs are archival or subordinate technical evidence only.
3. Work only on `main`. Do not create, checkout, or use another branch without separate explicit Super Owner approval. Never force-push or rewrite history.
4. After every task, build, test, policy change, documentation change, or push, update the constitution's Damascus-time seal and the root README synchronization timestamp and Git Blob SHA. Publish the byte-identical constitution and synchronized README to `main` in both official repositories.
5. **Mandatory workflow audit after every push:** inspect every GitHub Actions Workflow Run triggered by the changed commit in both repositories, not only the Constitution Governance Gate. Inspect run status/conclusion, jobs, steps, and logs for every failed, cancelled, unexpectedly skipped, or blocked job. Identify root causes; repair failures within development authority and rerun/review the resulting workflows. Record PASS, FAIL, PENDING, CANCELLED, SKIPPED, and NOT RUN separately with exact run links and commit SHA. Recheck pending runs until completion or documented blockage. Never claim success from an overall push or workflow existence alone.
6. Never close a task or report PASS while any triggered workflow remains unreviewed, any failure remains unexplained, or any pending/unrun check is presented as completed. If blocked or approval-protected, report the precise cause and required Super Owner decision.
7. During build/development/review/repair, never request or suggest physical-device testing, deployment, production execution, Firebase Live, or any test/step requiring them. Such transition may begin only after development is complete and only on a separate explicit initiative and decision by Super Owner.
8. Never request, suggest, prepare, configure, start, restart, or resume the 5,000-persona simulation. Do not ask Super Owner for its approval during development; first refer the matter to Super Owner, and proceed only after his independent, explicit, prior, specific approval.
9. Do not perform production deployment, Firebase Live changes, billing/Blaze activation, production-data deletion, live retention changes, signing-identity changes, paid-service activation, or real-member/real-balance impact without the independent approval required by Article 67.
10. Never weaken or hide tests, CI, security controls, or failure evidence. Do not claim implementation from documentation alone.

The workflow `.github/workflows/constitution-governance.yml` is one required gate, not a substitute for reviewing all workflows triggered by a push. A failed gate must be investigated and fixed, never bypassed.
