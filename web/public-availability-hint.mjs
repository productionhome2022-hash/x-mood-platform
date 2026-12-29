/* Web-only, optional public availability hint boundary.
 * Not loaded by the current application. No Firebase SDK, storage, network,
 * identity, analytics, credentials, or entitlement changes in this module.
 * A future separately authorized publisher may supply a public boolean snapshot.
 */
export const PUBLIC_HINT_KEY = 'x_mood_public_media_temporarily_unavailable';
export const PUBLIC_HINT = Object.freeze({ NONE: 'none', MEDIA_NOTICE: 'media_temporarily_unavailable' });
const DEFAULT_REFRESH_MS = 12 * 60 * 60 * 1000;
const MAX_HINT_AGE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 3000;

function normalize(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  if (Object.getPrototypeOf(snapshot) !== Object.prototype && Object.getPrototypeOf(snapshot) !== null) return null;
  const keys = Reflect.ownKeys(snapshot);
  if (keys.length !== 1 && keys.length !== 2) return null;
  if (!keys.includes(PUBLIC_HINT_KEY) || keys.some(key => key !== PUBLIC_HINT_KEY && key !== 'validForMs')) return null;
  const property = Object.getOwnPropertyDescriptor(snapshot, PUBLIC_HINT_KEY);
  if (property?.value !== true) return null;
  const ttl = keys.length === 2 ? Object.getOwnPropertyDescriptor(snapshot, 'validForMs')?.value : MAX_HINT_AGE_MS;
  if (!Number.isSafeInteger(ttl) || ttl <= 0 || ttl > MAX_HINT_AGE_MS) return null;
  return ttl;
}

/** Never enables or disables a service or changes any user's entitlements.
 * The return value is an optional presentation-only notice enum; NONE means
 * no supplemental notice, not "service is available". No dynamic provider text.
 * Caller must explicitly opt in and supply a separately audited public loader.
 * Do not pass an authenticated user, token, installation ID or analytics context.
 */
export function createPublicAvailabilityHint({
  enabled = false,
  readPublicSnapshot,
  now = () => performance.now(),
  refreshMs = DEFAULT_REFRESH_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const active = enabled === true && typeof readPublicSnapshot === 'function';
  const refreshInterval = Number.isFinite(refreshMs) ? Math.max(DEFAULT_REFRESH_MS, refreshMs) : DEFAULT_REFRESH_MS;
  const timeout = Number.isFinite(timeoutMs) ? Math.min(DEFAULT_TIMEOUT_MS, Math.max(1, timeoutMs)) : DEFAULT_TIMEOUT_MS;
  let latest = PUBLIC_HINT.NONE;
  let acceptedAt = -Infinity;
  let expiresAt = -Infinity;
  let attemptedAt = -Infinity;
  let inFlight = null;
  const currentTime = () => {
    try { const t = now(); return Number.isFinite(t) && t >= 0 ? t : null; }
    catch (_) { return null; }
  };
  const get = () => {
    const t = currentTime();
    return active && t !== null && t >= acceptedAt && t < expiresAt ? latest : PUBLIC_HINT.NONE;
  };
  const refresh = () => {
    if (!active) return Promise.resolve(PUBLIC_HINT.NONE);
    if (inFlight) return inFlight;
    const t = currentTime();
    if (t === null || t < attemptedAt) return Promise.resolve(PUBLIC_HINT.NONE);
    if (t - attemptedAt < refreshInterval) return Promise.resolve(get());
    attemptedAt = t;
    inFlight = (async () => {
      let timer;
      try {
        const response = await Promise.race([
          Promise.resolve().then(() => readPublicSnapshot()),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('PUBLIC_HINT_TIMEOUT')), timeout); }),
        ]);
        const receivedAt = currentTime();
        const ttl = receivedAt !== null && receivedAt >= t ? normalize(response) : null;
        // Bound by the entire loader round trip, never extend a provider TTL.
        expiresAt = ttl === null ? -Infinity : t + ttl;
        latest = ttl !== null && receivedAt < expiresAt ? PUBLIC_HINT.MEDIA_NOTICE : PUBLIC_HINT.NONE;
        acceptedAt = latest === PUBLIC_HINT.MEDIA_NOTICE ? receivedAt : -Infinity;
        return get();
      } catch (_) {
        latest = PUBLIC_HINT.NONE;
        acceptedAt = -Infinity;
        expiresAt = -Infinity;
        return PUBLIC_HINT.NONE;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        inFlight = null;
      }
    })();
    return inFlight;
  };
  return Object.freeze({ get, refresh });
}
