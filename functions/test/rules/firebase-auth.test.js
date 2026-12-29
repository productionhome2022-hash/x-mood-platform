"use strict";
const {requireVerifiedAuthRoute}=require('../../scripts/verified-firebase-auth-preflight.cjs');
const route=requireVerifiedAuthRoute(); // Before ANY Firebase or Google SDK import.
const test=require('node:test'),{createRequire}=require('node:module');
let attempts=0;const attemptedMethods=[];
const deny=label=>function(){attempts++;attemptedMethods.push(label);throw Error('FORBIDDEN_CREDENTIAL_ATTEMPT');};
function guard(cond,label){if(!cond)throw Error('AUTH_PROBE_ASSERTION:'+label);}
const req=createRequire(require.resolve('firebase-admin/app'));
for(const {GoogleAuth} of [req('google-auth-library'),require('google-auth-library')]){
 for(const name of ['getApplicationDefault','getApplicationDefaultAsync','getClient','getAccessToken','getCredentials','getProjectId','getIdTokenClient','_getApplicationDefaultAsync']){
  const descriptor=Object.getOwnPropertyDescriptor(GoogleAuth.prototype,name);
  if(typeof GoogleAuth.prototype[name]==='function'&&descriptor?.configurable!==false)Object.defineProperty(GoogleAuth.prototype,name,{value:deny('GoogleAuth:'+name),writable:false,configurable:false});
 }
}
const adminApp=require('firebase-admin/app'),{getAuth:adminAuth}=require('firebase-admin/auth');
const {randomUUID}=require('node:crypto');
test("isolated official Firebase Admin Auth SDK account CRUD",async()=>{
 let stage='initialization',admin;
 try {
  const credential=adminApp.applicationDefault();
  for(const name of ['getAccessToken','getProjectId','getIDToken','getServiceAccountEmail','isComputeEngineCredential'])if(typeof credential[name]==='function')Object.defineProperty(credential,name,{value:deny('AdminADC:'+name),writable:false,configurable:false});
  admin=adminApp.initializeApp({projectId:route.projectId,credential});
  const backend=adminAuth(admin);
  // Admin SDK uses its native emulator transport; no project API key, external
  // account, client sign-in, email, password, token construction or role grants.
  stage='fresh-local-state';guard((await backend.listUsers(1)).users.length===0,'fresh-state');
  stage='admin-create';const user=await backend.createUser({uid:randomUUID(),displayName:'isolated-synthetic-probe'});
  guard(typeof user.uid==='string'&&user.uid.length>0&&user.email===undefined&&user.phoneNumber===undefined,'synthetic-local-user');
  guard(!user.customClaims||Object.keys(user.customClaims).length===0,'no-application-role-claims');
  stage='admin-read';guard((await backend.getUser(user.uid)).uid===user.uid,'read');
  stage='admin-update';await backend.updateUser(user.uid,{displayName:'isolated-synthetic-updated'});guard((await backend.getUser(user.uid)).displayName==='isolated-synthetic-updated','update');
  stage='admin-delete';await backend.deleteUser(user.uid);
  let refused=false;try{await backend.getUser(user.uid);}catch(e){refused=e?.code==='auth/user-not-found';}guard(refused,'deleted-read-denied');
  guard((await backend.listUsers(1)).users.length===0,'no-residual-records');
 } catch (_) {throw Error('AUTH_PROBE_STAGE_FAILED:'+stage);} finally {
  // Avoid propagating SDK error objects that may embed unsigned emulator tokens.
  try{if(admin)await adminApp.deleteApp(admin);}catch(_){throw Error('AUTH_PROBE_CLEANUP_FAILED');}
  if(attempts)console.log('FORBIDDEN_CREDENTIAL_METHODS '+JSON.stringify(attemptedMethods));
  guard(attempts===0,'credential-attempt-invalidates-probe');
 }
 console.log('FIREBASE_AUTH_CREDENTIAL_ATTEMPTS_ZERO');
});
