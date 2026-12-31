import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const here=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(process.argv[2]||'/tmp/xmood-access-artifact');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c);};
const priorRaw=await fs.readFile(path.join(here,'predecessor-scope.json'));
need(hash(priorRaw)==='2d0cdc41f83fe7a6d6e5b55f7a7a229eb5db6e5a7e966cf70f89571acded0ad1','UNTRUSTED_PREDECESSOR');
const prior=JSON.parse(priorRaw);
await fs.mkdir(out,{recursive:false});
const site=path.join(out,'site');
await fs.mkdir(site);
for(const [name,want] of Object.entries(prior.files)){
 need(/^[a-zA-Z0-9_./-]+$/.test(name)&&!name.split('/').includes('..'),'UNSAFE_PATH');
 let bytes;
 if(process.env.XMOOD_PREDECESSOR_DIR) bytes=await fs.readFile(path.join(process.env.XMOOD_PREDECESSOR_DIR,name));
 else {
  const r=await fetch('https://x-mood-platform.web.app/'+(name==='index.html'?'':name),{redirect:'error',cache:'no-store'});
  need(r.ok,'PREDECESSOR_FETCH:'+name);bytes=Buffer.from(await r.arrayBuffer());
 }
 need(hash(bytes)===want,'PREDECESSOR_BYTES:'+name);
 const dest=path.join(site,name);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,bytes);
}
let html=await fs.readFile(path.join(site,'index.html'),'utf8');
const anchor='</form><div class="mobile-auth">';
need(html.split(anchor).length===2,'DESKTOP_ANCHOR');
html=html.replace(anchor,'<button id="email-link-desktop" type="button" class="text-action" data-copy="emailLink">رابط البريد الإلكتروني الآمن</button></form><div class="mobile-auth">');
await fs.writeFile(path.join(site,'index.html'),html);
await build({entryPoints:[path.join(here,'client.mjs')],outfile:path.join(site,'auth-client.js'),bundle:true,platform:'browser',format:'iife',minify:true,legalComments:'eof'});
const hosting=await fs.readFile(path.join(here,'predecessor-hosting.json'));
need(hash(hosting)===prior.hostingSha256,'UNTRUSTED_HOSTING');
await fs.writeFile(path.join(out,'hosting.json'),hosting);
const changed=['index.html','auth-client.js'];
const manifest={scope:'EMAIL_LINK_UI_REPAIR_ONLY',sourceSha:process.env.GITHUB_SHA||null,
 predecessorManifestSha256:hash(priorRaw),changedFiles:changed,platformAdmission:'NOT_GRANTED',ownerPrivileges:'NOT_GRANTED',files:{}};
async function walk(rel=''){
 for(const e of await fs.readdir(path.join(site,rel),{withFileTypes:true})){
  const n=path.join(rel,e.name);
  if(e.isDirectory())await walk(n);else {need(e.isFile(),'UNSAFE_FILE');manifest.files[n]=hash(await fs.readFile(path.join(site,n)));}
 }
}
await walk();manifest.hostingSha256=hash(hosting);
await fs.writeFile(path.join(out,'scope.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({scope:manifest.scope,files:Object.keys(manifest.files).length,manifestSha256:hash(await fs.readFile(path.join(out,'scope.json')))}));
