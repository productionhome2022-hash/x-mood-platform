import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {repairWorker} from './worker.mjs';
import {checkWorker} from './worker-check.mjs';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m);};
export async function verify(dir,source){
 const read=n=>fs.readFile(path.join(dir,n));
 const s=JSON.parse(await read('scope.json')), priorRaw=await read('before-scope.json'),prior=JSON.parse(priorRaw);
 need(s.scope==='LANDING_CONNECTION_SESSION_REPAIR_V1'&&s.sourceSha===source,'SCOPE');
 need(hash(priorRaw)==='f852eb98743a2b57de38337f596f756ba10c4e46891b952b1b4740e465814f31'&&s.predecessorScopeSha256===hash(priorRaw),'PREDECESSOR');
 need(hash(await read('hosting.json'))===prior.hostingSha256&&s.hostingSha256===prior.hostingSha256,'HOSTING');
 need(JSON.stringify(s.changedFiles)===JSON.stringify(['auth-client.js','landing-worker.js']),'CHANGES');
 need(JSON.stringify(Object.keys(s.files).sort())===JSON.stringify(Object.keys(prior.files).sort()),'FILE_SET');
 for(const [n,h] of Object.entries(s.files)){
  need(/^[a-zA-Z0-9_./-]+$/.test(n)&&!n.split('/').includes('..'),'PATH');
  need((await fs.lstat(path.join(dir,'site',n))).isFile(),'REGULAR_FILE');
  need(hash(await read('site/'+n))===h,'HASH:'+n);
  if(!s.changedFiles.includes(n))need(h===prior.files[n],'UNCHANGED:'+n);
 }
 const old=await read('before-worker.js');
 need(hash(old)===prior.files['landing-worker.js'],'OLD_WORKER');
 const worker=(await read('site/landing-worker.js')).toString();
 need(worker===repairWorker(old.toString()),'WORKER_PATCH');
 checkWorker(worker);
 const bundle=(await read('site/auth-client.js')).toString();
 need(bundle.includes('xmood-platform-session-v2'),'SESSION_VAULT_BUNDLE');
 return s;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 await verify(path.resolve(process.argv[2]),process.argv[3]);console.log('SCOPED_REPAIR_VERIFIED');
}
