import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { hasOwnerTokenMetadata } from "./owner-access";

type Account = { uid: string; email?: string; emailVerified: boolean; disabled: boolean };
type Sources = {
  readRegistry(): Promise<Record<string, unknown> | undefined>;
  readProfile(uid: string): Promise<Record<string, unknown> | undefined>;
  readAccount(uid: string, request: CallableRequest): Promise<Account | null>;
};
const BLOCKED = Object.freeze({ admitted: false, status: "CANONICAL_OWNER_ADMISSION_UNAVAILABLE" });

/** No owner record is disclosed, no credential is returned and no writes occur.
 * Existing schema only; no invented session/device/allocator paths or positive auth.
 */
export function makeOwnerAdmissionStatusCallable(sources: Sources) {
  return onCall({ enforceAppCheck: true }, async request => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "يجب تسجيل الدخول أولاً.");
    if (request.app?.appId !== "1:697303475139:web:8869603bda6f1a3c3ed376" ||
        request.auth?.token.email_verified !== true ||
        !hasOwnerTokenMetadata(request.auth?.token ?? {}, undefined, uid)) {
      throw new HttpsError("permission-denied", "الوصول غير مصرح به.");
    }
    try {
      const account = await sources.readAccount(uid, request);
      if (!account || account.uid !== uid || account.disabled || !account.emailVerified || !account.email) return BLOCKED;
      const registry = await sources.readRegistry();
      if (!registry || registry.ownerUid !== uid || registry.identityModel !== "single_platform_owner") return BLOCKED;
      const profile = await sources.readProfile(uid);
      if (!profile || profile.uid !== uid || profile.memberId !== uid || profile.personalSequence !== 1 || profile.personalId !== "001") return BLOCKED;
      if (account.email !== profile.email || account.email !== registry.ownerEmail) return BLOCKED;
      // Even exact live registry/profile/account matches are NOT sufficient.
      // A reviewed server-owned session, MFA revocation, device attestation,
      // privacy and allocator/nonce receipt adapter is still missing.
      return BLOCKED;
    } catch {
      // Do not leak location, identity, record existence, provider errors or PII.
      return BLOCKED;
    }
  });
}
