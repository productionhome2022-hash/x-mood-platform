'use strict';
const fs=require('node:fs');const {test}=require('node:test');const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
test('Chapter 18 Ads and Media Workspace context entry points are distinct clickable notices with no workflow activation',()=>{
  const shell=read('lib/screens/main_user_screen.dart'),media=read('lib/screens/media_workspace_screen.dart'),login=read('lib/screens/login_screen.dart'),entry=read('lib/widgets/support_desk_unavailable_entry.dart');
  const ads=shell.slice(shell.indexOf('class _MemberAdsHub'),shell.indexOf('class _MemberAppCenter'));
  assert.match(ads,/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.ads,\s*bottomNavigationHeight:memberNavigationNoticeClearance/);
  assert.match(media,/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.mediaWorkspace,\s*bottomNavigationHeight:memberNavigationNoticeClearance/);
  assert.equal((login.match(/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.external,bottomNavigationHeight:0\)/g)||[]).length,2);
  assert.doesNotMatch(login,/الدعم — بانتظار التفعيل/);
  assert.match(entry,/مركز الإبلاغ عن الشكاوى والدعم التقني/);assert.match(entry,/التواصل وخدمة العملاء/);
  assert.match(entry,/showServiceStatusNotice\(context,serviceUnavailableMessage\(\)/);
  assert.match(entry,/TextButton\(key:entryKey,onPressed:notify/);assert.match(entry,/onTap:notify/);
  assert.doesNotMatch(entry,/Navigator|Firebase|httpsCallable|TextField|submitTicket|http[s]?:/);
  assert.match(shell,/static const _unavailableSections = \{\s*MemberSection.technicalSupport, MemberSection.customerService,/);
});
test('existing synthetic support principal stays isolated, role and sovereign boundaries are not changed',()=>{
  const repo=read('functions/src/support-desk-firestore-repository.ts'),domain=read('functions/src/support-desk-domain.ts');
  assert.match(repo,/fixture-only principal document is NOT a proposed production/);
  assert.match(domain,/atomically refuse commit when trusted time is >= this deadline/);
  assert.doesNotMatch(read('functions/src/index.ts'),/support-desk-firestore-repository|createSupportDesk\(/);
});

test('nested list safe area is read from the actual window and never counted twice',()=>{
  const notice=read('lib/widgets/service_unavailable_notice.dart');
  const fixture=read('test/widgets/support_desk_unavailable_entry_test.dart');
  assert.match(notice,/MediaQueryData\.fromView\(View\.of\(context\)\)\.padding\.bottom/);
  assert.match(notice,/math\.max\(media\.padding\.bottom, windowBottom\)/);
  assert.match(notice,/8\.0 \+ bottomNavigationHeight \+ safeBottom/);
  assert.match(fixture,/tester.view.padding=const FakeViewPadding\(bottom:16\)/);
  assert.match(fixture,/tester.view.viewPadding=const FakeViewPadding\(bottom:16\)/);
  assert.match(fixture,/resetPadding/);assert.match(fixture,/resetViewPadding/);
  assert.match(fixture,/MediaQuery.paddingOf\(entryContext\).bottom,0/);
  assert.match(fixture,/MediaQueryData.fromView\(View.of\(entryContext\)\).padding.bottom,16/);
  assert.match(fixture,/bottom,desk==UnavailableSupportDesk.external\?24:93/);
  assert.match(fixture,/MediaQuery.paddingOf\(directContext\).bottom,16/);
  assert.match(fixture,/directSnack.margin!.resolve\(TextDirection.ltr\).bottom,93/);
});
