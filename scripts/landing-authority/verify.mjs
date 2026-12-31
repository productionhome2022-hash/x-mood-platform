import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c);};
export async function verify(dir,source) {
 const scope=JSON.parse(await fs.readFile(path.join(dir,'scope.json'),'utf8'));
 const prior=JSON.parse(await fs.readFile(path.join(here,'predecessor-scope.json'),'utf8'));
 need(scope.scope==='FIREBASE_SUPABASE_ACCESS_V1'&&scope.sourceSha===source&&
  scope.platformAdmission==='SUPABASE_DEVICE_BOUND'&&scope.ownerPrivileges==='DEVICE_AND_TOTP_REQUIRED','SCOPE');
 need(scope.predecessorManifestSha256===hash(await fs.readFile(path.join(here,'predecessor-scope.json'))),'PREDECESSOR');
 const changed=['index.html','auth-client.js','auth.css','landing-worker.js'];
 need(JSON.stringify(scope.changedFiles)===JSON.stringify(changed),'CHANGE_SCOPE');
 const actual={};
 async function walk(base,rel=''){
  for(const e of await fs.readdir(path.join(base,rel),{withFileTypes:true})){
   const n=path.join(rel,e.name),p=path.join(base,n);
   if(e.isDirectory())await walk(base,n);
   else {need(e.isFile()&&!e.isSymbolicLink(),'UNSAFE_FILE');actual[n]=hash(await fs.readFile(p));}
  }
 }
 await walk(path.join(dir,'site'));
 need(JSON.stringify(Object.keys(actual).sort())===JSON.stringify([...new Set([...Object.keys(prior.files),...changed])].sort()),'FILE_SCOPE');
 need(JSON.stringify(Object.entries(actual).sort())===JSON.stringify(Object.entries(scope.files).sort()),'FILE_HASH');
 for(const [name,digest] of Object.entries(prior.files))if(!changed.includes(name))need(actual[name]===digest,'PRESERVATION:'+name);
 const html=await fs.readFile(path.join(dir,'site/index.html'),'utf8');
 for(const id of ['google-open','email-open','password-open','register-open','guest-open','auth-profile','access-dialog','owner-panel-open','owner-members','owner-support','privacy-open','support-open']){
  need(html.split('id="'+id+'"').length===2,'MISSING_OR_DUPLICATE_UI:'+id);
 }
 need(html.includes('id="privacy-notice"')&&html.includes('id="access-totp"'),'SECURITY_UI');
 const worker=await fs.readFile(path.join(dir,'site/landing-worker.js'),'utf8');
 need(worker.includes('wlhgbskmmrqlhcksomwm.supabase.co')&&worker.includes("if(auth||access||oauth)"),'WORKER_ACCESS');
 const config=await fs.readFile(path.join(dir,'hosting.json'));
 need(hash(config)===scope.hostingSha256,'HOSTING_HASH');
 const hosting=JSON.parse(config).hosting;
 need(hosting.target==='branded'&&hosting.public==='site'&&hosting.headers.length===5&&!hosting.rewrites,'HOSTING_SCOPE');
 need(hosting.headers[3].source==='/'&&hosting.headers[4].source==='/index.html'&&
  hosting.headers[3].headers[0].value.includes('identitytoolkit.googleapis.com')&&hosting.headers[3].headers[0].value.includes('wlhgbskmmrqlhcksomwm.supabase.co'),'AUTH_HEADERS');
 need(hosting.headers[1].source==='/security-appcheck-proof.html'&&hosting.headers[2].source==='/security-identity-proof.html','PROOF_HEADERS');
 return scope;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 need(/^[a-f0-9]{40}$/.test(process.argv[3]||''),'SOURCE_SHA');
 await verify(path.resolve(process.argv[2]),process.argv[3]);
 console.log('EXACT_AUTHORITY_ARTIFACT_VERIFIED');
}
