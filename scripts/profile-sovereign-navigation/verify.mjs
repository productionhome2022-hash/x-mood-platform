import fs from 'node:fs/promises';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash,need,PRIOR,safe} from './build.mjs';
import {profileMarkup} from './markup.mjs';
export async function verify(dir,source){
 const read=n=>fs.readFile(path.join(dir,n));
 const scope=JSON.parse(await read('scope.json')),raw=await read('before-scope.json'),prior=JSON.parse(raw);
 need(scope.scope==='PROFILE_SOVEREIGN_NAVIGATION_V1'&&scope.sourceSha===source,'SCOPE');
 need(hash(raw)===PRIOR&&scope.predecessorScopeSha256===PRIOR,'PRIOR_SCOPE');
 need(hash(await read('hosting.json'))===prior.hostingSha256&&scope.hostingSha256===prior.hostingSha256,'HOSTING');
 need(JSON.stringify(scope.changedFiles)===JSON.stringify(['index.html','auth-client.js']),'CHANGES');
 need(JSON.stringify(Object.keys(scope.files).sort())===JSON.stringify(Object.keys(prior.files).sort()),'FILE_SET');
 for(const [n,h] of Object.entries(scope.files)){
  need(safe(n),'PATH');need((await fs.lstat(path.join(dir,'site',n))).isFile(),'FILE');
  need(hash(await read('site/'+n))===h,'HASH:'+n);
  if(!scope.changedFiles.includes(n))need(h===prior.files[n],'UNCHANGED:'+n);
 }
 const old=await read('before-index.html');need(hash(old)===prior.files['index.html'],'OLD_INDEX');
 need((await read('site/index.html')).toString()===profileMarkup(old.toString()),'MARKUP');
 const bundle=(await read('site/auth-client.js')).toString();
 for(const marker of ['Super Owner','session_check','xmood-platform-session-v2'])need(bundle.includes(marker),'BUNDLE:'+marker);
 return scope;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){await verify(path.resolve(process.argv[2]),process.argv[3]);console.log('PROFILE_SCOPE_VERIFIED');}
