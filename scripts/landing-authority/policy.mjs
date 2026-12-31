export function normalizeEmail(value) {
 if (typeof value !== 'string') return '';
 const s = value.trim();
 return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
}
export function isExpectedConfig(c) {
 return !!c && c.projectId === 'mawda-app-2026' &&
  c.appId === '1:697303475139:web:8869603bda6f1a3c3ed376' &&
  c.authDomain === 'mawda-app-2026.firebaseapp.com' &&
  typeof c.apiKey === 'string' && c.apiKey.startsWith('AIza');
}
export function profileFields(user) {
 return {uid: user?.uid || '', email: user?.email || '', verified: user?.emailVerified === true};
}

// Never expose raw provider errors, credentials, or account existence.
export function authErrorKey(error) {
 const code = typeof error?.code === 'string' ? error.code : '';
 if (['auth/operation-not-allowed','auth/app-not-authorized','auth/invalid-api-key'].includes(code)) return 'configError';
 if (['auth/unauthorized-continue-uri','auth/invalid-continue-uri','auth/unauthorized-domain'].includes(code)) return 'domainError';
 if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') return 'rateError';
 if (code === 'auth/network-request-failed') return 'networkError';
 if (['auth/invalid-action-code','auth/expired-action-code'].includes(code)) return 'linkError';
 if (['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/user-disabled'].includes(code)) return 'invalid';
 return 'genericError';
}

/** Presentation routing only; no membership or device authorization is granted here. */
export function identityRoute(user, identity, explicitRegistration = false) {
 if (!user || typeof user.uid !== 'string' || !user.uid) return 'denied';
 if (user.isAnonymous === true) {
  if (identity?.kind === 'guest') return 'guest';
  if (identity?.kind === 'unregistered') return 'guest-pending';
  return 'denied';
 }
 if (user.isAnonymous !== false || user.emailVerified !== true) return 'denied';
 if (identity?.kind === 'member' || identity?.kind === 'owner') return identity.kind;
 if (identity?.kind === 'unregistered') return explicitRegistration === true ? 'enroll' : 'registration-required';
 return 'denied';
}
export function canSubmitMemberEnrollment(user, enrollmentUid) {
 return typeof enrollmentUid === 'string' && enrollmentUid.length > 0 &&
  user?.uid === enrollmentUid && user.isAnonymous === false && user.emailVerified === true;
}
