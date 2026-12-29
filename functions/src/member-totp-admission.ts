import { HttpsError, onCall } from "firebase-functions/v2/https";
import { hasCurrentPrivacyAcknowledgement } from "./privacy-acknowledgement";
import { isMemberAccountInGoodStanding } from "./member-access";

type Account = { uid: string; email?: string; emailVerified: boolean; disabled: boolean; providerData: Array<{ providerId: string }> };
type Sources = {
  readAccount(uid: string): Promise<Account>;
  readMember(uid: string): Promise<Record<string, unknown> | undefined>;
  readPrivacy(uid: string): Promise<Record<string, unknown> | undefined>;
};
const BLOCKED = Object.freeze({ available: false, status: "MEMBER_TOTP_UNAVAILABLE", canCreateMembership: false });

/** An authenticated Firebase user is not proof of membership or a trusted device.
 * This read-only status endpoint exposes no account fields, factor metadata,
 * device identifiers or secrets. No capability inferred from Identity Platform.
 */
export function makeMemberTotpStatusCallable(sources: Sources) {
  return onCall({ enforceAppCheck: true }, async request => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "يجب تسجيل الدخول أولاً.");
    const provider = request.auth?.token.firebase?.sign_in_provider;
    if (provider === "anonymous" || !provider || request.auth?.token.email_verified !== true ||
        request.auth?.token.platformOwner === true || request.auth?.token.platformOwnerUid !== undefined) {
      throw new HttpsError("permission-denied", "الوصول غير مصرح به.");
    }
    try {
      const account = await sources.readAccount(uid);
      if (account.uid !== uid || !account.email || !account.emailVerified || account.disabled ||
          account.providerData.length === 0 || account.providerData.every(p => p.providerId === "anonymous")) return BLOCKED;
      const privacy = await sources.readPrivacy(uid);
      if (!hasCurrentPrivacyAcknowledgement(privacy, uid, "member")) return BLOCKED;
      const member = await sources.readMember(uid);
      if (member && (member.uid !== uid || member.memberId !== uid || member.email !== account.email.trim().toLowerCase() || !isMemberAccountInGoodStanding(member))) return BLOCKED;
      // Neither missing profile nor a fully verified existing account confers
      // a trusted-device/session binding or provider enrollment authorization.
      // Approved-009 requires verified provider capability, recent reauth,
      // canonical member/registration intent and one-use device-bound ceremony.
      return BLOCKED;
    } catch { return BLOCKED; }
  });
}

/** Fail closed before any newly created profile, reward, email cycle or UID/ID
 * allocation. Existing completed-member replay is intentionally unaffected.
 * No environment flag or client claim can substitute for the missing server
 * registration intent, device proof and global owner-first allocator adapter.
 */
export function assertNewMembershipAdmissionReady(existingMember: boolean): void {
  if (!existingMember) throw new HttpsError("failed-precondition", "استكمال عضوية جديدة غير متاح حتى اكتمال التحقق الخادمي للهوية والجهاز والعضوية.");
}
