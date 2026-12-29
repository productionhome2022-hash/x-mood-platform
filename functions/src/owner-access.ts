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
  return typeof secondFactor === "string" && secondFactor.trim().length > 0;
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
