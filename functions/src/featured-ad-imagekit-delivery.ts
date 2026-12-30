import {createHash} from "node:crypto";
import {readFeaturedAdRewardSnapshot} from "./featured-ad-rewards";
import {isMemberAccountInGoodStanding} from "./member-access";

type Doc=Record<string,unknown>;
type Tx={get(path:string):Promise<Doc|null>};
type Store={runTransaction<T>(work:(tx:Tx)=>Promise<T>):Promise<T>};
const appId="1:697303475139:web:8869603bda6f1a3c3ed376";
const obj=(x:unknown):x is Doc=>!!x&&typeof x==="object"&&!Array.isArray(x);
const safe=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>0;
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const fail=():never=>{throw Error("FEATURED_AD_IMAGEKIT_UNAVAILABLE");};
type Principal={uid:string;appId:string;firebaseAuthVerified:boolean;appCheckVerified:boolean;emailVerified:boolean;
 currentAccountVerified:boolean;canonicalMemberVerified:boolean;expiresAtMs:number};
type Expected={assetId:string;providerAssetId:string;purpose:"public-ad-creative";generation:string;sha256:string;mime:"image/webp";bytes:number;validUntil:number};
type Delivered={body:Buffer;contentType:string;cacheControl:string;expiresAt:number;mediaDeliveryVerified:true;watchEvidence:false;rewardAuthorized:false};
type Context={principal:Principal;campaignId:string;sessionId:string;canonicalDigest:string;verifyCurrent:()=>Promise<boolean>};
/** Exact existing internal Ads session/creative path, isolated candidate.
 * NO callable export, provider activation, membership or reward visibility
 * authorization. Native GCS creative remains canonical; ImageKit may deliver
 * only the independently verified immutable copy of its clean preview bytes.
 * Private Media Workspace attachments and other asset classes cannot use it.
 */
export function createIsolatedFeaturedAdImageKitDelivery(o?:{
 mode:string;store:Store;now:()=>number;
 verifyPrincipal:(request:unknown)=>Promise<Principal|null>;
 deliverOriginal:(ctx:Context,input:{assetId:string;variant:"image-original";operationId:string},expected:Expected)=>Promise<Delivered>;
}){
 return async function read(request:unknown,input:unknown):Promise<Delivered>{
  if(!o||o.mode!=="isolated_test"||!o.store||!obj(input)||Object.keys(input).length!==3||
    !["campaignId","sessionId","operationId"].every(k=>Object.hasOwn(input,k))||
    typeof input.campaignId!=="string"||! /^[A-Za-z0-9_-]{8,80}$/.test(input.campaignId)||
    !uuid(input.sessionId)||!id(input.operationId))return fail();
  let output:Delivered|undefined;
  try{
   const p=await o.verifyPrincipal(request);
   if(!p||!id(p.uid)||p.appId!==appId||![p.firebaseAuthVerified,p.appCheckVerified,p.emailVerified,
      p.currentAccountVerified,p.canonicalMemberVerified].every(v=>v===true)||!safe(p.expiresAtMs))return fail();
   const principal=Object.freeze({...p}),campaignId=input.campaignId,sessionId=input.sessionId,operationId=input.operationId;
   const canonical=()=>o.store.runTransaction(async tx=>{
    const [session,campaign,active,member]=await Promise.all([
      tx.get("featuredAdViewingSessions/"+sessionId),tx.get("featuredAdCampaigns/"+campaignId),
      tx.get("activeFeaturedAdViewingSessions/"+principal.uid),tx.get("users/"+principal.uid)]);
    const now=o.now();
    if(!safe(now)||now>=principal.expiresAtMs||!session||!campaign||!active||!member||
      member.profileCompleted!==true||!isMemberAccountInGoodStanding(member,now)||
      session.uid!==principal.uid||session.campaignId!==campaignId||session.status!=="active"||
      session.creativeType!=="image"||!safe(session.expiresAtMs)||session.expiresAtMs<=now||
      active.sessionId!==sessionId||active.campaignId!==campaignId||active.expiresAtMs!==session.expiresAtMs||
      campaign.status!=="published"||campaign.ownerWithdrawn===true||campaign.ownerApproved!==true||
      campaign.paymentConfirmed!==true||campaign.creativeApproved!==true||campaign.creativeType!=="image"||
      !safe(campaign.startsAtMs)||campaign.startsAtMs>now||!safe(campaign.endsAtMs)||campaign.endsAtMs<=now||
      campaign.version!==session.campaignVersion||!uuid(campaign.mediaId)||!id(campaign.createdBy))return fail();
    const snapshot=readFeaturedAdRewardSnapshot(session,sessionId);
    if(snapshot.mediaId!==campaign.mediaId||!sha(snapshot.creativeSha256))return fail();
    const [asset,binding]=await Promise.all([tx.get("mediaAssets/"+campaign.mediaId),tx.get("imageKitAdCreativeBindings/"+campaign.mediaId)]);
    const checked=o.now();
    if(!safe(checked)||checked<now||checked>=Math.min(principal.expiresAtMs,session.expiresAtMs,campaign.endsAtMs)||
      !asset||!binding||asset.ownerUid!==campaign.createdBy||asset.uploaderRole!=="platform_owner"||
      asset.mediaPurpose!=="advertisement"||asset.status!=="security_approved"||asset.mediaCategory!=="image"||
      asset.detectedContentType==="image/gif"||asset.safePreviewPath!==("processed/"+asset.ownerUid+"/"+campaign.mediaId+"/preview.webp")||
      asset.safePreviewGeneration!==snapshot.creativeGeneration||asset.safePreviewSha256!==snapshot.creativeSha256||
      binding.mediaId!==campaign.mediaId||binding.provider!=="imagekit"||binding.account!=="xmoodplatform"||
      binding.purpose!=="public-ad-creative"||binding.sourcePath!==asset.safePreviewPath||
      binding.sourceGeneration!==snapshot.creativeGeneration||binding.sha256!==snapshot.creativeSha256||
      binding.mime!=="image/webp"||!uuid(binding.assetId)||!id(binding.providerAssetId)||!id(binding.generation)||
      !id(binding.revision)||!safe(binding.bytes)||binding.bytes>3*1024*1024||
      !safe(binding.checkedAtMs)||binding.checkedAtMs>checked||checked-binding.checkedAtMs>30_000||
      !safe(binding.expiresAtMs)||binding.expiresAtMs<=checked||
      !["exactScannedSourceVerified","immutableCopyVerified","providerReadbackVerified","nonPersonalPublicRightsVerified",
        "ownerAuthorized","retentionAndCleanupReserved","freeOnlyVerified"].every(k=>binding[k]===true))return fail();
    const expected:Expected={assetId:binding.assetId,providerAssetId:binding.providerAssetId,purpose:"public-ad-creative",
      generation:binding.generation,sha256:binding.sha256,mime:"image/webp",bytes:binding.bytes,
      validUntil:Math.min(principal.expiresAtMs,session.expiresAtMs,campaign.endsAtMs,binding.expiresAtMs,binding.checkedAtMs+30_000)};
    const digest=createHash("sha256").update(JSON.stringify([campaignId,sessionId,session.rewardPolicySnapshotHash,
      binding.revision,asset.safePreviewGeneration,asset.safePreviewSha256,expected])).digest("hex");
    return {expected,digest};
   });
   const first=await canonical();
   const context:Context=Object.freeze({principal,campaignId,sessionId,canonicalDigest:first.digest,
     verifyCurrent:async()=>{try{return (await canonical()).digest===first.digest;}catch{return false;}}});
   output=await o.deliverOriginal(context,{assetId:first.expected.assetId,variant:"image-original",operationId},Object.freeze(first.expected));
   if(!output||!Buffer.isBuffer(output.body)||output.body.length!==first.expected.bytes||
     createHash("sha256").update(output.body).digest("hex")!==first.expected.sha256||
     output.contentType!=="image/webp"||output.cacheControl!=="private, no-store, max-age=0"||
     output.mediaDeliveryVerified!==true||output.watchEvidence!==false||output.rewardAuthorized!==false||
     !safe(output.expiresAt)||output.expiresAt>first.expected.validUntil||o.now()>=output.expiresAt||
     !await context.verifyCurrent()||o.now()>=output.expiresAt)return fail();
   // Only verified bytes and narrow presentation metadata, no signed URL,
   // provider token, wallet, session nonce or reward/watch state.
   return {body:Buffer.from(output.body),contentType:output.contentType,cacheControl:output.cacheControl,
     expiresAt:output.expiresAt,mediaDeliveryVerified:true,watchEvidence:false,rewardAuthorized:false};
  }catch{if(output&&Buffer.isBuffer(output.body))output.body.fill(0);return fail();}
 };
}
