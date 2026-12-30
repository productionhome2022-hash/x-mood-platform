/* Exact no-data, one-shot production-origin proof. No Firebase Auth,
 * database, Storage, Functions, Supabase SDKs, provider OAuth or debug token. */
import {initializeApp,deleteApp} from './firebase-app.js';
import {initializeAppCheck,ReCaptchaEnterpriseProvider,getToken} from './firebase-app-check.js';
import {IDENTITY,verifyFirebaseAppCheckToken} from './verified-callable-boundary.mjs';
import {createGoogleFirebaseKeyResolver} from './google-firebase-public-keys.mjs';
import {PUBLIC_CONFIG,RECAPTCHA_SITE_KEY} from './provider-config.mjs';
const PATH='/security-appcheck-proof.html';
const status=document.getElementById('status'),button=document.getElementById('start');
const codes={READY:'جاهز. اضغط للبدء مرة واحدة.',ORIGIN_DENIED:'هذا الاختبار يعمل حصراً على النطاق الرسمي.',DEBUG_DENIED:'أوقف اختبار التطبيق التجريبي؛ لا تُقبل رموز التصحيح.',STARTED:'جارٍ التحقق من هوية التطبيق لدى Google...',VERIFIED_APP_ONLY:'نجح التحقق من هوية التطبيق فقط. لم تتم مصادقة أي حساب أو قراءة بيانات.',FAILED:'تعذر إثبات هوية التطبيق. لم تُفتح أي صلاحية.'};
function report(code){document.documentElement.dataset.xmoodAppCheckProof=code;status.textContent=codes[code];}
function exactOrigin(){return location.origin===IDENTITY.brandedOrigin&&location.pathname===PATH&&location.search===''&&location.hash===''&&window.top===window.self&&isSecureContext;}
let started=false;
if(!exactOrigin())report('ORIGIN_DENIED');
else if(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==undefined)report('DEBUG_DENIED');
else{report('READY');button.disabled=false;button.addEventListener('click',run,{once:true});}
async function run(){
 if(started||!exactOrigin()||globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==undefined)return;
 started=true;button.disabled=true;report('STARTED');let app,timer;
 try{
  if(PUBLIC_CONFIG.projectId!==IDENTITY.projectId||PUBLIC_CONFIG.appId!==IDENTITY.webAppId||typeof PUBLIC_CONFIG.apiKey!=='string'||typeof RECAPTCHA_SITE_KEY!=='string')throw Error('configuration');
  app=initializeApp(PUBLIC_CONFIG,'xmood-security-proof');
  const appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),isTokenAutoRefreshEnabled:false});
  const resolver=createGoogleFirebaseKeyResolver();
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),25000)});
  const proof=await Promise.race([(async()=>{const {token}=await getToken(appCheck,true);return await verifyFirebaseAppCheckToken({appCheckToken:token,resolveTrustedPublicKey:resolver});})(),timeout]);
  if(proof.appAuthenticityVerified!==true||proof.appId!==IDENTITY.webAppId||!exactOrigin())throw Error('verification');
  report('VERIFIED_APP_ONLY');
 }catch{report('FAILED');}finally{clearTimeout(timer);if(app)await deleteApp(app).catch(()=>undefined);}
}
