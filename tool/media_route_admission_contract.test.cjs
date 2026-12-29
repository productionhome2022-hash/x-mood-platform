"use strict";
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,"functions/src/",f),"utf8");
const index=read("index.ts"),media=read("media.ts");
function route(src,name){
 const start=src.indexOf("export const "+name+" =");
 assert.ok(start>=0,name);
 const end=src.indexOf("\nexport const ",start+1);
 return src.slice(start,end<0?undefined:end);
}
test("pure resource check does not create Storage client; mediaBucket invokes it",()=>{
 const helper=route(media,"requireVerifiedMediaResource");
 assert.match(helper,/requireVerifiedMediaBucketName/);
 assert.doesNotMatch(helper,/getStorage\s*\(/);
 assert.match(route(media,"mediaBucket"),/const verifiedName = requireVerifiedMediaResource\(\);[\s\S]*getStorage\(\)\.bucket\(verifiedName\)/);
});
test("old-client media publication and background claims require exact resource before operative writes",()=>{
 for(const [src,name,anchor] of [
  [index,"setMemberProfileMedia","db.collection("],[index,"createMemberStory","db.collection("],
  [media,"sendChatImageAttachment","mediaDb().collection("],[media,"sendStickerMessage","mediaDb().collection("],
  [media,"cleanupExpiredMediaUploadIntents","mediaDb().collection("],[media,"enqueueMediaSecurityScan","mediaDb().collection("],
  [media,"dispatchMediaSecurityScan","mediaScannerUrl.value()"]]){
  const r=route(src,name),gate=r.indexOf("requireVerifiedMediaResource();");
  assert.ok(gate>=0&&gate<r.indexOf(anchor),name);
 }
 assert.match(route(media,"saveStickerPack"),/if \(status === "published" \|\| assetIds.length > 0\) requireVerifiedMediaResource\(\);/);
});
test("rights-preserving text, standalone metadata and deletion/reset routes receive no blanket media availability gate",()=>{
 for(const [src,name] of [[index,"sendDirectMessage"],[index,"getDirectMessages"],[index,"deleteDirectMessageForEveryone"],[index,"resetMemberProfileMedia"],[media,"getMyMediaUploadStatus"],[media,"listOwnerMediaAssets"]])
  assert.doesNotMatch(route(src,name),/requireVerifiedMediaResource\(\)/,name);
});

test("known empty scheduled cleanup logs explicit blocked state; partial/malformed reaches strict guard",()=>{
 const r=route(media,"cleanupExpiredMediaUploadIntents");
 assert.match(r,/if \(!mediaBucketName.value\(\).trim\(\) && !mediaBucketVerifiedBinding.value\(\).trim\(\)\) \{[\s\S]*MEDIA_UPLOAD_CLEANUP_BLOCKED_UNCONFIGURED[\s\S]*return;[\s\S]*requireVerifiedMediaResource\(\)/);
 assert.ok(r.indexOf("MEDIA_UPLOAD_CLEANUP_BLOCKED_UNCONFIGURED")<r.indexOf("mediaDb().collection("));
});
