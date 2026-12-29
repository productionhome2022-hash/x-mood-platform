/* X-MOOD PLATFORM private/default-deny control worker.
 * No deployed Worker or caller binding is verified. Public advisory output is
 * optional presentation only, never service authority or entitlement.
 * Do not enable a route, publish, or replace this approval record without the
 * separately scoped provider readback, acceptance and release gates.
 */
import { PUBLIC_KV_IDENTITY, KV_PUBLIC_ADVISORY_KEY, readPublicAdvisoryRecordExpiry } from './public-advisory-kv.mjs';

export const CONTROL_BINDING = 'XMOOD_PUBLIC_CONFIG';
export const ADVISORY_PATH = '/internal/public-advisory/v1';
const EXPECTED_ORIGIN = 'https://x-mood-platform.web.app';
const DAY = 86400000;
const MIN_READ_INTERVAL = DAY / 2;
const READ_TIMEOUT_MS = 1000;
const KEY = 'x_mood_public_media_temporarily_unavailable';
const NONE = Object.freeze({ [KEY]: false });
// Intentionally absent: DO NOT infer provider identity from an env or request.
// Future authorized change must record actual Worker and caller service binding
// identities + reviewed implementation SHA, provider readback and Free entitlement.
// Final published SHA/approval are independently verified outside this code; no self-referential commit hash.
const APPROVED_DEPLOYMENT = null;
const HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
});
const response = (body,status=200) => new Response(JSON.stringify(body),{status,headers:HEADERS});
const denied = () => response({error:'not_found'},404);

function validApproval(approval) {
  if (!approval || typeof approval !== 'object' || Array.isArray(approval)) return false;
  return approval.accountId === PUBLIC_KV_IDENTITY.accountId &&
    approval.namespaceId === PUBLIC_KV_IDENTITY.namespaceId &&
    approval.jurisdiction === PUBLIC_KV_IDENTITY.jurisdiction &&
    approval.plan === 'free' && approval.noCard === true && approval.noPaidOverage === true &&
    approval.verifiedBinding === true && approval.privateServiceBinding === true &&
    typeof approval.workerId === 'string' && approval.workerId.length > 0 &&
    typeof approval.callerWorkerId === 'string' && approval.callerWorkerId.length > 0 &&
    approval.workerId !== approval.callerWorkerId &&
    typeof approval.reviewedImplementationSha === 'string' && /^[a-f0-9]{40}$/.test(approval.reviewedImplementationSha);
}
function bindingMetadataMatches(env) {
  return env?.XM_PUBLIC_KV_ACCOUNT_ID === PUBLIC_KV_IDENTITY.accountId &&
    env?.XM_PUBLIC_KV_NAMESPACE_ID === PUBLIC_KV_IDENTITY.namespaceId &&
    env?.XM_PUBLIC_KV_JURISDICTION === PUBLIC_KV_IDENTITY.jurisdiction &&
    env?.XM_PUBLIC_ADVISORY_MODE === 'private_service_binding' &&
    typeof env?.[CONTROL_BINDING]?.get === 'function';
}
function allowedRequest(request) {
  try {
    if (request.method !== 'GET' || request.headers.has('authorization') ||
        request.headers.has('cookie')) return false;
    const url = new URL(request.url);
    return url.origin === EXPECTED_ORIGIN && url.pathname === ADVISORY_PATH &&
      url.search === '' && url.hash === '' && url.username === '' && url.password === '';
  } catch { return false; }
}

/** Internal helper; no request-controlled keys, no write or fetch. The hard
 * account-wide Free ceiling belongs to Cloudflare; isolate caps are only a
 * conservative supplement and cannot substitute for provider account readback.
 * A private caller must invoke with no identity headers or user data.
 */
function createHandler(approval, now) {
  let lastAttempt = -Infinity, cachedExpiry = -Infinity, day = -1, reads = 0, flight = null;
  let attachedBinding = null;
  const getTime = () => {
    try {const t=now();return Number.isSafeInteger(t)&&t>=0?t:null;}catch{return null;}
  };
  const emit = t => t !== null && t >= lastAttempt && cachedExpiry > t
    ? response({[KEY]:true,validForMs:Math.min(DAY,cachedExpiry-t)})
    : response(NONE);
  return Object.freeze({ async fetch(request,env) {
    // All default production traffic, missing/mismatched binding metadata and
    // disallowed requests fail before touching KV. This does not authenticate
    // arbitrary public callers; deployment is private with no external routes.
    if (!validApproval(approval) || !bindingMetadataMatches(env) || !allowedRequest(request)) return denied();
    if (attachedBinding === null) attachedBinding = env[CONTROL_BINDING];
    if (attachedBinding !== env[CONTROL_BINDING]) return denied();
    const t=getTime();
    if (t===null || t<lastAttempt) {cachedExpiry=-Infinity;return response(NONE);}
    if (flight) {await flight;return emit(getTime());}
    if (t-lastAttempt<MIN_READ_INTERVAL) return emit(t);
    const currentDay=Math.floor(t/DAY);
    if (currentDay>day){day=currentDay;reads=0;}
    if (reads>=2) return emit(t);
    reads++;lastAttempt=t;
    flight=(async()=>{
      let timer;
      try{
        const raw=await Promise.race([
          Promise.resolve().then(()=>attachedBinding.get(KV_PUBLIC_ADVISORY_KEY,'text')),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('ADVISORY_TIMEOUT')),READ_TIMEOUT_MS);}),
        ]);
        const received=getTime();
        cachedExpiry=received!==null&&received>=t?(readPublicAdvisoryRecordExpiry(raw,received)??-Infinity):-Infinity;
      }catch{cachedExpiry=-Infinity;}
      finally{if(timer!==undefined)clearTimeout(timer);flight=null;}
    })();
    await flight;return emit(getTime());
  }});
}

// Source-only fixture hook. It is not referenced by the deployed default
// export or controlled by any request, env flag, secret or client.
export function createIsolatedControlWorker({approval,now=()=>Date.now()}={}) {
  return createHandler(approval,now);
}
export default createHandler(APPROVED_DEPLOYMENT,()=>Date.now());
