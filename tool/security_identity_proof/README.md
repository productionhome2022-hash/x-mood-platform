# Source-only existing-owner Email Link security proof

This independent diagnostic is not an application login alternative, a membership or Super Owner admission, a database request, or a release authorization. No code in this directory mutates provider settings. It is not in the application public web tree. Use only after the owner has authorized the exact proof and its narrowly scoped release.

## Preconditions
- Independently verify the existing account is enabled, already email-verified and has the exact expected Firebase UID. Firebase warns that Email Link completion may remove prior unverified sign-in methods or invalidate existing sessions. Do not proceed for an unverified existing account without separate explicit approval.
- Immediately before requesting a link and independently again before redeeming it, verify provider-side `disabledUserSignup=true` (Identity Platform Config), Email Link provider enabled, and approved exact branded callback domain authorized. Hold configuration unchanged through proof expiry, then restore and verify the original signup setting in the owner-approved window. An operator attestation is not a technical provider-side setting lock.
- Keep Supabase gateway `verify_jwt=true`; independently bind expected existing owner UID at the no-data server route. A gateway rejection is a failed proof, not justification to weaken the gateway.
- Use only verified Firebase SDK 11.10.0 from the existing npm lock and archive. Assemble validates exact SDK bytes, including firebase-auth.js. Public config (actual browser API key, reCAPTCHA Enterprise site key, project/app identity, actual authDomain) must match provider readback. No private key, email, UID or identity digest in static files.
- Keep the approved public ECDSA P-256 verification key in the narrowly scoped release; private signing key remains with the release operator. Default disabled unless separately approved. The two short-lived signed grants are private proof authorizations, not identity credentials or membership grants. Do not place their contents in URLs or logs.
- Browser starts with exact owner email and signed start packet; after the email arrives the owner opens the official Firebase email link, enters the same email plus freshly signed redeem packet. Never ask the owner to send the Firebase email link, action code, token or password. Only the opaque correlation flowId is in the callback continuation. Firebase action code is one-time; static signed grants are time-bound but are not a server-enforced one-time use mechanism.

## Grant format
Compact `base64url(UTF8(JSON.stringify(payload))) + "." + base64url(signature)`, ES256 signature of ASCII first segment, 64-byte raw ECDSA signature. Payload fields and their exact order are exported as `SIGNED_OWNER_PROOF_GRANT_FIELDS`. Use a CSPRNG for fresh opaque flowId and salts, separately for email and UID. The private operator signs phase start or redeem after verifying the relevant proof receipts. Use the same flowId and independently verified expected identity for redeem. Grant readback age <=120 seconds, TTL <=5 minutes; shorter is recommended.

Digest formula: lowercase SHA-256 hex of UTF-8 bytes with NUL separators:
```
X-MOOD-OWNER-PROOF-v1\0email\0<emailSalt>\0<normalized-lowercase-email>
X-MOOD-OWNER-PROOF-v1\0uid\0<uidSalt>\0<exact-Firebase-UID>
```
The browser verifies the exact signed email and returned SDK UID; the actual gateway must separately bind the authenticated server-verified UID to the corresponding signed expected-user digest. This browser check alone is not authoritative. No DB reads or writes are included. No raw owner UID/email is embedded or emitted.

## Tests and limitations
`node --test scripts/test_existing_owner_email_proof.mjs` uses real synthetic ES256 signatures and mocked SDK/gateway; no real user, mail delivery, live Firebase or Supabase request. Assembly tests require installed official pinned npm package. No live browser proof, callback shape, gateway compatibility, CSP, or production acceptance is established by these tests. A callback form not matching the exact approved route/fields is intentionally rejected. Never claim system-level readiness from a diagnostic proof.

Official references: https://firebase.google.com/docs/auth/web/email-link-auth ; https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/Config ; https://supabase.com/docs/guides/functions/auth-headers
