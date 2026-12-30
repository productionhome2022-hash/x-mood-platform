'use strict';
// Isolated browser install UI/bridge verification. Native OS install is NOT_RUN.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const os=require('node:os');
const out=path.resolve(process.argv[2]),config=JSON.parse(fs.readFileSync(path.join(out,'hosting.json'),'utf8'));
const headers=Object.fromEntries(config.hosting.headers[0].headers.map(x=>[x.key,x.value]));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/manifest+json','.png':'image/png'};
const server=http.createServer((req,res)=>{const file=path.resolve(out,'site',req.url==='/'?'index.html':req.url.slice(1));if(!file.startsWith(path.join(out,'site')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404,headers);res.end();return;}res.writeHead(200,{...headers,'Content-Type':types[path.extname(file)]});res.end(fs.readFileSync(file));});
(async()=>{
 let context,ios;const profileRoot=fs.mkdtempSync(path.join(os.tmpdir(),'xmood-install-browser-'));try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 // Chrome blocks native PWA installation in incognito, including Playwright's
 // ephemeral newContext(). Test a clean, non-incognito persistent profile.
 // It is isolated to loopback and deleted after the test.
 context=await chromium.launchPersistentContext(path.join(profileRoot,'android'),{channel:'chrome',headless:true,viewport:{width:393,height:873},userAgent:'Mozilla/5.0 (Linux; Android 15; Infinix X6852) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',isMobile:true,hasTouch:true});
 await context.addInitScript(()=>{
   window.permissionRequests=0;
   if(window.Notification){const original=Notification.requestPermission;Notification.requestPermission=(...args)=>{window.permissionRequests++;return original.apply(Notification,args);};}
   Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:()=>new Promise(r=>window.resolveProbe=r)});
   // The test checks fallback without an event, then injects a fixture event.
   // Browser installability is separately checked using DevTools.
   window.addEventListener('beforeinstallprompt',e=>{if(e.isTrusted)e.stopImmediatePropagation();},true);
 });
 const page=await context.newPage(),violations=[];
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(violations.push(r.request().url()),r.abort()));
 page.on('pageerror',e=>violations.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy/i.test(m.text()))violations.push(m.text());});
 await page.goto(origin+'/');await page.locator('[data-lang=en]').click();
 await page.locator('#install').click();
 assert.match(await page.locator('#install-help').innerText(),/Install app or Add to Home Screen/);
 await page.waitForTimeout(5100);assert.equal(await page.locator('#install-help').isVisible(),true);
 assert.equal(await page.evaluate(()=>window.permissionRequests),0);
 await page.evaluate(()=>{
   window.testPromptCalls=0;
   const event=new Event('beforeinstallprompt',{cancelable:true});
   const userChoice=new Promise(r=>window.finishChoice=r);
   Object.assign(event,{prompt:()=>{window.testPromptCalls++;return Promise.resolve();},userChoice});
   window.dispatchEvent(event);
 });
 assert.equal(await page.evaluate(()=>window.XMoodInstall.hasPrompt()),true,'prompt must be available before slow installed-state probe');
 await page.locator('#pwa').click();assert.equal(await page.evaluate(()=>window.testPromptCalls),1);
 assert.equal(await page.locator('#install').isDisabled(),true);
 await page.evaluate(()=>{window.finishChoice({outcome:'accepted'});window.resolveProbe([]);});
 await page.waitForFunction(()=>document.querySelector('#install-help').textContent.includes('Installation requested'));
 await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
 await page.waitForFunction(()=>document.querySelector('#install-help').textContent.includes('already installed'));
 assert.equal(await page.evaluate(()=>window.XMoodInstall.hasPrompt()),false);
 await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,no)=>setTimeout(()=>no(Error('service worker activation timeout')),12000))]));
 const cdp=await context.newCDPSession(page);
 const info=await cdp.send('Page.getAppManifest');assert.equal(info.errors.filter(e=>e.critical).length,0);
 const installability=await cdp.send('Page.getInstallabilityErrors');
 assert.deepEqual(installability.installabilityErrors,[]);
 assert.deepEqual(violations,[]);
 console.log('Android-emulated genuine Chromium installability errors: 0; synthetic prompt race/acceptance/double click + persistent manual guidance PASS');
 await context.close();context=null;
 ios=await chromium.launchPersistentContext(path.join(profileRoot,'ios'),{channel:'chrome',headless:true,viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',isMobile:true,hasTouch:true});
 await ios.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(violations.push(r.request().url()),r.abort()));
 await ios.addInitScript(()=>window.addEventListener('beforeinstallprompt',e=>{if(e.isTrusted)e.stopImmediatePropagation();},true));
 const ipage=await ios.newPage();ipage.on('pageerror',e=>violations.push(e.message));await ipage.goto(origin+'/');await ipage.locator('[data-lang=en]').click();await ipage.locator('#install').click();assert.match(await ipage.locator('#install-help').innerText(),/Safari.*Add to Home Screen.*Open as Web App/);
 assert.deepEqual(violations,[]);
 await ios.close();ios=null;
 console.log('iOS guidance with emulated UA PASS; actual device installation, Safari native API and live release NOT_RUN');
 }finally{if(context)await context.close();if(ios)await ios.close();server.close();fs.rmSync(profileRoot,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
