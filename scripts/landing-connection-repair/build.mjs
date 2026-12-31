import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {repairWorker} from './worker.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../..');
const require=createRequire(path.join(root,'scripts/landing-authority/package.json'));
const {build}=require('esbuild');
export const PRIOR_SCOPE='f852eb98743a2b57de38337f596f756ba10c4e46891b952b1b4740e465814f31';
export const PRIOR_SOURCE='da6aaf2f0d48e253ba24776df01e27241c82c0ba';
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export function need(v,c){if(!v)throw Error(c);}
export async function verifyBase(dir){
 const raw=await fs.readFile(path.join(dir,'scope.json'));
 need(hash(raw)===PRIOR_SCOPE,'PRIOR_SCOPE');
 const s=JSON.parse(raw);need(s.sourceSha===PRIOR_SOURCE&&s.scope==='FIREBASE_SUPABASE_ACCESS_V1','PRIOR_SOURCE');
 need(hash(await fs.readFile(path.join(dir,'hosting.json')))===s.hostingSha256,'PRIOR_HOSTING');
 for(const [n,h] of Object.entries(s.files)){
  need(/^[a-zA-Z0-9_./-]+$/.test(n)&&!n.split('/').includes('..'),'PATH');
  const f=path.join(dir,'site',n);need((await fs.lstat(f)).isFile(),'PRIOR_FILE');
  need(hash(await fs.readFile(f))===h,'PRIOR_BYTES:'+n);
 }
 return s;
}
async function main(){
 const [base,out]=process.argv.slice(2);need(base&&out&&/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||''),'ARGS');
 const prior=await verifyBase(base);
 await fs.mkdir(out,{recursive:false});
 await fs.cp(path.join(base,'site'),path.join(out,'site'),{recursive:true,errorOnExist:true});
 await fs.copyFile(path.join(base,'hosting.json'),path.join(out,'hosting.json'));
 await fs.copyFile(path.join(base,'scope.json'),path.join(out,'before-scope.json'));
 const workerPath=path.join(out,'site/landing-worker.js');
 const oldWorker=await fs.readFile(workerPath,'utf8');
 await fs.writeFile(path.join(out,'before-worker.js'),oldWorker);
 await fs.writeFile(workerPath,repairWorker(oldWorker));
 await build({entryPoints:[path.join(here,'client.mjs')],outfile:path.join(out,'site/auth-client.js'),
  bundle:true,platform:'browser',format:'iife',minify:true,legalComments:'eof',
  nodePaths:[path.join(root,'scripts/landing-authority/node_modules')]});
 const files={...prior.files};
 for(const n of ['auth-client.js','landing-worker.js'])files[n]=hash(await fs.readFile(path.join(out,'site',n)));
 const scope={scope:'LANDING_CONNECTION_SESSION_REPAIR_V1',sourceSha:process.env.GITHUB_SHA,
  predecessorScopeSha256:PRIOR_SCOPE,hostingSha256:prior.hostingSha256,
  changedFiles:['auth-client.js','landing-worker.js'],files};
 await fs.writeFile(path.join(out,'scope.json'),JSON.stringify(scope,null,2)+'\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
