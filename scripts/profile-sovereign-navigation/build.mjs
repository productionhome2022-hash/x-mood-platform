import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {profileMarkup} from './markup.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const require=createRequire(path.join(root,'scripts/landing-authority/package.json'));
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export const need=(x,m)=>{if(!x)throw Error(m)};
export const PRIOR='ccb407555eb715b701c8af0c1743adf91dcee4956f78ec45e5631f62472da22e';
export function safe(n){return /^[a-zA-Z0-9_./-]+$/.test(n)&&!n.split('/').includes('..')&&!n.startsWith('/')}
async function main(){
 const {build}=require('esbuild');
 const [base,out]=process.argv.slice(2);
 need(base&&out&&/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||''),'ARGS');
 const raw=await fs.readFile(path.join(base,'scope.json'));need(hash(raw)===PRIOR,'PRIOR_SCOPE');
 const prior=JSON.parse(raw);
 need(hash(await fs.readFile(path.join(base,'hosting.json')))===prior.hostingSha256,'PRIOR_HOSTING');
 for(const [n,h] of Object.entries(prior.files)){
  need(safe(n),'PATH');const f=path.join(base,'site',n);
  need((await fs.lstat(f)).isFile()&&hash(await fs.readFile(f))===h,'PRIOR_FILE:'+n);
 }
 await fs.mkdir(out);await fs.cp(path.join(base,'site'),path.join(out,'site'),{recursive:true});
 await fs.copyFile(path.join(base,'hosting.json'),path.join(out,'hosting.json'));
 await fs.writeFile(path.join(out,'before-scope.json'),raw);
 const idx=path.join(out,'site/index.html'),html=await fs.readFile(idx,'utf8');
 await fs.writeFile(path.join(out,'before-index.html'),html);
 await fs.writeFile(idx,profileMarkup(html));
 await build({entryPoints:[path.join(here,'client.mjs')],outfile:path.join(out,'site/auth-client.js'),
  bundle:true,platform:'browser',format:'iife',minify:true,legalComments:'eof',
  nodePaths:[path.join(root,'scripts/landing-authority/node_modules')]});
 const files={...prior.files};
 for(const n of ['index.html','auth-client.js'])files[n]=hash(await fs.readFile(path.join(out,'site',n)));
 const scope={scope:'PROFILE_SOVEREIGN_NAVIGATION_V1',sourceSha:process.env.GITHUB_SHA,
  predecessorScopeSha256:PRIOR,hostingSha256:prior.hostingSha256,
  changedFiles:['index.html','auth-client.js'],files};
 await fs.writeFile(path.join(out,'scope.json'),JSON.stringify(scope,null,2)+'\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
