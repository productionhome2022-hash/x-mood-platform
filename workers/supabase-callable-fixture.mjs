/* Isolated fixture. Native Supabase identity is never authority; no gateway
 * settings, secret access, deployment or provider requests are supplied. */
import {createIsolatedVerifiedCallable} from './verified-callable-boundary.mjs';
import {createIsolatedFirebaseRestPrivacyStatus} from './firebase-rest-privacy-status.mjs';
export const SUPABASE_CALLABLE_FIXTURE_URL='https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/firebase-callable/getPrivacyAcknowledgementStatus';
const internal='https://isolated-fixture.invalid/getPrivacyAcknowledgementStatus';
const unavailable=()=>new Response(JSON.stringify({error:{status:'NOT_FOUND',message:'Not available'}}),{
 status:404,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
});
export default Object.freeze({fetch:unavailable});
export function createIsolatedSupabaseCallable({mode,resolveTrustedPublicKey,resolveVerifiedCredential,fetchImpl,now=Date.now}={}){
 if(mode!=='isolated_test'||![resolveTrustedPublicKey,resolveVerifiedCredential,fetchImpl,now].every(x=>typeof x==='function'))return Object.freeze({fetch:unavailable});
 const adapter=createIsolatedFirebaseRestPrivacyStatus({mode,resolveVerifiedCredential,fetchImpl,now});
 const boundary=createIsolatedVerifiedCallable({mode,endpointOrigin:new URL(internal).origin,resolveTrustedPublicKey,now,...adapter});
 return Object.freeze({async fetch(request){
  if(!(request instanceof Request)||request.url!==SUPABASE_CALLABLE_FIXTURE_URL||!['POST','OPTIONS'].includes(request.method))return unavailable();
  if(['apikey','x-supabase-auth','x-forwarded-authorization','proxy-authorization','x-original-url','x-rewrite-url','x-http-method-override'].some(x=>request.headers.has(x)))return unavailable();
  try{return await boundary.fetch(new Request(internal,request))}catch{return unavailable()}
 }});
}
