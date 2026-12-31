import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {profileRows,roleName,canOpenOwner} from './profile-view.mjs';
test('canonical role names and owner identifier',()=>{
 assert.equal(roleName('owner'),'Super Owner');assert.equal(roleName('member'),'Member');
 assert.equal(roleName('guest'),'Guest');assert.equal(roleName('unknown'),'');
 assert.equal(canOpenOwner({kind:'owner',personalId:1}),true);
 for(const a of [{kind:'member',personalId:1},{kind:'owner',personalId:2},null])assert.equal(canOpenOwner(a),false);
});
test('profile uses server ID and private identity, without invented fields',()=>{
 const rows=profileRows({personalId:1,kind:'owner',profile:{username:'name',interests:['a','b']}},'owner@example.invalid');
 assert.deepEqual(rows.slice(0,2),[['Personal ID','001'],['Role','Super Owner']]);
 assert.ok(rows.some(([k,v])=>k==='Interests'&&v==='a, b'));
 assert.equal(profileRows({personalId:1000,kind:'guest'},'')[0][1],'1000');
});

test('renderAccount never exposes the sovereign entry to a non-001 owner or member',()=>{
 const source=readFileSync(new URL('./client.mjs',import.meta.url),'utf8');
 const start=source.indexOf('function renderAccount(a){');
 const end=source.indexOf('async function restore()',start);
 assert.ok(start>=0&&end>start);
 const elements=new Map();
 const $=id=>{if(!elements.has(id))elements.set(id,{hidden:false,replaceChildren(){},append(){}});return elements.get(id);};
 const render=runInNewContext(source.slice(start,end)+'\nrenderAccount',{
  $,auth:{currentUser:{email:'test@example.invalid'}},roleName,profileRows,canOpenOwner,
  document:{createElement:()=>({})},closeDialog:()=>{}
 });
 for(const [a,hidden] of [[{kind:'owner',personalId:1},false],[{kind:'owner',personalId:2},true],
  [{kind:'member',personalId:1},true],[{kind:'guest',personalId:3},true]]){
  render(a);assert.equal($('owner-panel-open').hidden,hidden);
 }
});
