# LiveKit signed event observation candidate (source only)

`livekit-event-observation.mjs` provides an isolated local cryptographic wire
fixture for the already approved complementary LiveKit room/participant
transport under §§12.6.15.1, 16.1.152.108. It is not a public webhook handler,
production key resolver, canonical CALLS state or production credential.
No network call, provider configuration, live event or data access occurs.

Official contract: [LiveKit Webhooks & events](https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/)
uses raw `application/webhook+json`, a signed JWT carrying the SHA-256 of exact
raw bytes, UUID event ID and UTC seconds. The candidate tests HS256 signature,
raw body digest, strict duplicate-free JSON (JWT header/claims and raw body),
exact fixture issuer/time/header, safe epoch-second arithmetic, size limit and exact registered
project+endpoint, opaque room name and immutable room SID, participant identity
and current participant SID, fresh server-only binding, event age/order/replay. A matching or changed SID
joining after the trusted issuance fence is an attention observation, never
new authority; same-second event ordering is ambiguous and flagged.
Only bounded no-content observations are returned; unknown participant identity
or changed SID raises a sanitized attention hint rather than attributing it to a
canonical user. Provider payload fields such as metadata/attributes are never
retained in output. The fixture issuer is deliberately NOT a registered provider
API key. Strict fixture JWT shape/freshness is a local policy, not a claim that
actual provider JWTs or payload variants have been observed or accepted.

The caller would need separately approved durable, atomic event-ID deduplication
and exact canonical binding by the existing CALLS authority. This parser does
not persist observations or alter the existing direct/group cutoff controllers.
Webhooks can be lost, delayed or abandoned after retry, and a `participant_left`
or `room_finished` event does not prove all refreshed token rejections, no
rejoin, exact current absence of media, no hidden participants, or continued
closure. Never infer quota release or provider cut-off from a delivery alone.
The existing independent proof, canonical one-shot lease and reserved quota
rules remain mandatory. Event timestamp is second-granularity and does not
establish exact media cessation time; any late/ambiguous observation is separate
from the canonical deadline. No `room_started` event proves precreation.

Official [project API keys](https://docs.livekit.io/reference/api/projects/keys/)
are full-project credentials even when called service-account keys; native
provider webhook signing requires such a project signing key. `/tokens` can
mint a short-lived access token without exposing the API secret to a human
signed-in client, but room grants require project Write role. No approved
restricted workload/key issuer or actual safe provider webhook setup exists.
Do not create a key, register webhook, deploy or connect a user to resolve this
without independent explicit authorization, exact free/no-card/no-debt resource
readback, region/isolation and metering/capacity proof. No provider-level hard
bound on actual webhook delivery latency/retry count is documented. Actual
provider data region and exact physical cutoff are NOT VERIFIED. Keep live media
admission blocked until these are verified; the official Build hard cap for new
requests does not terminate an already connected media session.

Test: `node --test functions/test/livekit-signed-event-observation.test.js`.
Synthetic only, no provider credentials or real user data.
