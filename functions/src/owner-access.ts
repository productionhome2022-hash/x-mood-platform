const OWNER_SESSION_MAX_AGE_SECONDS = 15 * 60;

/**
 * Token metadata is only an identity signal, never sovereign authorization.
 * This helper is for the protected admission diagnostic, not owner operations.
 */
export function hasOwnerTokenMetadata(
  token: Record<string, unknown>,
  nowSeconds = Math.floor(Date.now() / 1000),
  expectedOwnerUid?: string,
): boolean {
  if (token.platformOwner !== true ||
      typeof token.platformOwnerUid !== "string" ||
      token.platformOwnerUid.trim().length === 0 ||
      (expectedOwnerUid !== undefined && token.platformOwnerUid !== expectedOwnerUid)) return false;
  const firebase = token.firebase;
  if (!firebase || typeof firebase !== "object" || Array.isArray(firebase)) {
    return false;
  }
  const authTime = token.auth_time;
  if (typeof authTime !== "number" || !Number.isSafeInteger(authTime)) return false;
  const ageSeconds = nowSeconds - authTime;
  if (ageSeconds < 0 || ageSeconds > OWNER_SESSION_MAX_AGE_SECONDS) return false;
  const secondFactor = (firebase as Record<string, unknown>).sign_in_second_factor;
  return secondFactor === "totp";
}

/**
 * Constitutional interlock: no server-owned canonical owner session, device,
 * global identity index or nonce adapter has been implemented in this release.
 * All existing privileged entry points use this function. Do not remove the
 * interlock until that authority is deployed and verified; token claims alone
 * can never open sovereign data or operations. Ordinary member paths remain
 * unchanged (this returns false just as it does for a normal member).
 */
export function hasPlatformOwnerSession(
  token: Record<string, unknown>,
  nowSeconds = Math.floor(Date.now() / 1000),
  expectedOwnerUid?: string,
): boolean {
  // Retain metadata validation, but it does not constitute authority.
  if (!hasOwnerTokenMetadata(token, nowSeconds, expectedOwnerUid)) return false;
  return false;
}

type ProviderAccount = { uid: string; email?: string; emailVerified: boolean; disabled: boolean; tokensValidAfterTime?: string; multiFactor?: { enrolledFactors: readonly {uid: string; factorId: string}[] } };
type ProviderSources = { verifyIdToken(idToken: string, checkRevoked: boolean): Promise<Record<string, unknown>>; getUser(uid: string): Promise<ProviderAccount>; };

// Provider evidence is one prerequisite only. It grants no platform session.
export async function verifyOwnerProviderAccount(uid: string, authorization: unknown, appId: unknown, sources: ProviderSources, now = Math.floor(Date.now()/1000)): Promise<ProviderAccount | null> {
  const project = "mawda-app-2026";
  const webApp = "1:697303475139:web:8869603bda6f1a3c3ed376";
  if (appId !== webApp || typeof authorization !== "string" || authorization.length > 8192) return null;
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authorization);
  if (!match) return null;
  try {
    const token = await sources.verifyIdToken(match[1], true);
    if (!hasOwnerTokenMetadata(token, now, uid) || token.uid !== uid || token.sub !== uid || token.aud !== project ||
        token.iss !== "https://securetoken.google.com/" + project || token.email_verified !== true ||
        typeof token.email !== "string" || typeof token.exp !== "number" || !Number.isSafeInteger(token.exp) || token.exp <= now) return null;
    const firebase = token.firebase as Record<string, unknown>;
    const factorId = firebase.second_factor_identifier;
    if (firebase.tenant !== undefined || (firebase.sign_in_provider !== "google.com" && firebase.sign_in_provider !== "password") ||
        typeof factorId !== "string" || factorId.length === 0) return null;
    const account = await sources.getUser(uid);
    const validAfter = Date.parse(account.tokensValidAfterTime ?? "");
    if (account.uid !== uid || account.disabled || !account.emailVerified || !account.email ||
        account.email.trim().toLowerCase() !== token.email.trim().toLowerCase() ||
        !Number.isFinite(validAfter) || (token.auth_time as number) < Math.floor(validAfter / 1000) ||
        !account.multiFactor?.enrolledFactors.some(f => f.factorId === "totp" && f.uid === factorId)) return null;
    return account;
  } catch { return null; }
}
