import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/member_discovery_view.dart';

Map<String,Object?> member({String uid='peer-123',String name='Member Name',String username='membername',bool boosted=false})=>{
  'uid':uid,'displayName':name,'username':username,'country':'Netherlands','interests':['Music'],'maritalStatus':'single','isBoosted':boosted,
  'avatarUrl':'https://example.invalid/private','socialLinks':{'x':'private'}};
Map<String,Object?> result([List<Map<String,Object?>>? members])=>{'members':members??[member()]};
void setup(WidgetTester tester){
  tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
  final previous=AppLanguageService.currentLocale.value;AppLanguageService.currentLocale.value=const Locale('en');
  addTearDown(()=>AppLanguageService.currentLocale.value=previous);
}
Widget page({required String? Function() current,required Stream<String?> changes,required int? Function() epoch,
  required Future<Object?> Function() load,required Future<void> Function(String) open})=>MaterialApp(home:MemberDiscoveryView(
    viewerUid:'viewer',currentUid:current,authChanges:changes,stageEpoch:epoch,load:load,openProfile:open));
void main(){
  test('discovery projection requires canonical member rows and ignores unsolicited links',(){
    final parsed=DiscoverableMember.parse(result([member(boosted:true)]),'viewer');
    expect(parsed.single.uid,'peer-123');expect(parsed.single.boosted,isTrue);expect(parsed.single.matches('music'),isTrue);
    expect(parsed.single.matches('private'),isFalse);
    expect(DiscoverableMember.parse(result([member(uid:'AbC-1234_def')]),'viewer').single.uid,'AbC-1234_def');
    expect(DiscoverableMember.parse(result([member(uid:List.filled(128,'a').join())]),'viewer').single.uid.length,128);
    for(final code in <int>[...List<int>.generate(32,(i)=>i),0x7f,0x2f,0x5c]){
      expect(()=>DiscoverableMember.parse(result([member(uid:'peer_${String.fromCharCode(code)}_123')]),'viewer'),throwsFormatException);
    }
    for(final invalid in [null,{}, {'members':null},{'members':[null]},result([member(uid:'viewer')]),result([member(),member()]),
      result([member(uid:'peer/path')]),result([member(uid:'peer\\path')]),result([member(uid:'peer\u007fpath')]),
      result([{...member(),'username':null}]),result([{...member(),'isBoosted':'true'}]),result(List.generate(51,(i)=>member(uid:'peer-$i')))]){
      expect(()=>DiscoverableMember.parse(invalid,'viewer'),throwsFormatException);
    }
  });
  testWidgets('malformed member response retries and actual horizontal controls filter only loaded members at 320',(tester)async{
    setup(tester);final auth=StreamController<String?>.broadcast();addTearDown(auth.close);int reads=0;
    await tester.pumpWidget(page(current:()=> 'viewer',changes:auth.stream,epoch:()=>1,load:()async{
      reads++;if(reads==1)return {};return result([member(boosted:true),member(uid:'peer-456',name:'Another Member',username:'another')]);},open:(_)async{}));
    await tester.pumpAndSettle();expect(find.byKey(const ValueKey('discovery-retry')),findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('discovery-retry')));await tester.pumpAndSettle();
    expect(find.byType(Image),findsNothing);expect(find.text('Promoted listing'),findsOneWidget);
    expect(find.byKey(const ValueKey('discover-peer-123')),findsOneWidget);expect(find.byKey(const ValueKey('discover-peer-456')),findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('discovery-filter')));await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('discovery-query')),'another');await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('discover-peer-123')),findsNothing);expect(find.byKey(const ValueKey('discover-peer-456')),findsOneWidget);
    expect(reads,2);expect(tester.takeException(),isNull);
  });
  testWidgets('profile opens only after exact fresh list and duplicate selection is locked',(tester)async{
    setup(tester);final auth=StreamController<String?>.broadcast();addTearDown(auth.close);int reads=0;
    final pending=Completer<Object?>(),second=Completer<Object?>();final opened=<String>[];
    await tester.pumpWidget(page(current:()=> 'viewer',changes:auth.stream,epoch:()=>1,load:(){reads++;
      if(reads==1)return Future<Object?>.value(result());if(reads==2)return pending.future;return second.future;},open:(uid)async{opened.add(uid);}));
    await tester.pumpAndSettle();final row=find.byKey(const ValueKey('discover-peer-123'));
    await tester.tap(row);await tester.pump();expect(tester.widget<ListTile>(row).onTap,isNull);expect(opened,isEmpty);
    pending.complete(result([]));await tester.pumpAndSettle();expect(opened,isEmpty);expect(find.text('This profile is no longer available.'),findsOneWidget);expect(row,findsNothing);
    await tester.tap(find.byKey(const ValueKey('discovery-refresh')));await tester.pump();second.complete(result());await tester.pumpAndSettle();
    // The following load can return the same completed response; a fresh call
    // is still made, and exactly one canonical selected UID is opened.
    await tester.tap(row);await tester.pumpAndSettle();expect(reads,4);expect(opened,['peer-123']);expect(tester.takeException(),isNull);
  });
  testWidgets('stage change and same UID relogin invalidate delayed member navigation',(tester)async{
    setup(tester);final auth=StreamController<String?>.broadcast();addTearDown(auth.close);int reads=0;int? epoch=1;
    String? uid='viewer';final first=Completer<Object?>(),second=Completer<Object?>();final opened=<String>[];
    await tester.pumpWidget(page(current:()=>uid,changes:auth.stream,epoch:()=>epoch,load:(){reads++;
      if(reads==1)return Future<Object?>.value(result());if(reads==2)return first.future;return second.future;},open:(id)async{opened.add(id);}));
    await tester.pumpAndSettle();final row=find.byKey(const ValueKey('discover-peer-123'));
    await tester.tap(row);await tester.pump();epoch=null;epoch=3;first.complete(result());await tester.pumpAndSettle();expect(opened,isEmpty);
    await tester.tap(row);await tester.pump();uid=null;auth.add(uid);await tester.pump();uid='viewer';auth.add(uid);await tester.pump();
    second.complete(result());await tester.pumpAndSettle();expect(opened,isEmpty);expect(row,findsNothing);
    expect(find.text('This session is no longer valid.'),findsOneWidget);expect(tester.takeException(),isNull);
  });
}
