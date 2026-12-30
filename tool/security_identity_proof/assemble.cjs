'use strict';
// Candidate assembly only. Does not publish or write any files.
// Build must separately pass the governing source/release/hosting gates.
const crypto=require('node:crypto');
const sdkVersion='11.10.0',sdkIntegrity='sha512-nKBXoDzF0DrXTBQJlZa+sbC5By99ysYU1D6PkMRYknm0nCW7rJly47q492Ht7Ndz5MeYSBuboKuhS1e6mFC03w==';
const sdkHashes=Object.freeze({
 'firebase-app.js':'4d9abd3498468cf6a2d8d9c88f466da0a70ceec578bd15e9607fa0fb66f5eeef',
 'firebase-app-check.js':'d7c91f775a941faee88eb39afef2677a5d7f11e1c8825950823bdc05ad17ccaa',
 'firebase-auth.js':'5eea4f1cb34b394f5fce7d2f5be6ad35997713456bd283e55c372b5fe889dace',
});
const page='security-identity-proof.html',prefix='security-identity-proof/';
const sources=Object.freeze({[page]:'tool/security_identity_proof/proof.html',
 [prefix+'proof.css']:'tool/security_identity_proof/proof.css',
 [prefix+'proof-runtime.mjs']:'tool/security_identity_proof/proof-runtime.mjs',
 [prefix+'owner-email-link-flow.mjs']:'tool/security_identity_proof/owner-email-link-flow.mjs',
 [prefix+'sealed-owner-proof-grant.mjs']:'tool/security_identity_proof/sealed-owner-proof-grant.mjs'});
const proofCsp="default-src 'none'; script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; style-src 'self'; img-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; connect-src https://firebaseappcheck.googleapis.com/v1/ https://content-firebaseappcheck.googleapis.com/v1/ https://identitytoolkit.googleapis.com/v1/ https://identitytoolkit.googleapis.com/v2/recaptchaConfig https://securetoken.googleapis.com/v1/ https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/firebase-identity-proof https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const headers=Object.freeze([{source:'/'+page,headers:[{key:'Content-Security-Policy',value:proofCsp},{key:'Cache-Control',value:'no-store'},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'X-Content-Type-Options',value:'nosniff'}]}]);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function exactJwk(jwk){
 return jwk&&jwk.kty==='EC'&&jwk.crv==='P-256'&&/^[A-Za-z0-9_-]{43}$/.test(jwk.x??'')&&/^[A-Za-z0-9_-]{43}$/.test(jwk.y??'')&&
 !Object.hasOwn(jwk,'d')&&Object.keys(jwk).every(k=>['kty','crv','x','y','alg','ext','key_ops','use'].includes(k));
}
function assemble(baseFiles,proofSources,sdkFiles,lock,config){
 const pkg=lock?.packages?.['node_modules/firebase'];if(pkg?.version!==sdkVersion||pkg.integrity!==sdkIntegrity)throw Error('SDK_LOCK_MISMATCH');
 if(!config||typeof config.releaseEnabled!=='boolean'||!/^AIza[A-Za-z0-9_-]{35}$/.test(config.apiKey??'')||
 !/^6[A-Za-z0-9_-]{20,100}$/.test(config.siteKey??'')||
 !['mawda-app-2026.firebaseapp.com','x-mood-platform.web.app'].includes(config.authDomain)||!exactJwk(config.verificationPublicJwk))throw Error('PUBLIC_CONFIG_INCOMPLETE');
 if(Object.keys(config).some(k=>!['releaseEnabled','apiKey','siteKey','authDomain','verificationPublicJwk'].includes(k)))throw Error('UNEXPECTED_PRIVATE_OR_PUBLIC_CONFIG');
 const extra={};for(const p of Object.keys(sources)){if(!Buffer.isBuffer(proofSources[p]))throw Error('SOURCE_MISSING:'+p);extra[p]=proofSources[p];}
 for(const [name,want] of Object.entries(sdkHashes)){
 const b=sdkFiles[name];if(!Buffer.isBuffer(b)||hash(b)!==want)throw Error('SDK_BYTES_MISMATCH:'+name);
 extra[prefix+name]=b;
 if(name!=='firebase-app.js'){
 const remote='https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js',s=b.toString('utf8');
 if(s.split(remote).length!==2)throw Error('SDK_IMPORT_SHAPE_CHANGED:'+name);
 extra[prefix+name]=Buffer.from(s.replace(remote,'./firebase-app.js'));
 }}
 extra[prefix+'provider-config.mjs']=Buffer.from('export const PUBLIC_CONFIG=Object.freeze('+JSON.stringify({
  apiKey:config.apiKey,authDomain:config.authDomain,projectId:'mawda-app-2026',appId:'1:697303475139:web:8869603bda6f1a3c3ed376'})+');\n'+
  'export const RECAPTCHA_SITE_KEY='+JSON.stringify(config.siteKey)+';\n'+
  'export const PROOF_VERIFICATION_PUBLIC_JWK=Object.freeze('+JSON.stringify(config.verificationPublicJwk)+');\n'+
  'export const PROOF_RELEASE_ENABLED='+JSON.stringify(config.releaseEnabled)+';\n');
 for(const p of Object.keys(extra))if(Object.hasOwn(baseFiles,p))throw Error('BASE_LANDING_COLLISION:'+p);
 return {...baseFiles,...extra};
}
module.exports={sources,sdkHashes,sdkVersion,sdkIntegrity,headers,assemble};
