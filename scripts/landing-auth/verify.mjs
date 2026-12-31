import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c);};
export async function verify(dir,source) {
 const scope=JSON.parse(await fs.readFile(path.join(dir,'scope.json'),'utf8'));
 const prior=JSON.parse(await fs.readFile(path.join(here,'predecessor-files.json'),'utf8'));
 need(scope.scope==='EMAIL_AUTH_BASIC_PROFILE_ONLY'&&scope.sourceSha===source&&
  scope.platformAdmission==='NOT_GRANTED'&&scope.ownerPrivileges==='NOT_GRANTED','SCOPE');
 need(scope.predecessorManifestSha256===hash(await fs.readFile(path.join(here,'predecessor-files.json'))),'PREDECESSOR');
 const changed=['index.html','landing.js','landing-worker.js','auth-client.js','auth.css'];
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
 need(JSON.stringify(Object.keys(actual).sort())===JSON.stringify([...new Set([...Object.keys(prior),...changed])].sort()),'FILE_SCOPE');
 need(JSON.stringify(Object.entries(actual).sort())===JSON.stringify(Object.entries(scope.files).sort()),'FILE_HASH');
 for(const [name,digest] of Object.entries(prior))if(!changed.includes(name))need(actual[name]===digest,'PRESERVATION:'+name);
 const config=await fs.readFile(path.join(dir,'hosting.json'));
 need(hash(config)===scope.hostingSha256,'HOSTING_HASH');
 const hosting=JSON.parse(config).hosting;
 need(hosting.target==='branded'&&hosting.public==='site'&&hosting.headers.length===5&&!hosting.rewrites,'HOSTING_SCOPE');
 need(hosting.headers[3].source==='/'&&hosting.headers[4].source==='/index.html'&&
  hosting.headers[3].headers[0].value.includes('identitytoolkit.googleapis.com'),'AUTH_HEADERS');
 need(hosting.headers[1].source==='/security-appcheck-proof.html'&&hosting.headers[2].source==='/security-identity-proof.html','PROOF_HEADERS');
 return scope;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 need(/^[a-f0-9]{40}$/.test(process.argv[3]||''),'SOURCE_SHA');
 await verify(path.resolve(process.argv[2]),process.argv[3]);
 console.log('EXACT_EMAIL_AUTH_ARTIFACT_VERIFIED');
}
