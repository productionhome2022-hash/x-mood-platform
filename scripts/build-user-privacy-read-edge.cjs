'use strict';
// Build/verify only. Deterministic exact committed sources; no network, key,
// provider mutation, CLI login, secrets, activation or deployment command.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),entry='workers/supabase-user-privacy-edge-entrypoint.ts',rules='firestore.rules',policy='functions/src/privacy-acknowledgement.ts';
const modules=['google-firebase-public-keys.mjs','verified-callable-boundary.mjs','supabase-user-privacy-runtime-candidate.mjs','supabase-user-privacy-edge-runtime.mjs'];
const rulesHash='8148618cc84e44ec5b202f83a47cff2a6eb16319939fba5fd85a6ef7e326395e';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),json=x=>JSON.stringify(x,null,2)+'\n';
const head=()=>execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
function exact(sha,p){const file=path.join(root,p);if(!fs.lstatSync(file).isFile())throw Error('NOT_REGULAR_SOURCE:'+p);const b=fs.readFileSync(file),old=execFileSync('git',['show',sha+':'+p],{cwd:root,maxBuffer:16*1024*1024});if(!b.equals(old))throw Error('NOT_COMMIT_EXACT:'+p);return b;}
function oneReplace(source,from,to){if(source.split(from).length!==2)throw Error('SOURCE_IMPORT_OR_MARKER_CHANGED');return source.replace(from,to);}
function assemble(sha,inputs){
 if(!/^[a-f0-9]{40}$/.test(sha)||hash(inputs[rules])!==rulesHash)throw Error('EXACT_APPROVED_RULES_REQUIRED');
 const out={};const manifest={schema:'xmood-user-privacy-read-edge-v1',scope:'OWN_CURRENT_PRIVACY_ACK_GET_READ_ONLY',sourceSha:sha,projectRef:'wlhgbskmmrqlhcksomwm',functionName:'firebase-callable',gatewayVerifyJwt:true,liveGatewayAcceptance:'NOT_RUN',liveFirestoreSelfReadAcceptance:'NOT_RUN',userDataRead:false,writeAcknowledgement:false,databaseAccess:'OWN_CURRENT_PRIVACY_GET_WITH_FIREBASE_SELF_TOKEN_ONLY',iamGrants:'NONE',rulesSha256:rulesHash,configuration:'NOT_INCLUDED',releaseAuthorized:false,files:[]};
 out['supabase/config.toml']=Buffer.from('# Build-only scoped candidate.\nproject_id = "wlhgbskmmrqlhcksomwm"\n[functions.firebase-callable]\nverify_jwt = true\nentrypoint = "./functions/firebase-callable/index.ts"\n');
 let source=inputs[entry].toString();source=oneReplace(source,"'./supabase-user-privacy-edge-runtime.mjs'","'../_shared/supabase-user-privacy-edge-runtime.mjs'");source=oneReplace(source,'SOURCE_SHA_BUILD_INJECTION_REQUIRED',sha);
 out['supabase/functions/firebase-callable/index.ts']=Buffer.from(source);
 for(const name of modules){let b=inputs['workers/'+name];if(['supabase-user-privacy-runtime-candidate.mjs','supabase-user-privacy-edge-runtime.mjs'].includes(name))b=Buffer.from(oneReplace(b.toString(),"'../functions/src/privacy-acknowledgement.ts'","'./privacy-acknowledgement.ts'"));out['supabase/functions/_shared/'+name]=b;}
 out['supabase/functions/_shared/privacy-acknowledgement.ts']=inputs[policy];
 for(const [f,b]of Object.entries(out).sort(([a],[b])=>a.localeCompare(b)))manifest.files.push({path:f,bytes:b.length,sha256:hash(b)});
 out['privacy-read-scope.json']=Buffer.from(json(manifest));out['artifact.sha256']=Buffer.from(Object.keys(out).sort().map(f=>hash(out[f])+'  '+f+'\n').join(''));return{out,manifest};
}
const inputs=[entry,rules,policy,...modules.map(m=>'workers/'+m)];
function plan(sha){for(const p of ['scripts/build-user-privacy-read-edge.cjs','scripts/test_supabase_user_privacy_runtime_candidate.mjs'])exact(sha,p);return assemble(sha,Object.fromEntries(inputs.map(p=>[p,exact(sha,p)])));}
function list(dir,rel=''){return fs.readdirSync(path.join(dir,rel)).flatMap(n=>{const f=path.join(rel,n),p=path.join(dir,f),s=fs.lstatSync(p);if(s.isSymbolicLink()||!s.isDirectory()&&!s.isFile())throw Error('UNSAFE_ARTIFACT_NODE');return s.isDirectory()?list(dir,f):[f]});}
function verify(dir,files){if(!fs.lstatSync(dir).isDirectory())throw Error('UNSAFE_ARTIFACT_ROOT');assert.deepEqual(list(dir).sort(),Object.keys(files).sort());for(const [f,b]of Object.entries(files))if(!fs.readFileSync(path.join(dir,f)).equals(b))throw Error('ARTIFACT_MISMATCH:'+f);}
if(require.main===module){const [mode,dir]=process.argv.slice(2);if(!['build','verify'].includes(mode)||!path.isAbsolute(dir??''))throw Error('usage build-user-privacy-read-edge.cjs build|verify ABSOLUTE_DIR');const {out,manifest}=plan(head());if(mode==='build'){if(fs.existsSync(dir))throw Error('OUTPUT_ALREADY_EXISTS');fs.mkdirSync(dir,{recursive:true});for(const [f,b]of Object.entries(out)){const p=path.join(dir,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b,{flag:'wx'});}}verify(dir,out);console.log(JSON.stringify({scope:manifest.scope,sourceSha:manifest.sourceSha,manifestSha256:hash(out['artifact.sha256']),releaseAuthorized:false}));}
module.exports={assemble,plan,verify,inputs,root};
