export const EMAIL_VERIFICATION_GRACE_PERIOD_MS = 72 * 60 * 60 * 1000;

export type EmailVerificationEnforcementStatus = "active" | "grace" | "blocked";

export function emailVerificationGraceEndsAtMs(expiresAtMs: number): number {
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs < 0) {
    throw new Error("INVALID_EMAIL_VERIFICATION_EXPIRY");
  }
  const deadline = expiresAtMs + EMAIL_VERIFICATION_GRACE_PERIOD_MS;
  if (!Number.isSafeInteger(deadline)) {
    throw new Error("INVALID_EMAIL_VERIFICATION_EXPIRY");
  }
  return deadline;
}

export function resolveEmailVerificationEnforcement(input: {
  expiresAtMs: number;
  serverNowMs: number;
  warningAlreadyIssued: boolean;
}): {
  status: EmailVerificationEnforcementStatus;
  graceEndsAtMs: number;
  shouldIssueWarning: boolean;
  shouldBlock: boolean;
} {
  if (!Number.isSafeInteger(input.serverNowMs) || input.serverNowMs < 0) {
    throw new Error("INVALID_EMAIL_VERIFICATION_CLOCK");
  }
  const graceEndsAtMs = emailVerificationGraceEndsAtMs(input.expiresAtMs);
  const expired = input.serverNowMs >= input.expiresAtMs;
  const shouldBlock = expired && input.serverNowMs >= graceEndsAtMs;
  return {
    status: shouldBlock ? "blocked" : expired ? "grace" : "active",
    graceEndsAtMs,
    shouldIssueWarning: expired && !input.warningAlreadyIssued,
    shouldBlock,
  };
}

/** Legacy profiles without a stored enforcement status are evaluated from the server-owned expiry timestamp. */
export function isEmailVerificationAccessBlocked(
  value: Record<string, unknown>,
  serverNowMs = Date.now(),
): boolean {
  if (!Number.isSafeInteger(serverNowMs) || serverNowMs < 0) return true;
  const status = value.emailVerificationEnforcementStatus;
  if (status === "blocked") return true;
  if (status !== undefined && !["active", "grace"].includes(String(status))) return true;

  const rawExpiry = value.emailVerificationCycleExpiresAt;
  if (rawExpiry === undefined || rawExpiry === null) return false;
  let expiresAtMs: number;
  if (typeof rawExpiry === "number") {
    expiresAtMs = rawExpiry;
  } else if (rawExpiry && typeof rawExpiry === "object" &&
      typeof (rawExpiry as { toMillis?: unknown }).toMillis === "function") {
    expiresAtMs = (rawExpiry as { toMillis: () => number }).toMillis();
  } else {
    return true;
  }
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs < 0) return true;
  return serverNowMs >= emailVerificationGraceEndsAtMs(expiresAtMs);
}

/** User-facing renewal guidance. Existing notices are rendered with the current
 * policy text without altering their historical record or read state. */
export const EMAIL_VERIFICATION_WARNING_BODY = {
  ar: "تبدأ مهلة 72 ساعة من انتهاء دورة البريد. أكمل التحقق قبل انقضائها؛ إذا عُلّقت صلاحيات العضوية بعدها، يلزم اعتراض معتمد صراحة من Super Owner قبل إتاحة التجديد واستعادة الصلاحيات.",
  en: "The 72 hours of grace run from the email cycle expiry. Complete verification before the deadline. If member access is suspended afterward, an appeal explicitly approved by the Super Owner is required before renewal and restoration are permitted.",
  es: "El plazo de gracia de 72 horas comienza al vencer el ciclo del correo. Completa la verificación antes de que termine. Si después se suspende el acceso de miembro, se requiere una apelación aprobada expresamente por el Super Owner antes de permitir la renovación y la recuperación del acceso.",
  fr: "Le délai de grâce de 72 heures commence à l’expiration du cycle de l’e-mail. Terminez la vérification avant son échéance. Si l’accès membre est ensuite suspendu, un recours expressément approuvé par le Super Owner est requis avant d’autoriser le renouvellement et le rétablissement de l’accès.",
} as const;

export const EMAIL_VERIFICATION_BLOCKED_BODY = {
  ar: "انتهت مهلة 72 ساعة وعُلّقت صلاحيات العضوية. تواصل مع الدعم لتقديم اعتراض؛ لا يُتاح تجديد البريد واستعادة الصلاحيات إلا بعد اعتماد الاعتراض صراحة من Super Owner، ثم نجاح التوثيق وتنفيذ القرار. لا تُستعاد الصلاحيات تلقائياً بمجرد التحقق.",
  en: "The 72-hour grace period has ended and member access has been suspended. Contact support to submit an appeal. Email renewal and access restoration require the Super Owner's explicit approval of the appeal, followed by successful verification and implementation of the decision. Verification alone does not restore access.",
  es: "Ha terminado el plazo de gracia de 72 horas y se ha suspendido el acceso de miembro. Contacta con soporte para presentar una apelación. La renovación del correo y la recuperación del acceso requieren la aprobación expresa de la apelación por el Super Owner, seguida de la verificación correcta y la ejecución de la decisión. La verificación por sí sola no restablece el acceso.",
  fr: "Le délai de grâce de 72 heures a expiré et l’accès membre est suspendu. Contactez le support pour déposer un recours. Le renouvellement de l’e-mail et le rétablissement de l’accès nécessitent l’approbation expresse du recours par le Super Owner, suivie d’une vérification réussie et de l’exécution de la décision. La vérification seule ne rétablit pas l’accès.",
} as const;

export function emailVerificationNoticeBody(type: unknown, locale: string): string | undefined {
  const body = type === "email_verification_renewal_required" ? EMAIL_VERIFICATION_WARNING_BODY
    : type === "email_verification_access_blocked" ? EMAIL_VERIFICATION_BLOCKED_BODY : undefined;
  const language = locale === "ar" || locale === "en" || locale === "es" || locale === "fr" ? locale : "ar";
  return body?.[language];
}
