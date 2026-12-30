import type { Firestore, FieldValue } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { requireAuthenticatedUid } from "./shared/p02SecurityGuards";
import { emailVerificationNoticeBody } from "./email-verification-enforcement";
import { isMemberAccountInGoodStanding } from "./member-access";
import { EMAIL_VERIFICATION_CYCLE_MS } from "./verification-reward-policy";

function safeDocumentId(value: unknown, min = 1): value is string {
  return typeof value === "string" && value.length >= min && value.length <= 128 &&
    value === value.trim() && value !== "." && value !== ".." && !/[\/\\\p{C}]/u.test(value);
}
function email(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
}
function timestampMs(value: unknown, exact = true): number | null {
  if (!value || typeof value !== "object" || typeof (value as {toMillis?: unknown}).toMillis !== "function") return null;
  try {
    const n = (value as {toMillis(): number}).toMillis();
    if (!Number.isFinite(n) || n < 0 || !Number.isSafeInteger(Math.trunc(n)) || (exact && !Number.isSafeInteger(n))) return null;
    return exact ? n : Math.trunc(n);
  } catch { return null; }
}
function denyMember(): never {
  throw new HttpsError("permission-denied", "الإشعارات متاحة للأعضاء الموثقين والفعالين فقط.");
}
function authenticatedMember(request: CallableRequest) {
  const uid = requireAuthenticatedUid(request.auth);
  const token = request.auth?.token;
  const firebase = token?.firebase;
  const provider = firebase && typeof firebase === "object" && !Array.isArray(firebase)
    ? (firebase as Record<string, unknown>).sign_in_provider : undefined;
  const verifiedEmail = email(token?.email);
  // Current admitted Google and Firebase password/secure-email-link providers.
  // A nonempty UID or anonymous account is not a verified member session.
  if (request.auth?.uid !== uid || !safeDocumentId(uid) ||
      (provider !== "google.com" && provider !== "password") ||
      token?.email_verified !== true || !verifiedEmail) denyMember();
  return {uid, verifiedEmail};
}
function assertCurrentMember(member: Record<string, unknown> | undefined, actor: ReturnType<typeof authenticatedMember>) {
  const now = Date.now(); // trusted UTC server time; never use client timestamps
  if (!member || member.profileCompleted !== true || member.emailVerified !== true ||
      email(member.email) !== actor.verifiedEmail ||
      (member.uid !== undefined && member.uid !== actor.uid) ||
      (member.memberId !== undefined && member.memberId !== actor.uid)) denyMember();
  // A historical true flag alone never proves a current email verification
  // cycle. The exact existing 90-day policy and 72-hour grace apply here too.
  const verifiedAt = timestampMs(member.emailVerifiedAt);
  const expiresAt = timestampMs(member.emailVerificationCycleExpiresAt);
  if (verifiedAt === null || expiresAt === null || verifiedAt > now ||
      expiresAt - verifiedAt !== EMAIL_VERIFICATION_CYCLE_MS || !isMemberAccountInGoodStanding(member, now)) denyMember();
}
function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}
function identifier(value: unknown): string { return safeDocumentId(value) ? value : ""; }
function translation(value: unknown, locale: string, fallback: unknown): string {
  const translations = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return text(translations[locale], text(fallback));
}

// A notification is not a private-chat content authorization. Until a
// current preference and privacy proof is separately enforced, redact all
// chat-linked previews, including historical or malformed stored records.
const PRIVATE_MESSAGE_COPY = {
  ar: {title:"رسالة جديدة",body:"لديك إشعار محادثة جديد. افتح المحادثة المصرح بها لعرضه."},
  en: {title:"New message",body:"You have a new chat notification. Open the authorized conversation to view it."},
  es: {title:"Nuevo mensaje",body:"Tienes una nueva notificación de chat. Abre la conversación autorizada para verla."},
  fr: {title:"Nouveau message",body:"Vous avez une nouvelle notification de chat. Ouvrez la conversation autorisée pour la consulter."},
} as const;
const OWNER_STREAM_COPY = {
  ar: {title:"بث مباشر من مالك المنصة",body:"لديك إشعار بث مباشر في محادثتك. افتح المحادثة المصرح بها لعرضه."},
  en: {title:"Owner live stream",body:"You have a live stream notification. Open the authorized conversation to view it."},
  es: {title:"Emisión del propietario",body:"Tienes una notificación de emisión. Abre la conversación autorizada para verla."},
  fr: {title:"Direct du propriétaire",body:"Vous avez une notification de direct. Ouvrez la conversation autorisée pour la consulter."},
} as const;
const EMAIL_WARNING_TITLE = {ar:"انتهت دورة التحقق من البريد الإلكتروني",en:"Email verification cycle has expired",es:"El ciclo de verificación del correo ha caducado",fr:"Le cycle de vérification de l’e-mail a expiré"} as const;
const EMAIL_BLOCKED_TITLE = {ar:"تم تعليق صلاحيات العضوية",en:"Member access has been suspended",es:"Se ha suspendido el acceso de miembro",fr:"L’accès membre a été suspendu"} as const;
// These exact labels are authored together with title by the server's
// owner-message notification writer; clients cannot write notifications.
const SAFE_OWNER_ROLE_LABELS = new Set(["Super Owner (مالك المنصة)","إدارة منصة X-Mood-Platform","مجهول"]);
function safeOwnerRoleLabel(data: Record<string, unknown>): string | null {
  return data.type === "direct_message" && typeof data.senderLabel === "string" &&
    data.senderLabel === data.title && SAFE_OWNER_ROLE_LABELS.has(data.senderLabel) ? data.senderLabel : null;
}
function notificationCopy(data: Record<string, unknown>, locale: keyof typeof PRIVATE_MESSAGE_COPY) {
  const notice = emailVerificationNoticeBody(data.type, locale);
  if (notice !== undefined) return {title:(data.type === "email_verification_renewal_required" ? EMAIL_WARNING_TITLE : EMAIL_BLOCKED_TITLE)[locale],body:notice};
  if (data.type === "owner_live_stream") return OWNER_STREAM_COPY[locale];
  if (data.type === "direct_message" || (data.chatId != null && data.chatId !== "") || (data.messageId != null && data.messageId !== "")) return {...PRIVATE_MESSAGE_COPY[locale],title:safeOwnerRoleLabel(data) ?? PRIVATE_MESSAGE_COPY[locale].title};
  return {title:translation(data.titleTranslations, locale, data.title),body:translation(data.bodyTranslations, locale, data.body)};
}

// No Firebase Admin initialization, credentials, Auth, Storage, Messaging or
// global Functions entrypoint. Production and isolated business tests inject
// a real Firestore SDK instance and its own server timestamp sentinel.
export function makeMemberNotificationHandlers({ db, serverTimestamp }: {
  db: Firestore;
  serverTimestamp: () => FieldValue;
}) {
  return {
    /** Lists only the verified member's own notifications in one read snapshot. */
    async getMyNotifications(request: CallableRequest) {
      const actor = authenticatedMember(request);
      const requestedLocale = typeof request.data?.locale === "string" ? request.data.locale.toLowerCase() : "ar";
      const locale = requestedLocale === "en" || requestedLocale === "es" || requestedLocale === "fr" ? requestedLocale : "ar";
      const memberRef = db.collection("users").doc(actor.uid);
      const query = memberRef.collection("notifications").orderBy("createdAt", "desc").limit(50);
      return db.runTransaction(async transaction => {
        const member = (await transaction.get(memberRef)).data();
        assertCurrentMember(member, actor);
        const notifications = await transaction.get(query);
        // Re-evaluate the exact server clock after the query in case grace
        // ended during the bounded read. No foreign account or target is read.
        assertCurrentMember(member, actor);
        return {
          notifications: notifications.docs.filter(doc => safeDocumentId(doc.id, 8)).map(doc => {
            const data = doc.data();
            return {
              notificationId: doc.id, // never trust a conflicting stored path
              type: text(data.type, "system"),
              senderUid: safeOwnerRoleLabel(data) === "مجهول" ? "" : identifier(data.senderUid),
              chatId: identifier(data.chatId),
              messageId: identifier(data.messageId),
              ...notificationCopy(data, locale),
              isRead: data.isRead === true,
              createdAt: timestampMs(data.createdAt, false),
            };
          }),
        };
      }, {readOnly: true});
    },
    /** Marks a notification read only for a currently verified, eligible member. */
    async markNotificationRead(request: CallableRequest) {
      const actor = authenticatedMember(request);
      const notificationId = request.data?.notificationId;
      if (!safeDocumentId(notificationId, 8)) throw new HttpsError("invalid-argument", "معرف الإشعار غير صالح.");
      const memberRef = db.collection("users").doc(actor.uid);
      const notificationRef = memberRef.collection("notifications").doc(notificationId);
      await db.runTransaction(async transaction => {
        const member = (await transaction.get(memberRef)).data();
        assertCurrentMember(member, actor);
        const notification = await transaction.get(notificationRef);
        if (!notification.exists) throw new HttpsError("not-found", "الإشعار غير موجود.");
        assertCurrentMember(member, actor);
        transaction.update(notificationRef, {isRead: true, readAt: serverTimestamp()});
      });
      return { notificationId, isRead: true };
    },
  };
}
