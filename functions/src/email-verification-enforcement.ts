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
