import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/member_notification_projection.dart';
import 'package:x_mood_app/widgets/member_notification_view.dart';

const id='notification_123';
Map<String,dynamic> row({String noteId=id,bool read=false,String type='system',String title='Notification title',String body='Notification body'})=>
  {'notificationId':noteId,'type':type,'title':title,'body':body,'isRead':read,'createdAt':1000,
    'senderUid':'private-peer','chatId':type=='direct_message'?'private-chat':'','messageId':'private-message'};
Map<String,dynamic> result([List<Map<String,dynamic>>? rows])=>{'notifications':rows??[row()]};
void setup(WidgetTester tester){
  tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
  final previous=AppLanguageService.currentLocale.value;
  AppLanguageService.currentLocale.value=const Locale('en');
  addTearDown(()=>AppLanguageService.currentLocale.value=previous);
}
Widget page({required String? Function() current,required Stream<String?> changes,
  required Future<Object?> Function(String) load,required Future<Object?> Function(String) mark})=>
  MaterialApp(home:MemberNotificationView(memberUid:'member-1',currentUid:current,
    authChanges:changes,load:load,markRead:mark));

void main(){
  test('notification projection rejects malformed duplicate and oversized lists and hides private preview fields',(){
    expect(MemberNotificationProjection.validId(id),isTrue);
    expect(MemberNotificationProjection.validId('AbC-1234_def'),isTrue);
    expect(MemberNotificationProjection.validId(List.filled(128,'a').join()),isTrue);
    expect(MemberNotificationProjection.validId(List.filled(129,'a').join()),isFalse);
    for(final code in <int>[...List<int>.generate(32,(i)=>i),0x7f,0x2f,0x5c]){
      final malformed='note_${String.fromCharCode(code)}_123';
      expect(MemberNotificationProjection.validId(malformed),isFalse);
      expect(()=>MemberNotificationProjection.parse(result([row(noteId:malformed)])),throwsFormatException);
      expect(MemberNotificationProjection.exactReadReceipt({'notificationId':malformed,'isRead':true},malformed),isFalse);
    }
    for(final raw in [null,{}, {'notifications':null},{'notifications':[null]},
      result([row(noteId:'bad/path')]),result([row(),row()]),
      {'notifications':[{...row(),'isRead':'true'}]},
      {'notifications':[{...row(),'createdAt':1.5}]},
      result(List.generate(51,(i)=>row(noteId:'note_number_$i')))]){
      expect(()=>MemberNotificationProjection.parse(raw),throwsFormatException);
    }
    final projected=MemberNotificationProjection.parse(result([row(type:'direct_message',title:'private preview',body:'private text')]));
    expect(projected.single.title,isEmpty);expect(projected.single.body,isEmpty);
    expect(projected.single.role,isNull);expect(projected.single.id,id);
    final other=MemberNotificationProjection.parse({'notifications':[{...row(),'chatId':'private-chat'}]});
    expect(other.single.type,'conversation_notice');expect(other.single.body,isEmpty);
    expect(MemberNotificationProjection.exactReadReceipt({'notificationId':id,'isRead':true},id),isTrue);
    expect(MemberNotificationProjection.exactReadReceipt({'notificationId':'other-note','isRead':true},id),isFalse);
    expect(MemberNotificationProjection.exactReadReceipt({'notificationId':id,'isRead':'true'},id),isFalse);
  });
  testWidgets('malformed notification response is retryable error not empty list at mobile width',(tester)async{
    setup(tester);
    final auth=StreamController<String?>.broadcast();addTearDown(auth.close);
    int reads=0;
    await tester.pumpWidget(page(current:()=> 'member-1',changes:auth.stream,
      load:(_)async{reads++;return reads==1?{}:result([]);},mark:(_)async=>throw StateError('unexpected')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('notification-retry')),findsOneWidget);
    expect(find.byKey(const ValueKey('notification-empty')),findsNothing);
    await tester.tap(find.byKey(const ValueKey('notification-retry')));await tester.pumpAndSettle();
    expect(reads,2);expect(find.byKey(const ValueKey('notification-empty')),findsOneWidget);
    expect(tester.takeException(),isNull);
  });
  testWidgets('read action locks before reply and requires exact receipt plus fresh server projection',(tester)async{
    setup(tester);
    final auth=StreamController<String?>.broadcast();addTearDown(auth.close);
    final first=Completer<Object?>(),second=Completer<Object?>(),afterFirst=Completer<Object?>(),afterSecond=Completer<Object?>();
    int writes=0,reads=0;final ids=<String>[];
    await tester.pumpWidget(page(current:()=> 'member-1',changes:auth.stream,
      load:(_){reads++;if(reads==1)return Future<Object?>.value(result());
        if(reads==2)return afterFirst.future;return afterSecond.future;},
      mark:(target){ids.add(target);writes++;if(writes==1)return first.future;return second.future;}));
    await tester.pumpAndSettle();
    final mark=find.byKey(const ValueKey('notification-mark-notification_123'));
    final read=find.byKey(const ValueKey('notification-read-notification_123'));
    await tester.tap(mark);await tester.pump();expect(writes,1);
    expect(tester.widget<IconButton>(mark).onPressed,isNull);expect(read,findsNothing);
    first.complete({'notificationId':'foreign_note','isRead':true});await tester.pump();
    expect(reads,2);expect(read,findsNothing);expect(tester.widget<IconButton>(mark).onPressed,isNull);
    afterFirst.complete(result());await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('notification-unconfirmed')),findsOneWidget);
    expect(read,findsNothing);
    await tester.tap(mark);await tester.pump();
    second.complete({'notificationId':id,'isRead':true});await tester.pump();
    expect(reads,3);expect(read,findsNothing);
    afterSecond.complete(result([row(read:true)]));await tester.pumpAndSettle();
    expect(ids,[id,id]);expect(read,findsOneWidget);expect(mark,findsNothing);
    expect(find.byKey(const ValueKey('notification-unconfirmed')),findsNothing);
    expect(tester.takeException(),isNull);
  });
  testWidgets('locale change supersedes pending read and private preview is never rendered',(tester)async{
    setup(tester);
    final auth=StreamController<String?>.broadcast();addTearDown(auth.close);
    final english=Completer<Object?>(),spanish=Completer<Object?>();final locales=<String>[];
    await tester.pumpWidget(page(current:()=> 'member-1',changes:auth.stream,
      load:(locale){locales.add(locale);if(locale=='en')return english.future;return spanish.future;},mark:(_)async=>null));
    await tester.pump();AppLanguageService.currentLocale.value=const Locale('es');await tester.pump();
    spanish.complete(result([row(type:'direct_message',title:'Private title',body:'Private message content')]));
    await tester.pumpAndSettle();english.complete(result([row(title:'Old locale secret')]));await tester.pumpAndSettle();
    expect(locales,['en','es']);expect(find.text('Nuevo mensaje'),findsOneWidget);
    expect(find.text('Private title'),findsNothing);expect(find.text('Private message content'),findsNothing);
    expect(find.text('Old locale secret'),findsNothing);expect(tester.takeException(),isNull);
  });
  testWidgets('pull refresh remains pending until verified read completes and does not issue duplicate requests',(tester)async{
    setup(tester);
    final auth=StreamController<String?>.broadcast();addTearDown(auth.close);
    final refresh=Completer<Object?>();int reads=0;
    await tester.pumpWidget(page(current:()=> 'member-1',changes:auth.stream,
      load:(_){reads++;if(reads==1)return Future<Object?>.value(result());return refresh.future;},mark:(_)async=>null));
    await tester.pumpAndSettle();
    final indicator=tester.widget<RefreshIndicator>(find.byType(RefreshIndicator));
    bool complete=false;
    final operation=indicator.onRefresh().then((_)=>complete=true);
    await tester.pump();expect(complete,isFalse);expect(reads,2);
    final repeated=indicator.onRefresh();await tester.pump();expect(reads,2);
    refresh.complete(result([row(read:true)]));
    await tester.pumpAndSettle();await operation;await repeated;
    expect(complete,isTrue);expect(find.byKey(const ValueKey('notification-read-notification_123')),findsOneWidget);
    expect(tester.takeException(),isNull);
  });
  testWidgets('logout and same UID relogin invalidate pending acknowledgment and redact prior notices',(tester)async{
    setup(tester);
    final auth=StreamController<String?>.broadcast();addTearDown(auth.close);
    String? uid='member-1';final pending=Completer<Object?>();int reads=0;
    await tester.pumpWidget(page(current:()=>uid,changes:auth.stream,
      load:(_)async{reads++;return result();},mark:(_)=>pending.future));
    await tester.pumpAndSettle();await tester.tap(find.byKey(const ValueKey('notification-mark-notification_123')));await tester.pump();
    uid=null;auth.add(uid);await tester.pump();
    uid='member-1';auth.add(uid);await tester.pump();
    pending.complete({'notificationId':id,'isRead':true});await tester.pumpAndSettle();
    expect(reads,1);expect(find.text('Notification title'),findsNothing);expect(find.text('Notification body'),findsNothing);
    expect(find.text('This session is no longer valid.'),findsOneWidget);expect(tester.takeException(),isNull);
  });
}
