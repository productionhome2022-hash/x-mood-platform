"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {generateKeyPairSync,sign,randomUUID}=require("node:crypto");
// Entirely synthetic fixture key pair, never connected to Supabase or
// represented as a real provider credential/proof.
const {privateKey}=generateKeyPairSync("ec",{namedCurve:"P-256"});
const account="egrtunjiqjleliskeulp",project="wlhgbskmmrqlhcksomwm",bucket="x-mood-platform-media";
const origin="https://"+project+".supabase.co",endpoint=origin+"/storage/v1";
const prefix="xmood/private/v1/",objectKey=prefix+randomUUID(),principalId=randomUUID();
const cache="private, no-store, max-age=0",clock=Date.now();
const body=Buffer.from("89504e470d0a1a0a00010203","hex");
const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(overrides={},head={}){
 const h=enc({alg:"ES256",kid:"unit-synthetic-key",typ:"JWT",...head});
 const p=enc({iss:origin+"/auth/v1",aud:"authenticated",role:"authenticated",sub:principalId,
  is_anonymous:false,iat:Math.floor(clock/1000)-1,exp:Math.floor(clock/1000)+29,...overrides});
 return h+"."+p+"."+sign("sha256",Buffer.from(h+"."+p),{key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
}
function candidate(operation="put"){
 const resource={provider:"supabase",account,project,bucket,endpoint,region:"eu-west-1",verificationRef:"unit-resource",
  checkedAt:clock-1000,expiresAt:clock+60000,hardNoCharge:true,cardRequired:false,paidAddons:false,debtAllowed:false,
  private:true,noPublicAccess:true,noClientCredentials:true,noPublicLinks:true,noCache:true,exclusiveWriteAccess:true,maxBytes:6000000};
 const headers={"cache-control":cache,"accept-encoding":"identity"};
 let method,url,content;
 if(operation==="put"){
  method="POST";url=endpoint+"/object/"+bucket+"/"+objectKey;content=Buffer.from(body);
  Object.assign(headers,{"content-type":"image/png","content-length":String(content.length),"x-upsert":"false"});
 } else if(operation==="get"||operation==="head"){
  method=operation==="get"?"GET":"HEAD";url=endpoint+"/object/authenticated/"+bucket+"/"+objectKey;
  headers["if-match"]='"unit-etag"';
 } else {
  method="DELETE";url=endpoint+"/object/"+bucket;content=Buffer.from(JSON.stringify({prefixes:[objectKey]}));
  Object.assign(headers,{"content-type":"application/json","content-length":String(content.length)});
 }
 return {provider:"supabase",operation,method,url,headers,body:content,redirect:"error",signal:new AbortController().signal,resource};
}
function credentials(req){
 const tokenId=randomUUID(),scope={provider:req.provider,account,project,bucket,objectKey:req.objectKey,operation:req.operation,
   fingerprint:req.fingerprint,resourceVerificationRef:req.resourceVerificationRef,version:1,
   providerOperation:{put:"storage.object.upload",get:"storage.object.get_authenticated",head:"storage.object.get_authenticated_info",delete:"storage.object.delete_many"}[req.operation],
   policyRef:"unit-policy",authorizationRef:"unit-auth",reservationRef:"unit-reserve"};
 return {apiKey:"sb_publishable_"+"synthetic_fixture_only_123456789",accessToken:jwt({jti:tokenId,xmood_storage:scope}),
  proof:{provider:"supabase",account,project,bucket,objectKey:req.objectKey,operation:req.operation,
   fingerprint:req.fingerprint,resourceVerificationRef:req.resourceVerificationRef,
   credentialKind:"restricted-server-workload-jwt",serverOnly:true,scopeVerified:true,
   signatureVerified:true,rlsEnforced:true,noBypassRls:true,noClientToken:true,noOtherGrants:true,
   providerPolicyVerified:true,policyRef:"unit-policy",authorizationRef:"unit-auth",reservationRef:"unit-reserve",tokenId,credentialRef:"unit-credential",evidenceRef:"unit-evidence",
   checkedAt:clock,expiresAt:clock+20000,principalId}};
}
function response(url,status=200,headers={"cache-control":cache}){
 const r=new Response(status===204?null:Buffer.from("fixture"),{status,headers});
 Object.defineProperty(r,"url",{value:url});
 return r;
}
async function harness(options={}){
 const {createSupabaseStorageTransport}=await import("../storage/supabase-rest-transport.mjs");
 const calls=[],resolutions=[];
 const resolveCredential=async req=>{resolutions.push(req);return options.resolve?options.resolve(req):credentials(req);};
 const fetchImpl=async(url,init)=>{calls.push({url,init});return options.fetch?options.fetch(url,init):response(url);};
 const request=createSupabaseStorageTransport({resolveCredential,fetchImpl,now:()=>clock,...options.config});
 return {request,calls,resolutions,createSupabaseStorageTransport};
}
test("exact standard private upload, authenticated GET/HEAD and single-object DELETE use restricted server credentials",async()=>{
 const h=await harness();
 for(const op of ["put","get","head","delete"]){
  const input=candidate(op),r=await h.request(input);
  assert.equal(r.url,input.url);
  const c=h.calls.at(-1),q=h.resolutions.at(-1);
  assert.equal(c.url,input.url);assert.equal(c.init.method,input.method);
  assert.equal(c.init.redirect,"error");assert.equal(c.init.credentials,"omit");assert.equal(c.init.cache,"no-store");
  assert.equal(c.init.referrerPolicy,"no-referrer");assert.equal(c.init.signal.aborted,false);
  assert.equal(c.init.headers.get("apikey"),credentials(q).apiKey);
  assert.match(c.init.headers.get("authorization"),/^Bearer /);
  assert.equal(c.init.headers.get("cache-control"),cache);
  assert.equal(q.objectKey,objectKey);assert.equal(q.operation,op);assert.match(q.fingerprint,/^[0-9a-f]{64}$/);
  assert.equal(Object.hasOwn(q,"body"),false);assert.equal(Object.hasOwn(q,"url"),false);
  assert.equal(Object.hasOwn(input.headers,"authorization"),false);
  if(op==="put")assert.equal(c.init.headers.get("x-upsert"),"false");
  assert.deepEqual(c.init.body,input.body);
 }
});
test("wrong account, project, bucket, scheme, query, public URL, traversal or signing route denies before credential or fetch",async()=>{
 for(const mut of [
  r=>r.resource.account="foreign",r=>r.resource.project="foreign",r=>r.resource.bucket="foreign",
  r=>r.resource.expiresAt=clock,r=>r.resource.private=false,r=>r.resource.noCache=false,
  r=>r.url=r.url.replace("https:","http:"),r=>r.url+="?download=1",r=>r.url+="#fragment",
  r=>r.url=r.url.replace(bucket,"another"),r=>r.url=r.url.replace(prefix,"../"),
  r=>r.url=r.url.replace(prefix,"xmood/private/v1/%2e%2e/"),r=>r.url=r.url.replace("/object/","/object/public/"),
  r=>r.url=r.url.replace("/object/","/object/upload/sign/"),r=>r.url=r.url.replace(project+".supabase.co","foreign.example"),
  r=>r.redirect="follow",r=>r.method="PUT",r=>r.headers.authorization="Bearer caller",
  r=>r.headers["x-upsert"]="true",r=>r.headers["content-length"]="999"
 ]){
  const h=await harness(),r=candidate();mut(r);
  await assert.rejects(h.request(r),/SUPABASE_PRIVATE_TRANSPORT_UNAVAILABLE/);
  assert.equal(h.resolutions.length,0);assert.equal(h.calls.length,0);
 }
});
test("GET and DELETE cannot address public or multiple objects or smuggle an extra operation",async()=>{
 for(const [op,mut] of [
  ["get",r=>r.url=r.url.replace("/authenticated/","/public/")],
  ["get",r=>r.headers["if-match"]="*"],
  ["head",r=>r.body=Buffer.from("bad")],
  ["delete",r=>{r.body=Buffer.from(JSON.stringify({prefixes:[objectKey,prefix+randomUUID()]}));r.headers["content-length"]=String(r.body.length)}],
  ["delete",r=>{r.body=Buffer.from('{"prefixes":["'+objectKey+'"],"prefixes":["'+objectKey+'"]}');r.headers["content-length"]=String(r.body.length)}],
  ["delete",r=>r.url+="/"+objectKey],
  ["delete",r=>{r.body=Buffer.from(JSON.stringify({prefixes:[prefix+"../foreign"]}));r.headers["content-length"]=String(r.body.length)}]
 ]){
  const h=await harness(),r=candidate(op);mut(r);
  await assert.rejects(h.request(r),/UNAVAILABLE/);
  assert.equal(h.resolutions.length,0);assert.equal(h.calls.length,0);
 }
});
test("credential resolver cannot supply admin key, client JWT, broad RLS bypass, stale or foreign scope",async()=>{
 for(const mut of [
  c=>c.apiKey="sb_secret_"+"synthetic_secret_fixture",c=>c.apiKey=jwt(),
  c=>c.accessToken=jwt({role:"service_role"}),c=>c.accessToken=jwt({iss:"https://securetoken.google.com/mawda-app-2026"}),
  c=>c.accessToken=jwt({is_anonymous:true}),c=>c.accessToken=jwt({aud:"anon"}),
  c=>c.accessToken=jwt({iat:Math.floor(clock/1000)-1000}),c=>c.accessToken=jwt({exp:Math.floor(clock/1000)-1}),
  c=>c.accessToken=jwt({}, {alg:"HS256"}),c=>c.accessToken=jwt({sub:randomUUID()}),
  c=>c.proof.noBypassRls=false,c=>c.proof.rlsEnforced=false,c=>c.proof.noOtherGrants=false,
  c=>c.proof.noClientToken=false,c=>c.proof.signatureVerified=false,c=>c.proof.serverOnly=false,
  c=>c.proof.objectKey=prefix+randomUUID(),c=>c.proof.operation="get",c=>c.proof.fingerprint="foreign",
  c=>c.proof.resourceVerificationRef="foreign",c=>c.proof.account="foreign",
  c=>c.proof.checkedAt=clock-30001,c=>c.proof.expiresAt=clock-1
 ]){
  const h=await harness({resolve:q=>{const c=credentials(q);mut(c);return c;}});
  await assert.rejects(h.request(candidate()),/SUPABASE_PRIVATE_TRANSPORT_UNAVAILABLE/);
  assert.equal(h.resolutions.length,1);assert.equal(h.calls.length,0);
 }
});
test("body, headers and URL are snapshotted before asynchronous credential resolution",async()=>{
 const input=candidate();const originalUrl=input.url;
 const h=await harness({resolve:q=>{
  input.body.fill(0);input.headers["x-upsert"]="true";input.url="https://foreign.example";
  input.resource.project="foreign";
  return credentials(q);
 }});
 await h.request(input);
 assert.equal(h.calls[0].url,originalUrl);assert.equal(h.calls[0].init.headers.get("x-upsert"),"false");
 assert.deepEqual(h.calls[0].init.body,body);
});
test("provider must actually return no-store; do not manufacture cache headers or follow redirects",async()=>{
 for(const bad of [
  url=>response(url,200,{"cache-control":"private, max-age=0"}),
  url=>response(url,200,{"cache-control":"no-store, public"}),
  url=>response(url,200,{"cache-control":"no-store, max-age=60"}),
  url=>response(url,200,{"cache-control":"no-store, s-maxage=60"}),
  url=>response(url,200,{"cache-control":"x-no-store"}),
  url=>response(url,302,{"location":"https://foreign.example"}),
  url=>response("https://foreign.example",200),
  url=>{const r=response(url);Object.defineProperty(r,"redirected",{value:true});return r;}
 ]){
  const h=await harness({fetch:bad});
  await assert.rejects(h.request(candidate("get")),/UNAVAILABLE/);
  assert.equal(h.calls.length,1);
 }
});
test("expired/aborted authorization and delayed resolver or transport fail closed without leaking provider errors",async()=>{
 const h=await harness(),r=candidate(),ctrl=new AbortController();ctrl.abort();r.signal=ctrl.signal;
 await assert.rejects(h.request(r),/UNAVAILABLE/);assert.equal(h.calls.length,0);
 const slow=await harness({config:{maxTimeoutMs:5},resolve:async q=>{await new Promise(r=>setTimeout(r,25));return credentials(q);}});
 await assert.rejects(slow.request(candidate()),/UNAVAILABLE/);assert.equal(slow.calls.length,0);
 const late=await harness({config:{maxTimeoutMs:5},fetch:async(url)=>{await new Promise(r=>setTimeout(r,25));return response(url);}});
 await assert.rejects(late.request(candidate()),/UNAVAILABLE/);assert.equal(late.calls.length,1);
 const secret=await harness({fetch:()=>{throw new Error("synthetic-secret-provider-detail");}});
 await assert.rejects(secret.request(candidate()),e=>e.message==="SUPABASE_PRIVATE_TRANSPORT_UNAVAILABLE");
 assert.equal(secret.calls.length,1);
});
test("explicit dependencies required, no default network or credentials",async()=>{
 const {createSupabaseStorageTransport}=await harness();
 assert.throws(()=>createSupabaseStorageTransport({}),/UNAVAILABLE/);
 assert.throws(()=>createSupabaseStorageTransport({resolveCredential:async()=>null,fetchImpl:async()=>null,maxTimeoutMs:6000}),/UNAVAILABLE/);
});

async function scopedHarness(options={}){
 const {createScopedSupabaseWorkloadResolver,scopedStoragePolicyAllows}=await import("../storage/supabase-workload-credential.mjs");
 const {createHash,createPublicKey}=require("node:crypto");
 const pub=createPublicKey(privateKey),spkiSha256=createHash("sha256").update(pub.export({type:"spki",format:"der"})).digest("hex");
 const pin={kid:"unit-synthetic-key",alg:"ES256",spkiSha256,publicKeyPem:pub.export({type:"spki",format:"pem"}).toString()};
 const policyFlags=["actualAccountReadbackVerified","providerPolicyVerified","rlsEnforced","exactObjectPolicyVerified",
 "exactOperationPolicyVerified","headRouteIndependentlyVerified","privateBucketVerified","noPublicLinks","noSignedUrlGrant",
 "noListGrant","noUpdateGrant","noOtherGrants","noBypassRls","noMemberOrAnonymousAccess","serverOnly",
 "immutableClaimsVerified","issuerRestrictedToWorkload","issuerCannotMintOtherRoles","providerKeyTrustVerified",
 "financialReadbackVerified","freeOnly","noPaymentMethod","noDebt","noOverage","noUpgrade"];
 const names={put:"storage.object.upload",get:"storage.object.get_authenticated",head:"storage.object.get_authenticated_info",delete:"storage.object.delete_many"};
 const claimsSeen=[],auths=[],exchanges=[];let time=clock;
 const resolver=createScopedSupabaseWorkloadResolver({pinnedKeys:[pin],now:()=>time,
  readPolicy:async req=>({...req,...Object.fromEntries(policyFlags.map(k=>[k,true])),kid:pin.kid,alg:pin.alg,spkiSha256,
   issuer:origin+"/auth/v1",plan:"Free",policyRef:"unit-policy",evidenceRef:"unit-policy-evidence",billingReadbackRef:"unit-billing",
   credentialRef:"unit-credential",principalId,apiKey:"sb_publishable_synthetic_fixture_only_123456789",
   providerOperation:names[req.operation],checkedAt:clock,expiresAt:clock+30000,...options.policy}),
  claimAuthorization:async req=>{auths.push(req);return {...req,currentAuthorizationVerified:true,scopeVerified:true,quotaReserved:true,
   atomicOneShotIssuanceFence:true,durable:true,serverOnly:true,freeOnly:true,
   authorizationRef:"unit-auth",reservationRef:"unit-reserve",tokenId:randomUUID(),evidenceRef:"unit-auth-evidence",
   checkedAt:clock,expiresAt:clock+30000,...options.auth};},
  exchange:async req=>{
   exchanges.push(req);
   let scope={...req.scope,...options.scope};const overrides={jti:req.tokenId,xmood_storage:scope,iat:Math.floor(clock/1000),
   exp:Math.floor(req.expiresAt/1000),...options.claims};
   claimsSeen.push({scope,claims:overrides});let token=jwt(overrides,options.head);
   if(options.badSignature)token=token.slice(0,token.lastIndexOf(".")+1)+Buffer.alloc(64).toString("base64url");
   if(options.late)time=clock+30000;
   return token;
  }});
 const h=await harness({resolve:resolver});
 return {...h,auths,exchanges,claimsSeen,scopedStoragePolicyAllows};
}
test("actual transport calls restricted resolver: authenticated public-key verification and exact signed scopes",async()=>{
 const h=await scopedHarness();
 for(const op of ["put","get","head","delete"]){
  const r=await h.request(candidate(op));assert.equal(r.status,200);
  const claims=JSON.parse(Buffer.from(h.calls.at(-1).init.headers.get("authorization").split(".")[1],"base64url"));
  assert.equal(claims.xmood_storage.operation,op);
  assert.equal(claims.xmood_storage.objectKey,objectKey);
  const q={bucketId:bucket,name:objectKey,providerOperation:claims.xmood_storage.providerOperation,now:clock,
   expectedPrincipalId:principalId,expectedPolicyRef:"unit-policy"};
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,sqlAction:op==="put"?"INSERT":op==="delete"?"DELETE":"SELECT"}),true);
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,sqlAction:"UPDATE"}),false);
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,name:prefix+randomUUID(),sqlAction:"SELECT"}),false);
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,providerOperation:"storage.object.list",sqlAction:"SELECT"}),false);
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,providerOperation:"storage.object.sign",sqlAction:"SELECT"}),false);
  assert.equal(h.scopedStoragePolicyAllows(claims,{...q,expectedPrincipalId:randomUUID(),sqlAction:"SELECT"}),false);
 }
 assert.equal(h.auths.length,4);assert.equal(h.exchanges.length,4);
});
test("missing provider policy, billing evidence or independently distinguished HEAD route fails before authority or signing",async()=>{
 for(const policy of [{headRouteIndependentlyVerified:false},{issuerCannotMintOtherRoles:false},{noOtherGrants:false},
 {actualAccountReadbackVerified:false},{noPaymentMethod:false},{noUpgrade:false},{plan:"Pro"},{noOverage:false},
 {spkiSha256:"f".repeat(64)},{providerOperation:"storage.object.list"}]){
  const h=await scopedHarness({policy});
  await assert.rejects(h.request(candidate()),/UNAVAILABLE/);
  assert.equal(h.auths.length,0);assert.equal(h.exchanges.length,0);assert.equal(h.calls.length,0);
 }
});
test("missing reserved one-shot authorization, mismatched operation or policy fails before broker exchange",async()=>{
 for(const auth of [{atomicOneShotIssuanceFence:false},{quotaReserved:false},{currentAuthorizationVerified:false},
  {operation:"delete"},{policyRef:"wrong"},{reservationRef:""},{expiresAt:clock}]){
  const h=await scopedHarness({auth});
  await assert.rejects(h.request(candidate()),/UNAVAILABLE/);
  assert.equal(h.exchanges.length,0);assert.equal(h.calls.length,0);
 }
});
test("forged signature, wrong claims/kid, stale response and broadened signed object scope never reach provider",async()=>{
 for(const option of [{badSignature:true},{scope:{objectKey:prefix+randomUUID()}},{scope:{operation:"delete"}},
 {scope:{fingerprint:"a".repeat(64)}},{scope:{policyRef:"foreign"}},{scope:{reservationRef:"foreign"}},
 {scope:{providerOperation:"storage.object.list"}},{claims:{role:"service_role"}},{claims:{jti:randomUUID()}},
 {claims:{iss:"https://foreign.example"}},{claims:{exp:Math.floor(clock/1000)+120}},{head:{kid:"other"}},{late:true}]){
  const h=await scopedHarness(option);
  await assert.rejects(h.request(candidate()),/UNAVAILABLE/);
  assert.equal(h.auths.length,1);assert.equal(h.exchanges.length,1);assert.equal(h.calls.length,0);
 }
});
