"use strict";
const assert=require("node:assert/strict");
const {callableTargets,buildCallableResolver}=require("../scripts/scoped-callable-static.cjs");
const I="functions/src/index.ts", M="functions/src/media.ts", G="functions/src/guest-sessions.ts";
const row=(file,line,symbol,kind,extra={})=>({file,line,symbol,kind,...extra});
const rows=[
 row(I,1,"sendChatImageAttachment","REEXPORT",{moduleSpecifier:"./media",sourceSymbol:"sendChatImageAttachment"}),
 row(I,2,"sendChatMediaAttachment","REEXPORT",{moduleSpecifier:"./media",sourceSymbol:"sendChatMediaAttachment"}),
 row(M,3,"sendChatMediaAttachment","EXPORTED_BINDING",{aliasTarget:"sendChatImageAttachment"}),
 row(M,4,"sendChatImageAttachment","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(G,8,"sendChatImageAttachment","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,5,"deleteDirectMessageForMe","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,6,"deleteDirectMessageForEveryone","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,7,"setMemberProfileSocialLinkVisibility","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,8,"someFactory","EXPORTED_BINDING"),
 row(I,9,"notCallable","BACKEND_TRIGGER",{trigger:"onRequest"}),
 row(I,10,"broken","REEXPORT",{moduleSpecifier:"./missing",sourceSymbol:"broken"}),
 row(I,11,"cycle","EXPORTED_BINDING",{aliasTarget:"cycle"}),
 row(G,12,"unexposed","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,13,"ambiguous","REEXPORT",{moduleSpecifier:"./media",sourceSymbol:"ambiguous"}),
 row(M,14,"ambiguous","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(M,15,"ambiguous","BACKEND_TRIGGER",{trigger:"onCall"}),
 row(I,16,"validFactoryEndpoint","EXPORTED_BINDING",{factoryImport:{moduleSpecifier:"./media",sourceSymbol:"makeDirect"}}),
 row(M,17,"makeDirect","EXPORTED_FUNCTION",{directCallableFactory:true}),
 row(I,18,"conditionalFactoryEndpoint","EXPORTED_BINDING",{factoryImport:{moduleSpecifier:"./media",sourceSymbol:"makeConditional"}}),
 row(M,19,"makeConditional","EXPORTED_FUNCTION",{directCallableFactory:false}),
 row(I,20,"missingFactoryEndpoint","EXPORTED_BINDING",{factoryImport:{moduleSpecifier:"./missing",sourceSymbol:"makeDirect"}}),
 row(I,21,"reexportFactoryEndpoint","EXPORTED_BINDING",{factoryImport:{moduleSpecifier:"./guest-sessions",sourceSymbol:"makeDirect"}}),
 row(G,22,"makeDirect","REEXPORT",{moduleSpecifier:"./media",sourceSymbol:"makeDirect"}),
 row(I,23,"duplicateFactoryEndpoint","EXPORTED_BINDING",{factoryImport:{moduleSpecifier:"./media",sourceSymbol:"makeDuplicate"}}),
 row(M,24,"makeDuplicate","EXPORTED_FUNCTION",{directCallableFactory:true}),
 row(M,25,"makeDuplicate","EXPORTED_FUNCTION",{directCallableFactory:true}),
];
const resolve=buildCallableResolver(rows);
const direct=resolve("sendChatImageAttachment");
assert.equal(direct.matches.length,1,"canonical barrel + implementation and same-name unrelated module are not ambiguity");
assert.equal(direct.matches[0].file,M);assert.equal(direct.matches[0].via[0].file,I);
assert.equal(direct.staticResolution,"STATIC_ENTRYPOINT_CALLABLE");
const alias=resolve("sendChatMediaAttachment");
assert.equal(alias.matches.length,1);assert.equal(alias.matches[0].symbol,"sendChatImageAttachment");
assert.equal(alias.matches[0].via.length,2);
assert.deepEqual(callableTargets("\n  'setMemberProfileSocialLinkVisibility',\n)"),["setMemberProfileSocialLinkVisibility"]);
const pair=callableTargets("\n action == 'me' ? 'deleteDirectMessageForMe' : 'deleteDirectMessageForEveryone',\n)");
assert.deepEqual(pair,["deleteDirectMessageForMe","deleteDirectMessageForEveryone"]);
assert.ok(pair.every(t=>resolve(t).staticResolution==="STATIC_ENTRYPOINT_CALLABLE"));
for(const expr of ["dynamicName,","'x' + variable,","'hello$uid',","action ? 'a' : 'b',","action == 'me' ? 'deleteDirectMessageForMe' : otherName,","'https://example.test/secret',","'a' /* comment */ ,"])assert.deepEqual(callableTargets(expr),[]);
for(const target of ["missing","broken","cycle","unexposed","ambiguous"])assert.equal(resolve(target).staticResolution,"UNRESOLVED_ENTRYPOINT");
assert.equal(resolve("someFactory").staticResolution,"ENTRYPOINT_BINDING_TRIGGER_UNPROVEN");
assert.equal(resolve("notCallable").staticResolution,"ENTRYPOINT_NOT_CALLABLE");
assert.equal(resolve("missing").matches.length,0);
const validFactory=resolve("validFactoryEndpoint");
assert.equal(validFactory.staticResolution,"STATIC_ENTRYPOINT_CALLABLE");
assert.deepEqual(validFactory.matches[0].factoryProof,{file:M,line:17,symbol:"makeDirect",kind:"DIRECT_NAMED_ONCALL_FACTORY"});
for(const target of ["conditionalFactoryEndpoint","missingFactoryEndpoint","reexportFactoryEndpoint","duplicateFactoryEndpoint"]){
 assert.equal(resolve(target).staticResolution,"ENTRYPOINT_BINDING_TRIGGER_UNPROVEN");
}
console.log("Conservative static callable route inventory tests PASS; no semantic closure or release inferred");

const O='functions/src/privacy-factory.ts', T='functions/src/privacy-factory.js';
const property=(property,moduleSpecifier='./privacy-factory',sourceSymbol='makePrivacy')=>({factoryPropertyImport:{moduleSpecifier,sourceSymbol,property,objectBinding:'privacy'}});
const objectRows=[
 row(I,30,'record','EXPORTED_BINDING',property('record')),
 row(I,31,'status','EXPORTED_BINDING',property('status')),
 row(I,32,'missingProperty','EXPORTED_BINDING',property('missingProperty')),
 row(I,33,'aliasProperty','EXPORTED_BINDING',property('record')),
 row(I,34,'external','EXPORTED_BINDING',property('external','outside')),
 row(I,35,'reexport','EXPORTED_BINDING',property('reexport','./guest-sessions')),
 row(I,36,'duplicate','EXPORTED_BINDING',property('duplicate','./media','makeDuplicateObject')),
 row(I,37,'escape','EXPORTED_BINDING',property('escape','../../lib/factory')),
 row(O,10,'makePrivacy','EXPORTED_FUNCTION',{directObjectCallableFactory:['record','status','aliasProperty']}),
 row(G,38,'makePrivacy','REEXPORT',{sourceSymbol:'makePrivacy',moduleSpecifier:'./privacy-factory'}),
 row(M,39,'makeDuplicateObject','EXPORTED_FUNCTION',{directObjectCallableFactory:['duplicate']}),
 row(M,40,'makeDuplicateObject','EXPORTED_FUNCTION',{directObjectCallableFactory:['duplicate']}),
];
const resolveObject=buildCallableResolver(objectRows,[I,O,G,M]);
for(const target of ['record','status']){
 const result=resolveObject(target);
 assert.equal(result.staticResolution,'STATIC_ENTRYPOINT_CALLABLE');
 assert.deepEqual(result.matches[0].factoryProof,{file:O,line:10,symbol:'makePrivacy',kind:'DIRECT_NAMED_ONCALL_OBJECT_PROPERTY_FACTORY',property:target,objectBinding:'privacy'});
}
for(const target of ['missingProperty','aliasProperty','external','reexport','duplicate','escape'])
 assert.equal(resolveObject(target).staticResolution,'ENTRYPOINT_BINDING_TRIGGER_UNPROVEN');
// A competing exact file with no matching exported symbol still blocks proof.
assert.equal(buildCallableResolver(objectRows,[I,O,G,M,T])('record').staticResolution,'ENTRYPOINT_BINDING_TRIGGER_UNPROVEN');
for(const competing of ['functions/src/privacy-factory/index.ts','functions/src/privacy-factory/package.json','functions/src/privacy-factory.d.ts','functions/src/privacy-factory.json','functions/src/privacy-factory'])
 assert.equal(buildCallableResolver(objectRows,[I,O,G,M,competing])('record').staticResolution,'ENTRYPOINT_BINDING_TRIGGER_UNPROVEN');
// An absent exact filename or a different kind cannot create a route proof.
assert.equal(buildCallableResolver(objectRows,[I,G,M])('record').staticResolution,'ENTRYPOINT_BINDING_TRIGGER_UNPROVEN');
assert.equal(buildCallableResolver(objectRows.map(r=>r.file===O?{...r,directObjectCallableFactory:null}:r),[I,O,G,M])('record').staticResolution,'ENTRYPOINT_BINDING_TRIGGER_UNPROVEN');
console.log('Conservative static callable-object mapping tests PASS; all status remains BLOCKED_UNMAPPED');
