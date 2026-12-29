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
