import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/room_entry_actions.dart';
import 'package:x_mood_app/services/room_entry_projection.dart';
import 'package:x_mood_app/services/app_language_service.dart';

Map<String,dynamic> room({String id='room-1', bool member=false, String kind='public',
  bool owner=false,bool supervisor=false,bool moderator=false,String status='active',
  bool rented=false,int? expiresAt,int count=2,int capacity=10})=> {
  'roomId':id,'name':'Synthetic room','kind':kind,'audience':'all_ages',
  'memberCount':count,'capacity':capacity,'isMember':member,
  if(member)...{'status':status,'isRoomOwner':owner,'isSuperAdmin':supervisor,
      'isModerator':moderator,'canApproveGuestAccess':false,'isRented':rented,'expiresAt':expiresAt},
};
RoomEntryProjection projection({List<Map<String,dynamic>> joined=const [],List<Map<String,dynamic>> discoverable=const []})=>
  RoomEntryProjection.parse({'joined':joined,'discoverable':discoverable});
Map<String,dynamic>? matching(RoomEntryProjection p)=>p.find('room-1','public',member:true);

void main(){
  test('strict member and discoverable projection cannot invent roles or private access',(){
    final discoverable={...room(),'isRoomOwner':true,'isSuperAdmin':true};
    final safe=projection(discoverable:[discoverable]).discoverable.single;
    expect(safe['isRoomOwner'],isFalse);expect(safe['isSuperAdmin'],isFalse);
    expect(()=>projection(discoverable:[room(kind:'private')]),throwsFormatException);
    expect(()=>projection(joined:[room(member:true)],discoverable:[room()]),throwsFormatException);
    expect(()=>RoomEntryProjection.parse({'joined':[]}),throwsFormatException);
    final frozen=projection(joined:[room(member:true,kind:'private',owner:true,status:'frozen',rented:true,expiresAt:2000)]).joined.single;
    expect(RoomEntryProjection.activeMember(frozen,1000),isFalse);
    final expired=projection(joined:[room(member:true,kind:'private',rented:true,expiresAt:1000)]).joined.single;
    expect(RoomEntryProjection.activeMember(expired,1000),isFalse);
  });
  test('malformed join receipt or absent membership never opens a room',()async{
    for(final malformed in [true,false]){
      var reads=0,opens=0;
      final available=projection(discoverable:[room()]);
      final coordinator=RoomEntryCoordinator(sessionCurrent:()=>true,nowMs:()=>1000,
        readRooms:()async{reads++;return available;},
        joinRoom:(_)async=>{'roomId':malformed?'wrong':'room-1','joined':true,'guest':false},
        openRoom:(_)async{opens++;return true;},openModeration:(_)async=>false);
      final result=await coordinator.run(available.discoverable.single,RoomEntryAction.join);
      expect(opens,0);expect(reads,malformed?1:2);
      expect(result,malformed?RoomEntryResult.uncertain:RoomEntryResult.unavailable);
      coordinator.close();
    }
  });
  test('fresh role revocation blocks moderator navigation and stale session blocks late join',()async{
    var moderated=0,joined=0;
    var current=true;
    final initial=projection(joined:[room(member:true,owner:true)]).joined.single;
    final future=Completer<RoomEntryProjection>();
    final c=RoomEntryCoordinator(sessionCurrent:()=>current,nowMs:()=>1000,
      readRooms:()=>future.future,joinRoom:(_)async{joined++;return null;},
      openRoom:(_)async=>true,openModeration:(_)async{moderated++;return true;});
    final result=c.run(initial,RoomEntryAction.moderation);
    future.complete(projection(joined:[room(member:true)]));
    expect(await result,RoomEntryResult.unavailable);
    expect(moderated,0);
    c.close();
    final pending=Completer<RoomEntryProjection>();
    final d=RoomEntryCoordinator(sessionCurrent:()=>current,nowMs:()=>1000,
      readRooms:()=>pending.future,joinRoom:(_)async{joined++;return null;},
      openRoom:(_)async=>true,openModeration:(_)async=>false);
    final discovered=projection(discoverable:[room()]).discoverable.single;
    final late=d.run(discovered,RoomEntryAction.join);
    current=false;pending.complete(projection(discoverable:[room()]));
    expect(await late,RoomEntryResult.ignored);expect(joined,0);d.close();
  });
  testWidgets('actual room entry controls share a single lock and open only freshly joined roles at mobile width',(tester)async{
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    final available=projection(discoverable:[room(),room(id:'room-2')]);
    final joined=projection(joined:[room(member:true)]);
    final first=Completer<RoomEntryProjection>();
    var reads=0,joins=0,opens=0;
    final results=<RoomEntryResult>[];
    Map<String,dynamic>? openedProjection;
    final coordinator=RoomEntryCoordinator(sessionCurrent:()=>true,nowMs:()=>1000,
      readRooms:() async {
        reads++;
        if (reads == 1) return await first.future;
        return joined;
      },
      joinRoom:(id)async{joins++;return {'roomId':id,'joined':true,'guest':false};},
      openRoom:(fresh) async { opens++; openedProjection=fresh; return true; },
      openModeration:(_)async=>false);
    await tester.pumpWidget(MaterialApp(home:Scaffold(body:Column(children:[
      for(final entry in available.discoverable)RoomEntryActions(room:entry,joined:false,coordinator:coordinator,onResult:(r)async{results.add(r);}),
    ]))));
    final buttons=find.byType(FilledButton);
    final firstTap=tester.widget<FilledButton>(buttons.first).onPressed!;
    final secondTap=tester.widget<FilledButton>(buttons.last).onPressed!;
    firstTap();secondTap();await tester.pump();
    expect(reads,1);
    expect(tester.widget<FilledButton>(buttons.first).onPressed,isNull);
    expect(tester.widget<FilledButton>(buttons.last).onPressed,isNull);
    first.complete(available);
    await tester.pumpAndSettle();
    expect(joins,1);expect(opens,1);expect(reads,2);
    // Assert the actual navigation payload outside the fail-closed catch.
    // A test assertion must not be interpreted as a transport failure.
    expect(openedProjection,isNotNull);
    expect(openedProjection!['roomId'],'room-1');
    expect(openedProjection!['isRoomOwner'],isFalse);
    expect(openedProjection!['isMember'],isTrue);
    expect(results,[RoomEntryResult.opened]);
    expect(tester.takeException(),isNull);
    await tester.pumpWidget(const SizedBox.shrink());coordinator.close();
  });
}
