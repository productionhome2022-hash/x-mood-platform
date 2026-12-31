import test from 'node:test';import assert from 'node:assert/strict';
import {profileMarkup} from './markup.mjs';
test('profile and sovereign controls are distinct and IDs unique',()=>{
 const input='<section id="auth-profile"></section><dialog id="access-dialog"><p id="access-message" role="status" aria-live="polite"></p>  <button id="owner-members" type="button" class="action-gradient">إدارة الأعضاء</button>  <button id="owner-support" type="button" class="action-gradient">طلبات الدعم والشكاوى</button></dialog>';
 const out=profileMarkup(input);
 assert.ok(out.indexOf('id="personal-open"')<out.indexOf('id="access-personal"'));
 assert.ok(out.indexOf('id="access-personal"')<out.indexOf('id="owner-panel-open"'));
 assert.ok(out.indexOf('id="owner-panel-open"')<out.indexOf('id="access-owner"'));
 for(const id of ['owner-members','owner-support','owner-panel-open','account-logout'])assert.equal(out.split('id="'+id+'"').length,2);
 assert.throws(()=>profileMarkup('unexpected source'));
});
