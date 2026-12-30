'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.resolve(__dirname,'../web/install-prompt.js'),'utf8');
function fixture({ua='Mozilla/5.0 (Android 15)',standalone=false,probe}={}){
 const window=new EventTarget();
 const navigator={userAgent:ua,platform:'',standalone,getInstalledRelatedApps:probe||(()=>Promise.resolve([]))};
 Object.assign(window,{navigator,matchMedia:()=>({matches:standalone}),location:new URL('https://x-mood-platform.web.app/')});
 vm.runInNewContext(source,{window,navigator,Event,URL});
 function offer(prompt,userChoice){const e=new Event('beforeinstallprompt',{cancelable:true});Object.assign(e,{prompt,userChoice});window.dispatchEvent(e);assert.equal(e.defaultPrevented,true);}
 return {window,bridge:window.XMoodInstall,offer};
}
test('prompt captured immediately even while installed-app detection is unresolved; one browser prompt per click sequence',async()=>{
 let resolveProbe,resolveChoice,calls=0;
 const {bridge,offer}=fixture({probe:()=>new Promise(r=>resolveProbe=r)});
 const choice=new Promise(r=>resolveChoice=r);
 offer(()=>{calls++;return Promise.resolve();},choice);
 assert.equal(bridge.hasPrompt(),true);
 const a=bridge.requestInstall(),b=bridge.requestInstall();
 assert.equal(calls,1);
 assert.equal(a,b);
 resolveProbe([]);
 resolveChoice({outcome:'accepted'});
 assert.equal(await a,'accepted');
 assert.equal(bridge.hasPrompt(),false);
});
test('late installed detection cannot erase appinstalled; a later request never prompts again',async()=>{
 let resolveProbe;
 const {bridge,window}=fixture({probe:()=>new Promise(r=>resolveProbe=r)});
 window.dispatchEvent(new Event('appinstalled'));
 resolveProbe([]);
 assert.equal(await bridge.isInstalled(),true);
 assert.equal(await bridge.requestInstall(),'already-installed');
});
test('manual installation fallback for Android, Safari iOS, Mac, desktop and installed mode',async()=>{
 for(const [args,result] of [
  [{},'android-menu'],
  [{ua:'iPhone Safari'},'ios-safari'],
  [{ua:'iPhone CriOS Safari'},'ios-browser-share'],
  [{ua:'Macintosh Safari'},'mac-safari'],
  [{ua:'Chrome'},'desktop-menu'],
  [{standalone:true},'already-installed']]){
   const {bridge}=fixture(args);
   assert.equal(await bridge.requestInstall(),result);
 }
});
test('dismissed and rejected native prompt preserve accurate manual retry, never claim installation',async()=>{
 const {bridge,offer}=fixture();
 offer(()=>Promise.resolve({outcome:'dismissed'}),Promise.resolve({outcome:'dismissed'}));
 assert.equal(await bridge.requestInstall(),'dismissed');
 assert.equal(await bridge.requestInstall(),'android-menu');
 offer(()=>Promise.reject(new Error('browser denied')),Promise.resolve({outcome:'dismissed'}));
 assert.equal(await bridge.requestInstall(),'android-menu');
});
