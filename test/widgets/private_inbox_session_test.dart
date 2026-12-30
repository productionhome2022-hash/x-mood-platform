import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/private_inbox_view.dart';
import 'package:x_mood_app/services/direct_inbox_projection.dart';
import 'package:x_mood_app/services/app_language_service.dart';

Map<String,dynamic> row({String name='Synthetic peer', String peer='peer-1',
    String id='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}) => {
  'chatId':id, 'peerUid':peer,'peerName':name,
  'lastMessagePreview':'Synthetic preview','lastMessageAt':1760000000000,
  'lastMessageSenderUid':peer,'hasUnread':true,
};
Map<String,dynamic> reply(List<Map<String,dynamic>> rows) => {'chats':rows};

void main(){
  test('private projection rejects malformed, duplicate, self, and invalid timestamp rows',(){
    expect(DirectInboxProjection.parse(reply([row()]),'member-1').length,1);
    expect(DirectInboxProjection.parse(reply([]),'member-1'),isEmpty);
    for(final value in [
      {}, {'chats':null}, reply([row(),row()]), reply([row(peer:'member-1')]),
      reply([row(id:'fake')]), reply([{...row(),'lastMessageAt':double.nan}]),
      reply([{...row(),'lastMessageAt':null}]), reply([{...row(),'hasUnread':'true'}]),
      reply([{...row(),'lastMessageSenderUid':'foreign'}]),
    ]) {
      expect(()=>DirectInboxProjection.parse(value,'member-1'),throwsFormatException);
    }
  });

  testWidgets('fresh eligibility loss never opens a stale private conversation', (tester) async {
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    final auth=StreamController<String?>.broadcast();
    addTearDown(auth.close);
    var loads=0,opens=0;
    final fresh=Completer<Object?>();
    await tester.pumpWidget(MaterialApp(home:PrivateInboxView(
      currentUserId:'member-1',currentUid:()=> 'member-1',authChanges:auth.stream,
      load:() {
        loads++;
        if (loads == 1) return Future<Object?>.value(reply([row()]));
        return fresh.future;
      },
      open:(_, __) async {opens++;},
    )));
    await tester.pumpAndSettle();
    expect(find.text('Synthetic peer'),findsOneWidget);
    await tester.tap(find.text('Synthetic peer'));
    await tester.pump();
    expect(find.text('Synthetic preview'),findsNothing);
    fresh.complete(reply([]));
    await tester.pumpAndSettle();
    expect(opens,0);
    expect(loads,2);
    expect(find.byKey(const ValueKey('private-inbox-access-lost-notice')),findsOneWidget);
    expect(find.text('This conversation is no longer available.'),findsOneWidget);
    expect(find.text('No conversations yet'),findsOneWidget);
    expect(find.text('Could not load conversations. Check your connection and try again.'),findsNothing);
    expect(tester.takeException(),isNull);
    expect(find.text('Synthetic peer'),findsNothing);
  });

  testWidgets('rapid taps open once with fresh peer and refresh the same inbox on return',(tester) async{
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    final auth=StreamController<String?>.broadcast();
    addTearDown(auth.close);
    int loads=0,opens=0;
    final fresh=Completer<Object?>();
    final route=Completer<void>();
    Map<String,dynamic>? opened;
    await tester.pumpWidget(MaterialApp(home:PrivateInboxView(
      currentUserId:'member-1',currentUid:()=> 'member-1',authChanges:auth.stream,
      load:() async {loads++; if(loads==1)return reply([row()]); if(loads==2)return fresh.future; return reply([row(name:'Returned peer')]);},
      open:(_,item) async {opens++;opened=item;await route.future;},
    )));
    await tester.pumpAndSettle();
    final onTap=tester.widget<ListTile>(find.byType(ListTile)).onTap!;
    onTap(); onTap();
    await tester.pump();
    expect(loads,2);
    fresh.complete(reply([row(name:'Current peer')]));
    await tester.pump();
    expect(opens,1);
    expect(opened?['peerName'],'Current peer');
    route.complete();
    await tester.pumpAndSettle();
    expect(loads,3);
    expect(find.text('Returned peer'),findsOneWidget);
  });

  testWidgets('logout and same UID re-entry invalidate late previews and pending navigation',(tester) async{
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    final auth=StreamController<String?>.broadcast();
    addTearDown(auth.close);
    String? uid='member-1';
    int loads=0,opens=0;
    final fresh=Completer<Object?>();
    await tester.pumpWidget(MaterialApp(home:PrivateInboxView(
      currentUserId:'member-1',currentUid:()=>uid,authChanges:auth.stream,
      load:() {
        loads++;
        if (loads == 1) return Future<Object?>.value(reply([row()]));
        return fresh.future;
      },
      open:(_, __) async {opens++;},
    )));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Synthetic peer'));
    await tester.pump();
    uid=null;auth.add(null);await tester.pump();
    uid='member-1';auth.add(uid);await tester.pump();
    fresh.complete(reply([row(name:'Late private preview')]));
    await tester.pumpAndSettle();
    expect(opens,0);
    expect(find.text('Late private preview'),findsNothing);
    expect(find.text('This session is no longer valid. Open conversations after signing in.'),findsOneWidget);
    expect(tester.widget<IconButton>(find.byType(IconButton).first).onPressed,isNull);
  });

  testWidgets('malformed response is an error not a fabricated empty inbox; retry recovers at mobile width',(tester) async{
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    final auth=StreamController<String?>.broadcast();
    addTearDown(auth.close);
    var loads=0;
    await tester.pumpWidget(MaterialApp(home:PrivateInboxView(
      currentUserId:'member-1',currentUid:()=> 'member-1',authChanges:auth.stream,
      load:() async {loads++;return loads==1?{'chats':[{'peerUid':'wrong'}]}:reply([row()]);},
      open:(_, __) async {},
    )));
    await tester.pumpAndSettle();
    expect(find.text('No conversations yet'),findsNothing);
    expect(find.text('Retry'),findsOneWidget);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Synthetic peer'),findsOneWidget);
    expect(tester.takeException(),isNull);
  });
}
