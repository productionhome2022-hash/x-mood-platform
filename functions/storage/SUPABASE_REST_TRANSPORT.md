# X-MOOD PLATFORM — private Supabase REST transport

APPROVED-008, exact parent c45d68e07236b7f610ef65a71ef950b1c8cb0c5d.
Local standalone private server transport for the existing supplemental
private-storage.mjs providerRequest contract. No public route, credential
provisioning, deployment, actual Supabase request or production acceptance.

## Supported exact protocol
- Recorded account egrtunjiqjleliskeulp, project wlhgbskmmrqlhcksomwm,
  bucket x-mood-platform-media, Europe; exact HTTPS storage endpoint.
- POST standard upload (max 6 MB, existing MIME allowlist, immutable server
  UUID, x-upsert=false); authenticated GET/HEAD with exact optional ETag;
  DELETE one exact object through the Storage remove API with canonical
  JSON prefixes. No listing, signed URLs, public access, copy, move,
  replace, bulk operation, transform, user-selected URL or external host.
- The gateway's providerRequest is wired by injecting
  createSupabaseStorageTransport({resolveCredential,fetchImpl}); there is
  no default fetch or credential discovery. Input operations are validated
  and snapshotted before asynchronous credential resolution. Readback,
  scanner, authorization, quota, retention and independent deletion-
  absence proof remain in the existing gateway and authoritative ledger.
- Actual Fetch obeys redirect:error, no browser credentials, no-store
  request, caller abort and at most five seconds, with a tighter resource
  and credential deadline. Redirected or unexpected URL is refused.
  Successful read response must contain explicit provider no-store with
  no contradictory caching directives; no synthesized header or cache.
  Unauthorized or expired resources and malformed credential evidence
  fail closed before network. Response objects are private adapter output,
  never a directly forwarded user-facing provider error or credential.

## Credential boundary and outstanding provider prerequisites
Supabase documents publishable API keys plus JWT-based RLS, and that
secret/service-role keys bypass policies. This module accepts **only**
a publishable API key plus a separately resolved, verified asymmetric
short-lived restricted server-workload JWT. A normal platform member
Firebase token, native member JWT, API key bearer, service_role or secret
key is refused. No API key, credential or signing key is stored here.
The resolver must provide independently verified actual signature,
principal designation, exact provider/project/bucket/key/operation
fingerprint, provider RLS policy, exclusive server access, no additional
grants or bypass and short validity. JWT claims are checked again for
exact issuer/audience/role/subject, expiry and algorithm. Real provider
still verifies its signature. The resolver is not implemented here.

Actual Free-account configuration has not proved a suitably restricted
technical workload principal, short-lived JWT path or its RLS isolation.
Do not enable Supabase Auth as an alternative platform identity; any
distinct technical principal must be explicitly permitted as a
server-only infrastructure credential, never a membership source.
Do not configure project-wide signing secrets, native signup, broad
service role, or public bucket as a workaround. Firebase and Firestore
remain the only member authority and governing record source. If actual
Free capabilities cannot meet these constraints, keep route unavailable
until an approved secure alternative is available. The private RLS
policies must also deny anonymous/client access, other object prefixes,
updating, signed URL or unauthorized listing, and other services. Actual
provider no-store behavior cannot be inferred merely from request headers;
if Storage returns only max-age=0, deny and verify safe provider settings
instead of weakening the response gate.

The private adapter does not prove a provider deletion occurred. The
existing gateway requires an independent exact authorized absence proof
including cache/derivative/version/replica absence, before confirming
deletion. Actual 4-hour retention scheduling, scanner and quota
financial-readback/ledger acceptance remain necessary.

Official provider references:
- https://supabase.com/docs/guides/storage/uploads/standard-uploads
- https://supabase.com/docs/guides/storage/management/delete-objects
- https://supabase.com/docs/guides/storage/security/access-control
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/jwt-fields
- https://supabase.com/docs/guides/auth/signing-keys

Tests use an injected Fetch mock and a generated synthetic local JWT
fixture only: cd functions && node --test test/supabase-rest-transport.test.js.
No cloud/provider requests, keys or deployment.

## Scoped workload resolver candidate (2026-12-30 APPROVED-003)

`supabase-workload-credential.mjs` now supplies a testable local resolver
callback for the existing REST adapter. It verifies a pinned **public** key
(SPKI SHA-256 fingerprint, exact key ID/algorithm, P-256 or RSA >=2048),
actual asymmetric JWT signature, strict compact claims, native issuer,
authenticated non-anonymous workload principal, exact signed resource and
operation/fingerprint, policy/authorization/reservation references, unique
issuance ID and at most 30 seconds of token validity. The transport separately
requires the same signed scope structurally. It does not merely accept the
resolver's assertion that an unscoped JWT is safe.

No signing key, PAT, user, policy, account or provider endpoint is created or
queried. All three injected functions remain mandatory trusted contracts:
1. `readPolicy`: independently verified, current exact project/resource
   control-plane readback, Free no-charge entitlement, actual private bucket,
   no public/signing/list/update/additional grants, no anonymous/member access,
   immutable signed workload claims, exact allowed operation mapping (including
   HEAD), currently trusted public key and issuer restricted to the workload.
   No policy screenshot, documented possibility, or synthetic flag establishes
   actual account state.
2. `claimAuthorization`: restricted canonical authority verifies exact object,
   operation, fingerprint, current policy/authorization and real quota; atomically
   reserves capacity and durably fences issuance **before** calling the broker.
   No broad Firestore or Supabase database grant. Uncertain issuance is never
   retried/refunded automatically. Actual atomic ledger is not implemented here.
3. `exchange`: separately constrained trusted issuer returns only a signed
   short-lived token scoped to the passed exact immutable claims, fixed principal,
   expiry and unique issuance ID. It cannot issue arbitrary role/issuer or mint
   service-role or other project-wide authority. Actual issuer is not implemented:
   no approved service fulfilling this requirement has been verified.

### Provider-side enforcement prerequisites (not installed SQL)

Supabase documents RLS on Storage rows, exact operation helpers
`storage.allow_only_operation()` / `storage.allow_any_operation()`, and
provider operation names. The pure `scopedStoragePolicyAllows` model represents
a REQUIRED predicate after provider signature verification, not deployed SQL.
A real policy must verify the pinned technical principal (not user metadata),
signed workload scope/version, exact private bucket and object name,
exact operation name, policy reference and short UTC expiry. In particular:
- Upload: INSERT, `storage.object.upload`; UPDATE denied.
- Download: SELECT, `storage.object.get_authenticated`.
- Metadata: SELECT, `storage.object.get_authenticated_info`; exact REST HEAD
  URL used by the existing transport must be independently shown to report
  this operation and be distinguishable from file download. Documentation
  for the JS info method does not establish that fact for this HEAD route.
- Delete: SELECT + DELETE, both only for `storage.object.delete_many`; this
  does not grant file download/list/sign. Exact object row only.

No other permissive policy or inherited/default grant may bypass the
predicate (Postgres permissive policies combine with OR). Direct Data API,
RPC, other schemas, auth management, Realtime, S3 and other buckets must
remain denied to the technical principal. Do not equate exact row/operation
RLS with exact HTTP body, headers, generation CAS or one-use bearer enforcement:
the request fingerprint is checked by the server, not proven computable inside
Storage RLS; a stolen bearer may be replayed until expiry. Existing bounded
gateway, one-shot admission, physical generation checks, provider request
constraints, free quota protection and independent absence path remain
necessary. If native service cannot prove those properties, keep blocked.

Official docs describe externally minted JWTs using an imported signing key,
native custom access-token hooks, and separate OIDC integrations. The imported
project signing key can create arbitrary role claims, so do not import/export
or expose one as an operational workaround. Native custom access-token hook
requires an actual identity/authorized hook and confinement proof, not another
member identity. Third-party OIDC uses a different issuer, incompatible with
this existing native-issuer transport without separate reviewed design and
constitutional acceptance. No current Free account trust configuration, exact
HEAD separation, restricted issuer or RLS isolation was proven. **The service
remains blocked for production, including for normally authorized members.**
An actual independent policy/issuer/negative-operation acceptance test on
synthetic approved data is required; no broad service_role/secret/S3 access.

The authenticated organization dashboard on 2026-12-30 displayed Free Plan,
Spend cap enabled, no past invoices and no payment methods, and limited usage.
Official documentation identifies the configurable Spend Cap as Pro-only and
confirms Free no billed overage; this dashboard indicator does not establish
a configurable Pro feature. Both observations are required; restrictions can apply. This is not a guarantee
of unlimited operation, absence of service throttling, or actual account status.
The separate financial evidence gate retains actual account readback, no card,
no invoices/debt/add-ons/upgrade, genuine internal quota stop and reserved
cleanup capacity. Sources:
- https://supabase.com/docs/guides/storage/security/permissions
- https://supabase.com/docs/guides/storage/schema/helper-functions
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/signing-keys
- https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
- https://supabase.com/docs/guides/auth/third-party/custom-oidc
- https://supabase.com/docs/guides/platform/cost-control

Offline verification: `cd functions && node --test test/supabase-rest-transport.test.js test/private-supplemental-storage.test.js test/supabase-private-service.test.js test/firestore-storage-quota-ledger.test.js`.
All new evidence is synthetic, tests include actual REST adapter with mock
transport, forged/mismatched JWT, absent policy/no-charge evidence, absent
durable authorization and expiry across broker await; no provider network,
real account or signing key.
