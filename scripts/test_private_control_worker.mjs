import assert from 'node:assert/strict';
import worker,{createIsolatedControlWorker,CONTROL_BINDING,ADVISORY_PATH} from '../workers/private-control-worker.mjs';
import {PUBLIC_KV_IDENTITY as ID,KV_PUBLIC_ADVISORY_KEY as KEY} from '../workers/public-advisory-kv.mjs';
import {readFileSync} from 'node:fs';
const DESCRIPTOR=JSON.parse(readFileSync(new URL('../workers/wrangler.public-advisory.json',import.meta.url),'utf8'));
const DAY=86400000,HOUR=3600000,START=DAY*20000;
const url='https://x-mood-platform.web.app'+ADVISORY_PATH;
const NOTICE='x_mood_public_media_temporarily_unavailable';
const approved={accountId:ID.accountId,namespaceId:ID.namespaceId,jurisdiction:ID.jurisdiction,plan:'free',noCard:true,noPaidOverage:true,verifiedBinding:true,privateServiceBinding:true,
 // Explicitly synthetic fixture identifiers, not registered resource claims.
 workerId:'synthetic-fixture-only-worker',callerWorkerId:'synthetic-fixture-only-caller',reviewedImplementationSha:'a'.repeat(40)};
let t=START,calls=0;
const record=()=>JSON.stringify({schema:1,advisory:'media_temporarily_unavailable',issuedAtMs:START,expiresAtMs:START+DAY});
let binding={get(key,type){calls++;assert.equal(key,KEY);assert.equal(type,'text');return record();}};
const env={XM_PUBLIC_KV_ACCOUNT_ID:ID.accountId,XM_PUBLIC_KV_NAMESPACE_ID:ID.namespaceId,XM_PUBLIC_KV_JURISDICTION:ID.jurisdiction,XM_PUBLIC_ADVISORY_MODE:'private_service_binding',[CONTROL_BINDING]:binding};
const req=(target=url,init)=>new Request(target,init);
const mock=()=>createIsolatedControlWorker({approval:approved,now:()=>t});
const invoke=async(w=mock(),r=req(),e=env)=>w.fetch(r,e);
assert.equal(ID.workerId,null);assert.equal(ID.route,null);
assert.equal(DESCRIPTOR.account_id,ID.accountId);
assert.deepEqual(DESCRIPTOR.kv_namespaces,[{binding:CONTROL_BINDING,id:ID.namespaceId}]);
assert.equal(DESCRIPTOR.workers_dev,false);assert.equal(DESCRIPTOR.preview_urls,false);assert.deepEqual(DESCRIPTOR.routes,[]);
assert.equal(DESCRIPTOR.observability.enabled,false);assert.equal(DESCRIPTOR.logpush,false);
assert.equal(DESCRIPTOR.vars.XM_PUBLIC_ADVISORY_MODE,'disabled');
assert.equal((await invoke(worker)).status,404,'deployed default remains denied even with fixture env');
for(const field of ['accountId','namespaceId','jurisdiction','plan','noCard','noPaidOverage','verifiedBinding','privateServiceBinding','workerId','callerWorkerId','reviewedImplementationSha']){
 const bad=createIsolatedControlWorker({approval:{...approved,[field]:null},now:()=>t});
 assert.equal((await invoke(bad)).status,404);
}
for(const [field,value] of [[CONTROL_BINDING,null],['XM_PUBLIC_KV_ACCOUNT_ID','wrong'],['XM_PUBLIC_KV_NAMESPACE_ID','wrong'],['XM_PUBLIC_KV_JURISDICTION','wrong'],['XM_PUBLIC_ADVISORY_MODE','disabled']]){
 assert.equal((await invoke(mock(),req(),{...env,[field]:value})).status,404);
}
for(const path of ['/','/health','/admin','/storage','/v1/token',ADVISORY_PATH+'/x',ADVISORY_PATH+'?uid=synthetic',ADVISORY_PATH+'?key=x']){
 assert.equal((await invoke(mock(),req('https://x-mood-platform.web.app'+path))).status,404);
}
assert.equal((await invoke(mock(),req('https://unverified.invalid'+ADVISORY_PATH))).status,404);
for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS']){
 assert.equal((await invoke(mock(),req(url,{method}))).status,404);
}
for(const header of ['authorization','cookie']){
 assert.equal((await invoke(mock(),req(url,{headers:{[header]:'do-not-process'}}))).status,404);
}
assert.equal(calls,0,'all denied requests must avoid KV');
const w=mock();
const [r1,r2]=await Promise.all([invoke(w),invoke(w)]);
assert.equal(r1.status,200);assert.equal(r1.headers.get('cache-control'),'no-store');assert.equal(r1.headers.get('access-control-allow-origin'),null);
assert.deepEqual(await r1.json(),{[NOTICE]:true,validForMs:DAY});
assert.deepEqual(await r2.json(),{[NOTICE]:true,validForMs:DAY});
assert.equal(calls,1,'coalesce KV read');
assert.equal((await invoke(w,req(),{...env,[CONTROL_BINDING]:{get(){throw Error('wrong binding');}}})).status,404);
assert.equal(calls,1,'unexpected binding swap denied without KV read');
t+=HOUR;assert.deepEqual(await (await invoke(w)).json(),{[NOTICE]:true,validForMs:DAY-HOUR});assert.equal(calls,1);
t=START+12*HOUR;assert.equal((await (await invoke(w)).json())[NOTICE],true);assert.equal(calls,2);
t+=1;await invoke(w);assert.equal(calls,2,'two local reads per UTC day');
t=START+DAY;assert.deepEqual(await (await invoke(w)).json(),{[NOTICE]:false});assert.equal(calls,3);
t=START;assert.deepEqual(await (await invoke(w)).json(),{[NOTICE]:false});assert.equal(calls,3,'rollback denies cache and reads');
for(const raw of [null,'','{}','x'.repeat(257),record().replace('media_temporarily_unavailable','grant_access'),record().replace('"schema":1','"schema":1,"userId":"synthetic"')]){
 const x=mock();assert.deepEqual(await(await invoke(x,req(),{...env,[CONTROL_BINDING]:{get:()=>raw}})).json(),{[NOTICE]:false});
}
let quotaCalls=0;const quota=mock();const deniedEnv={...env,[CONTROL_BINDING]:{get(){quotaCalls++;throw Error('quota exceeded');}}};
assert.deepEqual(await(await invoke(quota,req(),deniedEnv)).json(),{[NOTICE]:false});
assert.deepEqual(await(await invoke(quota,req(),deniedEnv)).json(),{[NOTICE]:false});assert.equal(quotaCalls,1);
let slowResolve;const slow=mock(),slowEnv={...env,[CONTROL_BINDING]:{get:()=>new Promise(resolve=>{slowResolve=resolve;})}};
assert.deepEqual(await(await invoke(slow,req(),slowEnv)).json(),{[NOTICE]:false});
slowResolve(record());await Promise.resolve();
assert.deepEqual(await(await invoke(slow,req(),slowEnv)).json(),{[NOTICE]:false},'late data cannot resurrect advisory');
console.log('Private Cloudflare control worker isolated tests PASS; no actual Worker, route, provider read or data transfer');
