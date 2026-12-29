import assert from 'node:assert/strict';
import { PUBLIC_HINT_KEY as KEY, PUBLIC_HINT as HINT, createPublicAvailabilityHint as create } from '../web/public-availability-hint.mjs';
const DAY = 24 * 60 * 60 * 1000;
const snapshot = () => ({ [KEY]: true });
let calls=0, t=0;
const disabled=create({readPublicSnapshot:()=>{calls++;return snapshot()},now:()=>t});
assert.equal(await disabled.refresh(),HINT.NONE); assert.equal(calls,0);
const missing=create({enabled:true,now:()=>t});assert.equal(await missing.refresh(),HINT.NONE);
const c=create({enabled:true,readPublicSnapshot:()=>{calls++;return snapshot()},now:()=>t,refreshMs:1});
assert.equal(c.get(),HINT.NONE);
const p1=c.refresh(),p2=c.refresh();assert.equal(p1,p2);assert.equal(await p1,HINT.MEDIA_NOTICE);assert.equal(calls,1);
t=5000;assert.equal(await c.refresh(),HINT.MEDIA_NOTICE);assert.equal(calls,1,'minimum refresh cannot be reduced');
t=DAY+1;assert.equal(c.get(),HINT.NONE,'expired notice disappears');assert.equal(await c.refresh(),HINT.MEDIA_NOTICE);assert.equal(calls,2);
t=0;assert.equal(c.get(),HINT.NONE);assert.equal(await c.refresh(),HINT.NONE,'clock rollback cannot renew the hint');
for(const invalid of [{[KEY]:'true'},{[KEY]:1},{[KEY]:false},{[KEY]:true,entitlement:'admin'},{[KEY]:true,brand:'other'},['true'],null,{},Object.create({[KEY]:true})]){
  const x=create({enabled:true,readPublicSnapshot:()=>invalid,now:()=>0});
  assert.equal(await x.refresh(),HINT.NONE);
  assert.deepEqual(Object.keys(x),['get','refresh']);
}
let getterCalled=false;
const trapped=Object.defineProperty({},KEY,{get(){getterCalled=true;return true},enumerable:true});
assert.equal(await create({enabled:true,readPublicSnapshot:()=>trapped,now:()=>0}).refresh(),HINT.NONE);
assert.equal(getterCalled,false);
let failCalls=0;const failure=create({enabled:true,readPublicSnapshot:()=>{failCalls++;throw Error('private data')},now:()=>0});
assert.equal(await failure.refresh(),HINT.NONE);assert.equal(await failure.refresh(),HINT.NONE);assert.equal(failCalls,1);
let resolveSlow;const slow=create({enabled:true,readPublicSnapshot:()=>new Promise(resolve=>{resolveSlow=resolve}),now:()=>0,timeoutMs:5});
assert.equal(await slow.refresh(),HINT.NONE);resolveSlow(snapshot());await Promise.resolve();assert.equal(slow.get(),HINT.NONE);
assert.equal(await create({enabled:true,readPublicSnapshot:snapshot,now:()=>NaN}).refresh(),HINT.NONE);
console.log('Public advisory hint contract isolated tests PASS; no Firebase SDK/network/identity');
