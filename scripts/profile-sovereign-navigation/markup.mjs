export function profileMarkup(html){
 const need=(v,m)=>{if(!v)throw Error(m)};
 const replace=(a,b)=>{need(html.split(a).length===2,'ANCHOR '+a.slice(0,50));html=html.replace(a,b)};
 const start=html.indexOf('<section id="auth-profile"'),end=html.indexOf('<dialog id="access-dialog"',start);
 need(start>=0&&end>start,'PROFILE_ANCHOR');
 html=html.slice(0,start)+`<section id="auth-profile" class="framed auth-panel" hidden>
 <h2 data-ui="profile">الملف الشخصي</h2>
 <p id="account-name" dir="auto"></p><p id="account-id" dir="ltr"></p><p id="account-kind"></p>
 <button id="personal-open" class="action-gradient" type="button">Personal Control Panel</button>
 </section>
 `+html.slice(end);
 replace('<p id="access-message" role="status" aria-live="polite"></p>',`<p id="access-message" role="status" aria-live="polite"></p>
 <section id="access-personal" hidden>
  <dl id="personal-details"></dl>
  <button id="owner-panel-open" class="action-gradient" type="button" hidden>Super Owner Sovereign Command &amp; Control Center</button>
  <button id="mfa-open" class="text-action" type="button" hidden data-ui="security">المصادقة بخطوتين</button>
  <button id="account-logout" class="text-action" type="button" data-ui="logout">تسجيل الخروج</button>
  <button id="personal-back" class="text-action" type="button" data-ui="close">إغلاق</button>
 </section>
 <section id="access-owner" hidden>
  <button id="owner-devices" class="action-gradient" type="button">Trusted Devices</button>
  <button id="owner-members" class="action-gradient" type="button">Member Management</button>
  <button id="owner-support" class="action-gradient" type="button">Support &amp; Complaints</button>
  <button id="owner-back" class="text-action" type="button">Personal Control Panel</button>
 </section>`);
 replace('  <button id="owner-members" type="button" class="action-gradient">إدارة الأعضاء</button>','');
 replace('  <button id="owner-support" type="button" class="action-gradient">طلبات الدعم والشكاوى</button>','');
 return html;
}
