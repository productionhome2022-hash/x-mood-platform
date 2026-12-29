/* Local-only adapter contract for the registered X-MOOD PLATFORM public KV.
 * No Worker exists or is bound. This module has no Cloudflare API, network,
 * write, route, deployment, identity, token or entitlement capability.
 * Only explicitly injected isolated test bindings may be exercised here.
 */
export const PUBLIC_KV_IDENTITY = Object.freeze({
  accountId: '69cb2c74e4f02e4b3addb134a5ad3a63',
  namespaceId: 'd7f7521c70c544eda4eb38976c14db1a',
  namespaceName: 'x-mood-platform-public-config',
  jurisdiction: 'eu',
  workerId: null,
  route: null,
});
export const KV_PUBLIC_ADVISORY_KEY = 'public-advisory-v1';
const WEB_HINT_KEY = 'x_mood_public_media_temporarily_unavailable';
const ADVISORY = 'media_temporarily_unavailable';
const MAX_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_READ_INTERVAL_MS = 12 * 60 * 60 * 1000;
const MAX_RECORD_BYTES = 256;
const MAX_INSTANCE_READS_UTC_DAY = 2;
const EMPTY = Object.freeze({ [WEB_HINT_KEY]: false });

function isExactBindingIdentity(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) return false;
  const keys = Reflect.ownKeys(value);
  const expected = Reflect.ownKeys(PUBLIC_KV_IDENTITY);
  return keys.length === expected.length && expected.every(key =>
    Object.getOwnPropertyDescriptor(value,key)?.value === PUBLIC_KV_IDENTITY[key]);
}
export function readPublicAdvisoryRecordExpiry(raw, now) {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_RECORD_BYTES || /[^\x20-\x7e]/.test(raw)) return null;
  let record;
  try { record = JSON.parse(raw); } catch { return null; }
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const keys = Object.keys(record).sort();
  if (keys.length !== 4 || keys.join(',') !== 'advisory,expiresAtMs,issuedAtMs,schema') return null;
  if (record.schema !== 1 || record.advisory !== ADVISORY ||
      !Number.isSafeInteger(record.issuedAtMs) || !Number.isSafeInteger(record.expiresAtMs) ||
      record.issuedAtMs < 0 || record.issuedAtMs > now || record.expiresAtMs <= now ||
      record.expiresAtMs - record.issuedAtMs > MAX_TTL_MS) return null;
  // Canonical record avoids duplicate keys, alternate escapes or noncanonical JSON.
  if (raw !== JSON.stringify({schema:1,advisory:ADVISORY,issuedAtMs:record.issuedAtMs,expiresAtMs:record.expiresAtMs})) return null;
  return record.expiresAtMs;
}

/** Read-only, default-off, isolated mock boundary. The runtime cannot discover
 * a KV namespace identity from a binding; supplied metadata is verified against
 * the registered ID, but is NOT live deployment evidence. Future production
 * transport requires independently verified Worker ID, route, binding readback,
 * publisher approval and tests; this candidate intentionally refuses it.
 */
export function createPublicKvAdvisoryLoader({
  enabled = false,
  mode,
  identity,
  mockBinding,
  now = () => Date.now(),
} = {}) {
  const active = enabled === true && mode === 'isolated_test' &&
    isExactBindingIdentity(identity) && mockBinding && typeof mockBinding.get === 'function';
  let lastAttempt = -Infinity;
  let utcDay = -1;
  let reads = 0;
  let cachedExpiry = -Infinity;
  let inFlight = null;
  const time = () => {
    try {
      const t = now();
      return Number.isSafeInteger(t) && t >= 0 ? t : null;
    } catch { return null; }
  };
  const result = t => t !== null && t >= lastAttempt && cachedExpiry > t
    ? Object.freeze({ [WEB_HINT_KEY]: true, validForMs: Math.min(MAX_TTL_MS, cachedExpiry - t) })
    : EMPTY;
  return function readPublicSnapshot() {
    if (!active) return Promise.resolve(EMPTY);
    if (inFlight) return inFlight;
    const t = time();
    if (t === null || t < lastAttempt) { cachedExpiry = -Infinity; return Promise.resolve(EMPTY); }
    if (t - lastAttempt < MIN_READ_INTERVAL_MS) return Promise.resolve(result(t));
    const day = Math.floor(t / MAX_TTL_MS);
    if (day > utcDay) { utcDay = day; reads = 0; }
    if (reads >= MAX_INSTANCE_READS_UTC_DAY) return Promise.resolve(result(t));
    reads++;
    lastAttempt = t;
    inFlight = (async () => {
      try {
        const raw = await Promise.resolve().then(() => mockBinding.get(KV_PUBLIC_ADVISORY_KEY, 'text'));
        const received = time();
        cachedExpiry = received !== null && received >= t ? (readPublicAdvisoryRecordExpiry(raw, received) ?? -Infinity) : -Infinity;
        return result(received);
      } catch {
        // Includes provider quota rejection; no retry or fallback namespace.
        cachedExpiry = -Infinity;
        return EMPTY;
      } finally { inFlight = null; }
    })();
    return inFlight;
  };
}
