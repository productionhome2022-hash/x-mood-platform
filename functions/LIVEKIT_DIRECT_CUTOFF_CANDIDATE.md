# X-MOOD PLATFORM — isolated direct-call complementary LiveKit cutoff

Exact source ee7830a07bafc19861c9df3ac12b3674ffbdc0b3,
APPROVED-003 §§12.6.15.1, 12.6.21–25. The canonical CALLS system remains
authoritative for identity, membership, invitations, consent, signaling,
start/end, metering and wallet settlement. This candidate controls only an
already-authorized **two-participant direct** audio/video complementary
transport. It does not activate LiveKit, create/delete rooms, issue real
provider tokens, change canonical call state, settle BetaCoins or use
broadcast, recording, agents, telephony, room-group or VideoSDK resources.

## Real gap repaired in isolated entrypoint

A short join JWT is not a session cutoff: LiveKit Cloud can refresh tokens
with longer lifetimes, and their expiry doesn't terminate existing media.
Existing quota admission and fixture signer accepted a bare cutoff proof
reference without an exact control-operation capacity/lifecycle commitment.

The direct isolated join path now must read a server-only
`callProviderCutoffPlans/<callId>` exact accepted plan before committing
media quota or issuing the deliberately non-provider fixture credential.
The plan binds real project resource, endpoint, unique opaque room ID and
exact Room SID (never reused), both opaque participant IDs, expiry and
verified total end-to-end maximum cutoff latency, prior bounded
provider-time skew, exact current Build/no-card/no-debt/no-overage/no-upgrade
account readback, known no hidden/external participant/control issuance,
auto-create disabled, actual restricted broker, explicit revocation and
automatic refresh denial evidence, and separate atomic reserved control
capacity. There must be capacity for both participant removals and at
least two independent observations including later reconciliation; reserve
through the ten-minute refreshed-token/revocation horizon. The plan is
an unimplemented trusted provisioning/ledger contract; positive fixture
flags are not actual account proof. Room-group cutoff remains isolated-only
and requires a separate complete lifecycle adapter.

The original media quota reservation stores the immutable cutoff plan
digest. Every direct join rechecks the same digest, requires not already
closed, atomically updates the last authorized issuance time in the same
reservation, and derives its fixture token nbf from that committed time,
not a later signer clock. The handler rejects delayed or past-startBy
issuance; it never signs inside a retryable transaction.

`createIsolatedLiveKitDirectCutoff` accepts only an opaque canonical call ID
and trusted server authorization. It reads the exact same reservation and
still-held media quota, rechecks canonical direct CALLS state and consent,
then atomically fences all further issuance before any effect. It closes
when the canonical session is terminal, consent is revoked/expired, or
the pre-reserved provider cutoff startBy is due. startBy is the canonical
provider deadline minus independently demonstrated total cutoff latency;
this is a maximum duration safety bound, never a duration extension.
A missed deadline remains an open alert. An actual scheduler with proven
end-to-end dispatch, clock and completion bounds is still absent.

For exactly two approved opaque identities, a stable operation ID/fence
is committed transactionally before calling the injected restricted broker.
The broker must independently validate current actual free control
entitlement, exact immutable room SID (not just name), participant identity,
operation, durable lease and quota, and use only RemoveParticipant with
explicit `revoke_token_ts`; the UTC seconds cutoff includes the accepted
clock skew/dispatch/total latency bounds and must be revalidated against
provider time. No broad roomCreate/roomList/roomAdmin credential or
arbitrary API method is exposed. Late confirmed effects must not mask
deadline violations. A failed/ambiguous effect is not automatically
repeated; control attempt and observation fences are retained. The other
participant still gets its own independently reserved attempt.

The controller can record only independently verified exact closure after
both effects returned/threw, including no active/hidden participant media,
all refreshed tokens rejected, no rejoin, room never reused, automatic
creation off and no other issuance. Provider method success, HTTP status,
or token expiry is not evidence. One independent observation is durably
claimed; any additional read/effect after crash, failed observation or
uncertainty requires separate bounded reconciliation authority and budget.
No media/concurrency/financial reservation is refunded or settled even
after closure proof: actual usage reconciliation remains separate.
Any external receipt is sanitized to content-free evidence reference,
observed/ceased time and deadline-miss status.

## Provider evidence and remaining blockers

Official LiveKit docs checked:
- https://docs.livekit.io/deploy/admin/quotas-and-limits/ — Build hard-cap
  behavior for new requests, 5,000 WebRTC participant minutes / 50 GB
  downstream and 100 concurrent participants. Actual account plan,
  usage, rounding/reporting lag, control API quota and independent
  reconciliation capacity still must be read back; documentation is not
  entitlement or a guarantee existing media disconnects at quota exhaustion.
- https://docs.livekit.io/reference/api/projects/ — the provider may ask
  for card verification before a first free project in some circumstances.
  No-card capability of this particular registered project must be proven.
- https://docs.livekit.io/frontends/reference/tokens-grants/ — token expiry
  impacts initial connection, server refresh may extend to ten minutes,
  revocation default buffer may accept recent refreshed tokens, explicit
  cutoff is required; Cloud revocation lasts ten minutes.
- https://docs.livekit.io/reference/other/roomservice-api/ —
  RemoveParticipant requires roomAdmin (room-scoped but not method/identity
  restricted); explicit Unix-second revoke cutoff must be within 60 seconds
  of server time. DeleteRoom requires broad roomCreate, NOT used here.
  ListParticipants also requires roomAdmin; authorized independent bounded
  readback broker required, not a generic account list.
- https://docs.livekit.io/intro/basics/rooms-participants-tracks/rooms/ —
  provider automatic creation can be disabled. Actual account setting,
  unique room SID, no external room issuer and no reuse must be verified.

No native provider operation-specific roomAdmin grant documented; a real
restricted private broker/signer with exact method/identity/SID and
non-exportable secret authority remains a blocker. No actual provider
signing credential, capability, scheduler, account readback or independent
cutoff proof supplied. No production authorization. No automatic fallback
to other external provider or substitution of primary CALLS/SFU/TURN.

Tests: `cd functions && npm run build && node --test test/livekit-call-provider-entrypoint.test.js test/livekit-join-token-adapter.test.js test/approved-call-provider-admission.test.js`.
Only isolated in-memory transaction and synthetic fixture token/proofs,
no real provider network, credentials, accounts or media.

### Active direct-call authority loss (APPROVED-003)

Under §§12.6.9, 12.6.15–12.6.21, the existing direct CALLS join and cutoff transaction now bind a digest of the exact canonical pair, caller, direct chat and mode to the previously reserved opaque provider room. For any early cutoff, the same authorized transaction rechecks the exact session, pair/acceptance/leave state, provider consent identity, chat membership, account/security/age/block standing, direct and legacy same-scope locks, entitlement and shortened canonical deadline. No room-group lock is modified or used as a direct-call prohibition. A missing/mutated canonical session or missing legacy authority digest closes the existing immutable provider reservation rather than redirecting to a new pair; joins to such a reservation are refused. At the reserved deadline closure is driven by the verified opaque reservation even if canonical user records vanished. The close/issuance fence remains atomic; removal and independent readback are still one-shot, exact SID/opaque participant, and quota remains held. A slow transaction also rechecks eligibility and timestamps before issuing an isolated token.

This change supplies the cutoff *decision* and tests for active authority loss. Production scheduling and event triggers (including user departure, consent withdrawal, profile/access changes and exact deadlines) still require independently accepted latency, broker, resource and bounded quota proof. No polling collection scan, broader IAM, live removal, credential, provider access, fallback, actual media transfer or release authorization is added. Private group rooms and live broadcasts require distinct participant-specific lifecycle adapters and accepted control bounds; this does not assert those are enabled. See the official [participant removal and refresh revocation documentation](https://docs.livekit.io/intro/basics/rooms-participants-tracks/participants/) and [Room service API](https://docs.livekit.io/reference/other/roomservice-api/) for why refusing another token alone cannot revoke existing media.

### Private rented group admission boundary (APPROVED-003)

Under §§12.6.5–12.6.9, 12.6.15–12.6.21 and 12.6.24, the isolated LiveKit join path also requires `callProviderBindings/{callId}.canonicalRoom` with the exact source-verified canonical room ID, rental ID, room/rental owner UID and initiating caller UID. These are server-derived authority, not a provider room ID, not user-supplied input and not a new provider ownership right. The transaction verifies the exact current room and active rental, member document UID (not a guest role), and matching original roster and provider mapping. The earliest room/rental expiry caps the provider reservation even if both records are still active at joining. A renewal of the same rental does not extend an existing reservation; changed room, owner, rental or caller cannot reuse it. When the internal signed media provider has started the canonical group clock, the actual start and fixed five-minute audio / three-minute video deadline must match; missing or inconsistent signed duration cannot reset the clock. Pending members still have no token without acceptance and consent; their presence does not authorize them.

This is an isolated source repair to admission and existing reservation binding, with no LiveKit or VideoSDK connection, provider API operation or actual credential. It does not claim live group media cutoff: participant-specific early revocation, provider-side forced deadline stop, immutable roster additions, scheduling/capacity reservation and independent readback must still be implemented and accepted before production group transport; broadcasts require their own authorized scope. See the [LiveKit token and revocation model](https://docs.livekit.io/frontends/reference/tokens-grants/): token expiry alone does not stop established media, so the verified live cutoff remains a hard blocker. No general database read, no public callable, no fallback outside accepted provider scope, no quota release, and no deployment are added here.

### Isolated private-room group transport cutoff state (APPROVED-003)

The group join candidate now requires a distinct exact `callProviderCutoffPlans/{callId}` control plan for the previously bound private rented room, frozen authority digest, original caller and opaque participant roster (five maximum audio, four video), exact provider room ID/SID, canonical media/rental deadline and measured cutoff latency. A native group `callProviderReservations/{callId}.groupCutoffState` is written atomically with initial capacity and every later issuance. It cannot be reused without the exact plan and digest, and a participant fence, or the whole-room fence, permanently denies any new token for that participant/room. Previously unbound group reservations cannot issue new tokens. The provider-side broker remains a separately accepted requirement, not included or implied.

`createIsolatedLiveKitGroupCutoff` rechecks the exact current canonical room/rental owner, session/mode/roster/consent, acceptance/leave/rejection, current member/profile/block/entitlement/lock, and signed internal fixed-duration clock using exact document paths in the **same reservation-closing transaction**. A pending invite lacking consent cannot issue or trigger removal of good peers. If one accepted participant leaves, loses authority or withdraws consent while the creator and another eligible accepted participant remain, fence and independently revoke that participant's original opaque identity only. Existing authorized peers are not disconnected; a new join remains subject to ordinary canonical CALLS eligibility and the canonical roster's authorized update, not a local bypass. If the canonical room, rental, initiator, original authority, duration or eligible peer set is invalid, or the deadline is due, fence all original opaque participants, without remapping, broad room deletion, fallback to another external provider or requiring still-existing user records at deadline. A changed roster requiring additions is not accepted by this frozen provider mapping and remains a separate lifecycle requirement.

The exact SID/opaque participant, operation ID and explicit provider timestamp are one-shot durable fenced before any injected effect; independent per-identity readback must separately establish cessation, refresh-token denial, no rejoin, no other issuance and no change attributable to the effect for other authorized peers. Provider response alone is not proof; ambiguous/failed/expired effects and observation attempts never auto-retry or release quota. Actual late deadline or measured revocation-latency failure is recorded and reported even if absence is subsequently verified. These source tests use only synthetic broker and independent-proof callbacks, with no live credentials, provider operations, media, entitlement change or publication. Canonical CALLS owns account, session, locks, billing/settlement and roster; the complementary cutoff does not update them. The real no-charge provider control allocation and API rate budget, independently verified exact method/identity/SID broker, bounded scheduler/event triggers, provider runtime acceptance and actual independent media/rejoin proof all remain blocked. Official [LiveKit participant control](https://docs.livekit.io/intro/basics/rooms-participants-tracks/participants/), [Room service API](https://docs.livekit.io/reference/other/roomservice-api/) and [refreshable token grants](https://docs.livekit.io/frontends/reference/tokens-grants/) establish the need for explicit target-scoped revocation; they do not prove this account's runtime control, timing or no-fee capacity. No broadcast or VideoSDK activation is asserted.
