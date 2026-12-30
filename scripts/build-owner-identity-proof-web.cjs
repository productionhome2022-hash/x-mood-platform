'use strict';
// Build and verify an exact owner-proof candidate. No hosting write,
// provider configuration, account authentication or privilege is performed here.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const base=require('./app-check-proof/build.cjs'),proof=require('../tool/security_identity_proof/assemble.cjs');
const root=path.resolve(__dirname,'..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex'),json=x=>JSON.stringify(x,null,2)+'\n';
function exact(sha,p){const f=path.join(root,p);if(!fs.lstatSync(f).isFile())throw Error('NOT_REGULAR_SOURCE:'+p);const b=fs.readFileSync(f),c=execFileSync('git',['show',sha+':'+p],{cwd:root,maxBuffer:24*1024*1024});if(!b.equals(c))throw Error('SOURCE_NOT_COMMIT_EXACT:'+p);return b;}
function plan(sha,config){
 if(!/^[a-f0-9]{40}$/.test(sha)||typeof config?.releaseEnabled!=='boolean')throw Error('INVALID_CANDIDATE_MODE');
 for(const p of ['scripts/build-owner-identity-proof-web.cjs','tool/security_identity_proof/assemble.cjs','scripts/test_existing_owner_email_proof.mjs','tool/owner_identity_web_artifact.test.cjs','tool/owner_identity_browser.test.cjs','scripts/verify-owner-identity-proof-web-live.cjs','.github/workflows/scoped-owner-identity-proof-web-build.yml','.github/workflows/scoped-owner-identity-proof-web-hosting.yml','functions/package-lock.json']) exact(sha,p);
 const current=base.plan(sha,{apiKey:config.apiKey,siteKey:config.siteKey});
 const prior=Object.fromEntries(Object.entries(current.all).filter(([f])=>f.startsWith('site/')).map(([f,b])=>[f.slice(5),b]));
 const sources=Object.fromEntries(Object.entries(proof.sources).map(([out,src])=>[out,exact(sha,src)]));
 const sdk=Object.fromEntries(Object.keys(proof.sdkHashes).map(f=>[f,fs.readFileSync(path.join(root,'functions/node_modules/firebase',f))]));
 const files=proof.assemble(prior,sources,sdk,JSON.parse(exact(sha,'functions/package-lock.json')),config);
 const hosting=JSON.parse(current.all['hosting.json']);hosting.hosting.headers.push(...proof.headers);
 for(const [f,b]of Object.entries(prior))assert(b.equals(files[f]),'PREEXISTING_FILE_CHANGED:'+f);
 const metadata={scope:'NO_DATA_EXISTING_OWNER_IDENTITY_PROOF_ONLY',sourceSha:sha,providerProject:'mawda-app-2026',existingOfficialSite:'https://x-mood-platform.web.app/',proofPage:'/security-identity-proof.html',gatewayVerifyJwt:true,accountCreation:false,databaseAccess:'NONE',iamGrants:'NONE',platformAdmission:false,publicProofEnabled:config.releaseEnabled,releaseAuthorized:false,liveOwnerProof:'NOT_RUN',liveGatewayAcceptance:'NOT_RUN',baseExistingFiles:Object.keys(prior).length,baseExistingFilesByteIdentical:true,hostingConfigSha256:hash(json(hosting)),files:Object.entries(files).sort(([a],[b])=>a.localeCompare(b)).map(([file,b])=>({file,bytes:b.length,sha256:hash(b)}))};
 const all={'hosting.json':Buffer.from(json(hosting)),'scope.json':Buffer.from(json(metadata))};for(const [f,b]of Object.entries(files))all['site/'+f]=b;all['artifact.sha256']=Buffer.from(Object.keys(all).sort().map(f=>hash(all[f])+'  '+f+'\n').join(''));return{all,metadata};
}
function cliConfig(){return{apiKey:process.env.WEB_FIREBASE_API_KEY,siteKey:process.env.WEB_APP_CHECK_SITE_KEY,authDomain:process.env.XMOOD_WEB_AUTH_DOMAIN,verificationPublicJwk:JSON.parse(process.env.XMOOD_OWNER_PROOF_VERIFICATION_JWK??'null'),releaseEnabled:process.env.XMOOD_OWNER_PROOF_BUILD_MODE==='SIGNED_GRANT_REQUIRED'};}
if(require.main===module){const [mode,dir]=process.argv.slice(2);if(!['build','verify'].includes(mode)||!path.isAbsolute(dir??''))throw Error('usage build|verify ABSOLUTE_DIR');const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();const {all,metadata}=plan(sha,cliConfig());if(mode==='build')base.write(dir,all);base.verify(dir,all);console.log(JSON.stringify({sourceSha:sha,scope:metadata.scope,files:metadata.files.length,originalFiles:metadata.baseExistingFiles,active:metadata.publicProofEnabled,releaseAuthorized:false,manifestSha256:hash(all['artifact.sha256'])}));}
module.exports={plan,cliConfig};
