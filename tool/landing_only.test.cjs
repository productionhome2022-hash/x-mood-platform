'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {build,mapping,hosting,root}=require('../scripts/landing-only/build.cjs'),{verify}=require('../scripts/landing-only/verify.cjs');
function fixture(fn){const out=fs.mkdtempSync(path.join(os.tmpdir(),'xmood-landing-artifact-'));try{build(out);return fn(out);}finally{fs.rmSync(out,{recursive:true,force:true});}}
const read=name=>fs.readFileSync(path.join(root,'scripts/landing-only',name),'utf8');
test('exact static artifact, actual project/site, no auth SDK, full app or service route, explicit NOT_RUN evidence',()=>fixture(out=>{const r=verify(out);assert.equal(r.actualProjectId,'mawda-app-2026');assert.equal(r.site,'https://x-mood-platform.web.app/');assert.equal(r.releaseAuthorized,false);assert.equal(r.actualDeviceAcceptance,'NOT_RUN');assert.equal(r.actualLiveRouteDenial,'NOT_RUN');assert.equal(r.approvedNativeCinematicAssetAcceptance,'OWNER_APPROVED_TEMPORARY_NATIVE_RESOLUTION_ONLY');assert.equal(r.finalFullHd4kRequirementRemains,true);assert.equal(r.mobileLandingCinematic,'NONE_PER_APPROVED_REFERENCE');assert.equal(r.files.length,15);assert.ok(!hosting.hosting.rewrites);assert.equal(hosting.hosting.target,'branded');assert.equal(hosting.hosting.public,'site');for(const file of Object.keys(mapping))assert.doesNotMatch(file,/firebase|flutter|auth|main\.dart|\.wasm|functions|storage|scenes\/mobile/i);}));
test('unknown injected files and modified bytes are refused',()=>fixture(out=>{fs.writeFileSync(path.join(out,'site','main.dart.js'),'old app');assert.throws(()=>verify(out));fs.unlinkSync(path.join(out,'site','main.dart.js'));fs.appendFileSync(path.join(out,'site','landing.js'),'modified');assert.throws(()=>verify(out));}));
test('malformed receipt or broad hosting rewrite cannot pass',()=>fixture(out=>{const f=path.join(out,'hosting.json');fs.writeFileSync(f,JSON.stringify({hosting:{target:'branded',public:'site',rewrites:[{source:'**',destination:'/index.html'}]}}));assert.throws(()=>verify(out));}));
test('reference layout renders both auth types without credential collection or backend routes',()=>{const html=read('index.html'),js=read('landing.js'),css=read('landing.css');assert.match(html,/id="install"/);assert.match(html,/type="email" disabled/);assert.match(html,/type="password" disabled/);for(const item of ['desktop-auth','mobile-auth','language-panel','apps-panel','desktop-values','brand-wordmark','mobile-exit'])assert.ok(html.includes(item));for(const item of ['google','secureEmail','emailLink','register','guest','privacy','support'])assert.ok(html.includes(`data-copy="${item}"`));assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/scope-note|data-copy="unavailable"|data-action="home"|class="nav-icon"/);assert.match(html,/class="mobile-exit" disabled/);assert.match(css,/safe-area-inset-top/);assert.match(css,/brand-mood,\.brand-platform\{[^}]*height:var\(--word-height\)/);assert.doesNotMatch(html+js,/<form\b|firebase|cloudfunctions|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|window\.open\(/i);for(const id of ['pwa','android','ios','install'])assert.ok(html.includes('id="'+id+'"'));assert.doesNotMatch(css,/\/scenes\/mobile/);assert.match(css,/background-size:contain/);assert.match(js,/dataset\.theme=theme\.value==='light'\?'light':'dark'/);});
test('worker accepts exact same-origin GET allowlist only; unknown, mobile cinematic, cross-origin, API and writes return 404',async()=>{const vm=require('node:vm');let handler;const responses=[];const context={self:{location:{origin:'https://x-mood-platform.web.app'},addEventListener:(name,fn)=>{assert.equal(name,'fetch');handler=fn;}},Response,URL,Set,fetch:async(req)=>{responses.push(req.url);return new Response('asset');}};vm.runInNewContext(read('landing-worker.js'),context);async function invoke(url,method='GET'){let promise;handler({request:{url,method},respondWith:p=>promise=Promise.resolve(p)});return (await promise).status;}for(const p of ['/','/manifest.json','/landing.css','/scenes/desktop-light.png','/scenes/desktop-dark.png'])assert.equal(await invoke('https://x-mood-platform.web.app'+p),200);for(const [u,m]of [['https://x-mood-platform.web.app/scenes/mobile-light.png','GET'],['https://x-mood-platform.web.app/scenes/mobile-dark.png','GET'],['https://x-mood-platform.web.app/api/account','GET'],['https://x-mood-platform.web.app/main.dart.js','GET'],['https://x-mood-platform.web.app/__/auth/handler','GET'],['https://x-mood-platform.web.app/','POST'],['https://identitytoolkit.googleapis.com/v1/accounts','GET'],['https://x-mood-platform.web.app/?token=fixture','GET']])assert.equal(await invoke(u,m),404);assert.equal(responses.length,5);});

test('PWA shell and all entry routes use the approved dark chrome, not the old blue system tint',()=>{const path=require('node:path'),fs=require('node:fs');const root=path.resolve(__dirname,'..');const file=p=>fs.readFileSync(path.join(root,p),'utf8');const manifest=JSON.parse(file('web/manifest.json'));assert.equal(manifest.theme_color.toLowerCase(),'#0a0e20');assert.equal(manifest.background_color.toLowerCase(),'#0a0e20');assert.equal(manifest.display,'standalone');for(const p of ['web/index.html','web/offline.html','scripts/landing-only/index.html'])assert.match(file(p),/<meta name="theme-color" content="#0a0e20">/i);for(const p of ['web/index.html','scripts/landing-only/index.html']){assert.match(file(p),/viewport-fit=cover/);assert.match(file(p),/apple-mobile-web-app-status-bar-style" content="black-translucent"/);}assert.match(file('scripts/landing-only/landing.css'),/@media \(display-mode:standalone\)/);assert.match(file('scripts/landing-only/landing.css'),/safe-area-inset-bottom,0px/);});


test('native entry clicks on the landing source show only constitutional status in all languages and PWA remains real install guidance',async()=>{
  const vm=require('node:vm');
  class Element {
    constructor(){this.dataset={};this.handlers={};this.attributes={};this.value='auto';this.hidden=true;this.options=[{text:'Auto'}];this.selectedIndex=0;}
    addEventListener(name,fn){this.handlers[name]=fn;}
    setAttribute(name,value){this.attributes[name]=value;}
    async activate(name='click'){await this.handlers[name]();}
  }
  const elements=new Map();const get=key=>{if(!elements.has(key))elements.set(key,new Element());return elements.get(key);};
  let requests=0;
  const XMoodInstall={instructions:()=> 'android-menu',hasPrompt:()=>false,requestInstall:async()=>{requests++;return 'android-menu';}};
  vm.runInNewContext(read('landing.js'),{
    document:{querySelector:get,getElementById:id=>get('#'+id),querySelectorAll:()=>[],documentElement:{dataset:{}}},
    window:{XMoodInstall,matchMedia:()=>({matches:false}),addEventListener:()=>{}},
    navigator:{language:'ar'},localStorage:{getItem:()=>null,setItem:()=>{}},clearTimeout:()=>{},setTimeout:()=>1,
  });
  const notices={ar:'قريباً، سيتم تفعيل الخدمة',en:'This service will be available soon.',es:'Este servicio estará disponible pronto.',fr:'Ce service sera bientôt disponible.'};
  for(const [lang,notice] of Object.entries(notices)){
    get('#language').value=lang;await get('#language').activate('change');
    for(const id of ['android','ios']){await get('#'+id).activate();assert.equal(get('#status').textContent,notice);assert.equal(get('#status').hidden,false);}
  }
  assert.equal(requests,0,'native frozen entries must not launch install or provider');
  await get('#pwa').activate();await get('#install').activate();assert.equal(requests,2);
});

test('official brand derivatives preserve exact original identity and existing public URLs with early loading',()=>fixture(out=>{
 const meta=JSON.parse(read('brand/derivatives.json'));
 const html=read('index.html'),css=read('landing.css');
 assert.equal(meta.sourceAssetsUnchanged,true);
 const publicFiles=['brand/logo.png','brand/wordmark.png'];
 assert.equal(meta.derivatives.length,publicFiles.length);
 const {sha256}=require('../scripts/landing-only/build.cjs');
 for(const [i,row] of meta.derivatives.entries()){
  const original=fs.readFileSync(path.join(root,row.sourcePath));
  const compressed=fs.readFileSync(path.join(out,'site',publicFiles[i]));
  assert.equal(sha256(original),row.sourceSha256);
  assert.equal(sha256(compressed),row.outputSha256);
  assert.ok(compressed.length<original.length/2);
  assert.equal(mapping[publicFiles[i]],row.outputPath);
  const marker='<link rel="preload" as="image" href="/'+publicFiles[i]+'" fetchpriority="high">';
  assert.equal(html.split(marker).length,2);
  assert.ok(html.indexOf(marker)<html.indexOf('rel="stylesheet"'));
 }
 assert.match(html,/<img src="\/brand\/logo\.png" alt="" width="264" height="176" fetchpriority="high" decoding="async">/);
 assert.match(css,/\.brand-mood\{width:calc\(var\(--word-height\)\*1228\/227\);background-size:auto 100%;background-position:left center\}/);
 assert.match(css,/\.brand-platform\{width:calc\(var\(--word-height\)\*796\/81\);background-size:auto 100%;background-position:right center\}/);
 assert.equal(verify(out).files.length,15);
}));
