'use strict';
const fs=require('node:fs');const {test}=require('node:test');const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const screen=read('lib/screens/rooms_screen.dart'),view=read('lib/widgets/room_entry_actions.dart'),projection=read('lib/services/room_entry_projection.dart');
test('real room screens use existing authenticated service adapters and fresh canonical navigation only',()=>{
  assert.match(screen,/userChanges\(\).listen/);
  assert.match(screen,/widget.userId == _memberUid && _verifiedMember\(FirebaseAuth.instance.currentUser\)/);
  assert.equal((screen.match(/if \(!_sessionCurrent\) throw FirebaseFunctionsException/g)||[]).length,2);
  assert.match(screen,/_callRoomService\(FirebaseFunctions\.instance\.httpsCallable\('listMemberRooms'\)\)/);
  assert.match(screen,/_callRoomService\(FirebaseFunctions\.instance\.httpsCallable\('joinRoom'\), \{'roomId': id\}\)/);
  assert.doesNotMatch(screen,/httpsCallable\(name\)/);
  assert.match(screen,/RoomEntryActions\(room: room, joined: joined/);
  assert.match(screen,/currentUserId: _memberUid/);
  assert.match(screen,/ModalRoute.of\(context\)\?\.isCurrent != true/);
  assert.doesNotMatch(view+projection,/FirebaseAuth|FirebaseFunctions|FirebaseFirestore|SharedPreferences|httpsCallable/);
  assert.match(view,/final fresh=await readRooms\(\)/);
  assert.match(view,/RoomEntryProjection.joinReceipt\(receipt,id\)/);
  assert.match(view,/final joined=await readRooms\(\)/);
  assert.match(view,/confirmed\['isSuperAdmin'\]!=true && confirmed\['isRoomOwner'\]!=true/);
});
test('server role hints cannot authorize a discoverable or frozen private room',()=>{
  assert.match(projection,/room\['isMember'\] == true && room\['status'\] == 'active'/);
  assert.match(projection,/room\['isRented'\] == true/);
  assert.match(projection,/room\['expiresAt'\]\) \?\? 0\) > nowMs/);
  assert.match(projection,/'isSuperAdmin':member && row\['isSuperAdmin'\] == true/);
  assert.match(projection,/raw\['joined'\] is! List \|\| raw\['discoverable'\] is! List/);
  assert.match(projection,/raw\['roomId'\]==id && raw\['joined'\]==true && raw\['guest'\]==false/);
  assert.match(view,/_busy=true; notifyListeners\(\)/);
});
test('rental-triggered navigation uses fresh membership, not fabricated owner role or malformed success',()=>{
  assert.match(screen,/_rentalOutcomeUncertain = true/);
  assert.match(screen,/receipt\['idempotentReplay'\] is! bool/);
  assert.match(screen,/RoomEntryProjection.exactInt\(receipt\['priceCoins'\]\) != values\['priceCoins'\]/);
  assert.match(screen,/_entries.run\(\{'roomId': roomId, 'kind': 'private'\}, RoomEntryAction.open\)/);
  assert.doesNotMatch(screen,/_openRoom\(\{'roomId': roomId[\s\S]*?'isRoomOwner': true/);
  assert.match(screen,/_roomActionsBusy \|\| _rentalOutcomeUncertain \|\| _renewals.blocksNew \? null : _rentRoom/);
});
test('delayed room fixture has correctly typed async branches instead of mixed Future/value ternary',()=>{
  const fixture=read('test/widgets/room_entry_actions_test.dart');
  assert.match(fixture,/if \(reads == 1\) return await first.future;\s*return joined;/);
  assert.doesNotMatch(fixture,/first.future\s*:\s*joined/);
  assert.match(fixture,/expect\(joins,1\);expect\(opens,1\);expect\(reads,2\)/);
});
