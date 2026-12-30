/* Source-only helper for an existing Firebase session. It does not initialize
 * Auth or App Check, perform sign-in, send mail, create accounts, copy tokens,
 * inspect storage, access DB or log credentials. Call on an explicit
 * user-triggered proof action only, with existing application SDK instances.
 */
import {IDENTITY} from './verified-callable-boundary.mjs';
import {IDENTITY_PROOF_ENDPOINT} from './supabase-firebase-identity-proof-candidate.mjs';
const unavailable=()=>Object.freeze({status:'PROOF_UNAVAILABLE',platformAdmission:false});
export async function proveExistingFirebaseIdentity({auth,appCheck,getAppCheckToken,explicitUserAction=false,
 fetchImpl=globalThis.fetch,origin=globalThis.location?.origin}={}){
 if(explicitUserAction!==true||origin!==IDENTITY.brandedOrigin||typeof auth?.authStateReady!=='function'||
   typeof getAppCheckToken!=='function'||typeof fetchImpl!=='function'||
   auth.app?.options?.projectId!==IDENTITY.projectId||auth.app?.options?.appId!==IDENTITY.webAppId||
   appCheck?.app!==auth.app)return unavailable();
 try{
  await auth.authStateReady();
  const user=auth.currentUser;
  if(!user||user.isAnonymous!==false||user.emailVerified!==true||typeof user.getIdTokenResult!=='function')return unavailable();
  const tokenResult=await user.getIdTokenResult(true);
  if(!['google.com','password'].includes(tokenResult?.signInProvider)||typeof tokenResult.token!=='string'||
    auth.currentUser!==user)return unavailable();
  const appToken=await getAppCheckToken(appCheck,true);
  if(typeof appToken?.token!=='string'||auth.currentUser!==user)return unavailable();
  const response=await fetchImpl(IDENTITY_PROOF_ENDPOINT,{method:'POST',mode:'cors',credentials:'omit',
   cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000),
   headers:{Authorization:'Bearer '+tokenResult.token,'X-Firebase-AppCheck':appToken.token,'Content-Type':'application/json'},
   body:'{}'});
  if(!response||response.url!==IDENTITY_PROOF_ENDPOINT||response.redirected!==false||
     response.status!==200||auth.currentUser!==user)return unavailable();
  const value=await response.json();
  if(!value||Object.keys(value).sort().join(',')!=='accountRevocationChecked,accountTokenVerified,appAuthenticityVerified,platformAdmission,status'||
    value.status!=='VERIFIED_EXISTING_FIREBASE_ACCOUNT_ONLY'||value.accountRevocationChecked!==true||
    value.accountTokenVerified!==true||value.appAuthenticityVerified!==true||value.platformAdmission!==false)return unavailable();
  return Object.freeze({status:value.status,platformAdmission:false});
 }catch{return unavailable()}
}
