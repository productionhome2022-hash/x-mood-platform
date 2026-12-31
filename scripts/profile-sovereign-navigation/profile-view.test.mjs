import test from 'node:test';
import assert from 'node:assert/strict';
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
