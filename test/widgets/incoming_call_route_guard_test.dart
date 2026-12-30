import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/incoming_call_route_guard.dart';

const id='actual_call_number_1234', target='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
Map<String,dynamic> hint()=>{'type':'incoming_call','callId':id,'scope':'direct','targetId':target};
Map<String,dynamic> directProof()=>{'navigationAllowed':true,'callId':id,'scope':'direct','targetId':target,'peerUid':'peer-1','expiresAtMs':2000};
void main(){
  test('raw push cannot open a route; exact canonical proof only',()async{
    final guard=IncomingCallRouteGuard();int opens=0,reads=0;
    for(final response in [null, hint(), {'active':true,'callId':id,'scope':'direct','targetId':target},
      {...directProof(),'targetId':'other'}, {...directProof(),'peerUid':'member-1'},
      {...directProof(),'expiresAtMs':1000}, {...directProof(),'isSuperAdmin':true}]){
      final result=await guard.open(hint(),memberUid:'member-1',sessionCurrent:()=>true,
        readProof:(_)async{reads++;return response;},now:()=>1000,navigate:(_){opens++;return true;});
      expect(result,isFalse);
    }
    expect(opens,0);expect(reads,7);
    Map<String,dynamic>? opened;
    final result=await guard.open(hint(),memberUid:'member-1',sessionCurrent:()=>true,
      readProof:(_)async=>directProof(),now:()=>1000,navigate:(route){opened=route;opens++;return true;});
    expect(result,isTrue);expect(opens,1);expect(opened?['peerUid'],'peer-1');
  });
  test('room route requires explicit canonical private kind and rejects unsolicited role fields',()async{
    final guard=IncomingCallRouteGuard();
    final push={'type':'incoming_call','callId':id,'scope':'room','targetId':'private-room-id'};
    final base={'navigationAllowed':true,'callId':id,'scope':'room','targetId':'private-room-id','expiresAtMs':2000};
    int opens=0;
    for(final response in [base,{...base,'roomKind':'public'},{...base,'roomKind':'private','isRoomOwner':true}]){
      expect(await guard.open(push,memberUid:'member-1',sessionCurrent:()=>true,
        readProof:(_)async=>response,now:()=>1000,navigate:(_){opens++;return true;}),isFalse);
    }
    Map<String,dynamic>? opened;
    expect(await guard.open(push,memberUid:'member-1',sessionCurrent:()=>true,
      readProof:(_)async=>{...base,'roomKind':'private'},now:()=>1000,navigate:(route){opened=route;opens++;return true;}),isTrue);
    expect(opens,1);expect(opened?['roomKind'],'private');
  });
  test('same call duplicate and delayed reply after route or auth change cannot navigate',()async{
    final guard=IncomingCallRouteGuard();bool current=true;int reads=0,opens=0;
    final late=Completer<Object?>();
    final first=guard.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_){reads++;return late.future;},now:()=>1000,navigate:(_){opens++;return true;});
    expect(await guard.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_)async{reads++;return directProof();},now:()=>1000,navigate:(_){opens++;return true;}),isFalse);
    current=false;guard.close();current=true;late.complete(directProof());
    expect(await first,isFalse);expect(reads,1);expect(opens,0);
    final changedStage=IncomingCallRouteGuard();
    final pendingStage=Completer<Object?>();
    final awaitingStage=changedStage.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_)=>pendingStage.future,now:()=>1000,navigate:(_){opens++;return true;});
    current=false;pendingStage.complete(directProof());
    expect(await awaitingStage,isFalse);expect(opens,0);
    current=true;
    final expired=IncomingCallRouteGuard();
    final pendingExpiry=Completer<Object?>();int clock=1000;
    final awaitingExpiry=expired.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_)=>pendingExpiry.future,now:()=>clock,navigate:(_){opens++;return true;});
    clock=2000;pendingExpiry.complete(directProof());
    expect(await awaitingExpiry,isFalse);expect(opens,0);
    final fresh=IncomingCallRouteGuard();
    expect(await fresh.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_)async=>directProof(),now:()=>1000,navigate:(_){opens++;return true;}),isTrue);
    expect(await fresh.open(hint(),memberUid:'member-1',sessionCurrent:()=>current,
      readProof:(_)async=>directProof(),now:()=>1000,navigate:(_){opens++;return true;}),isFalse);
    expect(opens,1);
  });
}
