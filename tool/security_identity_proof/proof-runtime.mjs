/* Source-only page runtime. Build supplies a verified public config and
 * pinned operator verification JWK, never a private key or owner identity.
 * No automatic sign-in; callback is kept in memory and removed from URL.
 */
import {PUBLIC_CONFIG,RECAPTCHA_SITE_KEY,PROOF_VERIFICATION_PUBLIC_JWK,PROOF_RELEASE_ENABLED} from './provider-config.mjs';
import {PROOF_PAGE,PROJECT_ID,APP_ID,createExistingOwnerEmailProof} from './owner-email-link-flow.mjs';
import {createSealedOwnerProofAdmission} from './sealed-owner-proof-grant.mjs';
const endpoint='https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/firebase-identity-proof';
const status=document.getElementById('status'),form=document.getElementById('proof-form'),email=document.getElementById('email'),
grant=document.getElementById('grant'),button=document.getElementById('submit'),instructions=document.getElementById('instructions');
const safeFailure='تعذر إكمال التحقق الموثوق. لم تُمنح أي صلاحية لدخول المنصة.';
const u=new URL(location.href),page=new URL(PROOF_PAGE);
const callback=u.searchParams.has('oobCode')?u.href:null;
// Strip sensitive action code before SDK imports or user interaction.
if(u.origin===page.origin&&u.pathname===page.pathname&&(u.search||u.hash)){
 history.replaceState(null,'',page.pathname);
}
function display(s){status.textContent=s}
async function initialize(){
 if(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN===true||typeof globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN==='string')throw Error('UNAVAILABLE');
 if(PROOF_RELEASE_ENABLED!==true||!PUBLIC_CONFIG||PUBLIC_CONFIG.projectId!==PROJECT_ID||PUBLIC_CONFIG.appId!==APP_ID||
 !/^AIza[A-Za-z0-9_-]{35}$/.test(PUBLIC_CONFIG.apiKey??'')||!/^6[A-Za-z0-9_-]{20,100}$/.test(RECAPTCHA_SITE_KEY??'')||
 !PROOF_VERIFICATION_PUBLIC_JWK||u.origin!==page.origin||u.pathname!==page.pathname||u.hash||(!callback&&u.search))throw Error('UNAVAILABLE');
 // Local byte-verified official Firebase 11.10.0 bundles, no remote SDK.
 const [a,b,c]=await Promise.all([import('./firebase-app.js'),import('./firebase-auth.js'),import('./firebase-app-check.js')]);
 const app=a.initializeApp(PUBLIC_CONFIG,'xmood-owner-email-proof');
 // Distinct app and in-memory Auth: never mutate the normal app session.
 const auth=b.initializeAuth(app,{persistence:b.inMemoryPersistence});
 const appCheck=c.initializeAppCheck(app,{provider:new c.ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),isTokenAutoRefreshEnabled:false});
 const getAppCheckToken=async force=>(await c.getToken(appCheck,force)).token;
 const sdk={
 getAppCheckToken,sendSignInLinkToEmail:(email,settings)=>b.sendSignInLinkToEmail(auth,email,settings),
 isSignInWithEmailLink:link=>b.isSignInWithEmailLink(auth,link),parseActionCodeURL:b.parseActionCodeURL,
 signInWithEmailLink:(email,link)=>b.signInWithEmailLink(auth,email,link),
 getAdditionalUserInfo:b.getAdditionalUserInfo,getIdTokenResult:(user,force)=>user.getIdTokenResult(force),signOut:()=>b.signOut(auth),
 async proveGateway(user){
 if(auth.currentUser!==user)throw Error('UNAVAILABLE');
 const token=await user.getIdTokenResult(true),appToken=await getAppCheckToken(true);
 if(token.signInProvider!=='password'||auth.currentUser!==user)throw Error('UNAVAILABLE');
 const r=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
 referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000),
 headers:{Authorization:'Bearer '+token.token,'X-Firebase-AppCheck':appToken,'Content-Type':'application/json'},body:'{}'});
 if(r.url!==endpoint||r.redirected||r.status!==200||auth.currentUser!==user)throw Error('UNAVAILABLE');
 const v=await r.json();
 if(!v||Object.keys(v).sort().join(',')!=='accountRevocationChecked,accountTokenVerified,appAuthenticityVerified,platformAdmission,status'||
 v.accountRevocationChecked!==true||v.accountTokenVerified!==true||v.appAuthenticityVerified!==true||
 v.status!=='VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY'||v.platformAdmission!==false)throw Error('UNAVAILABLE');
 return {status:v.status,platformAdmission:false};
 }};
 const verifier=createSealedOwnerProofAdmission({verificationPublicJwk:PROOF_VERIFICATION_PUBLIC_JWK});
 const flow=createExistingOwnerEmailProof({sdk,authorize:verifier,apiKey:PUBLIC_CONFIG.apiKey,origin:page.origin});
 instructions.textContent=callback?'أدخل البريد نفسه وتصريح الاستكمال المستقل بعد التحقق من إعداد منع إنشاء الحساب.':'أدخل البريد والتصريح المعتمد لإرسال رابط تحقق إلى الحساب الموجود.';
 button.textContent=callback?'استكمال التحقق المحدود':'إرسال رابط البريد الآمن';
 email.disabled=false;grant.disabled=false;button.disabled=false;
 form.addEventListener('submit',async e=>{
 e.preventDefault();if(!e.isTrusted||button.disabled)return;
 button.disabled=true;const input={email:email.value,authorizationCode:grant.value,explicitUserAction:true};
 grant.value='';email.value='';display('جاري التحقق…');
 try{
 const result=callback?await flow.finish({...input,link:callback}):await flow.start(input);
 if(result.status==='LINK_SENT')display('تم طلب رابط البريد الآمن. افتحه من بريدك ثم استخدم تصريح الاستكمال الجديد.');
 else if(result.status==='VERIFIED_EXISTING_OWNER_IDENTITY_ONLY')display('نجح التحقق المحدود من هوية الحساب الموجود. لم تُمنح أي صلاحية لدخول المنصة.');
 else display(safeFailure);
 }catch{display(safeFailure)}
 finally{email.disabled=true;grant.disabled=true;button.disabled=true}
 });
}
initialize().catch(()=>display(safeFailure));
