# X-MOOD PLATFORM — supplemental storage quota transaction component

Scope: APPROVED-009. Initial adapter parent 9d4312f6502c04aee527c07a586373cc7ab1b80f; the provider-specific financial proof is refined from parent 286b29e58e93fd642d8144459c79cd3d3651474c.
This is a **private quota receipt adapter**, not a complete object/access ledger,
production signer, provider readback authority, scanner, scheduler or deployable
endpoint. The component never initializes Firebase SDK or contacts a provider; a verified isolated Firestore server client has been used in prior scoped tests, not as live admission.

## Production prerequisites (not satisfied)
- The repository's current firestore.rules (blob baecf9f87f3c6328e3540ce692015bc2e10e4b8b)
  has a final deny-by-default rule; these new top-level collections are not
  specifically granted to users. Actual deployed rules, service identity,
  least-privilege IAM and isolated server availability must also be verified.
  Clients must never read or write these documents. A Firebase member
  token does not authorize them. Establish a separately authenticated and
  narrowly scoped trusted provider-readback path, and protect the evidence
  writer from application users and the quota consumption identity.
- Inject a verified Firestore server transaction client for actual main project
  mawda-app-2026, database (default), with scoped credentials (never source or
  browser). This module never discovers default credentials.
- Trusted provider verification must supply fresh actual account-wide usage,
  provider-defined billing-cycle boundaries and independently verified no-charge/no-debt evidence.
  Tigris still requires a provider-enforced hard stop. Supabase Free has a
  provider-specific financial proof only: authenticated account readback,
  Free plan, enabled financial cap, no card/invoices/add-ons/automatic
  upgrade, official no-billed-overage policy, and independently verified
  internal durable quota hard stop. Free-account dashboard observations
  confirm financial protection but are not an operational evidence writer.
  Supabase must also prove a live-storage upper bound, reported cached and
  uncached metrics plus bounded unobserved gaps across every project, and the
  current cycle/readback freshness. Storage average alone is insufficient.
  New admission stops when the separate cached quota is exhausted; prepaid
  cleanup still requires all other applicable proofs. Neither a dashboard
  $0/Free label nor a source-only test is sufficient. Live admission remains
  BLOCKED pending all of these verified operational prerequisites.
- Under quotaLedgerPaths, the account and evidence documents must already
  exist, deliberately and explicitly initialized by authorized operations
  after audited reconciliation of all previous reservations and storage.
  No implicit initialization; a caller resource cannot create or replace
  either evidence or account. Evidence record contains schema=1, verified=true,
  source=verified-provider-control-plane, exact provider/account,
  verificationRef, usage, noChargeProof and provider-specific caps. This
  is a contract for a future real evidence writer, not a way to self-certify.
  Account record schema=1, initialized=true, initializationRef, revision,
  provider/account, exact cycleRef/start/end, reserved and pendingCleanup
  vectors. Existing data, open reservations and carryover must be reconciled;
  never initialize a live ledger at zero merely because dashboard says Free.
- The authentic authority/media ledger must validate current identity/device,
  membership/consent/permissions, target and actual object state atomically.
  This adapter consumes only private trusted requests and returns quota receipts.
  For read/cleanup, originReservationRef is obtained from the authoritative
  object's original upload receipt, not a client. Only the complete composed
  transaction with the application media/eligibility ledger can activate a
  provider request. Source tests do not establish that composition.

## Transaction design
Server client interface: firestore.doc(path), firestore.runTransaction(callback)
with transaction.get, transaction.set and transaction.create. Read all account,
evidence, operation and allocation records before writing; account contention
causes Firestore retry. Operation and allocation create preconditions and
CAS cleanup state prevent repeat. No external effect in the retry callback.
Quota receipt fields match private-storage.mjs for upload, read, cleanup;
usage evidence reference and exact operation/resource identity are persisted.
Sensitive body/token/credentials are never recorded. Hash document paths
to avoid raw object or operation IDs in paths; records retain scoped logical
IDs, so still private and retention-controlled. Actual cleanup retention of
receipt records has to meet constitutional audit requirements; do not delete
live replay protection or unresolved allocation records.

Conservative account usage + cumulative reserved + new request must stay strictly
below cap. No deletion credit or failed-attempt refund. Upload preallocates an
earmarked cleanup slice; cleanup spends that once, reducing pending cleanup,
not cumulative reservation. Active provider usage must still permit positive
billable units without debt. Tigris cap 5,000,000,000 bytes.
Exact contiguous provider cycles only: preserve conservative storage reservations,
carry all pending cleanup allocations into next cycle before new operations;
reset period request/egress totals except carried cleanup. Old object cleanup
receipt links exact original to current allocation with durable rollover proof.
Skipped/overlapping cycles deny; require audited recovery, never reset to zero.

Only one cleanup preallocation is consumed per object. A failed or uncertain
provider cleanup is never retried automatically by this adapter; the calling
system must retain tombstone, alert, reconcile authoritative provider absence
and arrange additional explicitly approved, independently budgeted cleanup
without exceeding the deadline. The actual scheduler/reconciliation protocol
and sufficient retry headroom must be implemented/tested before real uploads.
Conservative cumulative storage can eventually block uploads pending audited
reconciliation; it cannot silently release space from unverified deletion.
Neither receipt fixture nor module establishes actual Firestore permissions.

## Verification
Node tests:
cd functions && node --test test/firestore-storage-quota-ledger.test.js
The tests use a deterministic memory fixture modeling optimistic transaction
conflict/retry and create preconditions, not genuine deployed SDK/Firestore
transactions. They prove code paths, not provider state, real atomicity under
Firestore, credentials, actual authorization, runtime acceptance or release.
Real transaction tests require a permitted isolated Firestore harness with
production identifiers and verified network isolation, or an authorized
functional test after all ordinary constitutional gates. Do not bypass these
gates.
