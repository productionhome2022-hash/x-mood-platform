import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const out=path.resolve(process.argv[2]||'/tmp/xmood-authority-artifact');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c)};
const raw=await fs.readFile(path.join(here,'predecessor-scope.json'));
need(hash(raw)==='2d0cdc41f83fe7a6d6e5b55f7a7a229eb5db6e5a7e966cf70f89571acded0ad1','PREDECESSOR_SCOPE');
const prior=JSON.parse(raw);
await fs.mkdir(out,{recursive:false});const site=path.join(out,'site');await fs.mkdir(site);
for(const [name,want] of Object.entries(prior.files)){
 need(/^[a-zA-Z0-9_./-]+$/.test(name)&&!name.split('/').includes('..'),'PATH');
 let b;
 if(process.env.XMOOD_PREDECESSOR_DIR)b=await fs.readFile(path.join(process.env.XMOOD_PREDECESSOR_DIR,name));
 else {const r=await fetch('https://x-mood-platform.web.app/'+(name==='index.html'?'':name),{redirect:'error',cache:'no-store'});need(r.ok,'FETCH:'+name);b=Buffer.from(await r.arrayBuffer());}
 need(hash(b)===want,'PREDECESSOR_BYTES:'+name);
 const dest=path.join(site,name);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,b);
}
let html=await fs.readFile(path.join(site,'index.html'),'utf8');
const replace=(a,b)=>{need(html.split(a).length===2,'ANCHOR:'+a.slice(0,35));html=html.replace(a,b);};
const start=html.indexOf('<form class="desktop-auth"'), end=html.indexOf('<section class="language-panel',start);
need(start>=0&&end>start,'AUTH_SECTION');
const buttons='<div class="access-buttons">'+
 '<button id="google-open" class="google-action" type="button"><svg class="icon google"><use href="#i-google"/></svg><span data-copy="google">الدخول باستخدام Google</span></button>'+
 '<button id="email-open" class="action-gradient secure-email" type="button"><svg class="icon mail-icon"><use href="#i-mail"/></svg><span data-copy="secureEmail">تسجيل الدخول بالبريد الإلكتروني</span></button>'+
 '<button id="password-open" class="text-action" type="button" data-copy="login">الدخول بكلمة المرور</button>'+
 '<button id="register-open" class="action-gradient register" type="button"><svg class="icon add-icon"><use href="#i-add"/></svg><span data-copy="register">إنشاء حساب جديد</span></button>'+
 '<button id="guest-open" class="action-gradient guest" type="button"><svg class="icon guest-icon"><use href="#i-guest"/></svg><span data-copy="guest">الدخول كضيف</span></button></div></section>\n';
html=html.slice(0,start)+buttons+html.slice(end);
const ps=html.indexOf('<section id="auth-profile"'),pe=html.indexOf('<p id="status"',ps);
need(ps>=0&&pe>ps,'PROFILE_SECTION');
html=html.slice(0,ps)+await fs.readFile(path.join(here,'panels.html'),'utf8')+'\n '+html.slice(pe);
replace('class="framed" type="button" data-unavailable><svg class="icon teal"','class="framed" id="privacy-open" type="button"><svg class="icon teal"');
replace('class="framed" type="button" data-unavailable><svg class="icon cyan"><use href="#i-support"','class="framed" id="support-open" type="button"><svg class="icon cyan"><use href="#i-support"');
const dart=await fs.readFile(path.join(root,'lib/privacy_policy.dart'),'utf8');
const notice=dart.match(/const x_moodPrivacyNoticeArabic = '''([\s\S]*?)''';/)?.[1];
need(notice&&notice.length>1000,'PRIVACY_NOTICE');
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
replace('<pre id="privacy-notice"></pre>','<pre id="privacy-notice">'+esc(notice)+'</pre>');
await fs.writeFile(path.join(site,'index.html'),html);
await build({entryPoints:[path.join(here,'client.mjs')],outfile:path.join(site,'auth-client.js'),bundle:true,platform:'browser',format:'iife',minify:true,legalComments:'eof'});
const css=await fs.readFile(path.join(site,'auth.css'),'utf8');
await fs.writeFile(path.join(site,'auth.css'),css+'\n'+await fs.readFile(path.join(here,'access.css'),'utf8'));
let worker=await fs.readFile(path.join(site,'landing-worker.js'),'utf8');
const anchor=' if(auth){e.respondWith(fetch(e.request));return;}';
need(worker.includes(anchor),'WORKER_ANCHOR');
worker=worker.replace(anchor,
 " const access=u.origin==='https://wlhgbskmmrqlhcksomwm.supabase.co'&&u.pathname==='/functions/v1/xmood-access-v1'&&e.request.method==='POST';\n"+
 " const oauth=e.request.method==='GET'&&((u.origin==='https://mawda-app-2026.firebaseapp.com'&&u.pathname.startsWith('/__/auth/'))||u.origin==='https://apis.google.com');\n"+anchor.replace('if(auth)','if(auth||access||oauth)'));
await fs.writeFile(path.join(site,'landing-worker.js'),worker);
const config=JSON.parse(await fs.readFile(path.join(here,'predecessor-hosting.json'),'utf8'));
for(const r of config.hosting.headers)for(const h of r.headers)if(h.key==='Content-Security-Policy'&&h.value.includes('identitytoolkit.googleapis.com')){
 h.value=h.value.replace("script-src 'self'","script-src 'self' https://apis.google.com")
 .replace("connect-src 'self'","connect-src 'self' https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/xmood-access-v1 https://mawda-app-2026.firebaseapp.com https://apis.google.com")
 .replace("frame-src ","frame-src https://mawda-app-2026.firebaseapp.com https://accounts.google.com ");
}
const hosting=JSON.stringify(config,null,2)+'\n';await fs.writeFile(path.join(out,'hosting.json'),hosting);
const manifest={scope:'FIREBASE_SUPABASE_ACCESS_V1',sourceSha:process.env.GITHUB_SHA||null,
 predecessorManifestSha256:hash(raw),changedFiles:['index.html','auth-client.js','auth.css','landing-worker.js'],platformAdmission:'SUPABASE_DEVICE_BOUND',ownerPrivileges:'DEVICE_AND_TOTP_REQUIRED',files:{}};
async function walk(rel=''){for(const e of await fs.readdir(path.join(site,rel),{withFileTypes:true})){
 const n=path.join(rel,e.name);if(e.isDirectory())await walk(n);else{need(e.isFile(),'FILE');manifest.files[n]=hash(await fs.readFile(path.join(site,n)));}}}
await walk();manifest.hostingSha256=hash(hosting);
await fs.writeFile(path.join(out,'scope.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({scope:manifest.scope,files:Object.keys(manifest.files).length,manifestSha256:hash(await fs.readFile(path.join(out,'scope.json')))}));
