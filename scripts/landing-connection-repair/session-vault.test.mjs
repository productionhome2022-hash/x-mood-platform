import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSession,storeSession,deleteSession} from './session-vault.mjs';
// Minimal asynchronous IndexedDB model for transaction completion and persistence.
function fakeIDB(){
 const stores=new Map();
 return {open(name){
  const q={};queueMicrotask(()=>{
   const db={createObjectStore(n){stores.set(n,new Map());},close(){},
    transaction(n,mode){
     const data=stores.get(n), tx={objectStore(){return {
      get(k){return op(()=>data.get(k));},put(v,k){return op(()=>{data.set(k,structuredClone(v));return k;});},
      delete(k){return op(()=>data.delete(k));}
     };}};
     function op(fn){const req={};queueMicrotask(()=>{req.result=fn();req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.());});return req;}
     return tx;
    }};
   q.result=db;if(!stores.size)q.onupgradeneeded?.();q.onsuccess?.();
  });return q;
 }};
}
test('session survives a new read and is removed on logout',async()=>{
 globalThis.indexedDB=fakeIDB();
 const s={uid:'test',keyHash:'a'.repeat(64),token:'device-bound-test-handle'};
 await storeSession(s);assert.deepEqual(await loadSession(),s);
 await deleteSession();assert.equal(await loadSession(),undefined);
});
