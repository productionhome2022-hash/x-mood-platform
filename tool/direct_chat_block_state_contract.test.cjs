'use strict';
const fs=require('node:fs');const {test}=require('node:test');const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
test('canonical chat read gates session and peer; unknown block never implies access',()=>{
  const ui=read('lib/screens/direct_chat_screen.dart'),state=read('lib/services/direct_chat_block_state.dart');
  assert.match(ui,/authStateChanges\(\).listen/);
  assert.match(ui,/_sessionInvalidated=true;_conversationVerified=false;_block.invalidate\(\)/);
  assert.match(ui,/_canCommunicate=>_sessionCurrent&&_conversationVerified&&_block.clear/);
  assert.match(ui,/returnedPeer!=widget.peerUid/);
  assert.match(ui,/CHAT_PROJECTION_UNCONFIRMED/);
  assert.match(state,/available&&_verifiedPeer==currentPeer\(\)\?_blocked:null/);
  assert.match(state,/reply\['targetUid'\]!=target\|\|reply\['blocked'\]!=next/);
  assert.match(state,/parse\(status,target\)!=next/);
  assert.match(state,/if\(_current\(revision,target\)\)_blocked=null/);
});
test('all existing communication initiators check verified current state and audio retention callback is connected',()=>{
  const ui=read('lib/screens/direct_chat_screen.dart'), audio=read('lib/widgets/chat_audio_controls.dart');
  for(const method of ['_sendMessage','_pickAndSendImage','_pickAndSendAttachment']){
    const section=ui.slice(ui.indexOf('Future<void> '+method+'()'),ui.indexOf('Future<void> ',ui.indexOf('Future<void> '+method+'()')+20));
    assert.match(section,/!_canCommunicate/);
    assert.match(section,/!await _freshCommunication\(\)/);
  }
  assert.match(ui,/!_canCommunicate \|\| _showingIncomingCall/);
  assert.match(ui,/communicationAllowed:\(\)=>_canCommunicate/);
  assert.match(ui,/onRequestRetentionMode:\(\)async\{if\(!await _freshCommunication\(\)\)return null;return _retentionModeForFirstMessage\(\);\}/);
  assert.match(audio,/!mounted\|\|!widget.admitted/);
  assert.match(audio,/final bool Function\(\)\? communicationAllowed/);
  assert.match(ui,/enabled:_canCommunicate&&!_sending/);
});
