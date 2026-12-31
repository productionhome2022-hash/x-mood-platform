import test from 'node:test';
import assert from 'node:assert/strict';
import {repairWorker} from './worker.mjs';
test('only the exact known worker branch is repaired',()=>{
 const old="if(auth||access||oauth){e.respondWith(fetch(e.request));return;}";
 assert.equal(repairWorker(old),"if(auth||access||oauth){return;}");
 assert.throws(()=>repairWorker('unexpected'));
 assert.throws(()=>repairWorker(old+old));
});

import {checkWorker} from './worker-check.mjs';
test('auth network bypasses worker fetch; unknown destinations still denied',()=>{
 const src=`self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 const auth=u.origin==='https://identitytoolkit.googleapis.com'||u.origin==='https://securetoken.googleapis.com';
 const access=u.origin==='https://wlhgbskmmrqlhcksomwm.supabase.co'&&u.pathname==='/functions/v1/xmood-access-v1';
 const oauth=false;
 if(auth||access||oauth){e.respondWith(fetch(e.request));return;}
 if(u.origin!==self.location.origin){e.respondWith(new Response('Unavailable',{status:404}));return;}
 });`;
 checkWorker(repairWorker(src));
});
