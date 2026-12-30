# Supplemental private media retention worker

Local candidate on source 0d5477582dd9e49d717a123097715a22a1b45950. It is not a deployed scheduler, provider activation, or physical deletion result.

The worker scans the server-only supplementalPrivateMediaV1 collection from the matching object-ledger composition. It never uses canonical Firebase mediaAssets/Storage references or a supplied path. The exact provider/object ID, original upload quota reservation, generation and SHA-256 must exist. Unknown generation or in-flight upload requires reconciliation, not speculative deletion. Existing Firebase native media retention remains independent.

A server transaction acquires a bounded 45-second lease. The stable cleanup operation ID is derived from the exact provider/object identity, not from caller input. Before invoking the existing guarded privateStorage.destroy, a second transaction rechecks legal hold, due eligibility and lease, atomically writes attemptStartedAt, and issues no external operation within the retryable callback. The injected system-proof authority must authenticate the exact lease; composition claimCleanup must independently verify it, recheck holds and due eligibility, consume the original one-shot quota allocation and mark deleting atomically. Legal hold placement must coordinate against the same authoritative ticket/claim transaction, and must not silently overwrite an in-progress cleanup claim.

Crash or proof failure before the attempt fence is recoverable after lease expiration. A crash, timeout, transport failure or ambiguity after the fence is NOT retryable automatically, even if a provider response was never received. The original quota receipt may have been consumed. The worker emits a private operator attention event and awaits independent reconciliation. Completion is accepted only from persisted exact generation/hash plus independent authorized listing, object/derivative/version/cache absence, current lease and consumed cleanup reservation evidence. No HEAD/404, method return, placeholder receipt, or missing object record is success. The terminal ledger must retain original cleanup lease and quota receipt. Reconciliation may need a separately approved and independently budgeted additional operation; there is no implicit deletion credit or retry allowance.

The bounded scan returns an opaque Firestore document cursor, distinct from the UUID used for any provider operation. Malformed ledger identities are reported by a non-reversible fingerprint and paginated past without effect. Existing per-object cleanup fences still prohibit automatic repetition after uncertain provider responses.

The injected `makePrivateRetentionSweep` controller leases one bounded page and commits its cursor only with the same active lease and revision. It uses only the fixed server-only checkpoint `platformSettings/supplementalPrivateRetentionSweepV1`. No implicit checkpoint initialization is performed. A separately authorized runtime must provision the checkpoint with schema 1, exact scope `supplementalPrivateMediaV1`, enabled=true, initializationRef/revision, cursor=null, current cycleStartedAt/updatedAt, lastCompletedAt=null and lease=null. A missing, disabled, malformed or conflicting checkpoint fails closed. Expired page leases can be reacquired; the worker's immutable per-object attempt fences govern rescan safety. Disabling the checkpoint prevents new pages and stale cursor commits, not a guarantee of interrupting an already in-flight provider operation; provider authority and safety checks remain independently mandatory.

A 15-minute scan-cycle warning is an operational attention threshold, never permission to extend the four-hour media life or proof of enough capacity. Actual scheduling frequency, load, quota, provider absence, retention performance and failure response must be verified before admission. This source does not register a scheduler, initialize any production Firestore record, enable a service, mint a real system proof, grant IAM, or contact external providers. Deterministic unit fixtures are not actual Firestore/provider execution. The existing private-composition isolated CI lane includes an additional actual Firestore cursor/deletion integration test with synthetic provider only; actual provider physical deletion remains unverified.

Validation: cd functions && node --test test/private-retention-worker.test.js. No remote writes.

## Supplemental queue bridge (local candidate, APPROVED-003)

`supplemental-queue-bridge.mjs` composes the existing worker; it is not a
second deletion route and is not connected to any Cloudflare account, worker,
queue binding, endpoint, or IAM. A separately accepted canonical resolver must
use the exact supplemental object UUID as the queue task's private `exact.ref`,
the worker's original stable cleanup operation ID as `exact.cleanupOperationId`,
and `supplementalQueueGeneration(ticket)` as the opaque `exact.generation`.
This fingerprint commits to provider, object UUID, exact raw generation,
SHA-256 digest and authoritative deleteBy. These are server-side fields; none
belongs in the external queue body, which contains only a random task UUID.

The worker compares the commitment, sentAt, linked media scope, operation ID,
canonical deadline and signal expiry inside the existing object lease
transaction and again at the existing irreversible attempt fence. The
Supabase composition validates the persisted expectation in the SAME
transaction that consumes the original one-shot quota allocation and marks
deleting, including after asynchronous authority and quota reads. No separate
queue lease authorizes provider access. A completed atomic canonical claim must
finish/reconcile under the existing exact deletion protocol, not be refunded or
repeated if the signal expires later. The independent periodic worker sees the
same cleanupLease and attempt fence; ambiguous effects are never retried.

Only Supabase supplemental linked-message media is in scope. A room's exact
canonical type and linked resource must be established by the trusted resolver
before scheduling; the supplemental ticket verifies direct/room linkage.
Tigris, Backblaze, native Firebase/GCS and whole temporary-chat cleanup are
NOT covered by this bridge. Non-message assets and missing/mismatched clocks
remain denied. Existing five-minute media and one-minute temporary-chat
reconciliation paths are unchanged.

`readExactCompletion` verifies the same persisted terminal tombstone and
independent object/derived/version/cache absence receipt with exact binding.
It returns a limited server-only receipt. Existing composition does not
explicitly persist every previews/copies/references absence field required
by the queue candidate; its `readIndependentEvidence` therefore deliberately
returns null, not a synthetic complete proof. No queue completion or resource
release is authorized by this partial evidence. Completion requires an
independently accepted full evidence adapter and durable task ledger. No
additional provider read/list/delete is initiated by receipt readback.

Synthetic tests exercise the worker plus actual Supabase composition/REST
adapter using isolated mock data and no provider network: queue-versus-sweep
race, changed generation before lease/start and after attempt fence,
uncertain effect, unknown/mismatched scope/generation/digest/deadline,
signal expiry during proof issuance, and incomplete evidence.
