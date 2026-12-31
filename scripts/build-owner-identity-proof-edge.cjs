'use strict';
// Build-only immutable package. No credential, provider mutation, or deployment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),entry='supabase/functions/firebase-identity-proof/index.ts',config='supabase/config.toml';
const modules=['google-firebase-public-keys.mjs','verified-callable-boundary.mjs','supabase-firebase-identity-proof-candidate.mjs','supabase-identity-proof-runtime.mjs'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),json=x=>JSON.stringify(x,null,2)+'\n';
const head=()=>execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
function exact(sha,p){const file=path.join(root,p);if(!fs.lstatSync(file).isFile())throw Error('NOT_REGULAR_SOURCE:'+p);const b=fs.readFileSync(file),old=execFileSync('git',['show',sha+':'+p],{cwd:root,maxBuffer:16*1024*1024});if(!b.equals(old))throw Error('NOT_COMMIT_EXACT:'+p);return b;}
// This artifact is scoped to ONE Edge Function. The repository TOML also
// contains other functions with independent gateway policies. Never infer the
// target's setting from a file-wide match or ship unrelated function config.
// Accept only the small, unambiguous TOML subset used by this repository;
// unknown syntax, duplicate keys/tables and missing target settings fail closed.
function scopedGatewayConfig(bytes) {
 const sections=new Map();let section='root';sections.set(section,new Map());
 for(const raw of bytes.toString('utf8').split(/\r?\n/)){
  const line=raw.trim();if(!line||line.startsWith('#'))continue;
  const table=/^\[functions\.([a-z0-9][a-z0-9-]*)\]$/.exec(line);
  if(table){section=table[1];if(sections.has(section))throw Error('DUPLICATE_CONFIG_TABLE');sections.set(section,new Map());continue;}
  const pair=/^(project_id|verify_jwt|entrypoint)\s*=\s*(true|false|"[^"\r\n]*")$/.exec(line);
  if(!pair)throw Error('UNSUPPORTED_CONFIG_SYNTAX');
  const fields=sections.get(section);if(fields.has(pair[1]))throw Error('DUPLICATE_CONFIG_KEY');
  fields.set(pair[1],pair[2]);
 }
 const rootConfig=sections.get('root'),target=sections.get('firebase-identity-proof');
 if(rootConfig.size!==1||rootConfig.get('project_id')!=='"wlhgbskmmrqlhcksomwm"'||
    !target||target.size!==2||target.get('verify_jwt')!=='true'||
    target.get('entrypoint')!=='"./functions/firebase-identity-proof/index.ts"')
   throw Error('GATEWAY_NOT_REQUIRED');
 return Buffer.from('# Scoped no-data identity-proof artifact only.\nproject_id = "wlhgbskmmrqlhcksomwm"\n'+
  '[functions.firebase-identity-proof]\nverify_jwt = true\nentrypoint = "./functions/firebase-identity-proof/index.ts"\n');
}
function assemble(sha,inputs){if(!/^[a-f0-9]{40}$/.test(sha))throw Error('INVALID_SHA');const out={};const manifest={schema:'xmood-owner-identity-proof-edge-v1',scope:'NO_DATA_EXISTING_OWNER_IDENTITY_PROOF_ONLY',sourceSha:sha,projectRef:'wlhgbskmmrqlhcksomwm',functionName:'firebase-identity-proof',gatewayVerifyJwt:true,accountCreation:false,platformAdmission:false,databaseAccess:'NONE',iamGrants:'NONE',releaseAuthorized:false,liveGatewayAcceptance:'NOT_RUN',files:[]};
 out[config]=scopedGatewayConfig(inputs[config]);
 const source=inputs[entry].toString(),old="'../../../workers/supabase-identity-proof-runtime.mjs'",marker='SOURCE_SHA_BUILD_INJECTION_REQUIRED';if(source.split(old).length!==2||source.split(marker).length!==2)throw Error('ENTRYPOINT_CHANGED');out[entry]=Buffer.from(source.replace(old,"'../_shared/supabase-identity-proof-runtime.mjs'").replace(marker,sha));
 for(const name of modules)out['supabase/functions/_shared/'+name]=inputs['workers/'+name];
 for(const [f,b]of Object.entries(out).sort(([a],[b])=>a.localeCompare(b)))manifest.files.push({path:f,bytes:b.length,sha256:hash(b)});
 out['proof-scope.json']=Buffer.from(json(manifest));out['artifact.sha256']=Buffer.from(Object.keys(out).sort().map(f=>hash(out[f])+'  '+f+'\n').join(''));return{out,manifest};}
function plan(sha){for(const p of ['scripts/build-owner-identity-proof-edge.cjs','tool/owner_identity_edge_artifact.test.cjs'])exact(sha,p);const files=[entry,config,...modules.map(x=>'workers/'+x)];return assemble(sha,Object.fromEntries(files.map(p=>[p,exact(sha,p)])));}
function list(dir,rel=''){return fs.readdirSync(path.join(dir,rel)).flatMap(n=>{const f=path.join(rel,n),p=path.join(dir,f),s=fs.lstatSync(p);if(s.isSymbolicLink()||!s.isDirectory()&&!s.isFile())throw Error('UNSAFE_ARTIFACT_NODE');return s.isDirectory()?list(dir,f):[f]});}
function verify(dir,files){assert.deepEqual(list(dir).sort(),Object.keys(files).sort());for(const [f,b]of Object.entries(files))if(!fs.readFileSync(path.join(dir,f)).equals(b))throw Error('ARTIFACT_MISMATCH:'+f);}
if(require.main===module){const [mode,dir]=process.argv.slice(2);if(!['build','verify'].includes(mode)||!path.isAbsolute(dir??''))throw Error('usage build-owner-identity-proof-edge.cjs build|verify ABSOLUTE_DIR');const {out,manifest}=plan(head());if(mode==='build'){if(fs.existsSync(dir))throw Error('OUTPUT_ALREADY_EXISTS');fs.mkdirSync(dir,{recursive:true});for(const [f,b]of Object.entries(out)){const p=path.join(dir,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b,{flag:'wx'});}}verify(dir,out);console.log(JSON.stringify({scope:manifest.scope,sourceSha:manifest.sourceSha,manifestSha256:hash(out['artifact.sha256']),releaseAuthorized:false}));}
module.exports={assemble,plan,verify,modules,entry,config,root};
