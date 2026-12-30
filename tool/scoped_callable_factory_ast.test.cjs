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

// Explicit named factory object: no inferred dynamic or mutable property.
const {directObjectCallableFactoryProof,objectCallablePropertyImport}=require('../scripts/scoped-callable-static.cjs');
function objectProof(text){
 const f=source(text);
 const d=f.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text==='make');
 return d?directObjectCallableFactoryProof(ts,f,d):null;
}
const objectGood=GOOGLE+'export function make({db, clock}:{db:object,clock:()=>number}){ async function record(request:any){return db;} function status(request:any){return clock();} return { record:onCall({enforceAppCheck:true}, record), status:onCall(status) }; }';
assert.deepEqual(objectProof(objectGood),['record','status']);
for(const text of [
 objectGood.replace('status:onCall(status)','record:onCall(status)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','["record"]:onCall(record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','...someObject'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','get record(){return onCall(record);}'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','__proto__:onCall(record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:unknown(record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:onCall?.(record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:onCall({enforceAppCheck: flag}, record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:onCall({...opts}, record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:onCall({enforceAppCheck:true,enforceAppCheck:false}, record)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record:onCall(missingHandler)'),
 objectGood.replace('record:onCall({enforceAppCheck:true}, record)','record: flag ? onCall(record) : onCall(status)'),
 objectGood.replace('return { record:', 'return Object.assign({}, { record:').replace('status:onCall(status) };','status:onCall(status) });'),
 objectGood.replace('return { record:', 'const mutable = { record:').replace('status:onCall(status) };','status:onCall(status) }; return mutable;'),
 objectGood.replace('return { record:', 'if(db) return null; return { record:'),
 objectGood.replace('return { record:', 'record = status; return { record:'),
 objectGood.replace('return { record:', 'const onCall=unknown; return { record:'),
 objectGood.replace('{db, clock}', '{db, onCall:clock, onCall}'),
 objectGood.replace('{db, clock}', '{db, clock=unknown}'),
 objectGood.replace('{db, clock}', '{db, ...clock}'),
 objectGood.replace('async function record(request:any){return db;}','function onCall(){} async function record(request:any){return db;}'),
 objectGood.replace('async function record(request:any){return db;}','function record(){} async function record(request:any){return db;}'),
 objectGood.replace('return db;','return eval("onCall=unknown");'),
 objectGood.replace('export function make','export async function make'),
 objectGood.replace('export function make','export function* make'),
 objectGood.replace('import { onCall } from "firebase-functions/v2/https";','import { onCall } from "./fake";'),
 objectGood.replace('import { onCall }','import type { onCall }'),
 objectGood.replace('import { onCall }','import { renamed as onCall }'),
 objectGood+'\nmake = evil;',
 objectGood+'\nconst dynamic = unknown();',
 objectGood+'\nexport function make(){}',
]) assert.equal(objectProof(text),null,text);
function propertyProof(text,property='record'){
 const f=source(text);
 const d=f.statements.flatMap(s=>ts.isVariableStatement(s)?[...s.declarationList.declarations]:[]).find(d=>d.name?.text===property);
 return d?objectCallablePropertyImport(ts,f,d):null;
}
const callerGood='import { make } from "./factory"; const routes=make({db, clock:()=>1}); export const record=routes.record; export const status=routes.status;';
assert.deepEqual(propertyProof(callerGood),{sourceSymbol:'make',moduleSpecifier:'./factory',property:'record',objectBinding:'routes'});
assert.equal(propertyProof(callerGood,'status').property,'status');
for(const text of [
 callerGood.replace('const routes','let routes'),
 callerGood.replace('const routes','export const routes'),
 callerGood.replace('export const record','export let record'),
 callerGood.replace('export const record','const record'),
 callerGood.replace('routes.record','routes["record"]'),
 callerGood.replace('routes.record','routes?.record'),
 callerGood.replace('routes.record','routes.status'),
 callerGood.replace('make({','make?.({'),
 callerGood.replace('import { make }','import { other as make }'),
 callerGood.replace('import { make }','import type { make }'),
 callerGood.replace('import { make }','import make'),
 callerGood.replace('const routes=make({db, clock:()=>1}); ','')+' const routes=make({db,clock:()=>1});',
 callerGood+' routes=make({});',
 callerGood+' routes.record=evil;',
 callerGood+' routes["record"]=evil;',
 callerGood+' delete routes.record;',
 callerGood+' Object.assign(routes,{record:evil});',
 callerGood+' const alias=routes; alias.record=evil;',
 callerGood+' const {record: alias}=routes;',
 callerGood+' export { routes };',
 callerGood+' export const recordAlias=routes.record;',
 callerGood+' function shadow(routes:any){return routes.record;}',
 callerGood+' function nested(){const routes=make({}); return routes.record;}',
 callerGood+' function nested(){const make=evil;}',
 callerGood+' const extra=make({});',
 callerGood+' record=evil;',
 callerGood+' eval("routes.record=evil");',
 callerGood+' module.exports.record=evil;',
 callerGood+' const routes=make({});',
 callerGood+' export const record=routes.record;',
]) assert.equal(propertyProof(text),null,text);
console.log('Direct named callable-object factory AST proof tests PASS; no semantic/runtime/admission proof');
