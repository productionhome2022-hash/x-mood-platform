// Source-only exact no-data proof entrypoint. No privileged provider key, DB or
// Supabase admin client. Separate deployment and expiring scope authorization.
import { createOwnerIdentityProofRuntime, createHostedSupabaseIdentityProofEndpoint } from '../../../workers/supabase-identity-proof-runtime.mjs';
const handler = createOwnerIdentityProofRuntime({
  // Re-read local instance environment; provider-wide hot propagation is not assumed.
  readConfig: () => Deno.env.get('XMOOD_OWNER_IDENTITY_PROOF_CONFIG'),
  webApiKey: Deno.env.get('XMOOD_FIREBASE_WEB_API_KEY'),
  expectedSourceSha: 'SOURCE_SHA_BUILD_INJECTION_REQUIRED',
});
const hosted = createHostedSupabaseIdentityProofEndpoint(handler, {
  projectUrl: Deno.env.get('SUPABASE_URL'),
  deploymentId: Deno.env.get('DENO_DEPLOYMENT_ID'),
  diagnosticLog: (event: unknown) => console.info(JSON.stringify(event)),
});
Deno.serve((request: Request) => hosted.fetch(request));
