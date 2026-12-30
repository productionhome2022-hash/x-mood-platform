// Source-only exact no-data proof entrypoint. No privileged provider key, DB or
// Supabase admin client. Separate deployment and expiring scope authorization.
import { createOwnerIdentityProofRuntime } from '../../../workers/supabase-identity-proof-runtime.mjs';
const handler = createOwnerIdentityProofRuntime({
  configJson: Deno.env.get('XMOOD_OWNER_IDENTITY_PROOF_CONFIG'),
  webApiKey: Deno.env.get('XMOOD_FIREBASE_WEB_API_KEY'),
  expectedSourceSha: 'SOURCE_SHA_BUILD_INJECTION_REQUIRED',
});
Deno.serve((request: Request) => handler.fetch(request));
