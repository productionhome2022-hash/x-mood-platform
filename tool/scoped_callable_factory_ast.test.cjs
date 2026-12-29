"use strict";
const assert=require("node:assert/strict");
const ts=require("../functions/node_modules/typescript");
const {getUniqueNamedImport,directCallableFactoryProof}=require("../scripts/scoped-callable-static.cjs");
const source=text=>ts.createSourceFile("fixture.ts",text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const GOOGLE='import { onCall } from "firebase-functions/v2/https";\n';
function proof(text){
 const f=source(text);
 const d=f.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text==="make");
 return !!d&&directCallableFactoryProof(ts,f,d);
}
assert.equal(proof(GOOGLE+'export function make(sources: object){ return onCall({ enforceAppCheck:true }, async request => { if(request) return 1; return 0; }); }'),true);
for(const text of [
 GOOGLE+'export function make(x:boolean){ return x ? onCall(()=>1) : onCall(()=>2); }',
 GOOGLE+'export function make(x:boolean){ if(x)return onCall(()=>1); return onCall(()=>2); }',
 GOOGLE+'export function make(x:boolean){ const a=onCall(()=>1); return a; }',
 GOOGLE+'export function make(){ return unknown(()=>1); }',
 GOOGLE+'export async function make(){ return onCall(()=>1); }',
 GOOGLE+'export function* make(){ return onCall(()=>1); }',
 GOOGLE+'export function make(onCall:any){ return onCall(()=>1); }',
 GOOGLE+'export function make({onCall}:any){ return onCall(()=>1); }',
 GOOGLE+'export function make(a=1){ return onCall(()=>1); }',
 GOOGLE+'export function make(){ return onCall?.(()=>1); }',
 GOOGLE+'export function make(){ return onCall(()=>1); }\nfunction make(){ return onCall(()=>2); }',
 GOOGLE+'export function make():unknown; export function make(){ return onCall(()=>1); }',
 GOOGLE+'const onCall=()=>0; export function make(){return onCall(()=>1);}',
 'import { onCall as renamed } from "firebase-functions/v2/https"; export function make(){return renamed(()=>1);}',
 'import { renamed as onCall } from "firebase-functions/v2/https"; export function make(){return onCall(()=>1);}',
 'import type { onCall } from "firebase-functions/v2/https"; export function make(){return onCall(()=>1);}',
 'import { onCall } from "./unknown"; export function make(){return onCall(()=>1);}',
 'export function make(){return onCall(()=>1);}',
 GOOGLE+'import { onCall } from "./unknown"; export function make(){return onCall(()=>1);}',
]) assert.equal(proof(text),false,text);
assert.deepEqual(getUniqueNamedImport(ts,source('import { make } from "./factory"; const entry=make({});'),"make"),{sourceSymbol:"make",moduleSpecifier:"./factory"});
for(const text of [
 'import { make as local } from "./factory";',
 'import { other as make } from "./factory";',
 'import type { make } from "./factory";',
 'import make from "./factory";',
 'import * as make from "./factory";',
 'import { make } from "./a"; import { make } from "./b";',
 'import { make } from "./factory"; const { make } = something;',
]) assert.equal(getUniqueNamedImport(ts,source(text),"make"),null,text);
console.log("Direct named callable factory AST proof tests PASS; no semantic or admission proof");
