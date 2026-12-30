'use strict';
const fs=require('node:fs');const {test}=require('node:test');const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
test('real room renewal uses one controller and durable exact member intent before callable',()=>{
  const screen=read('lib/screens/rooms_screen.dart'),service=read('lib/services/room_renewal_intent.dart'),shell=read('lib/screens/main_user_screen.dart');
  assert.match(screen,/RoomRenewalController\(memberUid:_memberUid/);assert.match(screen,/httpsCallable\('renewRoomRental'\),request/);
  assert.match(screen,/RoomRenewalOffer\(plans:plans,roomName:fresh\['name'\] as String/);
  assert.match(screen,/RoomRenewalRecoveryNotice\(busy:_roomActionsBusy/);
  assert.match(screen,/SharedPreferences.getInstance\(\);await prefs.reload\(\)/);
  assert.match(screen,/prefs.getString\(renewalKey\)!=_renewals.pending\?\.encode\(\)/);
  assert.match(screen,/Random.secure\(\)/);assert.doesNotMatch(screen,/room_renew_\$\{DateTime/);
  assert.match(shell,/_stageTopNames\[MemberSection.rentedRooms\]=='member-root-rentedRooms'\?_incomingNavigationEpoch:null/);
  assert.match(service,/pending=intent;_notify\(\);\s*try\{await saveJournal\(intent.encode\(\)\)/);
  assert.match(service,/expectedDurationDays':plan.days,'expectedCatalogVersion':plan.version/);
  assert.match(service,/expectedCurrency':'BetaCoins','expectedCapacity':capacity,'expectedPriorExpiry':priorExpiry/);
  assert.match(service,/final expiry=intent.receiptExpiry\(reply\)/);
  assert.match(service,/fresh\['rentalPlanId'\]!=intent.plan.id/);
  assert.match(service,/await clearJournal\(\)/);
  assert.doesNotMatch(service,/FirebaseAuth|FirebaseFunctions|FirebaseFirestore|SharedPreferences|httpsCallable/);
});
test('active create route binds fresh exact catalog and all receipt terms without fallback',()=>{
  const screen=read('lib/screens/rooms_screen.dart');
  assert.match(screen,/RoomRenewalPlan.parse\(response.data\)/);assert.match(screen,/!fresh.any\(chosen.same\)/);
  assert.match(screen,/expectedDurationDays':chosen.days,'expectedCatalogVersion':chosen.version/);
  assert.match(screen,/expectedCurrency':'BetaCoins','requestId':requestId/);
  assert.match(screen,/receipt\['requestId'\]!=requestId/);assert.match(screen,/receipt\['planId'\]!=chosen.id/);
  assert.match(screen,/receipt\['catalogVersion'\]\)!=chosen.version/);
});
