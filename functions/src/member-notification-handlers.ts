import type { Firestore, FieldValue } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { requireAuthenticatedUid } from "./shared/p02SecurityGuards";
import { emailVerificationNoticeBody } from "./email-verification-enforcement";

// No Firebase Admin initialization, credentials, Auth, Storage, Messaging or
// global Functions entrypoint. Production and isolated business tests inject
// a real Firestore SDK instance and its own server timestamp sentinel.
export function makeMemberNotificationHandlers({ db, serverTimestamp }: {
  db: Firestore;
  serverTimestamp: () => FieldValue;
}) {
  function authenticatedUid(request: CallableRequest) {
    const uid = request.auth?.uid;
    return requireAuthenticatedUid(typeof uid === "string" ? { uid, token: {} } : null);
  }
  return {
    /** Lists only the authenticated member's own notifications. */
    async getMyNotifications(request: CallableRequest) {
      const uid = authenticatedUid(request);
      const requestedLocale = typeof request.data?.locale === "string"
        ? request.data.locale.toLowerCase()
        : "ar";
      const locale = ["ar", "en", "es", "fr"].includes(requestedLocale) ? requestedLocale : "ar";
      const notifications = await db.collection("users").doc(uid)
        .collection("notifications")
        .orderBy("createdAt", "desc")
        .limit(50)
        .get();
      return {
        notifications: notifications.docs.map((doc) => {
          const data = doc.data();
          const titleTranslations = data.titleTranslations && typeof data.titleTranslations === "object"
            ? data.titleTranslations as Record<string, unknown> : {};
          const bodyTranslations = data.bodyTranslations && typeof data.bodyTranslations === "object"
            ? data.bodyTranslations as Record<string, unknown> : {};
          return {
            notificationId: data.notificationId ?? doc.id,
            type: data.type ?? "system",
            senderUid: data.senderUid ?? "",
            chatId: data.chatId ?? "",
            messageId: data.messageId ?? "",
            title: typeof titleTranslations[locale] === "string" ? titleTranslations[locale] : data.title ?? "",
            body: emailVerificationNoticeBody(data.type, locale) ??
              (typeof bodyTranslations[locale] === "string" ? bodyTranslations[locale] : data.body ?? ""),
            isRead: data.isRead === true,
            createdAt: data.createdAt?.toMillis?.() ?? null,
          };
        }),
      };
    },
    /** Marks a notification read only within the caller's own notification path. */
    async markNotificationRead(request: CallableRequest) {
      const uid = authenticatedUid(request);
      const notificationId = request.data?.notificationId;
      if (typeof notificationId !== "string" || notificationId.length < 8 || notificationId.length > 128) {
        throw new HttpsError("invalid-argument", "معرف الإشعار غير صالح.");
      }
      const notificationRef = db.collection("users").doc(uid)
        .collection("notifications").doc(notificationId);
      await db.runTransaction(async (transaction) => {
        const notification = await transaction.get(notificationRef);
        if (!notification.exists) {
          throw new HttpsError("not-found", "الإشعار غير موجود.");
        }
        transaction.update(notificationRef, {
          isRead: true,
          readAt: serverTimestamp(),
        });
      });
      return { notificationId, isRead: true };
    },
  };
}
