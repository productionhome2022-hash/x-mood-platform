# X-MOOD PLATFORM — isolated member TOTP enrollment and verification

Exact source d3d9bbb3d3fe810ce9336ad343cd123cf5045cf2.
APPROVED-003 §§7.1.20, 15.2.9, 17.3.8. The existing public diagnostic
`getMemberTotpStatus`, canonical membership/device/owner gates and disabled
enrollment UI remain unchanged. No current live capability, no enrollment,
account creation, provider configuration modification, OAuth/PAT, IAM,
production user data, protected route entry or owner bypass.

## Actual provider verification and nonce lifecycle

`member-totp-provider-proof.ts` provides an isolated injected Firebase
verification + account readback adapter. Actual Firebase Admin
`verifyIdToken(token,false)` validates signed token/project; AppCheck
`verifyToken` validates exact official Web/PWA app. To check revocation and
enrolled factor state, call Identity Platform **end-user** accounts:lookup
using only the current Firebase ID token, exact project Web API key and AppCheck
header. Request projection limits fields to own UID, verified email,
disabled/validSince and MFA enrollment ID/timestamp/type. No Admin OAuth,
`firebaseauth.users.get` role, broad account list or Firestore IAM. Compare
own account UID/email, auth_time/iat with validSince, actual factor type and
ID with signed second-factor identifier, freshness and exact project. Only
server-internal opaque factor/token digest, timestamps and UID are returned;
no raw JWT, email, factor ID, phone, shared secret, OTP or provider payload.
Actual provider field mask and visibility of the empty TOTP info object
must be accepted on permitted synthetic accounts before omitted MFA list
can represent zero enrollments.

`member-totp-enrollment-protocol.ts` uses that reader and existing pure
ceremony checks. Trusted exact authority must independently prove current
provider capability, quota, member eligibility, canonical owner exclusion
(including owner lacking custom claims), device challenge signature, current
privacy/primary ceremony, and continuity through reauthentication, including
the global protected-route interlock. A Google token or password claim alone
does not distinguish email link from password, attest device or authorize
membership. Provider call occurs outside a retryable database callback.

1. Prepare: recent verified provider reauth; no existing factor (legacy
   SMS/email/TOTP requires separate approved account recovery/replacement,
   never bypass it). Atomically consume the server challenge and record
   baseline identity/device/session/capability binding before issuing short
   SDK directive.
2. Reconcile: after authorized on-device SDK enrollment, obtain newly minted
   verified provider token and current account readback. Exactly one TOTP
   added after prepare; reject old/missing/multiple/changed factor, account
   change, challenge expiry and token replay. This only records
   PROVIDER_ENROLLED_AWAITING_FRESH_TOTP; SDK method success or factor list
   is not an authenticated MFA session.
3. Verify: independent fresh MFA sign-in/reauth must carry signed
   `firebase.sign_in_second_factor=totp` and exact matching
   `second_factor_identifier`. Its auth_time must be after the prior primary
   authentication and newly enrolled factor timestamp, and inside the
   consumed challenge, matching exact session rotation/device continuity
   and current membership/privacy policy. Merely refreshing an old ID
   token does not change auth_time and cannot prove MFA. The original
   nonce cannot be reused for a second permit or proof.

Server ledger stores only bounded internal UID, digests and timestamps.
No positive platform membership, trusted-device grant, protected session
or owner claim is emitted. Missing/stale/uncertain evidence fails closed.
After an ambiguous or expired provider enrollment, reconcile account state
through separately authorized fresh evidence; no automatic re-enrollment,
factor removal or account recovery. The actual canonical store, verified
authority, challenge consumption, user-scoped API and client wiring are
not provisioned. Owner must remain independently sovereign-protected;
this member path cannot authorize an owner even if the owner token lacks
the convenience claim. Existing owner interlock remains intact.

## Pinned SDK integration (not attached to UI)

Official firebase_auth 5.7.0 Dart methods:
`currentUser.multiFactor.getSession()`,
`TotpMultiFactorGenerator.generateSecret(session)`,
`getAssertionForEnrollment(secret, oneTimePassword)`,
`currentUser.multiFactor.enroll(assertion, displayName: ...)`.
TotpSecret exposes provider enrollmentCompletionDeadline, code length,
secretKey and generateQrCodeUrl. Present the secret privately **only to
the authenticated user on their device** for their authenticator; never
put it in logging, analytics, URL, database, chat, clipboard by default
or server response. Keep it transient, respect earliest server/provider
deadline, discard references and input on completion/abort, recheck exact
UID/device/session before and after each await, never auto-retry ambiguous
enroll. User enters OTP in private UI; the SDK sends it directly to the
provider. Reauth with exact existing official primary method before
setup, then use an actual fresh TOTP resolver sign-in/reauth and independently
verified token after enrollment, while AUTH gate remains closed for
unaccepted membership/device/session. No SMS, email OTP or test fallback.
Flutter/Dart execution unavailable in this environment, so this patch does
not attach an uncompiled client adapter or modify status UI.

## Precise provider-readback next step

With explicit scoped authorization, GET
`https://identitytoolkit.googleapis.com/admin/v2/projects/mawda-app-2026/config`
requires `firebaseauth.configs.get`. Inspect only necessary MFA/project
subtype fields or partial field mask; do not dump full config (contains
other potentially sensitive settings). Confirm Identity Platform subtype,
real `mfa.providerConfigs` TOTP state ENABLED and configured adjacentIntervals,
global state consistent with actual provider behavior, and no
`PHONE_SMS` enabledProviders or phone primary; verify Spark and actual
3,000 Tier-1 daily active user cap, reserved auth quota/no billing, app
binding and provider behavior. The Firebase sample updates `mfa` with
TOTP providerConfigs; **do not PATCH blindly**. If currently disabled,
separate user approval for narrowly scoped `firebaseauth.configs.update`
on this project is required; preserve existing MFA fields and no SMS,
then read back and test at actual accepted synthetic user. Project-level
mandatory MFA must not be enabled without explicit decision; ordinary
member setup and mandatory sovereign MFA are distinct policies. No
provider global setting, credential or account state was changed here.

Official sources:
- https://firebase.google.com/docs/auth/web/totp-mfa
- https://firebase.google.com/docs/auth/limits
- https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/getConfig
- https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig
- https://docs.cloud.google.com/identity-platform/docs/access-control
- https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/lookup
- https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/MfaEnrollment
- https://firebase.google.com/docs/reference/admin/node/firebase-admin.auth.decodedidtoken
- https://pub.dev/documentation/firebase_auth/5.7.0/firebase_auth/TotpMultiFactorGenerator-class.html
- https://pub.dev/documentation/firebase_auth/5.7.0/firebase_auth/TotpSecret-class.html
- https://pub.dev/documentation/firebase_auth/5.7.0/firebase_auth/MultiFactor-class.html

Test command: cd functions && npm run build && node --test
test/member-totp-admission.test.js test/owner-provider-evidence.test.js
test/owner-access.test.js. Synthetic in-memory account/provider and
transaction fixtures only.
