import vm from 'node:vm';
import assert from 'node:assert/strict';
export function checkWorker(source){
 let handler;
 const self={location:{origin:'https://x-mood-platform.web.app'},addEventListener:(kind,fn)=>{if(kind==='fetch')handler=fn;}};
 vm.runInNewContext(source,{self,URL,Response,fetch:()=>{throw Error('Worker must not fetch auth requests');}});
 assert.equal(typeof handler,'function');
 function request(url,method='GET',mode='cors'){
  let response;
  handler({request:{url,method,mode},respondWith:r=>{response=r;}});
  return response;
 }
 for(const u of [
  'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=test',
  'https://identitytoolkit.googleapis.com/v2/recaptchaConfig?key=test',
  'https://securetoken.googleapis.com/v1/token?key=test',
  'https://wlhgbskmmrqlhcksomwm.supabase.co/functions/v1/xmood-access-v1'
 ]) assert.equal(request(u,'POST'),undefined,'auth must pass to browser: '+u);
 const denied=request('https://untrusted.example/collect','POST');
 assert.equal(denied.status,404,'untrusted origin remains denied');
}
