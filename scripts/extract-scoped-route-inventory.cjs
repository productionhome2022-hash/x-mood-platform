"use strict";
// Exact committed source inventory. AST for JS/TS, conservative lexical
// candidates for Dart; this cannot prove semantic reachability or closure.
// All inventory entries remain BLOCKED_UNMAPPED until separately reviewed.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{execFileSync}=require("node:child_process");
const repo=path.resolve(process.argv[2]||".");
const sha=process.argv[3]||"HEAD";
const git=(...args)=>execFileSync("git",args,{cwd:repo,encoding:"utf8",maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
const exact=git("rev-parse",sha).trim();if(!/^[a-f0-9]{40}$/.test(exact))throw Error("INVALID_SOURCE_SHA");
const ts=require(path.join(repo,"functions/node_modules/typescript"));
const lock=JSON.parse(git("show",exact+":functions/package-lock.json"));
if(ts.version!==lock.packages?.["node_modules/typescript"]?.version)throw Error("UNPINNED_TYPESCRIPT_PARSER");
const allPaths=git("ls-tree","-r","--name-only",exact).split("\n").filter(Boolean);
const selected=allPaths.filter(f=>/^(functions\/|lib\/|web\/|test\/|tool\/|scanner\/|scripts\/|workers\/)/.test(f)&&!/^(?:functions|scanner)\/(?:node_modules|lib|dist|build|coverage)\//.test(f)&&/\.(ts|tsx|js|cjs|mjs|dart|py|sh|bash)$/.test(f));
const rows=[],files=[],errors=[];
const triggerKinds=new Set(["onCall","onRequest","onSchedule","onTaskDispatched","onMessagePublished","onDocumentCreated","onDocumentUpdated","onDocumentDeleted","onDocumentWritten","onValueCreated","onValueUpdated","onValueDeleted","onValueWritten","onObjectFinalized","onObjectDeleted","onObjectArchived","onObjectMetadataUpdated","onUserCreated","onUserDeleted","beforeUserCreated","beforeUserSignedIn"]);
const providerHints=[
 ["firebase-auth",/\b(?:getAuth|FirebaseAuth|initializeAuth|signInWith|verifyIdToken)\b/],
 ["firebase-firestore",/\b(?:getFirestore|FirebaseFirestore|initializeTestEnvironment|firestore\s*\()\b/],
 ["firebase-rtdb",/\b(?:getDatabase|FirebaseDatabase|databaseURL|database\s*\()\b/],
 ["firebase-gcs",/\b(?:getStorage|FirebaseStorage|storageBucket|mediaBucket|bucket\s*\()\b/],
 ["firebase-functions",/\b(?:httpsCallable|FirebaseFunctions|onCall|onRequest|onSchedule|onDocument\w+)\b/],
 ["cloudflare-workers",/\b(?:Cloudflare|cloudflare|workers\.dev)\b/],
 ["supabase-storage",/\b(?:Supabase|supabase)\b/],
 ["tigris-storage",/\b(?:Tigris|tigris)\b/],
 ["livekit",/\b(?:LiveKit|livekit)\b/],
 ["network-unknown",/\b(?:fetch|axios|http\.request|https\.request|HttpClient|WebSocket|XMLHttpRequest)\b/]
];
const hints=text=>providerHints.filter(([,r])=>r.test(text)).map(([k])=>k);
function add(file,line,kind,symbol,text,extra={}){
 const row={file,line,kind,symbol,dependencyHints:hints(text),status:"BLOCKED_UNMAPPED",...extra};rows.push(row);
}
for(const file of selected){
 let text;
 try{text=git("show",exact+":"+file);}catch{errors.push({file,reason:"COMMITTED_SOURCE_UNAVAILABLE"});continue}
 files.push({file,blob:git("rev-parse",exact+":"+file).trim(),sha256:crypto.createHash("sha256").update(text).digest("hex")});
 if(/\.(py|sh|bash)$/.test(file)){add(file,1,"PROCEDURAL_SCRIPT_FILE",path.basename(file),text,{dependencyClassification:"NOT_REVIEWED"});continue}
 if(file.endsWith(".dart")){
  const lines=text.split("\n");
  for(let i=0;i<lines.length;i++){
   const line=lines[i];
   // Record all candidate sites, including dynamic names; literal extraction
   // is deliberately conservative and does not infer a resolved route.
   for(const [kind,r] of [
    ["DART_CALLABLE_SITE",/\b(?:httpsCallable|httpsCallableFromUrl|callFunction|invokeCallable)\s*\(/g],
    ["DART_NAVIGATION_SITE",/\b(?:Navigator\s*\.\s*(?:push\w*|pop\w*)|MaterialPageRoute|CupertinoPageRoute|GoRoute|goNamed|pushNamed)\s*\(/g],
    ["DART_PROVIDER_SITE",/\b(?:FirebaseAuth|FirebaseFirestore|FirebaseDatabase|FirebaseStorage|FirebaseFunctions|HttpClient|WebSocket)\b/g]
   ]) for(const m of line.matchAll(r)){
    const after=line.slice(m.index+m[0].length);
    const lit=/^\s*['"]([A-Za-z][A-Za-z0-9_-]{0,119})['"]/.exec(after)?.[1];
    add(file,i+1,kind,lit||m[0].replace(/\s*\($/,"").trim(),line,{literalTarget:!!lit});
   }
  }
  continue;
 }
 const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,/\.tsx?$/.test(file)?ts.ScriptKind.TS:ts.ScriptKind.JS);
 if(source.parseDiagnostics?.length)errors.push({file,reason:"AST_PARSE_DIAGNOSTICS",count:source.parseDiagnostics.length});
 const imports=new Map();
 for(const n of source.statements){
  if(ts.isImportDeclaration(n)&&n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)){
   for(const e of n.importClause.namedBindings.elements)imports.set(e.name.text,e.propertyName?.text||e.name.text);
  }
 }
 const line=n=>source.getLineAndCharacterOfPosition(n.getStart(source)).line+1;
 const exported=n=>n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword);
 const callName=n=>ts.isIdentifier(n)?(imports.get(n.text)||n.text):ts.isPropertyAccessExpression(n)?n.name.text:"<dynamic>";
 const testFile=/^(functions\/test|test|tool|scanner\/test)\//.test(file);
 if(testFile)add(file,1,"TEST_FILE",path.basename(file),text,{dependencyClassification:"NOT_REVIEWED"});
 function visit(n){
  if(ts.isVariableStatement(n)&&exported(n)){
   for(const d of n.declarationList.declarations){
    if(!ts.isIdentifier(d.name))add(file,line(d),"EXPORTED_BINDING","<destructured>",d.getText(source));
    else{
     const init=d.initializer,trigger=init&&ts.isCallExpression(init)?callName(init.expression):null;
     add(file,line(d),triggerKinds.has(trigger)?"BACKEND_TRIGGER":"EXPORTED_BINDING",d.name.text,d.getText(source),{trigger:triggerKinds.has(trigger)?trigger:null});
    }
   }
  }else if(ts.isFunctionDeclaration(n)&&exported(n))add(file,line(n),"EXPORTED_FUNCTION",n.name?.text||"<anonymous>",n.getText(source));
  else if(ts.isExportDeclaration(n)){
   if(n.exportClause&&ts.isNamedExports(n.exportClause))for(const e of n.exportClause.elements)add(file,line(e),"REEXPORT",e.name.text,e.getText(source));
   else add(file,line(n),"REEXPORT_WILDCARD","<wildcard>",n.getText(source));
  }
  if(ts.isCallExpression(n)){
   const name=callName(n.expression);
   if(triggerKinds.has(name))add(file,line(n),"TRIGGER_CALL_SITE",name,n.getText(source));
   if(["httpsCallable","httpsCallableFromUrl","fetch","addEventListener","register","onMessage","onBackgroundMessage","require","import"].includes(name)){
    const arg=n.arguments[0],literal=arg&&ts.isStringLiteralLike(arg)&&/^[A-Za-z0-9_./:-]{1,120}$/.test(arg.text)?arg.text:null;
    // Do not store arbitrary URL/credential literals; only function/event names.
    const safe=literal&&["httpsCallable","httpsCallableFromUrl","addEventListener"].includes(name)&&/^[A-Za-z][A-Za-z0-9_-]*$/.test(literal)?literal:null;
    add(file,line(n),"CALL_SITE",safe||name,n.getText(source),{literalTarget:!!safe,dynamic:name==="import"||name==="require" ? !literal : !safe});
   }
  }
  ts.forEachChild(n,visit);
 }
 visit(source);
}
const p=JSON.parse(git("show",exact+":functions/package.json"));
const npmTests=Object.keys(p.scripts||{}).filter(n=>n==="test"||n.startsWith("test:")).sort().map(name=>({name,status:"BLOCKED_UNMAPPED",dependencyHints:hints(p.scripts[name]),emulator:/\bemulators:(?:exec|start)\b/.test(p.scripts[name])}));
const counts={};for(const r of rows)counts[r.kind]=(counts[r.kind]||0)+1;
// Match literal client candidates to exported backend symbols, never infer
// authorization or actual reachability. Multiple/unknown/dynamic stay blocked.
const backendSymbols=new Map();
for(const r of rows.filter(r=>r.file.startsWith("functions/src/")&&["BACKEND_TRIGGER","EXPORTED_BINDING","REEXPORT"].includes(r.kind))){
 if(!backendSymbols.has(r.symbol))backendSymbols.set(r.symbol,[]);
 backendSymbols.get(r.symbol).push({file:r.file,line:r.line,kind:r.kind,trigger:r.trigger||null});
}
const clientCandidates=rows.filter(r=>r.kind==="DART_CALLABLE_SITE").map(r=>({
 file:r.file,line:r.line,target:r.literalTarget?r.symbol:null,
 matches:r.literalTarget?(backendSymbols.get(r.symbol)||[]):[],
 status:"BLOCKED_UNMAPPED"
}));
const configInputs=allPaths.filter(f=>/^(?:firebase\.json|\.firebaserc|[^/]+\.rules|firestore\.indexes\.json|functions\/package(?:-lock)?\.json|pubspec(?:\.lock|\.yaml)|\.github\/workflows\/[^/]+\.ya?ml|functions\/test\/rules\/rtdb-(?:locked\.rules|runtime-binding)\.json|functions\/scripts\/source-only-test-inventory\.json|functions\/(?:storage|cloudflare)\/package(?:-lock)?\.json|scripts\/scope\/[^/]+\.json)$/.test(f)).map(file=>({file,blob:git("rev-parse",exact+":"+file).trim(),semanticStatus:"NOT_REVIEWED"}));
const out={schema:"xmood-machine-extracted-route-inventory-v1",sourceSha:exact,parser:{typescript:ts.version,dart:"lexical-conservative"},inventoryComplete:false,semanticCoverage:"NOT_PROVEN",releaseAuthorized:false,actualNetworkAccess:false,files,rows,npmTests,clientCandidates,configInputs,errors,counts};
console.log(JSON.stringify(out,null,2));
process.exitCode=errors.length?78:0;
