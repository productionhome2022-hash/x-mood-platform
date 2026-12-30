# Cloudflare Queues scheduling candidate (APPROVED-003, 16.1.152.108.1)

Local, unconnected backend contract only; **not production or provider readiness**.
No Wrangler binding, HTTP route, queue creation, provider API, IAM, or credentials.
Existing authoritative access and independent one-minute temporary-chat,
five-minute media, and 24-hour text reconciliation remain unchanged. An expired
queue signal does not extend content availability or stop required reconciliation.

`makeRetentionQueueCandidate` requires trusted server composition:
- Durable transactional ledger with unique opaque UUIDs and immutable exact
  operation index, retained until independent reconciliation has resolved every
  effect; expiry is not evidence of deletion. Task records must be restricted
  server-only and contain no message content, user identifiers, access URLs,
  tokens or credentials. Queue body is **only** a random task UUID.
- Resolve exact canonical generation and server first-success/mediaSentAt clock
  without caller authority or broad database reader. Direct media uses the
  existing earliest-deadline policy; room media and temporary chat have distinct
  scope. Reject undefined clock, legal hold, unknown scope or changed generation.
- Reserve genuine account-wide free capacity atomically, before task admission:
  queue write/read/ack, Worker, Firestore, provider independent absence checks,
  reconciliation, and cleanup, including competing allocations, cycles and
  delayed/repeated delivery. No overage, paid tier, or automatic refill. Old
  fenced/uncertain tasks may exhaust immediate admission capacity: deny new
  tasks; do not refund merely because a signal is expired, a send was lost,
  or an effect is ambiguous. Protect a separate independent-sweep capacity
  floor and retain unresolved reservations until independently reconciled or
  proven unused. Rejecting admission after a reservation call must roll back
  the whole transaction, including reservation writes. The positive typed
  reservation is only a trusted injected abstract contract, **not actual
  quota evidence or an implementation of quota enforcement**; the actual
  ledger must guarantee these properties and supply all values.
- Authenticate each invocation by exact action and UUID. Queue worker must call
  restricted server endpoint only; no generic database read/delete. Dispatch
  and effect fences are durable. A lost send is not repeated automatically;
  periodic reconciliation remains responsible. Early/expired deny; late within
  signal window reports open failure. A delivery receipt proves no deletion.
- `executeExact` MUST call the same authoritative deletion claim shared with
  existing worker/sweep (including exact target, generation, canonical deadline,
  atomic legal hold check and one-shot cleanup reservation). The canonical
  resolver supplies the already-defined shared cleanupOperationId; queue
  task operationId is intentionally distinct and never a deletion key.
  Independent evidence must bind BOTH identifiers. A queue fence alone
  cannot prevent race with independent workers. A crash or
  ambiguous provider effect cannot resume automatically. The independent evidence
  contract MUST return independently authorized persisted original, versions,
  derivatives, previews, copies, references and cache absence (not a status
  response). Core records evidence with verified state, never declares public
  deletion success.
- A real consumer must bound deliveries per account and enforce independent
  capacity and acknowledgment policy; synthetic callbacks prove neither actual
  provider quota nor safe transport behavior. No candidate code consumes actual
  Cloudflare messages. Do not deploy until the exact deletion/identity boundary,
  real atomic ledger and actual cross-worker fence are jointly proven.

Official Cloudflare documentation checked:
- https://developers.cloudflare.com/queues/platform/limits/ — free-tier retention
  fixed at 24 hours, delay maximum 24 hours.
- https://developers.cloudflare.com/queues/platform/pricing/ — 10,000 free
  operations/day account-wide; writes, reads, deletes, retry observations and
  message size matter. No theoretical quota is account-specific proof.
- https://developers.cloudflare.com/queues/reference/delivery-guarantees/ —
  delivery at least once, not exactly once.
- https://developers.cloudflare.com/queues/configuration/data-location/ —
  EU jurisdiction set on creation; cannot be changed afterwards; workers may
  access from other locations, so jurisdiction alone does not establish consumer
  runtime location or constitutional residency.
- https://developers.cloudflare.com/queues/configuration/batching-retries/ —
  acknowledgment/retry behavior; do not infer provider-side deletion from ack.

Validation on exact source 0778a5b1f69ec5840535ab9a3da3eea053f4b029:
`cd functions && npm run build && node --test test/retention-queue-candidate.test.js test/private-retention-worker.test.js`.
The new test is in the reviewed source-only test inventory; the inventory
list check succeeds without invoking live/integration tests. All fixture dependencies are synthetic; no production account, data or credentials.

## Durable task/index adapter (local candidate only)

`retention-queue-ledger.mjs` now implements the transactional task/index and
reservation-attachment fence for the already defined supplemental direct-media
cleanup operation. It intentionally does not admit room media or whole temporary
chats until their exact canonical projection and authority are independently
implemented. The existing permanent sweep is unchanged.

A trusted server composition must supply the current exact/hold resolver and
account-wide quota reservation/readback callbacks inside the same Firestore
transaction. The fixed `platformSettings/supplementalRetentionQueueV1` root
must be preinitialized by separately authorized governance; the adapter cannot
create it, a provider resource, or any general Worker permission. Task, operation
index and reservation attachment are created atomically, and their opaque
identifiers/bindings cannot be rewritten. An unlinked or denied reservation
rolls back the complete transaction. Dispatch and effect fences are monotonically
advanced only after current exact record and quota verification. No expiration,
reconciliation, or receipt method refunds capacity or declares physical deletion.

The queue candidate and this adapter compose in deterministic source tests. The
private-composition isolated runner additionally tests actual Firestore
transactions, races, rollback and the existing shared supplemental worker with
explicitly synthetic quota/provider evidence. Real Cloudflare Queues/Worker
resource identities, account-wide free capacity across the relevant quota
windows and independent full absence proof are still absent; this does not
supply or authorize any of them. `readIndependentEvidence` from the existing
supplemental bridge remains null; a task stays attempted even after the narrower
synthetic canonical deletion receipt. No deployment or real provider call.

## Cloudflare account-wide UTC-day quota allocator (source-only)

`retention-queue-quota.mjs` fills the previously abstract Cloudflare portion of `reserveQuotaInTransaction` and `readQuotaInTransaction` for the established supplemental direct-media path. The exact already registered Cloudflare account is pinned, but no Queue ID, Worker deployment, account-wide current allocation, data location or actual quota proof is assumed. The trusted policy and each exact UTC-day capacity record must already be initialized by separately accepted control authority; missing, stale or mismatched records deny without default values. The code creates no policy/day bucket or provider resource, grants no IAM, and does not expose a database handle to a queue Worker.

For the opaque small JSON task (well under one 64 KB operation), Cloudflare's [official pricing](https://developers.cloudflare.com/queues/platform/pricing/) counts write/read/delete and retry operations. Its [Free limits](https://developers.cloudflare.com/queues/platform/limits/) retain messages for 24 hours; [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) documents daily free reset at midnight UTC. The allocator conservatively reserves one producer write, the independently *proven* finite upper bound of all deliveries (including duplicates/retries), each possible delete plus potential expiry delete, one producer Worker and each delivery invocation. It reserves the full units on **every** possible UTC day until the signal deadline plus the full 24-hour provider retention, including up to three day buckets, rather than assuming exact delivery time or future allowance. Account-wide conservative usage, competing allocations, held capacity and a separately protected independent sweep floor must fit both the 10,000 queue operations/day and 100,000 Workers/day ceiling (or stricter independently accepted caps). Fresh exact readback, policy/rule binding and support capacity are checked again before dispatch/consume, not inferred from earlier task creation. Old allocations and ambiguous effects are never refunded by this adapter; independent reconciliation remains a separate requirement. If no bounded duplicate-delivery proof is available, the policy must remain unaccepted: [at-least-once delivery](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) and [configured retries](https://developers.cloudflare.com/queues/configuration/batching-retries/) alone do **not** prove a hard bound on all possible duplicate deliveries.

Firestore, the existing supplemental storage provider and reconciliation use separate quota windows and actual account resources. Their trusted narrow supporting allocator must stage exact eligible capacity within the **same transaction** and provide independent readback; the code deliberately does not pretend that all providers reset on UTC days or that a positive synthetic reservation is real entitlement. Any incomplete support allocation or abandoned task creation rolls back all quota/day/attachment writes. Readback cannot create a deletion lease or confirm absence; the existing shared exact canonical cleanup fence remains authoritative. Queue denial, lost messages, expiration or uncertainty do not alter the canonical four-hour clock or suspend independent reconciliation; no queue transport is activated. Synthetic tests exercise the real allocator composed with the durable task ledger, one-shot queue candidate and existing test inventory. Actual provider/Queue/Worker binding, finite delivery bound, regional execution/storage, no-card/no-charge, competing workload accounting and support quotas remain explicitly NOT VERIFIED; no production resource, live data, queue message, provider request or deployment occurred.
