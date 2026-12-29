const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(process.argv[2] || 'web/firebase-messaging-sw.js', 'utf8');
async function boot({supported=true, initFail=false}={}) {
  const handlers={}, shown=[], calls=[], warnings=[];
  let background=null;
  const self={location:{origin:'https://x-mood-platform.web.app'}, XMOOD_FIREBASE_WEB_CONFIG:{},
    addEventListener:(name,fn)=>{calls.push(name);handlers[name]=fn;},
    registration:{showNotification:(title,opts)=>{shown.push({title,opts});return Promise.resolve();}},
    clients:{matchAll:async()=>[],openWindow:async url=>calls.push('open:'+url)},
    skipWaiting:async()=>{},};
  const messaging=()=>({onBackgroundMessage:fn=>{background=fn}});
  messaging.isSupported=async()=>supported;
  const firebase={apps:[],initializeApp:()=>firebase.apps.push({}),messaging};
  const context={self,firebase,URL,Response,console:{warn:(...args)=>warnings.push(args)},caches:{},
    importScripts:(url)=>{calls.push('import:'+url);if(initFail)throw Error('SECRET');}};
  vm.runInNewContext(source,context);await Promise.resolve();await Promise.resolve();
  return {self,handlers,shown,calls,warnings,background};
}
(async()=>{
  const b=await boot();
  assert.ok(b.calls.indexOf('notificationclick') < b.calls.findIndex(x=>x.startsWith('import:')));
  assert.equal(typeof b.background,'function');
  await b.background({notification:{title:'private',body:'private'},data:{chatId:'secret'}});
  assert.equal(b.shown.length,0,'avoid duplicate FCM notification');
  await b.background({data:{messageId:'secret',roomId:'secret',url:'https://elsewhere.test',body:'secret'}});
  assert.equal(b.shown.length,1);assert.equal(JSON.stringify(b.shown).includes('secret'),false);
  assert.deepEqual(JSON.parse(JSON.stringify(b.shown[0].opts.data)),{xMoodGenericNotification:true});
  assert.equal(b.shown[0].opts.tag,'x-mood-platform-notification');
  let closed=0,stopped=0,wait;
  const click=(data)=>b.handlers.notificationclick({notification:{data,close:()=>closed++},stopImmediatePropagation:()=>stopped++,waitUntil:p=>wait=p});
  click({FCM_MSG:{}});assert.equal(closed,0);assert.equal(stopped,0);
  b.self.clients.matchAll=async()=>[{url:'https://evil.test/',focus:()=>{throw Error('wrong origin')}},{url:'https://x-mood-platform.web.app/inbox',focus:()=>b.calls.push('focused')}];
  click({xMoodGenericNotification:true,url:'https://evil.test'});await wait;
  assert.equal(closed,1);assert.equal(stopped,1);assert.ok(b.calls.includes('focused'));
  b.self.clients.matchAll=async()=>[{url:'https://evil.test/',focus:()=>{throw Error('wrong origin')}}];
  click({xMoodGenericNotification:true});await wait;assert.ok(b.calls.includes('open:/'));
  const unsupported=await boot({supported:false});assert.equal(unsupported.background,null);
  const failed=await boot({initFail:true});assert.equal(failed.background,null);assert.equal(JSON.stringify(failed.warnings).includes('SECRET'),false);
  assert.equal(typeof failed.handlers.fetch,'function');
  console.log('FCM web worker isolated deterministic checks PASS');
})().catch(err=>{console.error(err);process.exitCode=1;});
