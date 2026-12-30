import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/room_entry_projection.dart';
import 'package:x_mood_app/services/room_renewal_intent.dart';
import 'package:x_mood_app/widgets/room_renewal_offer.dart';

const prior=1000000,expiry=prior+86400000;
const key='room_renew_0123456789abcdef0123456789abcdef';
const plan=RoomRenewalPlan('day_plan','One day',1,20,7);
const intent=RoomRenewalIntent('member','room-1',key,prior,25,plan);
Map<String,Object?> plans({int version=7,int days=1,String currency='BetaCoins'})=>{'currency':currency,'version':version,
  'plans':[{'planId':'day_plan','name':'One day','durationDays':days,'priceCoins':20,'active':true}]};
RoomEntryProjection rooms({int expires=prior,bool owner=true,int capacity=25})=>RoomEntryProjection.parse({'discoverable':[],
  'joined':[{'roomId':'room-1','name':'Private room','kind':'private','memberCount':1,'capacity':capacity,'isMember':true,
    'isRoomOwner':owner,'isModerator':false,'isSuperAdmin':false,'isRented':true,'canApproveGuestAccess':false,'status':'active',
    'rentalPlanId':'day_plan','expiresAt':expires}]});
Map<String,Object?> receipt({bool replay=false})=>{'renewed':true,'roomId':'room-1','rentalId':'member_$key','requestId':key,
  'planId':'day_plan','priceCoins':20,'durationDays':1,'catalogVersion':7,'currency':'BetaCoins','capacity':25,
  'previousExpiry':prior,'expiresAt':expiry,'newBalance':80,'idempotentReplay':replay};
void main(){
  test('renewal quote and receipt bind exact terms capacity prior expiry and member journal',(){
    expect(RoomEntryProjection.validId('AbC-1234_def'),isTrue);
    for(final code in <int>[...List<int>.generate(32,(i)=>i),0x7f,0x2f,0x5c]){
      expect(RoomEntryProjection.validId('room_${String.fromCharCode(code)}_123'),isFalse);
    }
    expect(RoomRenewalPlan.parse(plans()).single.same(plan),isTrue);
    expect(()=>RoomRenewalPlan.parse(plans(currency:'USD')),throwsFormatException);
    expect(RoomRenewalIntent.decode(intent.encode(),'member').request,intent.request);
    expect(()=>RoomRenewalIntent.decode(intent.encode(),'other'),throwsFormatException);
    expect(intent.receiptExpiry(receipt()),expiry);expect(intent.receiptExpiry(receipt(replay:true)),expiry);
    for(final field in ['roomId','rentalId','requestId','planId','priceCoins','durationDays','catalogVersion','currency','capacity','previousExpiry','newBalance']){
      expect(intent.receiptExpiry({...receipt(),field:'wrong'}),isNull,reason:field);
    }
  });
  test('renewal locks before confirmation and resumes immutable request only after explicit recovery',()async{
    String? journal;int writes=0,reads=0;final submitted=<Map<String,dynamic>>[];
    final pending=Completer<Object?>();final choosing=Completer<RoomRenewalPlan?>();
    RoomRenewalController controller()=>RoomRenewalController(memberUid:'member',sessionCurrent:()=>true,stageEpoch:()=>1,
      readRooms:()async{reads++;return rooms(expires:writes>1?expiry:prior);},readPlans:()async=>plans(),
      submit:(request){writes++;submitted.add(request);if(writes==1)return pending.future;return Future<Object?>.value(receipt(replay:true));},
      readJournal:()async=>journal,saveJournal:(raw)async{journal=raw;},clearJournal:()async{journal=null;},newRequestId:()=>key);
    final c=controller();await c.initialize();final first=c.start('room-1',(_,__)=>choosing.future);
    expect(c.busy,isTrue);expect(await c.start('room-1',(_,__)async=>plan),RoomRenewalResult.ignored);
    choosing.complete(plan);
    // Wait until the injected write-ahead and submit have completed their
    // microtasks, then simulate an ambiguous receipt.
    for(var i=0;i<20&&writes==0;i++)await Future<void>.delayed(Duration.zero);
    expect(writes,1);expect(journal,isNotNull);
    pending.complete({'renewed':true});expect(await first,RoomRenewalResult.uncertain);
    expect(c.blocksNew,isTrue);c.close();
    final reopened=controller();await reopened.initialize();expect(writes,1);expect(reopened.blocksNew,isTrue);
    expect(await reopened.retry(),RoomRenewalResult.confirmed);expect(writes,2);expect(submitted[0],submitted[1]);
    expect(journal,isNull);expect(reopened.blocksNew,isFalse);reopened.close();
  });
  test('renewal denies changed catalog owner stage and journal write failures before charging',()async{
    for(final failure in ['catalog','owner','stage','journal']){
      int writes=0,readCount=0,quoteCount=0,epoch=1;
      final c=RoomRenewalController(memberUid:'member',sessionCurrent:()=>true,stageEpoch:()=>epoch,
        readRooms:()async{readCount++;return rooms(owner:failure!='owner'||readCount==1);},
        readPlans:()async{quoteCount++;return plans(days:failure=='catalog'&&quoteCount>1?2:1);},
        submit:(_)async{writes++;return receipt();},readJournal:()async=>null,
        saveJournal:(_)async{if(failure=='journal')throw StateError('write unavailable');},clearJournal:()async{},newRequestId:()=>key);
      await c.initialize();final result=await c.start('room-1',(_,__)async{if(failure=='stage')epoch++;return plan;});
      expect(writes,0,reason:failure);expect(result,isNot(RoomRenewalResult.confirmed));c.close();
    }
  });
  testWidgets('actual renewal offer and same request recovery controls are explicit at mobile width',(tester)async{
    tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    final previous=AppLanguageService.currentLocale.value;AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=previous);
    RoomRenewalPlan? selected;int recovered=0;
    await tester.pumpWidget(MaterialApp(home:Scaffold(body:Builder(builder:(context)=>Column(children:[
      TextButton(onPressed:()async{selected=await showDialog<RoomRenewalPlan>(context:context,builder:(_)=>const RoomRenewalOffer(plans:[plan],roomName:'Private room',capacity:25));},child:const Text('Choose')),
      RoomRenewalRecoveryNotice(busy:false,pending:intent,invalid:false,onRetry:()=>recovered++),
    ])))));
    await tester.tap(find.text('Choose'));await tester.pumpAndSettle();
    final confirm=find.byKey(const ValueKey('renew-confirm'));expect(tester.widget<FilledButton>(confirm).onPressed,isNull);
    expect(find.text('Private room'),findsOneWidget);expect(find.text('25 members'),findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('renew-plan-day_plan')));await tester.pumpAndSettle();
    await tester.tap(confirm);await tester.pumpAndSettle();expect(selected,plan);
    expect(recovered,0);await tester.tap(find.byKey(const ValueKey('renew-recover')));expect(recovered,1);
    expect(tester.takeException(),isNull);
  });
}
