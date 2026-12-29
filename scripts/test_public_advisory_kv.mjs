import assert from 'node:assert/strict';
import { PUBLIC_KV_IDENTITY as ID, KV_PUBLIC_ADVISORY_KEY as KEY, createPublicKvAdvisoryLoader as create } from '../workers/public-advisory-kv.mjs';
import { PUBLIC_HINT_KEY as WEB_KEY, PUBLIC_HINT as HINT, createPublicAvailabilityHint as createHint } from '../web/public-availability-hint.mjs';
const DAY=86400000,HOUR=3600000;
const START=DAY*20000;
const record=(issuedAtMs=START, expiresAtMs=START+DAY)=>JSON.stringify({schema:1,advisory:'media_temporarily_unavailable',issuedAtMs,expiresAtMs});
const absent={ [WEB_KEY]: false };
let t=START,calls=0;
const mockBinding={get(key,type){calls++;assert.equal(key,KEY);assert.equal(type,'text');return record();}};
const opts={enabled:true,mode:'isolated_test',identity:{...ID},mockBinding,now:()=>t};
assert.equal(ID.accountId,'69cb2c74e4f02e4b3addb134a5ad3a63');
assert.equal(ID.namespaceId,'d7f7521c70c544eda4eb38976c14db1a');
assert.equal(ID.workerId,null);assert.equal(ID.route,null);
for(const invalid of [{}, {...opts,enabled:false}, {...opts,mode:'production'}, {...opts,mode:undefined},
 {...opts,identity:undefined},{...opts,mockBinding:undefined},
 ...['accountId','namespaceId','namespaceName','jurisdiction','workerId','route'].map(key=>({...opts,identity:{...ID,[key]:'unverified'}})),
 {...opts,identity:{...ID,userId:'not-allowed'}}]) {
 assert.deepEqual(await create(invalid)(),absent);
}
assert.equal(calls,0,'no read on mismatched or unverified deployment');
const read=create(opts);
const p1=read(),p2=read();assert.equal(p1,p2);
assert.deepEqual(await p1,{[WEB_KEY]:true,validForMs:DAY});assert.equal(calls,1);
t+=HOUR;assert.deepEqual(await read(),{[WEB_KEY]:true,validForMs:DAY-HOUR});assert.equal(calls,1);
t=START+12*HOUR;assert.deepEqual(await read(),{[WEB_KEY]:true,validForMs:12*HOUR});assert.equal(calls,2);
t=START+12*HOUR+1;assert.equal((await read())[WEB_KEY],true);assert.equal(calls,2);
t=START+DAY;assert.deepEqual(await read(),absent);assert.equal(calls,3);
t=START;assert.deepEqual(await read(),absent);assert.equal(calls,3);
for(const raw of [null,'','{}',record(START,START+DAY+1),record(START-1,START),record(START+1,START+DAY),
 record().replace('media_temporarily_unavailable','enable_service'),
 record().replace('"schema":1','"schema":1,"userId":"x"'),
 record().replace('"schema":1','"schema":2,"schema":1'),
 'x'.repeat(257),record()+' ',{schema:1}]) {
 const x=create({...opts,mockBinding:{get:()=>raw},now:()=>START});assert.deepEqual(await x(),absent);
}
let attempts=0;t=START;
const quota=create({...opts,mockBinding:{get(){attempts++;throw Error('quota exceeded');}}});
assert.deepEqual(await quota(),absent);assert.deepEqual(await quota(),absent);assert.equal(attempts,1);
t+=12*HOUR;assert.deepEqual(await quota(),absent);assert.equal(attempts,2);
t+=1;assert.deepEqual(await quota(),absent);assert.equal(attempts,2);
let wall=START,mono=0;
const shortLoader=create({...opts,now:()=>wall,mockBinding:{get:()=>record(START,START+1000)}});
const notice=createHint({enabled:true,now:()=>mono,readPublicSnapshot:shortLoader});
assert.equal(await notice.refresh(),HINT.MEDIA_NOTICE);
wall+=1000;mono+=1000;assert.equal(notice.get(),HINT.NONE,'expired KV TTL cannot be prolonged by browser cache');
assert.equal(await notice.refresh(),HINT.NONE,'no retry before minimum interval');
const late=createHint({enabled:true,now:()=>mono,readPublicSnapshot:()=>{mono+=1001;return {[WEB_KEY]:true,validForMs:1000};}});
assert.equal(await late.refresh(),HINT.NONE,'round-trip time cannot extend TTL');
console.log('Public KV advisory isolated contract PASS; registered IDs, strict TTL, quota, no cloud, no deployment');
