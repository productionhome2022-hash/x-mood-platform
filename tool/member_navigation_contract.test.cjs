'use strict';
const fs = require('node:fs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(p,'utf8');
test('member shell remains behind same-account server eligibility and profile-only owner access', () => {
  const main=read('lib/screens/main_user_screen.dart');
  assert.match(main,/Source.server/);
  assert.match(main,/_memberCanNavigate/);
  assert.match(main,/authStateChanges\(\).listen/);
  assert.match(main,/_profileAllowed = false/);
  assert.match(main,/await AuthService\(\).signOut\(\)/);
  assert.doesNotMatch(main,/await _pushNotifications.unregister/);
  assert.doesNotMatch(main,/SuperAdminScreen|landing_cinematic_hero.webp|file_000000006c9c8210a6de5d8d15df75c3.png/);
  assert.match(main,/SharedPreferences.getInstance/);
  assert.match(main,/IndexedStack\(/);
  assert.match(main,/member-home-awaiting-approved-production-scene/);
  assert.match(read('lib/screens/profile_screen.dart'),/_checkOwnSovereignAdmission/);
});
test('all existing private conversation entries share privacy route metadata, and roots keep real destinations', () => {
  for (const screen of ['main_user_screen','conversations_screen','profile_screen','coin_purchase_screen']) {
    assert.match(read('lib/screens/'+screen+'.dart'),/RouteSettings\(name: DirectChatScreen.stageRouteName\)/);
  }
  const main=read('lib/screens/main_user_screen.dart');
  for (const route of ['DiscoveryScreen','ProfileScreen','RoomsScreen','MediaWorkspaceScreen','MawddaAppDownloads','AdViewingScreen','AdvertisingIntakeScreen','FeaturedAdsScreen','RewardCenterScreen','ShopScreen','WalletScreen','StoriesScreen','MyContractsScreen','SafetyCenterScreen','ConversationsScreen','NotificationCenterScreen']) {
    assert.ok(main.includes(route+'('), 'lost route: '+route);
  }
  const rooms=read('lib/screens/rooms_screen.dart');
  assert.match(rooms,/RoomSection.public/);
  assert.match(rooms,/RoomSection.rentedPrivate/);
  for (const name of ['listMemberRooms','joinRoom','createRentedRoom','transferRoomOwnership']) assert.ok(rooms.includes(name), 'lost backend action '+name);
});

test('unavailable member sections are guarded before stage navigation or persistence', () => {
  const main=read('lib/screens/main_user_screen.dart');
  const declaration=main.match(/static const _unavailableSections = \{([^}]+)\};/s);
  assert.ok(declaration);
  for (const name of ['technicalSupport','customerService','gaming','liveAudio','digitalTechnology']) {
    assert.ok(declaration[1].includes(`MemberSection.${name}`));
  }
  const select=main.slice(main.indexOf('void _selectSection(MemberSection section)'), main.indexOf('GlobalKey<NavigatorState> _stageKey'));
  assert.match(select, /if \(!_memberCanNavigate\) return;/);
  const guard=select.indexOf('_unavailableSections.contains(section)');
  assert.ok(guard>=0);
  const state=select.indexOf('setState(');
  assert.ok(state>guard);
  assert.match(select.slice(guard,state), /showServiceStatusNotice\(context, serviceUnavailableMessage\(\),[\s\S]*?bottomNavigationHeight: memberNavigationNoticeClearance\);\s*return;/);
  assert.match(main, /section.name == root && !_unavailableSections.contains\(section\)/);
  const notice=read('lib/widgets/service_unavailable_notice.dart');
  assert.match(notice, /ar: 'قريباً، سيتم تفعيل الخدمة'/);
  assert.match(notice, /SnackBarBehavior.floating/);
  assert.match(notice, /MediaQueryData\.fromView\(View\.of\(context\)\)\.padding\.bottom/);
  assert.match(notice, /math\.max\(media\.padding\.bottom, windowBottom\)/);
  assert.match(notice, /8\.0 \+ bottomNavigationHeight \+ safeBottom/);
  const shell=read('lib/widgets/member_navigation_shell.dart');
  assert.match(shell, /Semantics\([\s\S]*?button: true,[\s\S]*?onTap: onTap,[\s\S]*?excludeSemantics: true/);
});
