"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{createHash,randomUUID}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const {createSupplementalRoute,supplementalRoute,supplementalProtocol,verifiedSupplementalCaller,supplementalAssetBinding,SUPPLEMENTAL_PROTOCOL}=require("../lib/supplemental-media-route");
const now=Date.now(),mediaId=randomUUID(),objectId=randomUUID(),messageId="a".repeat(64),content=Buffer.from("synthetic sanitized bytes"),sha256=createHash("sha256").update(content).digest("hex");
const caller=verifiedSupplementalCaller({auth:{uid:"unit-member",token:{email_verified:true,firebase:{sign_in_provider:"google.com"}}},app:{appId:"1:697303475139:web:8869603bda6f1a3c3ed376"}});
const binding={mediaId,objectId,ownerUid:caller.uid,scope:"direct",target:"unit-chat",messageId};
const intent={scope:"direct",target:"unit-chat",messageId,purpose:"chat",contentType:"image/png",bytes:content.length,operationId:"unit-op"};
const artifact={provider:"supabase",mediaId,objectId,generation:'"unit-etag"',sha256,contentType:"image/png",category:"image",safeBytesVerified:true,currentAuthorizationVerified:true};
function fixture(overrides={}){
 const calls=[];
 const adapter={
  verifyRuntimeBinding:async()=>({projectId:"mawda-app-2026",projectNumber:"697303475139",provider:"supabase",protocol:SUPPLEMENTAL_PROTOCOL,
   verified:true,serverOnly:true,providerAccepted:true,authorityAccepted:true,scannerAccepted:true,retentionAccepted:true,quotaAccepted:true,clientProtocolAccepted:true,
   evidenceRef:"unit-proof",checkedAtMs:now,expiresAtMs:now+20000}),
  createIntent:async(...a)=>{calls.push(["intent",...a]);return {mediaId,objectId,expiresAt:now+10000,providerUrl:"must-not-return",secret:"must-not-return"}},
  finalizeBytes:async(...a)=>{calls.push(["finalize",...a]);return {mediaId,objectId,status:"pending_security_scan",secret:"must-not-return"}},
  inspectSendable:async(...a)=>{calls.push(["inspect",...a]);return artifact},
  bindSuccessfulSendInTransaction:async(...a)=>{calls.push(["send",...a]);return now+3600000},
  readAttachment:async(...a)=>{calls.push(["read",...a]);return {...artifact,body:content,expiresAt:now+1000,providerUrl:"must-not-return"}},
  tombstoneInTransaction:async(...a)=>{calls.push(["delete",...a]);},
  ...overrides
 };
 return {route:createSupplementalRoute(adapter,()=>now),calls};
}
test("canonical supplemental protocol default denies; legacy omission remains native",async()=>{
 assert.equal(supplementalProtocol({}),false);
 assert.equal(supplementalProtocol({uploadProtocol:SUPPLEMENTAL_PROTOCOL}),true);
 assert.throws(()=>supplementalProtocol({uploadProtocol:"provider-url"}),/UNAVAILABLE/);
 await assert.rejects(supplementalRoute().intent(caller,intent),/UNAVAILABLE/);
});
test("only verified current Web AppCheck and nonanonymous email-auth context admitted",()=>{
 for(const r of [{auth:null},{auth:{uid:"unit",token:{email_verified:true,firebase:{sign_in_provider:"anonymous"}}},app:{appId:caller.appId}},
  {auth:{uid:"unit",token:{email_verified:false,firebase:{sign_in_provider:"password"}}},app:{appId:caller.appId}},
  {auth:{uid:"unit",token:{email_verified:true,firebase:{sign_in_provider:"password"}}},app:{appId:"foreign"}},
  {auth:{uid:"unit",token:{email_verified:true,firebase:{sign_in_provider:"password"}}}}])
  assert.throws(()=>verifiedSupplementalCaller(r),/UNAVAILABLE/);
});
test("canonical intent, finalize and read project only bounded bytes and identifiers, never provider URL or key",async()=>{
 const h=fixture();
 const created=await h.route.intent(caller,intent);assert.deepEqual(created,{mediaId,objectId,uploadProtocol:SUPPLEMENTAL_PROTOCOL,expiresAt:now+10000});
 const finalized=await h.route.finalize(caller,binding,"unit-op",content.toString("base64"));assert.deepEqual(finalized,{mediaId,status:"pending_security_scan",uploadProtocol:SUPPLEMENTAL_PROTOCOL});
 const safe=await h.route.inspect(caller,binding);assert.deepEqual(safe,artifact);
 const read=await h.route.read(caller,binding,"unit-read",safe,now+3600000,false);
 assert.equal(read.contentBase64,content.toString("base64"));assert.equal(read.cacheControl,"private, no-store, max-age=0");
 assert.equal("providerUrl" in read,false);assert.equal("secret" in read,false);
});
test("unverified runtime, foreign asset, malformed bytes and stale or changed read deny without fallback",async()=>{
 const h=fixture({verifyRuntimeBinding:async()=>({verified:false})});await assert.rejects(h.route.intent(caller,intent),/UNAVAILABLE/);assert.equal(h.calls.length,0);
 const a={storageBackend:"supplemental-supabase",supplementalObjectId:objectId,ownerUid:caller.uid,mediaPurpose:"chat",supplementalScope:"direct",supplementalTarget:"unit-chat",supplementalMessageId:messageId};
 assert.deepEqual(supplementalAssetBinding(a,mediaId,"direct","unit-chat",messageId),binding);
 assert.throws(()=>supplementalAssetBinding({...a,objectPath:"quarantine/native"},mediaId,"direct","unit-chat",messageId),/UNAVAILABLE/);
 assert.throws(()=>supplementalAssetBinding(a,mediaId,"direct","foreign",messageId),/UNAVAILABLE/);
 const x=fixture();await assert.rejects(x.route.finalize(caller,binding,"unit-op","%%%"),/UNAVAILABLE/);
 await assert.rejects(x.route.read(caller,binding,"unit-read",artifact,now,false),/UNAVAILABLE/);
 const z=fixture({readAttachment:async()=>({...artifact,body:Buffer.from("changed"),expiresAt:now+1000})});
 await assert.rejects(z.route.read(caller,binding,"unit-read",artifact,now+2000,false),/UNAVAILABLE/);
});
test("successful-send hook uses the existing transaction and cannot extend the canonical deadline",async()=>{
 const h=fixture(),tx={unit:"existing-canonical-transaction"};
 await h.route.readyForSend();
 const deadline=await h.route.bindSend(tx,caller,{...binding,sentAtMs:now,deleteByMs:now+4*3600000,retentionMode:"normal"});
 assert.equal(deadline,now+3600000);assert.equal(h.calls.at(-1)[1],tx);
 const x=fixture({bindSuccessfulSendInTransaction:async()=>now+5*3600000});
 await x.route.readyForSend();
 await assert.rejects(x.route.bindSend(tx,caller,{...binding,sentAtMs:now,deleteByMs:now+4*3600000}),/UNAVAILABLE/);
});
test("actual canonical handler source wires protocol, atomic send and retention without replacing GCS",()=>{
 const media=fs.readFileSync(path.join(__dirname,"../src/media.ts"),"utf8");
 const retention=fs.readFileSync(path.join(__dirname,"../src/retention.ts"),"utf8");
 assert.match(media,/supplementalRoute\(\)\.intent\(caller/);
 assert.match(media,/supplementalRoute\(\)\.finalize\(caller/);
 assert.equal((media.match(/route\.bindSend\(tx/g)||[]).length,2);
 assert.match(media,/route\.read\(context,binding/);
 assert.match(media,/supplementalRoute\(\)\.tombstone\(transaction/);
 assert.match(media,/if \(!supplemental\) requireVerifiedMediaResource\(\)/);
 assert.match(media,/file\.getSignedUrl\(/);
 assert.match(retention,/asset\.storageBackend === "supplemental-supabase"\) continue/);
});

test("canonical adapter rejects authority returning a different server-generated media ID or kind before any quota/write",async()=>{
 const {createCanonicalSupabaseServerAdapter}=await import("../storage/supabase-canonical-adapter.mjs");
 for(const field of ["mediaId","kind"]){
  let writes=0,quota=0,provider=0;
  const firestore={doc:path=>({path}),runTransaction:async fn=>fn({get:async()=>({exists:false}),set:()=>writes++,create:()=>writes++})};
  const service={reserve:async()=>{provider++;throw Error("unexpected provider")},upload:async()=>{},read:async()=>{},bindCanonicalSendInTransaction:async()=>{},tombstoneCanonicalInTransaction:async()=>{}};
  const authority={prepareCanonicalIntentInTransaction:async(tx,context,p)=>({...p,[field]:field==="mediaId"?randomUUID():"room-media",provider:"supabase",project:"mawda-app-2026",projectNumber:"697303475139",uid:context.uid,deviceId:"unit-device",revision:"unit-revision",policyRef:"unit-policy",evidenceRef:"unit-evidence",currentMemberVerified:true,deviceBound:true,nonceVerified:true,consented:true,permitted:true,serverIntentVerified:true,currentPolicyVerified:true,supabaseRouteAllowed:true,revoked:false,checkedAt:now,policyDeleteBy:now+3600000,stagingDeleteBy:now+10000}),inspectCanonicalInTransaction:async()=>{}};
  const adapter=createCanonicalSupabaseServerAdapter({firestore,service,authority,verifyRuntimeBinding:async()=>({}),reserveMemberMediaQuota:()=>{quota++;return {}},releaseMemberMediaQuota:()=>({}),timestampFromMillis:x=>x,now:()=>now});
  await assert.rejects(adapter.createIntent(caller,intent),/UNAVAILABLE/);
  assert.equal(writes,0);assert.equal(quota,0);assert.equal(provider,0);
 }
});
