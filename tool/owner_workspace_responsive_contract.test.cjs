'use strict';
const fs = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(p, 'utf8');

test('existing owner destinations are retained and responsive groups do not create an alternate authority', () => {
  const panel = read('lib/screens/super_admin_screen.dart');
  const profile = read('lib/screens/profile_screen.dart');
  const layout = read('lib/widgets/owner_workspace_sections.dart');
  const ids = [...panel.matchAll(/id: '(overview|rooms|cloud|store|registration|media|finance|members|security)',/g)].map(m=>m[1]);
  assert.deepEqual(ids, ['overview','rooms','cloud','store','registration','media','finance','members','security']);
  for (const route of [
    'SafetyReviewScreen','OwnerRoomLiveStreamScreen','CapacityMediaManagementScreen','RoomRentalPricingScreen',
    'EconomyPricingScreen','CallUsagePolicyScreen','OwnerAdvertisingRewardsScreen','OwnerFeaturedAdsDashboardScreen',
    'OwnerContractCenterScreen','OwnerAdvertisingIntakeScreen','OwnerProductionApplicationsScreen',
    'OwnerCoinPurchaseScreen','OwnerEntitlementGrantsScreen','OwnerStickerPacksScreen','OwnerBiometricReviewScreen'
  ]) assert.ok(panel.includes(route+'('), 'owner route missing: '+route);
  assert.match(panel, /_service\.hasCanonicalOwnerAdmission\(\)/);
  assert.match(panel, /_ownerSessionInvalidated \|\| snapshot\.data != true/);
  assert.match(panel, /_ownerAuthSubscription = FirebaseAuth\.instance\.authStateChanges\(\)\.listen/);
  assert.match(profile, /if \(!_profileSessionCurrent\)/);
  assert.match(profile, /if \(!await _checkOwnSovereignAdmission\(\) \|\| !mounted\)/);
  assert.match(profile, /if \(admission\.data != true\) return const SizedBox\.shrink\(\)/);
  assert.ok(!layout.includes('FirebaseAuth') && !layout.includes('FirebaseFunctions'));
  assert.ok(!profile.includes('floatingActionButton: FloatingActionButton.extended'));
});

test('layout keeps selected destinations and uses exact BetaCoins display identity', () => {
  const panel=read('lib/screens/super_admin_screen.dart');
  const profile=read('lib/screens/profile_screen.dart');
  const layout=read('lib/widgets/owner_workspace_sections.dart');
  assert.match(layout, /constraints\.maxWidth >= 900/);
  assert.match(layout, /DropdownButton<String>/);
  assert.match(layout, /PageStorageKey\('owner-section-/);
  assert.match(profile, /BoxConstraints\(maxWidth: 960\)/);
  assert.match(profile, /_profileFuture = _loadProfile\(\)/);
  assert.doesNotMatch(panel+'\n'+profile, /الكوينز|بيتاكوينز| كوين • /);
});
