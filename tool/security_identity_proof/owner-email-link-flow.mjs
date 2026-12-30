/* Source-only owner Email Secure Link proof. No provider change or deployment.
 * A private release operator MUST independently verify the approved expected
 * account, disabledUserSignup=true, and a continuously held settings interlock.
 * It must bind the short-lived signed authorization to the exact email/account and
 * verify the returned Firebase UID. Client-local proof alone is not server admission.
 */
export const PROOF_PAGE='https://x-mood-platform.web.app/security-identity-proof.html';
export const PROJECT_ID='mawda-app-2026';
export const APP_ID='1:697303475139:web:8869603bda6f1a3c3ed376';
const SCOPE='EXISTING_OWNER_EMAIL_LINK_NO_DATA_PROOF';
const stamp=x=>Number.isSafeInteger(x)&&x>=0;
const str=(x,n,m)=>typeof x==='string'&&x.length>=n&&x.length<=m;
const flowId=x=>str(x,22,128)&&/^[A-Za-z0-9_-]+$/.test(x);
const proofCode=x=>str(x,128,8192)&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const emailOk=x=>str(x,3,254)&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x);
const sameEmail=(a,b)=>typeof a==='string'&&a.toLowerCase()===b.toLowerCase();
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const unavailable=()=>Object.freeze({status:'PROOF_UNAVAILABLE',platformAdmission:false});
const fail=()=>{throw Error('PROOF_UNAVAILABLE')};
const pending=()=>Object.freeze({status:'LINK_SENT',platformAdmission:false});
function verifiedReceipt(v,phase,at,id){
 // Receipt is from the independently pinned signed-grant verifier, not a
 // bare caller boolean. It does not itself enforce the provider setting.
 if(!plain(v)||v.scope!==SCOPE||v.projectId!==PROJECT_ID||v.appId!==APP_ID||
 v.phase!==phase||v.expectedExistingAccountVerified!==true||v.ownerDecisionVerified!==true||
 v.signupDisabledVerified!==true||v.signupInterlockHeld!==true||v.emailLinkProviderEnabledVerified!==true||v.brandedCallbackVerified!==true||!flowId(v.flowId)||
 (id!==undefined&&v.flowId!==id)||!stamp(v.verifiedAtMs)||v.verifiedAtMs>at||
 at-v.verifiedAtMs>120000||!stamp(v.expiresAtMs)||v.expiresAtMs<=at+1000||
 v.expiresAtMs-v.verifiedAtMs>5*60*1000||v.platformAdmission!==false||
 (phase==='confirm'&&v.exactExpectedUidVerified!==true))fail();
 return v;
}
/** Browser URL only; Firebase verifies action code, auth domain and expiry.
 * No email in callback, no redirect to other origin, no tenant, no dynamic path.
 * Only direct Firebase action-link form is accepted; unsupported wrappers block.
 */
function callbackFor(id){if(!flowId(id))fail();return PROOF_PAGE+'?proofState='+encodeURIComponent(id)}
function callbackState(value){
 const u=new URL(value);if(u.origin!==new URL(PROOF_PAGE).origin||u.pathname!==new URL(PROOF_PAGE).pathname||u.hash||
 [...u.searchParams.keys()].join(',')!=='proofState'||!flowId(u.searchParams.get('proofState')))fail();
 return u.searchParams.get('proofState');
}
function checkCallback(link,sdk,apiKey){
 const u=new URL(link);
 if(u.origin!==new URL(PROOF_PAGE).origin||u.pathname!==new URL(PROOF_PAGE).pathname||u.hash||
 !u.searchParams.get('oobCode')||u.searchParams.get('mode')!=='signIn'||
 u.searchParams.get('apiKey')!==apiKey||u.searchParams.has('tenantId')||
 [...u.searchParams.keys()].some(k=>!['oobCode','mode','apiKey','continueUrl','lang','proofState'].includes(k))||
 [...new Set(u.searchParams.keys())].some(k=>u.searchParams.getAll(k).length!==1))fail();
 if(sdk.isSignInWithEmailLink(link)!==true)fail();
 const parsed=sdk.parseActionCodeURL(link);
 if(!parsed||parsed.operation!=='EMAIL_SIGNIN'||parsed.apiKey!==apiKey||parsed.tenantId)fail();
 const ids=[];
 if(u.searchParams.has('proofState'))ids.push(u.searchParams.get('proofState'));
 if(u.searchParams.has('continueUrl'))ids.push(callbackState(u.searchParams.get('continueUrl')));
 if(parsed.continueUrl)ids.push(callbackState(parsed.continueUrl));
 if(ids.length===0||!ids.every(id=>id===ids[0]&&flowId(id)))fail();
 return ids[0];
}
export function createExistingOwnerEmailProof({sdk,authorize,apiKey,origin,now=Date.now}={}){
 if(origin!==new URL(PROOF_PAGE).origin||typeof apiKey!=='string'||!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey)||
 typeof authorize!=='function'||typeof sdk?.getAppCheckToken!=='function'||
 !['sendSignInLinkToEmail','isSignInWithEmailLink','parseActionCodeURL','signInWithEmailLink','getAdditionalUserInfo','getIdTokenResult','proveGateway','signOut'].every(k=>typeof sdk[k]==='function')||typeof now!=='function')
 return Object.freeze({start:async()=>unavailable(),finish:async()=>unavailable()});
 let busy=false;
 const time=()=>{const t=now();if(!stamp(t))fail();return t};
 async function ask(phase,email,authorizationCode,id,userUid){
 // Verify the exact signed private permit before obtaining any provider token.
 // Malformed or unauthorized requests therefore cannot consume App Check exchanges.
 const v=await authorize({phase,email,authorizationCode,flowId:id,userUid});
 verifiedReceipt(v,phase,time(),id);
 const app=await sdk.getAppCheckToken(true);if(!str(app,16,8192))fail();
 return verifiedReceipt(v,phase,time(),id);
 }
 function input(email,authorizationCode,userAction){
 if(userAction!==true||!emailOk(email)||email!==email.trim()||!proofCode(authorizationCode))fail();
 }
 return Object.freeze({
 async start({email,authorizationCode,explicitUserAction=false}={}){
 if(busy)return unavailable();busy=true;
 try{
 input(email,authorizationCode,explicitUserAction);
 const v=await ask('start',email,authorizationCode);
 // Only a nonsecret opaque correlation id goes into the continuation.
 // Signed release grant binds it to this exact account and owner decision.
 await sdk.sendSignInLinkToEmail(email,{url:callbackFor(v.flowId),handleCodeInApp:true})
 return pending();
 }catch{return unavailable()}finally{busy=false}
 },
 async finish({email,authorizationCode,link,explicitUserAction=false}={}){
 if(busy)return unavailable();busy=true;let signedIn=false;
 try{
 input(email,authorizationCode,explicitUserAction);
 const id=checkCallback(link,sdk,apiKey);
 // Redeem grant requires a fresh independent provider readback for the
 // exact flow id/account; Firebase action code remains one-time.
 await ask('redeem',email,authorizationCode,id);
 signedIn=true;const credential=await sdk.signInWithEmailLink(email,link);
 const user=credential?.user,info=sdk.getAdditionalUserInfo(credential);
 if(!user||info?.isNewUser!==false||user.isAnonymous!==false||user.emailVerified!==true||!sameEmail(user.email,email))fail();
 const token=await sdk.getIdTokenResult(user,true);
 if(token?.signInProvider!=='password'||!str(token.token,16,8192))fail();
 // Match the Firebase SDK user UID to the signed private owner grant.
 // Gateway independently verifies the actual Firebase credential.
 await ask('confirm',email,authorizationCode,id,user.uid);
 const result=await sdk.proveGateway(user);
 if(result?.status!=='VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY'||result.platformAdmission!==false)fail();
 return Object.freeze({status:'VERIFIED_EXISTING_OWNER_IDENTITY_ONLY',platformAdmission:false});
 }catch{return unavailable()}finally{
 // This SDK must be an isolated named app/in-memory Auth; never sign out the
 // regular application. A cleanup failure MUST NOT claim proof completion.
 if(signedIn)try{await sdk.signOut()}catch{busy=false;return unavailable()}
 busy=false;
 }
 }
 });
}
