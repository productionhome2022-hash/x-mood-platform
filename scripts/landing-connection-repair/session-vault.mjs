// Device-bound session handle. The server additionally requires a signed device challenge
// and a valid Firebase ID token for every use; this is not a standalone bearer login.
const DB='xmood-platform-session-v2', STORE='sessions', KEY='current';
function open(){
 return new Promise((resolve,reject)=>{
  const q=indexedDB.open(DB,1);
  q.onupgradeneeded=()=>q.result.createObjectStore(STORE);
  q.onsuccess=()=>resolve(q.result);
  q.onerror=()=>reject(q.error);
  q.onblocked=()=>reject(Error('SESSION_STORAGE_BLOCKED'));
 });
}
async function run(mode,operation){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let value;
  try{
   const tx=db.transaction(STORE,mode);
   const req=operation(tx.objectStore(STORE));
   req.onsuccess=()=>{value=req.result;};
   tx.oncomplete=()=>{db.close();resolve(value);};
   tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('SESSION_STORAGE_FAILED'));};
  }catch(e){db.close();reject(e);}
 });
}
export const loadSession=()=>run('readonly',s=>s.get(KEY));
export const storeSession=s=>run('readwrite',db=>db.put(s,KEY));
export const deleteSession=()=>run('readwrite',s=>s.delete(KEY));
