"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {makeMemberNotificationHandlers}=require("../lib/member-notification-handlers");
const {EMAIL_VERIFICATION_CYCLE_MS}=require("../lib/verification-reward-policy");
const {EMAIL_VERIFICATION_WARNING_BODY}=require("../lib/email-verification-enforcement");
const uid="local-member",address="member@example.invalid",stamp=n=>({toMillis:()=>n});
function profile(expires=Date.now()+3600000){return {uid,memberId:uid,profileCompleted:true,emailVerified:true,email:address,emailVerifiedAt:stamp(expires-EMAIL_VERIFICATION_CYCLE_MS),emailVerificationCycleExpiresAt:stamp(expires),emailVerificationEnforcementStatus:"active"};}
function request(data={},token={}){return {auth:{uid,token:{email:address,email_verified:true,firebase:{sign_in_provider:"password"},...token}},data};}
function fixture(member=profile(),note={type:"system",isRead:false,createdAt:stamp(123.25)}){
 const operations=[],paths=[];let active=false;
 const ref=p=>({path:p,collection:n=>collection(p+"/"+n)});
 const collection=p=>({doc:n=>ref(p+"/"+n),orderBy:()=>({limit:()=>({query:p})})});
 const db={collection,async runTransaction(fn,opts){assert.equal(active,false);active=true;operations.push(["transaction",opts]);
  const tx={async get(target){assert.equal(active,true);paths.push(target.path??target.query);
   if(target.path==="users/"+uid)return {data:()=>member,exists:!!member};
   if(target.query)return {docs:[{id:"canonical-note",data:()=>note}]};
   return {exists:target.path.endsWith("/canonical-note"),data:()=>note};},update(target,patch){assert.equal(active,true);assert.equal(opts?.readOnly,undefined);operations.push(["update",target.path,patch]);}};
  try{return await fn(tx);}finally{active=false;}
 }};
 return {handlers:makeMemberNotificationHandlers({db,serverTimestamp:()=>"synthetic-server-timestamp"}),paths,operations};
}
const denied=error=>error?.code==="permission-denied";
test("notification guard rejects token and canonical member/cycle failures before notification read or write",async()=>{
 for(const token of [{firebase:{sign_in_provider:"anonymous"}},{firebase:{}},{email_verified:false},{email:"other@example.invalid"}]){
  const f=fixture();await assert.rejects(f.handlers.getMyNotifications(request({},token)),denied);await assert.rejects(f.handlers.markNotificationRead(request({notificationId:"canonical-note"},token)),denied);assert.deepEqual(f.paths,token.email?["users/"+uid,"users/"+uid]:[]);
 }
 for(const member of [null,{...profile(),accountStatus:"suspended"},{...profile(),emailVerifiedAt:null},{...profile(),emailVerificationCycleExpiresAt:null},profile(Date.now()-72*3600000-1)]){
  const f=fixture(member);await assert.rejects(f.handlers.getMyNotifications(request()),denied);await assert.rejects(f.handlers.markNotificationRead(request({notificationId:"canonical-note"})),denied);assert.deepEqual(f.paths,["users/"+uid,"users/"+uid]);assert.equal(f.operations.some(o=>o[0]==="update"),false);
 }
});
test("notification grace reads own warning and marks only canonical ID within same authorization transaction",async()=>{
 const f=fixture({...profile(Date.now()-3600000),emailVerificationEnforcementStatus:"grace"},{notificationId:"wrong-path",type:"email_verification_renewal_required",senderUid:{private:"hidden"},chatId:"other/path",messageId:"bad\x01id",createdAt:stamp(123.25)});
 const result=await f.handlers.getMyNotifications(request({locale:"en",uid:"other"}));assert.deepEqual(result.notifications,[{notificationId:"canonical-note",type:"email_verification_renewal_required",senderUid:"",chatId:"",messageId:"",title:"Email verification cycle has expired",body:EMAIL_VERIFICATION_WARNING_BODY.en,isRead:false,createdAt:123}]);
 assert.deepEqual(f.paths,["users/"+uid,"users/"+uid+"/notifications"]);assert.deepEqual(f.operations,[['transaction',{readOnly:true}]]);
 for(const notificationId of ["bad/path/id","bad\x01control"," bad-path","bad\\path-id"])await assert.rejects(f.handlers.markNotificationRead(request({notificationId})),error=>error?.code==="invalid-argument");
 assert.deepEqual(await f.handlers.markNotificationRead(request({notificationId:"canonical-note",uid:"other"})),{notificationId:"canonical-note",isRead:true});
 assert.deepEqual(f.paths.slice(-2),["users/"+uid,"users/"+uid+"/notifications/canonical-note"]);assert.deepEqual(f.operations.at(-1),['update',"users/"+uid+"/notifications/canonical-note",{isRead:true,readAt:"synthetic-server-timestamp"}]);
});

test("private message and owner stream previews redact raw content even without a proven preference",async()=>{
 for(const type of ["direct_message","owner_live_stream","unknown_chat_kind"]){
  const f=fixture(profile(),{type,chatId:"private-chat",messageId:"private-message",title:"secret message",body:"secret link",titleTranslations:{en:"private title"},bodyTranslations:{en:"private body"},createdAt:stamp(123.25)});
  const result=await f.handlers.getMyNotifications(request({locale:"en"}));assert.equal(result.notifications[0].createdAt,123);assert.equal(result.notifications[0].title,type==="owner_live_stream"?"Owner live stream":"New message");assert.doesNotMatch(JSON.stringify(result),/secret message|secret link|private title|private body/);
 }
});

test("only matching exact server role label survives direct message redaction; anonymous actor ID remains private",async()=>{
 for(const [title,senderLabel,expected] of [["مجهول","مجهول","مجهول"],["Super Owner (مالك المنصة)","Super Owner (مالك المنصة)","Super Owner (مالك المنصة)"],["secret title","مجهول","New message"],["fake","fake","New message"]]){
  const f=fixture(profile(),{type:"direct_message",title,senderLabel,senderUid:"synthetic-owner",body:"secret body",createdAt:stamp(123.25)});
  const result=await f.handlers.getMyNotifications(request({locale:"en"}));assert.equal(result.notifications[0].title,expected);assert.doesNotMatch(JSON.stringify(result),/secret title|secret body|fake/);if(expected==="مجهول")assert.equal(result.notifications[0].senderUid,"");
 }
});
