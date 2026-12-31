import { initializeApp } from 'firebase/app';
import {
  initializeAuth, browserSessionPersistence, browserLocalPersistence, setPersistence,
  signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
  getAdditionalUserInfo, onAuthStateChanged, signOut, reload
} from 'firebase/auth';
import { normalizeEmail, isExpectedConfig, authErrorKey } from './policy.mjs';

const $ = id => document.getElementById(id);
const messages = {
 ar: {
  unavailable:'تعذر تشغيل المصادقة الآن. حاول لاحقاً.',
  invalid:'تعذر التحقق من بيانات الدخول أو صلاحية الرابط.',
  email:'أدخل بريداً إلكترونياً صحيحاً.',
  password:'أدخل كلمة المرور.',
  sent:'أرسلنا رابط الدخول إلى بريدك. افتحه لإكمال المصادقة.',
  reset:'إذا كان البريد مؤهلاً للاستعادة، ستصلك رسالة.',
  verify:'أرسلنا رسالة تحقق إلى بريدك.',
  pending:'تم التحقق من البريد. ملف المصادقة الأساسي فقط؛ لم تُعتمد العضوية أو صلاحيات المالك على الخادم بعد.',
  unverified:'البريد غير موثّق. تحقق من الرسالة ثم حدّث الحالة.',
  newAccount:'هذا البريد لا يملك حساب مصادقة سابقاً. لم تُنشأ عضوية في المنصة.',
  login:'الدخول الآمن', profile:'بيانات المصادقة', logout:'تسجيل الخروج',
  send:'إرسال رابط الدخول', cancel:'إلغاء', refresh:'تحديث حالة البريد',
  verifyButton:'إرسال رسالة التحقق', loading:'جارٍ التحقق…'
 },
 en: {
  unavailable:'Authentication is unavailable. Please try again later.',
  invalid:'The credentials or link could not be verified.',
  email:'Enter a valid email address.', password:'Enter your password.',
  sent:'A sign-in link was sent. Open it to complete authentication.',
  reset:'If eligible for recovery, you will receive a message.',
  verify:'A verification message was sent.',
  pending:'Email verified. This is the basic authentication profile only; membership and owner privileges have not yet been approved by the server.',
  unverified:'Email is not verified. Open the message, then refresh the status.',
  newAccount:'No previous authentication account was found. No platform membership was created.',
  login:'Secure login', profile:'Authentication details', logout:'Log out',
  send:'Send sign-in link', cancel:'Cancel', refresh:'Refresh email status',
  verifyButton:'Send verification email', loading:'Verifying…'
 },
 fr: {
  unavailable:'Authentification indisponible. Réessayez plus tard.',
  invalid:'Identifiants ou lien non vérifiables.', email:'Saisissez une adresse e-mail valide.',
  password:'Saisissez votre mot de passe.', sent:'Lien envoyé. Ouvrez-le pour vous connecter.',
  reset:'Si le compte est admissible, vous recevrez un message.',
  verify:'Message de vérification envoyé.',
  pending:'E-mail vérifié. Seul le profil d’authentification est disponible ; les droits ne sont pas encore validés par le serveur.',
  unverified:'E-mail non vérifié. Ouvrez le message puis actualisez.',
  newAccount:'Aucun compte d’authentification précédent. Aucune adhésion créée.',
  login:'Connexion sécurisée', profile:'Authentification', logout:'Déconnexion',
  send:'Envoyer le lien', cancel:'Annuler', refresh:'Actualiser',
  verifyButton:'Envoyer la vérification', loading:'Vérification…'
 },
 es: {
  unavailable:'Autenticación no disponible. Inténtalo más tarde.',
  invalid:'No se pudieron verificar los datos o el enlace.', email:'Introduce un correo válido.',
  password:'Introduce tu contraseña.', sent:'Enlace enviado. Ábrelo para acceder.',
  reset:'Si corresponde, recibirás un mensaje de recuperación.',
  verify:'Se envió un mensaje de verificación.',
  pending:'Correo verificado. Solo se muestran los datos de autenticación; el servidor aún no ha aprobado la membresía ni los permisos.',
  unverified:'Correo sin verificar. Abre el mensaje y actualiza el estado.',
  newAccount:'No se encontró una cuenta de autenticación anterior. No se creó una membresía.',
  login:'Acceso seguro', profile:'Datos de autenticación', logout:'Cerrar sesión',
  send:'Enviar enlace', cancel:'Cancelar', refresh:'Actualizar estado',
  verifyButton:'Enviar verificación', loading:'Verificando…'
 }
};
const errors = {
 ar: { configError:'تعذر تفعيل طريقة الدخول في Firebase. تواصل مع الدعم.', domainError:'نطاق العودة غير معتمد في Firebase. يلزم تصحيح إعداد النطاق.', rateError:'بلغت المحاولات الحد المؤقت لدى Firebase. حاول لاحقاً.', networkError:'تعذر الاتصال بـ Firebase. تحقق من اتصالك ثم حاول مجدداً.', linkError:'رابط الدخول غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.', genericError:'تعذر إتمام العملية. حاول لاحقاً أو تواصل مع الدعم.' },
 en: { configError:'This sign-in method is not enabled in Firebase.', domainError:'The return domain is not authorized in Firebase.', rateError:'Firebase temporarily limited requests. Try later.', networkError:'Could not connect to Firebase. Check your connection.', linkError:'The sign-in link is invalid or expired. Request a new one.', genericError:'The operation could not be completed. Try later or contact support.' },
 fr: { configError:'Cette méthode de connexion est désactivée dans Firebase.', domainError:'Le domaine de retour n’est pas autorisé dans Firebase.', rateError:'Trop de demandes. Réessayez plus tard.', networkError:'Connexion à Firebase impossible.', linkError:'Lien invalide ou expiré. Demandez un nouveau lien.', genericError:'Opération impossible. Réessayez plus tard.' },
 es: { configError:'Este método no está habilitado en Firebase.', domainError:'El dominio de retorno no está autorizado en Firebase.', rateError:'Demasiadas solicitudes. Inténtalo más tarde.', networkError:'No se pudo conectar con Firebase.', linkError:'Enlace inválido o caducado. Solicita otro.', genericError:'No se pudo completar la operación. Inténtalo más tarde.' }
};
const t = () => messages[document.documentElement.lang] || messages.ar;
const report = key => { const el = $('auth-result'); el.textContent = t()[key] || (errors[document.documentElement.lang] || errors.ar)[key] || t().invalid; el.hidden = false; };
let auth, busy = false, pendingLink = null;
function labelControls() {
 for (const el of document.querySelectorAll('[data-auth-copy]')) el.textContent = t()[el.dataset.authCopy];
}
function render(user) {
 $('auth-profile').hidden = !user;
 $('auth-public').hidden = !!user;
 if (!user) return;
 $('profile-email').textContent = user.email || '';
 // The provider UID is not the platform's public personal ID.
 $('profile-uid').textContent = user.uid;
 $('profile-state').textContent = user.emailVerified ? t().pending : t().unverified;
 $('verify-email').hidden = user.emailVerified;
 $('refresh-email').hidden = user.emailVerified;
}
async function run(fn) {
 if (busy) return;
 busy = true;
 try { await fn(); }
 catch (error) { report(authErrorKey(error)); }
 finally { busy = false; }
}
function emailFrom(id) {
 const email = normalizeEmail($(id).value);
 if (!email) report('email');
 return email;
}
async function finishLink(email) {
 const result = await signInWithEmailLink(auth, email, pendingLink);
 pendingLink = null;
 try { localStorage.removeItem('xmood-signin-email'); } catch (_) {}
 if (getAdditionalUserInfo(result)?.isNewUser) {
  await signOut(auth);
  report('newAccount');
 }
}
async function start() {
 const response = await fetch('/__/firebase/init.json', {cache:'no-store', credentials:'same-origin'});
 if (!response.ok) throw Error('CONFIG_UNAVAILABLE');
 const config = await response.json();
 if (!isExpectedConfig(config)) throw Error('CONFIG_MISMATCH');
 auth = initializeAuth(initializeApp(config), {persistence:browserSessionPersistence});
 onAuthStateChanged(auth, user => { labelControls(); render(user); });
 $('desktop-login').addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
   const email = emailFrom('login-email'), password = $('login-password').value;
   if (!email) return;
   if (!password) { report('password'); return; }
   await setPersistence(auth, $('remember-login').checked ? browserLocalPersistence : browserSessionPersistence);
   try { await signInWithEmailAndPassword(auth, email, password); }
   finally { $('login-password').value = ''; }
  });
 });
 $('reset-password').addEventListener('click', () => run(async () => {
  const email = emailFrom('login-email'); if (!email) return;
  await sendPasswordResetEmail(auth, email);
  report('reset');
 }));
 const openEmailLink = () => {
  labelControls();
  const desktopEmail = normalizeEmail($('login-email').value);
  if (desktopEmail) $('link-email').value = desktopEmail;
  $('email-dialog').showModal();
 };
 for (const id of ['email-link-open','email-link-desktop']) $(id).addEventListener('click', openEmailLink);
 $('email-link-cancel').addEventListener('click', () => $('email-dialog').close());
 $('email-link-form').addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
   const email = emailFrom('link-email'); if (!email) return;
   if (pendingLink) { await finishLink(email); $('email-dialog').close(); return; }
   await sendSignInLinkToEmail(auth, email, {url:'https://x-mood-platform.web.app/',handleCodeInApp:true});
   try { localStorage.setItem('xmood-signin-email', email); } catch (_) {}
   $('email-dialog').close(); report('sent');
  });
 });
 $('profile-logout').addEventListener('click', () => run(async () => { await signOut(auth); $('auth-result').hidden = true; }));
 $('verify-email').addEventListener('click', () => run(async () => {
  if (auth.currentUser && !auth.currentUser.emailVerified) { await sendEmailVerification(auth.currentUser); report('verify'); }
 }));
 $('refresh-email').addEventListener('click', () => run(async () => {
  if (auth.currentUser) { await reload(auth.currentUser); render(auth.currentUser); }
 }));
 const url = location.href;
 if (isSignInWithEmailLink(auth, url)) {
  pendingLink = url;
  history.replaceState(null, '', '/');
  let email = '';
  try { email = normalizeEmail(localStorage.getItem('xmood-signin-email')); } catch (_) {}
  if (email) await run(() => finishLink(email));
  else {
   labelControls();
   $('email-link-submit').textContent = t().login;
   $('email-dialog').showModal();
  }
 }
 document.addEventListener('change', labelControls);
 labelControls();
}
start().catch(() => report('unavailable'));
