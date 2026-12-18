# Mandatory instructions for X-MOOD PLATFORM work

**Supreme constitution:** `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md`  
**Effective release:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL` — Articles 1–82 plus Article 68 bis.  
**Execution record:** GitHub Issue #102.  
**Scope:** Every human developer, AI assistant, CLI, script, workflow and automation operating in this repository.

## 1. Required reading and authority
1. Before every work cycle, read the complete Constitution from its first header character through the final character of Article 82, including all 13 chapters, Articles 1–82, Article 68 bis, all clauses, amendments and integrated policies. Read this file, the primary root README and the current execution-governance policy as well.
2. The Constitution is the indivisible supreme authority. A summary, issue, previous chat, code comment, older policy or test cannot override it.
3. Preserve historical evidence exactly. Correct current-control banners and active instructions without rewriting dated failures or historical facts.

## 2. Repository and branch authority
- All engineering, code, tests, builds, fixes, security remediation, reports and derived policy work take place in `productionhome2022-hash/x-mood-platform` on `main` only.
- Never create or use another branch without explicit prior Super Owner approval. Never force-push or rewrite history.
- The lab `productionhome2022-hash/x-mood-5000-simulation-lab` is frozen for all engineering, builds, tests, Workflows, configuration, simulation and all non-exempt files.
- The sole standing Article 76 exception permits reading/synchronizing exactly these two lab paths: `docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-10.md` and root `README.md`, plus Git Blob/Commit/Branch metadata required to verify byte-identical parity. No other lab path, Workflow, code, configuration or record may be accessed. Status: `DOCS_ONLY_STANDING_EXCEPTION`.

## 3. Constitutional and document integrity
- The primary Constitution and root README must be byte-identical, embedded in the same governance commit, and have identical Git Blob SHA.
- The lab Constitution and root README must also match the primary pair byte-for-byte under the narrow Article 76 exception.
- Every approved constitutional/governance change updates the Damascus seal, Constitution and primary README in one commit; it also updates Issue #102 with the same exact Commit SHA and evidence.
- Keep the traceability register and subordinate policies consistent with the current Constitution. Historical sections remain historical and cannot override current controls.

## 4. Mandatory execution method
1. Capture current HEAD, parent SHA, timestamp, commit message and exact changed-path inventory before editing; preserve a recovery point.
2. Identify the root cause and all affected components, dependencies, interfaces and data contracts.
3. Implement across every affected layer: UI/client, API/backend/Functions, data models, permissions/rules, storage, lifecycle, integrations, economy/settlement, monitoring, documentation and tests as applicable.
4. Review the full diff and verify no unrelated files or resources were removed, overwritten or changed.
5. Run narrow tests first, then all safe and applicable Unit, Contract, Integration, Emulator, Security, Regression, Governance, Dependency, CodeQL, Build and Artifact checks. Preserve independent tracks in parallel; block only dependent work.
6. Continue independent work when one cost-bearing, protected or unavailable dependency is blocked. A report, Issue, mock, placeholder, endpoint or button alone never closes a requirement.

## 5. Mandatory workflow audit after every push
- Inspect every GitHub Actions Workflow Run triggered by each push to primary `main`, not only the governance workflow.
- Correlate each Run, Job, Step and relevant log to the exact same Commit SHA. Record PASS, FAIL, PENDING, CANCELLED, SKIPPED, NOT RUN and BLOCKED separately.
- A queued, pending, failed, cancelled, skipped, missing or stale-SHA result is never PASS. Read failure logs, identify root cause, fix within authority and rerun.
- Do not close a task while a triggered workflow is unreviewed or a failure remains unexplained. Never weaken a test or hide a failure to obtain green CI.

## 6. Phase and device rules
- Phase 1: unified Web/PWA build target. Real-browser and physical-device Web/PWA acceptance on supported Android and iOS/iPadOS devices, plus desktop/tablet, is required and authorized using synthetic isolated accounts and verified free/non-billable services. This is not Native testing.
- Phase 2: Android Native build/sign/release only after formal Phase 1 acceptance under Article 71.
- Phase 3: iOS Native only after Android acceptance and Apple registration/signing readiness.
- Website and installed PWA are one application sharing source, APIs, backend, UID/account, authorization, session, databases and data contracts. Switching surfaces must not create duplicate profiles or wallets.
- Never interpret a ban on Native builds as a ban on required Web/PWA browser or device acceptance.

## 7. Automatic release and protected boundaries
- The standing Article 67 authorization permits automatic deployment of changed/dependency-affected existing resources after every required exact-SHA gate succeeds, resource identity and environment are verified, cost is confirmed free/non-billable, and a safe deployment/rollback plan exists. No repeated manual approval is required per eligible repair batch.
- Inventory affected Hosting/Web/PWA, Functions, Firestore rules/indexes, Realtime Database, Storage Rules/bucket, Auth, App Check, Messaging, scheduled jobs, Cloud Run, Cloudflare Worker/integrations and platform-owned providers. Deploy only existing verified affected targets; never invent IDs or create substitute resources.
- Verify live health, routes, authentication, rules, schemas, integrations and deployed artifact identity immediately after deployment. Record SHA, Run/Job/Step and deployment ID in Issue #102.
- Block paid/uncertain operations as `BLOCKED_COST_OR_BILLING`; unknown target IDs as `BLOCKED_UNKNOWN_RESOURCE_ID`. Continue independent free work.
- Do not enable Billing/Blaze, paid SKUs, quota overruns, purchases, charges, protected IAM/secrets/signing/DNS/Zone/Bucket settings, destructive/irreversible data migrations, or real-member/real-balance effects. Public native app/store distribution remains phase- and approval-gated.
- Use authentic Production identities for verified free/non-billable features. Use TEST/Emulator/Sandbox only for the specific cost-bearing operation, isolated from the rest.

## 8. Visual, functional and owner-reference acceptance
- The four approved AR/EN/FR/ES references define the landing/login visual baseline: top identity/navigation/language/theme strip, complete original logo and exact tagline, cinematic city/people/globe scene, visible separate authentication panel and actions, platform options, legal/support links and bottom feature strip.
- The automatic PWA notice must be compact, non-modal and dismissible; it must never obscure login fields, sign-in, registration, guest entry, reset, app choices or legal/support links. Test rendered visibility and interaction, not source presence alone.
- Terms and Support remain OPEN until an approved legal source and a real permissioned support journey are implemented. Never invent legal text, contact addresses or fake buttons.
- Owner screen-recording videos must be reviewed frame-by-frame and converted into reproducible regression cases. If video files are not accessible, record `VIDEO_EVIDENCE_NOT_AVAILABLE`; never claim they were reviewed.

## 9. Prohibitions and truthful closeout
- Never request, prepare, configure, start, restart or resume the 5,000-persona simulation.
- Never access any non-exempt lab file or resource.
- Never claim PASS from a source symbol, mock, compile, successful build, skipped deployment job or unrelated workflow.
- Close each work cycle with exact HEAD, parent, changed paths, tests actually run, Run/Job/Step evidence, deployment result, blockers and next action in Issue #102.
