// Build-only source template, deliberately outside supabase/functions so
// ordinary Supabase deployment cannot include this unaccepted candidate.
import {createHostedSupabaseUserPrivacyRead} from './supabase-user-privacy-edge-runtime.mjs';
const hosted=createHostedSupabaseUserPrivacyRead({
  readConfig:()=>Deno.env.get('XMOOD_USER_PRIVACY_READ_CONFIG'),
  webApiKey:Deno.env.get('XMOOD_FIREBASE_WEB_API_KEY'),
  projectUrl:Deno.env.get('SUPABASE_URL'),
  deploymentId:Deno.env.get('DENO_DEPLOYMENT_ID'),
  expectedSourceSha:'SOURCE_SHA_BUILD_INJECTION_REQUIRED',
});
Deno.serve((request:Request)=>hosted.fetch(request));
