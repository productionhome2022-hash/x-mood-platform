'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const mapping=Object.freeze({
 'index.html':'scripts/landing-only/index.html','404.html':'scripts/landing-only/404.html','landing.css':'scripts/landing-only/landing.css','landing.js':'scripts/landing-only/landing.js','landing-worker.js':'scripts/landing-only/landing-worker.js',
 'install-prompt.js':'web/install-prompt.js','manifest.json':'web/manifest.json',
 'icons/x-mood-192.png':'web/icons/x-mood-192.png','icons/x-mood-512.png':'web/icons/x-mood-512.png','icons/x-mood-512-maskable.png':'web/icons/x-mood-512-maskable.png','icons/apple-touch-icon.png':'web/icons/apple-touch-icon.png',
 'brand/logo.png':'scripts/landing-only/brand/logo.png','brand/wordmark.png':'scripts/landing-only/brand/wordmark.png',
 'scenes/desktop-light.png':'assets/production_cinematic/initial-scope-resolution-exception/X-MOOD-PLATFORM-desktop-day-1672x941.png',
 'scenes/desktop-dark.png':'assets/production_cinematic/initial-scope-resolution-exception/X-MOOD-PLATFORM-desktop-night-1672x941.png'});
const csp="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const headers=[{key:'Cache-Control',value:'no-store, no-cache, must-revalidate, max-age=0'},{key:'Content-Security-Policy',value:csp},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(), payment=(), usb=()'}];
const hosting={hosting:{target:'branded',public:'site',ignore:[],trailingSlash:false,headers:[{source:'**',headers}]}};
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
const json=v=>JSON.stringify(v,null,2)+'\n';
function git(args){return execFileSync('git',['-C',root,...args],{maxBuffer:24*1024*1024});}
function head(){const s=git(['rev-parse','HEAD']).toString().trim();if(!/^[a-f0-9]{40}$/.test(s))throw Error('SOURCE_SHA_INVALID');return s;}
function exactSource(sha,p){const local=path.join(root,p);if(!fs.lstatSync(local).isFile())throw Error('SOURCE_NOT_REGULAR:'+p);const b=fs.readFileSync(local),expected=git(['show',`${sha}:${p}`]);if(!b.equals(expected))throw Error('SOURCE_NOT_COMMIT_EXACT:'+p);return b;}
function dimensions(b){if(b.length<33||!b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||b.toString('ascii',12,16)!=='IHDR'||b.readUInt8(24)!==8||b.readUInt8(25)!==6)throw Error('BRAND_PNG_NOT_RGBA');return [b.readUInt32BE(16),b.readUInt32BE(20)];}
function verifyBrandDerivatives(sha){
 const metadata=JSON.parse(exactSource(sha,'scripts/landing-only/brand/derivatives.json'));
 const approved=[
  ['assets/X-MOOD-PLATFORM-official-transparent.png','scripts/landing-only/brand/logo.png',[1536,1024],[264,176]],
  ['assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png','scripts/landing-only/brand/wordmark.png',[2057,227],[1236,81]]];
 if(metadata.schema!=='xmood-landing-brand-derivatives-v1'||metadata.sourceAssetsUnchanged!==true||!Array.isArray(metadata.derivatives)||metadata.derivatives.length!==2)throw Error('BRAND_DERIVATIVE_SCOPE_MISMATCH');
 for(let i=0;i<approved.length;i++){
  const [src,out,srcSize,outSize]=approved[i],row=metadata.derivatives[i],source=exactSource(sha,src),derivative=exactSource(sha,out);
  if(row.sourcePath!==src||row.outputPath!==out||row.sourceSha256!==sha256(source)||row.outputSha256!==sha256(derivative)||JSON.stringify(row.sourceDimensions)!==JSON.stringify(srcSize)||JSON.stringify(row.outputDimensions)!==JSON.stringify(outSize)||JSON.stringify(dimensions(source))!==JSON.stringify(srcSize)||JSON.stringify(dimensions(derivative))!==JSON.stringify(outSize)||derivative.length>=source.length/2)throw Error('BRAND_DERIVATIVE_IDENTITY_MISMATCH');
 }
}
function expected(sha){verifyBrandDerivatives(sha);for(const p of ['scripts/landing-only/build.cjs','scripts/landing-only/verify.cjs','tool/landing_only.test.cjs','scripts/landing-only/verified-visual-acceptance.json'])exactSource(sha,p);const alias=JSON.parse(exactSource(sha,'.firebaserc'));if(alias.targets?.['mawda-app-2026']?.hosting?.branded?.join(',')!=='x-mood-platform')throw Error('EXACT_HOSTING_TARGET_NOT_VERIFIED');const files={};for(const [dest,src] of Object.entries(mapping))files[dest]=exactSource(sha,src);const m=JSON.parse(files['manifest.json']);if(m.id!=='/'||m.start_url!=='/'||m.scope!=='/'||m.name!=='X-MOOD PLATFORM'||m.related_applications?.[0]?.url!=='https://x-mood-platform.web.app/manifest.json')throw Error('MANIFEST_IDENTITY_MISMATCH');return files;}
function receipt(sha,files){return {scope:'PUBLIC_LANDING_PWA_INSTALL_ONLY',sourceSha:sha,actualProjectId:'mawda-app-2026',hostingTarget:'branded',site:'https://x-mood-platform.web.app/',releaseAuthorized:false,actualDeviceAcceptance:'NOT_RUN',actualLiveRouteDenial:'NOT_RUN',approvedNativeCinematicAssetAcceptance:'OWNER_APPROVED_TEMPORARY_NATIVE_RESOLUTION_ONLY',finalFullHd4kRequirementRemains:true,mobileLandingCinematic:'NONE_PER_APPROVED_REFERENCE',externalProviderAccess:'NONE_IN_ARTIFACT',protectedAccountAndServiceRoutes:'UNAVAILABLE',files:Object.entries(files).sort(([a],[b])=>a.localeCompare(b)).map(([file,bytes])=>({file,sha256:sha256(bytes),bytes:bytes.length})),hostingConfigSha256:sha256(json(hosting))};}
function manifest(sha,files){const bytes={'hosting.json':Buffer.from(json(hosting)),'scope.json':Buffer.from(json(receipt(sha,files)))};for(const [f,v]of Object.entries(files))bytes['site/'+f]=v;return Object.keys(bytes).sort().map(f=>sha256(bytes[f])+'  '+f+'\n').join('');}
function build(out){if(!path.isAbsolute(out))throw Error('ABSOLUTE_OUTPUT_REQUIRED');if(fs.existsSync(out)&&(!fs.lstatSync(out).isDirectory()||fs.readdirSync(out).length))throw Error('OUTPUT_NOT_EMPTY_DIRECTORY');const sha=head(),files=expected(sha);fs.mkdirSync(out,{recursive:true});for(const [f,b]of Object.entries(files)){const p=path.join(out,'site',f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b,{flag:'wx'});}fs.writeFileSync(path.join(out,'hosting.json'),json(hosting),{flag:'wx'});fs.writeFileSync(path.join(out,'scope.json'),json(receipt(sha,files)),{flag:'wx'});fs.writeFileSync(path.join(out,'artifact.sha256'),manifest(sha,files),{flag:'wx'});return receipt(sha,files);}
if(require.main===module){if(process.argv.length!==4||process.argv[2]!=='--out')throw Error('usage: build.cjs --out ABSOLUTE_EMPTY_DIR');console.log(json(build(process.argv[3])));}
module.exports={root,mapping,hosting,sha256,json,head,expected,receipt,manifest,build};
