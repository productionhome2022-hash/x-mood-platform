import {initializeApp} from 'firebase/app';
import {
 initializeAuth,browserLocalPersistence,browserSessionPersistence,setPersistence,
 signInWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification,sendSignInLinkToEmail,
 isSignInWithEmailLink,signInWithEmailLink,GoogleAuthProvider,signInWithPopup,
 signInAnonymously,signOut,onAuthStateChanged,reload
} from 'firebase/auth';
import {normalizeEmail,isExpectedConfig,identityRoute,canSubmitMemberEnrollment} from '../landing-authority/policy.mjs';
import {profileRows,roleName,canOpenOwner} from './profile-view.mjs';
import {loadSession,storeSession,deleteSession} from '../landing-connection-repair/session-vault.mjs';
const $=id=>document.getElementById(id);
const ENDPOINT='https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/xmood-access-v1';
const PRIVACY_VERSION='2026-12-08.1', PRIVACY_HASH='cf41fa8256fda0e75b00d7ea86982541b9d3ac7d9fadc378f1f2e28a0e5155df';
const enc=new TextEncoder();
const b64=b=>btoa(Array.from(new Uint8Array(b),x=>String.fromCharCode(x)).join('')).split('+').join('-').split('/').join('_').replace(/=+$/,'');
const labels={
 ar:{profile:'الملف الشخصي',ownerPanel:'Super Owner Sovereign Command & Control Center',security:'المصادقة بخطوتين',logout:'تسجيل الخروج',email:'البريد الإلكتروني',password:'كلمة المرور',sendLink:'إرسال رابط الدخول',login:'الدخول الآمن',forgot:'نسيت كلمة المرور؟',confirmEmail:'أكد البريد الذي استلم الرابط',register:'إنشاء حساب جديد',guest:'الدخول كضيف',privacy:'إشعار الخصوصية',close:'إغلاق'},
 en:{profile:'Profile',ownerPanel:'Super Owner Sovereign Command & Control Center',security:'Two-step verification',logout:'Log out',email:'Email',password:'Password',sendLink:'Send sign-in link',login:'Secure sign-in',forgot:'Forgot password?',confirmEmail:'Confirm the email that received the link',register:'Create account',guest:'Continue as guest',privacy:'Privacy notice',close:'Close'},
 fr:{profile:'Profil',ownerPanel:'Super Owner Sovereign Command & Control Center',security:'Validation en deux étapes',logout:'Déconnexion',email:'E-mail',password:'Mot de passe',sendLink:'Envoyer le lien',login:'Connexion sécurisée',forgot:'Mot de passe oublié ?',confirmEmail:'Confirmez l’adresse destinataire',register:'Créer un compte',guest:'Continuer en invité',privacy:'Confidentialité',close:'Fermer'},
 es:{profile:'Perfil',ownerPanel:'Super Owner Sovereign Command & Control Center',security:'Verificación en dos pasos',logout:'Cerrar sesión',email:'Correo',password:'Contraseña',sendLink:'Enviar enlace',login:'Acceso seguro',forgot:'¿Olvidaste la contraseña?',confirmEmail:'Confirma el correo del enlace',register:'Crear cuenta',guest:'Entrar como invitado',privacy:'Privacidad',close:'Cerrar'}
};
const tr=()=>labels[document.documentElement.lang]||labels.ar;
const messages={
 UNAUTHENTICATED:'انتهت المصادقة. سجّل الدخول مجدداً.',
 EMAIL_VERIFICATION_REQUIRED:'يجب التحقق من البريد أولاً.',
 RECENT_AUTH_REQUIRED:'أعد تسجيل الدخول قبل متابعة إجراءات المالك.',
 DEVICE_REJECTED:'هذا الجهاز غير معتمد أو أُلغيت صلاحيته.',
 NEW_DEVICE_REQUIRES_APPROVAL:'الجهاز الجديد يحتاج تحققاً بخطوتين من حسابك السابق.',
 FACTOR_REQUIRED:'أدخل رمز المصادقة من تطبيق المصادقة. إذا لم تُعدّه، استخدم جهازك المعتمد أولاً.',
 FACTOR_REPLAY:'انتظر رمز المصادقة التالي ثم حاول مجدداً.',
 FACTOR_EXISTS:'إعداد المصادقة موجود بالفعل.',
 OWNER_NOT_AUTHORIZED:'حساب المالك غير معتمد في سجل المنصة.',
 OWNER_PATH_REQUIRED:'استخدم مسار المالك المحمي.',
 CONSENT_REQUIRED:'راجع إشعار الخصوصية وأقر به أولاً.',
 PROFILE_INVALID:'راجع بيانات الملف الشخصي المطلوبة.',
 DEVICE_IN_USE:'هذا المفتاح مرتبط بحساب آخر على الجهاز.',
 GUEST_COOLDOWN:'جلسة الضيف محدودة مرة كل 24 ساعة لهذا الجهاز.',
 GUEST_EXPIRED:'انتهت جلسة الضيف.',
 ACTIVE_GUEST_SESSION:'يجب تسجيل الخروج صراحةً من جلسة الضيف قبل إنشاء حساب عضو أو تسجيل الدخول.',
 TRIAL_CAPACITY:'بلغت التجربة سعة 50 جهازاً.',
 RATE_LIMIT:'محاولات كثيرة. انتظر قليلاً.',
 SESSION_INVALID:'انتهت الجلسة. سجّل الدخول مجدداً.',
 CANNOT_REVOKE_CURRENT_DEVICE:'لا يمكن إلغاء الجهاز الحالي من هذه الشاشة.',
 AUTHORITY_UNAVAILABLE:'خادم المصادقة غير متاح الآن.'
};
let auth,session=null,keyPair=null,publicKey=null,linkPending=false,flow='',totpPurpose='',pendingAction=null,busy=false,enrollmentUid=null;
function msg(s){$('access-message').textContent=s||'';$('auth-result').textContent=s||'';$('auth-result').hidden=!s;}
function errorText(e){
 if(messages[e?.message])return messages[e.message];
 const c=e?.code||'';
 if(c==='auth/too-many-requests')return 'طلبات كثيرة لدى Firebase. حاول لاحقاً.';
 if(c==='auth/expired-action-code'||c==='auth/invalid-action-code')return 'رابط الدخول غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.';
 if(c==='auth/unauthorized-continue-uri')return 'نطاق العودة غير معتمد في Firebase.';
 if(c==='auth/network-request-failed')return 'تعذر الاتصال بـ Firebase.';
 if(c==='auth/popup-closed-by-user')return 'أُغلقت نافذة Google قبل إكمال الدخول.';
 if(c==='auth/invalid-credential')return 'تعذر التحقق من بيانات الدخول.';
 return 'تعذر إكمال العملية. تحقق من الاتصال أو حاول مجدداً.';
}
async function run(fn){if(busy)return;busy=true;msg('');try{await fn();}catch(e){msg(errorText(e));}finally{busy=false;}}
function labelsRefresh(){for(const el of document.querySelectorAll('[data-ui]'))el.textContent=tr()[el.dataset.ui]||labels.ar[el.dataset.ui];}
function show(section,title){
 for(const e of $('access-dialog').querySelectorAll(':scope > form,:scope > section'))e.hidden=e.id!==section;
 $('access-title').textContent=title||'';msg('');
 if(!$('access-dialog').open)$('access-dialog').showModal();
}
function closeDialog(){enrollmentUid=null;if($('access-dialog').open)$('access-dialog').close();msg('');}
function openPrivacy(){if(!$('privacy-dialog').open)$('privacy-dialog').showModal();}
function readKey(){return new Promise((resolve,reject)=>{
 const r=indexedDB.open('xmood-device-v1',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('keys');
 r.onerror=()=>reject(Error('DEVICE_REJECTED'));
 r.onsuccess=()=>resolve(r.result);
});}
async function getDevice(){
 if(keyPair)return;
 const db=await readKey();
 const read=()=>new Promise((resolve,reject)=>{const r=db.transaction('keys').objectStore('keys').get('primary');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('DEVICE_REJECTED'));});
 let pair=await read();
 if(!pair){
  const fresh=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('keys','readwrite');tx.objectStore('keys').add(fresh,'primary');
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  }).catch(async()=>{if(!await read())throw Error('DEVICE_REJECTED');});
  pair=await read();
 }
 db.close();if(!pair?.privateKey||!pair?.publicKey)throw Error('DEVICE_REJECTED');
 keyPair=pair;publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey);
}
async function api(body){
 const u=auth.currentUser;if(!u)throw Error('UNAUTHENTICATED');
 const token=await u.getIdToken();
 const r=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
  body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const result=await r.json().catch(()=>({error:'AUTHORITY_UNAVAILABLE'}));
 if(!r.ok||result.error)throw Error(result.error||'AUTHORITY_UNAVAILABLE');return result;
}
async function prove(action,extra={}){
 await getDevice();
 const c=await api({action:'challenge',purpose:action,publicKey});
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keyPair.privateKey,enc.encode(c.payload));
 return {result:await api({action,challengeId:c.id,publicKey,signature:b64(sig),...extra}),keyHash:c.keyHash};
}
async function saveSession(r,keyHash){
 session={token:r.token,keyHash,uid:auth.currentUser.uid};
 await storeSession(session);
 try{sessionStorage.removeItem('xmood-platform-session-v1');}catch{}
}
async function clearSession(){
 session=null;
 try{sessionStorage.removeItem('xmood-platform-session-v1');}catch{}
 await deleteSession();
}
function renderAccount(a){
 $('auth-public').hidden=true;$('auth-profile').hidden=false;
 $('account-name').textContent=a.profile?.fullName||a.profile?.username||auth.currentUser?.email||'ضيف';
 $('account-id').textContent='ID '+String(a.personalId).padStart(3,'0');
 $('account-kind').textContent=roleName(a.kind);
 const root=$('personal-details');root.replaceChildren();
 for(const [label,value] of profileRows(a,auth.currentUser?.email)){
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=label;dd.textContent=value;root.append(dt,dd);
 }
 $('owner-panel-open').hidden=!canOpenOwner(a);
 $('mfa-open').hidden=a.kind!=='member';
 closeDialog();
}
async function restore(){
 let saved=await loadSession();
 if(!saved){
  try{saved=JSON.parse(sessionStorage.getItem('xmood-platform-session-v1')||'null');}catch{}
 }
 if(!saved||saved.uid!==auth.currentUser?.uid)return false;
 try{
  const v=await prove('session_check',{sessionToken:saved.token});
  if(v.keyHash!==saved.keyHash)throw Error('SESSION_INVALID');
  session=saved;
  await storeSession(saved);
  try{sessionStorage.removeItem('xmood-platform-session-v1');}catch{}
  renderAccount(v.result);return true;
 }catch(e){
  if(['SESSION_INVALID','DEVICE_REJECTED','ACCOUNT_REJECTED'].includes(e?.message)){
   await clearSession();return false;
  }
  // Transient transport failures must not silently destroy a valid session.
  throw e;
 }
}
// Support may create an anonymous technical identity, not a guest admission.
 // Ask explicitly before ending that identity. Never replace an admitted
 // guest or an unresolved session through a member authentication button.
async function requireAnonymousExit(){
 if(!auth.currentUser?.isAnonymous)return;
 const uid=auth.currentUser.uid;
 if(session)throw Error('ACTIVE_GUEST_SESSION');
 const who=await api({action:'identify'});
 if(auth.currentUser?.uid!==uid||who.kind!=='unregistered')throw Error('ACTIVE_GUEST_SESSION');
 if(!confirm('إنهاء هوية الدعم المؤقتة الحالية قبل متابعة تسجيل الدخول؟'))throw Error('ACTIVE_GUEST_SESSION');
 await signOut(auth);
}
async function enterIdentity(explicitRegistration=false){
 enrollmentUid=null;
 if(!auth.currentUser)return;
 const uid=auth.currentUser.uid;
 if(!auth.currentUser.isAnonymous&&!auth.currentUser.emailVerified){
  show('access-email','التحقق من البريد');msg(messages.EMAIL_VERIFICATION_REQUIRED);
  $('access-email-input').value=auth.currentUser.email||'';$('access-email-input').readOnly=true;
 const b=$('access-email').querySelector('button');b.textContent='إرسال رسالة التحقق';
  flow='verify';return;
 }
 if(await restore())return;
 const who=await api({action:'identify'});
 if(auth.currentUser?.uid!==uid)throw Error('ACCOUNT_REJECTED');
 const route=identityRoute(auth.currentUser,who,explicitRegistration);
 if(route==='owner'){await ownerFlow();return;}
 if(route==='guest'){await guestResume();return;}
 if(route==='member'){
  try{const v=await prove('member_session');await saveSession(v.result,v.keyHash);renderAccount(v.result);}
  catch(e){if(e.message==='FACTOR_REQUIRED'||e.message==='NEW_DEVICE_REQUIRES_APPROVAL'){totpPurpose='member_session';show('access-totp','تحقق الجهاز الجديد');}
   else throw e;}return;
 }
 if(route==='enroll'){
  enrollmentUid=uid;
  show('access-member',tr().register);return;
 }
 closeDialog();
 if(route==='guest-pending'){msg('اختر الدخول كضيف إذا أردت بدء جلسة ضيف.');return;}
 if(route==='registration-required'){msg('إذا أردت إنشاء عضوية جديدة اختر «إنشاء حساب جديد» صراحةً.');return;}
 throw Error('ACCOUNT_REJECTED');
}
async function ownerFlow(){
 const p=await prove('owner_pending');
 if(p.result.status!=='approved'){
  $('device-fingerprint').textContent=p.keyHash;show('access-pending','اعتماد جهاز المالك');return;
 }
 const st=await prove('owner_state');
 if(!st.result.factorActive){
  const f=await prove('factor_start');showFactor('owner_session',f.result.secret);return;
 }
 showFactor('owner_session');
}
function showFactor(purpose,secret){
 totpPurpose=purpose;$('totp-code').value='';
 $('totp-help').textContent=secret?'أضف هذا المفتاح إلى تطبيق المصادقة ثم أدخل الرمز الحالي.':'أدخل الرمز الحالي من تطبيق المصادقة.';
 $('totp-secret').textContent=secret||'';$('totp-secret').hidden=!secret;
 const a=$('totp-uri');a.hidden=!secret;
 if(secret)a.href='otpauth://totp/'+encodeURIComponent('X-MOOD PLATFORM:'+auth.currentUser.email)+'?secret='+secret+'&issuer='+encodeURIComponent('X-MOOD PLATFORM');
 else a.removeAttribute('href');
 show('access-totp','المصادقة بخطوتين');
}
async function guestResume(){
 const v=await prove('guest_session');await saveSession(v.result,v.keyHash);renderAccount(v.result);
}
function emailForm(mode){
 $('access-email-input').readOnly=mode==='verify';
 flow=mode;$('access-email-input').value=auth.currentUser?.email||'';
 $('access-email').querySelector('button').textContent=mode==='verify'?'إرسال رسالة التحقق':tr().sendLink;
 show('access-email',mode==='register'?tr().register:mode==='verify'?'التحقق من البريد':tr().email);
}
async function sendLink(email){
 await sendSignInLinkToEmail(auth,email,{url:'https://x-mood-platform.web.app/',handleCodeInApp:true});
 try{localStorage.setItem('xmood-email-link',email);localStorage.setItem('xmood-intent',flow);}catch{}
 msg('أُرسل رابط الدخول. افتح أحدث رسالة في بريدك على هذا الجهاز.');
}
function formData(form){return Object.fromEntries(new FormData(form).entries());}
const consent={consent:true,privacyVersion:PRIVACY_VERSION,privacyHash:PRIVACY_HASH};
async function logout(){
 enrollmentUid=null;
 if(session&&auth.currentUser)try{await prove('logout',{sessionToken:session.token});}catch{}
 await clearSession();await signOut(auth);$('auth-profile').hidden=true;$('auth-public').hidden=false;closeDialog();
}
async function devices(){
 if(!session)throw Error('SESSION_INVALID');
 const v=await prove('device_list',{sessionToken:session.token});
 const root=$('device-list');root.replaceChildren();
 for(const item of v.result){
  const row=document.createElement('div'),label=document.createElement('p'),code=document.createElement('code');
  label.textContent=item.status;code.textContent=item.keyHash;row.append(label,code);
  if(item.keyHash!==session.keyHash&&item.status!=='revoked'){
   const b=document.createElement('button');b.type='button';b.className='text-action';
   b.textContent=item.status==='pending'?'اعتماد الجهاز':'سحب الثقة فوراً';
   b.onclick=()=>{pendingAction={action:item.status==='pending'?'device_approve':'device_revoke',targetKeyHash:item.keyHash}; 
    if(!confirm('تأكيد هذا القرار للجهاز المعروض؟'))return;
    if(pendingAction.action==='device_approve'){showFactor('device_approve');}
    else run(async()=>{await prove('device_revoke',{sessionToken:session.token,targetKeyHash:item.keyHash});await devices();});
   };row.append(b);
   if(item.status==='pending'){
    const select=document.createElement('select'),placeholder=document.createElement('option');
    placeholder.value='';placeholder.textContent='اختر الجهاز المراد استبداله';select.append(placeholder);
    for(const old of v.result.filter(x=>x.status==='approved')){
     const opt=document.createElement('option');opt.value=old.keyHash;opt.textContent=old.keyHash;select.append(opt);
    }
    const replace=document.createElement('button');replace.type='button';replace.textContent='اعتماد واستبدال الجهاز المحدد';
    replace.onclick=()=>{
     if(!select.value||!confirm('تأكيد اعتماد الجهاز الجديد وسحب صلاحيات الجهاز المحدد فوراً؟'))return;
     pendingAction={action:'device_approve',targetKeyHash:item.keyHash,replaceKeyHash:select.value};
     showFactor('device_approve');
    };row.append(select,replace);
   }
  }
  root.append(row);
 }
 show('access-devices','Trusted Devices');
}
async function tickets(owner=false){
 if(!auth.currentUser)await signInAnonymously(auth);
 const v=await prove(owner?'support_list':'support_mine',owner?{sessionToken:session.token}:{});
 const root=$('ticket-list');root.replaceChildren();
 if(!v.result.length){const p=document.createElement('p');p.textContent='لا توجد طلبات.';root.append(p);}
 for(const item of v.result){
  const row=document.createElement('div'),p=document.createElement('p');p.textContent=item.message;row.append(p);
  const reply=document.createElement('p');reply.textContent=item.reply||'بانتظار الرد';row.append(reply);
  if(owner&&!item.reply){
   const form=document.createElement('form'),input=document.createElement('textarea'),b=document.createElement('button');
   input.required=true;input.minLength=2;input.maxLength=2000;b.textContent='إرسال الرد';b.type='submit';form.append(input,b);row.append(form);
   form.onsubmit=e=>{e.preventDefault();run(async()=>{await prove('support_reply',{sessionToken:session.token,ticketId:item.id,message:input.value});await tickets(true);});};
  }
  root.append(row);
 }
 show('access-tickets',owner?'طلبات الدعم والشكاوى':'طلباتي السابقة');
}
async function boot(){
 const r=await fetch('/__/firebase/init.json',{cache:'no-store'});if(!r.ok)throw Error('AUTHORITY_UNAVAILABLE');
 const cfg=await r.json();if(!isExpectedConfig(cfg))throw Error('AUTHORITY_UNAVAILABLE');
 auth=initializeAuth(initializeApp(cfg),{persistence:browserLocalPersistence});
 labelsRefresh();document.addEventListener('change',labelsRefresh);
 $('email-open').onclick=()=>emailForm('login');
 $('register-open').onclick=()=>run(async()=>{
  await requireAnonymousExit();
  if(auth.currentUser?.emailVerified){await enterIdentity(true);return;}
  emailForm('register');
 });
 $('google-open').onclick=()=>run(async()=>{
  await requireAnonymousExit();
  const r=await signInWithPopup(auth,new GoogleAuthProvider());linkPending=false;await enterIdentity();
 });
 $('guest-open').onclick=()=>{flow='guest';show('access-guest',tr().guest);};
 $('password-open').onclick=()=>show('access-password',tr().login);
 $('access-email').onsubmit=e=>{e.preventDefault();run(async()=>{
  const email=normalizeEmail($('access-email-input').value);if(!email)throw Error('PROFILE_INVALID');
  if(flow==='verify'){await sendEmailVerification(auth.currentUser);msg('أُرسلت رسالة التحقق.');return;}
  await sendLink(email);
 });};
 $('access-password').onsubmit=e=>{e.preventDefault();run(async()=>{
  await requireAnonymousExit();
  try{await signInWithEmailAndPassword(auth,normalizeEmail($('password-email').value),$('password-value').value);}
  finally{$('password-value').value='';}
  await enterIdentity();
 });};
 $('password-reset').onclick=()=>run(async()=>{await sendPasswordResetEmail(auth,normalizeEmail($('password-email').value));msg('إذا كان الحساب مؤهلاً فستصلك رسالة الاستعادة.');});
 $('access-link').onsubmit=e=>{e.preventDefault();run(async()=>{
  await requireAnonymousExit();
  const email=normalizeEmail($('confirm-email').value);
  await signInWithEmailLink(auth,email,location.href);
  history.replaceState(null,'','/');linkPending=false;
  try{localStorage.removeItem('xmood-email-link');}catch{}
  await enterIdentity();
 });};
 $('access-member').onsubmit=e=>{e.preventDefault();run(async()=>{
  if(!canSubmitMemberEnrollment(auth.currentUser,enrollmentUid))throw Error('ACCOUNT_REJECTED');
  const d=formData(e.currentTarget),profile={...d,age:Number(d.age),interests:String(d.interests).split(/[,،]/).map(x=>x.trim()).filter(Boolean),goals:[d.goal]};
  delete profile.goal;delete profile.consent;
  const v=await prove('member_session',{...consent,profile});await saveSession(v.result,v.keyHash);renderAccount(v.result);
 });};
 $('access-guest').onsubmit=e=>{e.preventDefault();run(async()=>{
  const d=formData(e.currentTarget);
  if(auth.currentUser&&!auth.currentUser.isAnonymous)throw Error('ACCOUNT_REJECTED');
  if(!auth.currentUser)await signInAnonymously(auth);
  const v=await prove('guest_session',{...consent,profile:{username:d.username,country:d.country,gender:d.gender}});
  await saveSession(v.result,v.keyHash);renderAccount(v.result);
 });};
 $('totp-code').form?.addEventListener('submit',e=>e.preventDefault());
 $('access-totp').onsubmit=e=>{e.preventDefault();run(async()=>{
  const code=$('totp-code').value;
  try{
   if(totpPurpose==='owner_session'||totpPurpose==='member_session'){
    const v=await prove(totpPurpose,{code});await saveSession(v.result,v.keyHash);renderAccount(v.result);
   } else if(totpPurpose==='member_factor_confirm'){
    await prove(totpPurpose,{code,sessionToken:session.token});closeDialog();msg('تم تفعيل المصادقة بخطوتين.');
   } else if(totpPurpose==='device_approve'){
    await prove(totpPurpose,{code,sessionToken:session.token,targetKeyHash:pendingAction.targetKeyHash,replaceKeyHash:pendingAction.replaceKeyHash});pendingAction=null;await devices();
   }
  }finally{$('totp-code').value='';}
 });};
 $('pending-refresh').onclick=()=>run(ownerFlow);
 $('personal-open').onclick=()=>show('access-personal','Personal Control Panel');
 $('owner-panel-open').onclick=()=>run(async()=>{
  if(!session||!auth.currentUser)throw Error('SESSION_INVALID');
  const v=await prove('session_check',{sessionToken:session.token});
  if(v.keyHash!==session.keyHash||!canOpenOwner(v.result))throw Error('OWNER_NOT_AUTHORIZED');
  show('access-owner',tr().ownerPanel);
 });
 $('owner-devices').onclick=()=>run(devices);
 $('owner-back').onclick=()=>show('access-personal','Personal Control Panel');
 $('personal-back').onclick=closeDialog;
 $('mfa-open').onclick=()=>run(async()=>{const v=await prove('member_factor_start',{sessionToken:session.token});showFactor('member_factor_confirm',v.result.secret);});
 $('account-logout').onclick=()=>run(logout);
 $('support-open').onclick=()=>show('access-support','مركز الدعم والشكاوى');
 $('support-mine').onclick=()=>run(()=>tickets(false));
 $('owner-support').onclick=()=>run(()=>tickets(true));
 $('owner-members').onclick=()=>run(async()=>{
  const v=await prove('owner_members',{sessionToken:session.token}),root=$('member-list');root.replaceChildren();
  if(!v.result.length){const p=document.createElement('p');p.textContent='لا يوجد أعضاء بعد.';root.append(p);}
  for(const m of v.result){
   const row=document.createElement('div'),label=document.createElement('p'),b=document.createElement('button');
   label.textContent='ID '+String(m.personal_id).padStart(3,'0')+' • '+(m.username||'')+' • '+m.status;
   b.type='button';b.textContent=m.status==='active'?'إيقاف العضوية':'إعادة تفعيل العضوية';
   b.onclick=()=>{if(confirm('تأكيد تغيير حالة هذا العضو؟'))run(async()=>{
    await prove('owner_member_status',{sessionToken:session.token,targetUid:m.uid,status:m.status==='active'?'suspended':'active'});
    closeDialog();msg('تم تحديث حالة العضوية.');
   });};row.append(label,b);root.append(row);
  }
  show('access-members','إدارة الأعضاء');
 });
 $('access-support').onsubmit=e=>{e.preventDefault();run(async()=>{
  const form=$('access-support'),d=formData(form);if(!auth.currentUser)await signInAnonymously(auth);
  await prove('support_submit',{...consent,category:d.category,message:d.message});
  form.reset();msg('تم إرسال الطلب بنجاح. يمكنك متابعة الرد من هذه المتصفحة.');
 });};
 $('access-close').onclick=()=>{closeDialog();if(linkPending){linkPending=false;history.replaceState(null,'','/');}};
 $('access-dialog').addEventListener('cancel',()=>{if(linkPending){linkPending=false;history.replaceState(null,'','/');}});
 $('privacy-open').onclick=openPrivacy;
 for(const b of document.querySelectorAll('[data-privacy]'))b.onclick=openPrivacy;
 $('privacy-close').onclick=()=>$('privacy-dialog').close();
 await auth.authStateReady();
 if(isSignInWithEmailLink(auth,location.href)){
  linkPending=true;let e='';try{e=normalizeEmail(localStorage.getItem('xmood-email-link'));}catch{}
  $('confirm-email').value=e;show('access-link',tr().login);
 }else if(auth.currentUser){await run(enterIdentity);}
 // Explicit flows finish their own transitions. Do not auto-admit a guest
 // before the profile and privacy consent have been submitted.
 onAuthStateChanged(auth,u=>{if(!u&&!busy){void clearSession();$('auth-profile').hidden=true;$('auth-public').hidden=false;}});
}
boot().catch(e=>msg(errorText(e)));
