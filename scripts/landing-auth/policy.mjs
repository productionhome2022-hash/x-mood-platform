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
