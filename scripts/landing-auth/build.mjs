import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const here=path.dirname(fileURLToPath(import.meta.url));
const hashes=JSON.parse(await fs.readFile(path.join(here,'predecessor-files.json'),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const must=(ok,code)=>{if(!ok)throw Error(code);};
const out=path.resolve(process.argv[2]||'/tmp/xmood-auth-artifact');
const snapshot=process.env.XMOOD_PREDECESSOR_DIR;
await fs.mkdir(out,{recursive:false});
await fs.mkdir(path.join(out,'site'));
for(const [file,hash] of Object.entries(hashes)){
 must(/^[a-zA-Z0-9_./-]+$/.test(file)&&!file.split('/').includes('..'),'UNSAFE_PATH');
 let bytes;
 if(snapshot)bytes=await fs.readFile(path.join(snapshot,file));
 else{
  const r=await fetch('https://x-mood-platform.web.app/'+(file==='index.html'?'':file),{redirect:'error',cache:'no-store'});
  must(r.ok,'PREDECESSOR_FETCH_FAILED:'+file);bytes=Buffer.from(await r.arrayBuffer());
 }
 must(sha(bytes)===hash,'PREDECESSOR_BYTES_MISMATCH:'+file);
 const dest=path.join(out,'site',file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,bytes);
}
const site=path.join(out,'site');
let html=await fs.readFile(path.join(site,'index.html'),'utf8');
function replaceOnce(s,a,b){must(s.split(a).length===2,'HTML_ANCHOR_MISMATCH:'+a.slice(0,50));return s.replace(a,b);}
html=replaceOnce(html,html.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0] || 'MISSING_CSP','');
html=replaceOnce(html,'<script src="/landing.js" defer></script>','<script src="/landing.js" defer></script><script src="/auth-client.js" defer></script><link rel="stylesheet" href="/auth.css">');
html=replaceOnce(html,'<section class="landing-column" aria-label="Account and installation">','<section class="landing-column" id="auth-public" aria-label="Account and installation">');
const start=html.indexOf('<div class="desktop-auth">'),end=html.indexOf('<div class="mobile-auth">',start);
must(start>=0&&end>start,'DESKTOP_FORM_ANCHOR');
const form=`<form class="desktop-auth" id="desktop-login">
 <label class="auth-field"><svg class="icon mail-icon"><use href="#i-mail"/></svg><input id="login-email" type="email" autocomplete="username" required data-placeholder="email" aria-label="البريد الإلكتروني"></label>
 <label class="auth-field"><svg class="icon lock-icon"><use href="#i-lock"/></svg><input id="login-password" type="password" autocomplete="current-password" required data-placeholder="password" aria-label="كلمة المرور"><svg class="icon eye"><use href="#i-eye"/></svg></label>
 <div class="remember-row"><label><input id="remember-login" type="checkbox"><span data-copy="remember">تذكرني</span></label><button id="reset-password" class="text-action" type="button" data-copy="forgot">نسيت كلمة المرور؟</button></div>
 <button class="action-gradient" type="submit"><svg class="icon shield-icon"><use href="#i-shield"/></svg><span data-copy="login">الدخول الآمن</span></button></form>`;
html=html.slice(0,start)+form+html.slice(end);
html=replaceOnce(html,'class="action-gradient secure-email" type="button" data-unavailable','class="action-gradient secure-email" type="button" id="email-link-open"');
html=replaceOnce(html,'<p id="status" role="status"',`<section id="auth-profile" class="framed auth-panel" hidden>
 <h2 data-auth-copy="profile">بيانات المصادقة</h2>
 <p id="profile-email" dir="auto"></p><p><span>Firebase UID</span>: <bdi id="profile-uid"></bdi></p>
 <p id="profile-state" role="status"></p>
 <button id="verify-email" type="button" data-auth-copy="verifyButton">إرسال رسالة التحقق</button>
 <button id="refresh-email" type="button" data-auth-copy="refresh">تحديث حالة البريد</button>
 <button id="profile-logout" type="button" data-auth-copy="logout">تسجيل الخروج</button></section>
 <dialog id="email-dialog"><form id="email-link-form">
 <label for="link-email" data-copy="email">البريد الإلكتروني</label>
 <input id="link-email" type="email" autocomplete="email" required>
 <button id="email-link-submit" type="submit" data-auth-copy="send">إرسال رابط الدخول</button>
 <button id="email-link-cancel" type="button" data-auth-copy="cancel">إلغاء</button>
 </form></dialog><p id="auth-result" role="status" aria-live="polite" hidden></p>
 <p id="status" role="status"`);
await fs.writeFile(path.join(site,'index.html'),html);
await fs.writeFile(path.join(site,'auth.css'),'[hidden]{display:none!important} #auth-profile,#email-dialog{padding:1rem;overflow-wrap:anywhere} #email-dialog input,#email-dialog button{margin:.4rem} #auth-result{position:relative;z-index:4;padding:.6rem} #auth-profile{min-width:0}\n');
await build({entryPoints:[path.join(here,'client.mjs')],outfile:path.join(site,'auth-client.js'),bundle:true,platform:'browser',format:'iife',minify:true,legalComments:'eof'});
let landing=await fs.readFile(path.join(site,'landing.js'),'utf8');
landing+=`\nif('serviceWorker' in navigator){let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloaded){reloaded=true;location.reload();}});}\n`;
await fs.writeFile(path.join(site,'landing.js'),landing);
const allowed=Object.keys(hashes).map(p=>'/'+p).concat(['/','/auth.css','/auth-client.js','/__/firebase/init.json']);
const worker=`'use strict';
const paths=new Set(${JSON.stringify(allowed)});
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 const auth=(u.origin==='https://identitytoolkit.googleapis.com'&&(u.pathname.startsWith('/v1/')||u.pathname==='/v2/recaptchaConfig'))||
 (u.origin==='https://securetoken.googleapis.com'&&u.pathname==='/v1/token')||
 (['https://www.google.com','https://www.gstatic.com','https://recaptcha.google.com'].includes(u.origin)&&u.pathname.startsWith('/recaptcha/'));
 if(auth){e.respondWith(fetch(e.request));return;}
 const link=u.pathname==='/'&&e.request.mode==='navigate'&&u.searchParams.get('mode')==='signIn'&&u.searchParams.has('oobCode');
 if(u.origin!==self.location.origin||e.request.method!=='GET'||!paths.has(u.pathname)||(u.search&&!link)){
  e.respondWith(new Response('Unavailable',{status:404,headers:{'Content-Type':'text/plain'}}));return;
 }
 e.respondWith(fetch(e.request,{cache:'no-store',redirect:'error'}));
});
`;
await fs.writeFile(path.join(site,'landing-worker.js'),worker);
const base=require('../landing-only/build.cjs').hosting;
const config=structuredClone(base);
const header=config.hosting.headers[0].headers;
const authCsp="default-src 'none'; script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; style-src 'self'; img-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; manifest-src 'self'; worker-src 'self'; connect-src 'self' https://identitytoolkit.googleapis.com/v1/ https://identitytoolkit.googleapis.com/v2/recaptchaConfig https://securetoken.googleapis.com/v1/ https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const identity=require('../../tool/security_identity_proof/assemble.cjs').headers;
const appcheck=require('../app-check-proof/build.cjs').hosting.hosting.headers.slice(1);
config.hosting.headers.push(...appcheck,...identity,
 {source:'/',headers:[{key:'Content-Security-Policy',value:authCsp}]},
 {source:'/index.html',headers:[{key:'Content-Security-Policy',value:authCsp}]});
await fs.writeFile(path.join(out,'hosting.json'),JSON.stringify(config,null,2)+'\n');
const changes=['index.html','landing.js','landing-worker.js','auth-client.js','auth.css'];
const manifest={scope:'EMAIL_AUTH_BASIC_PROFILE_ONLY',sourceSha:process.env.GITHUB_SHA||null,predecessorManifestSha256:sha(await fs.readFile(path.join(here,'predecessor-files.json'))),changedFiles:changes,platformAdmission:'NOT_GRANTED',ownerPrivileges:'NOT_GRANTED',files:{}};
async function walk(dir,rel=''){for(const entry of await fs.readdir(dir,{withFileTypes:true})){const n=path.join(rel,entry.name),p=path.join(dir,entry.name);if(entry.isDirectory())await walk(p,n);else{must(entry.isFile(),'UNSAFE_OUTPUT');manifest.files[n]=sha(await fs.readFile(p));}}}
await walk(site);
manifest.hostingSha256=sha(await fs.readFile(path.join(out,'hosting.json')));
await fs.writeFile(path.join(out,'scope.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({scope:manifest.scope,files:Object.keys(manifest.files).length,manifestSha256:sha(await fs.readFile(path.join(out,'scope.json')))}));
