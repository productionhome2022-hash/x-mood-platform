import type { Firestore, FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { requireAuthenticatedUid } from "./shared/p02SecurityGuards";
import { PRIVACY_POLICY_VERSION, PRIVACY_POLICY_HASH, hasCurrentPrivacyAcknowledgement, validatePrivacyAcknowledgement } from "./privacy-acknowledgement";

// Canonical production and isolated execution share these exact handlers.
// This module never initializes Firebase Admin, loads credentials, obtains
// a default client, or accepts an environment bypass. Auth/App Check token
// verification is the firebase-functions callable transport's responsibility.
export function makePrivacyAcknowledgementCallables({ db, serverTimestamp }: {
  db: Firestore;
  serverTimestamp: () => FieldValue;
}) {
  /**
   * Records explicit acknowledgement of the exact current privacy notice.
   * This record is separate from the member profile so it can be captured
   * immediately after Firebase Auth account creation and before profile access.
   */
  async function recordPrivacyAcknowledgement(request: CallableRequest) {
    const uid = requireAuthenticatedUid(typeof request.auth?.uid === "string" ? { uid: request.auth.uid, token: {} } : null);
    let acknowledgement;
    try {
      const actorType = request.data?.actorType;
      const provider = request.auth?.token.firebase &&
        typeof request.auth.token.firebase === "object"
        ? (request.auth.token.firebase as Record<string, unknown>).sign_in_provider
        : null;
      if (actorType === "guest" && provider !== "anonymous") {
        throw new HttpsError("permission-denied", "إقرار الضيف يتطلب جلسة ضيف موثقة.");
      }
      if (actorType === "member" && provider === "anonymous") {
        throw new HttpsError("permission-denied", "يجب إنهاء جلسة الضيف وإنشاء حساب عضو مستقل قبل إقرار العضوية.");
      }
      acknowledgement = validatePrivacyAcknowledgement({
        ...(request.data ?? {}),
        actorType,
      } as Record<string, unknown>);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      const code = error instanceof Error ? error.message : "PRIVACY_ACKNOWLEDGEMENT_INVALID";
      throw new HttpsError(
        "failed-precondition",
        code === "PRIVACY_POLICY_VERSION_MISMATCH" || code === "PRIVACY_POLICY_HASH_MISMATCH"
          ? "تغير إشعار الخصوصية. حدّث التطبيق وراجع الإصدار الحالي قبل المتابعة."
          : "بيانات إقرار الخصوصية غير صالحة.",
      );
    }

    const acknowledgementRef = db.collection("privacyAcknowledgements")
      .doc(`${uid}_${acknowledgement.policyVersion}`);
    return db.runTransaction(async (transaction) => {
      const existing = await transaction.get(acknowledgementRef);
      if (existing.exists) {
        const data = existing.data() ?? {};
        if (!hasCurrentPrivacyAcknowledgement(data, uid, acknowledgement.actorType)) {
          throw new HttpsError("failed-precondition", "يتعارض سجل إقرار الخصوصية مع الإصدار الحالي.");
        }
        return {
          acknowledged: true,
          policyVersion: acknowledgement.policyVersion,
          idempotentReplay: true,
        };
      }
      transaction.create(acknowledgementRef, {
        uid,
        actorType: acknowledgement.actorType,
        policyVersion: acknowledgement.policyVersion,
        policyHash: acknowledgement.policyHash,
        locale: acknowledgement.locale,
        appVersion: acknowledgement.appVersion,
        acknowledgedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      return {
        acknowledged: true,
        policyVersion: acknowledgement.policyVersion,
        idempotentReplay: false,
      };
    });
  }

  /** Returns whether this authenticated account accepted the current policy revision. */
  async function getPrivacyAcknowledgementStatus(request: CallableRequest) {
    const uid = requireAuthenticatedUid(typeof request.auth?.uid === "string" ? { uid: request.auth.uid, token: {} } : null);
    const ref = db.collection("privacyAcknowledgements")
      .doc(`${uid}_${PRIVACY_POLICY_VERSION}`);
    const snapshot = await ref.get();
    const data = snapshot.data() ?? {};
    return {
      acknowledged: snapshot.exists && data.uid === uid &&
        data.policyHash === PRIVACY_POLICY_HASH &&
        data.actorType === (request.auth?.token.firebase &&
          typeof request.auth.token.firebase === "object" &&
          (request.auth.token.firebase as Record<string, unknown>).sign_in_provider === "anonymous"
          ? "guest" : "member"),
      policyVersion: PRIVACY_POLICY_VERSION,
      policyHash: PRIVACY_POLICY_HASH,
    };
  }


  return {
    recordPrivacyAcknowledgement: onCall({ enforceAppCheck: true }, recordPrivacyAcknowledgement),
    getPrivacyAcknowledgementStatus: onCall({ enforceAppCheck: true }, getPrivacyAcknowledgementStatus),
  };
}
