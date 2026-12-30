import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/direct_chat_block_state.dart';

void main(){
  test('unknown and malformed own block state fail closed until exact read',()async{
    final state=DirectChatBlockState(sessionCurrent:()=>true,currentPeer:()=> 'peer-1');
    expect(state.clear,isFalse);
    for(final value in [null,{}, {'blockedUids':['peer-1',42]}, {'blockedUids':['bad/path']}]){
      await state.refresh(()async=>value);expect(state.clear,isFalse);expect(state.blocked,isNull);
    }
    await state.refresh(()async=>throw StateError('unavailable'));expect(state.clear,isFalse);
    await state.refresh(()async=>{'blockedUids':<String>[]});expect(state.clear,isTrue);
    await state.refresh(()async=>{'blockedUids':['peer-1']});expect(state.blocked,isTrue);expect(state.clear,isFalse);
  });
  test('exact acknowledgement plus fresh list required and ambiguous replay never unlocks actions',()async{
    final state=DirectChatBlockState(sessionCurrent:()=>true,currentPeer:()=> 'peer-1');
    await state.refresh(()async=>{'blockedUids':<String>[]});
    int writes=0,reads=0;
    final failure=await state.toggle(confirm:(_)async=>true,update:(target,blocked)async{
      writes++;return {'targetUid':'another','blocked':blocked};
    },read:()async{reads++;return {'blockedUids':['peer-1']};});
    expect(failure,isFalse);expect(state.blocked,isNull);expect(state.clear,isFalse);
    await state.toggle(confirm:(_)async=>true,update:(target,blocked)async{writes++;return null;},read:()async=>null);
    expect(writes,1);expect(reads,0);
    await state.refresh(()async=>{'blockedUids':['peer-1']});
    final success=await state.toggle(confirm:(_)async=>true,update:(target,blocked)async{
      writes++;return {'targetUid':target,'blocked':blocked};
    },read:()async{reads++;return {'blockedUids':<String>[]};});
    expect(success,isTrue);expect(state.clear,isTrue);expect(writes,2);expect(reads,1);
  });
  test('block mutation locks before confirmation and same UID relogin invalidates late callbacks',()async{
    String? peer='peer-1';bool session=true;
    final state=DirectChatBlockState(sessionCurrent:()=>session,currentPeer:()=>peer);
    await state.refresh(()async=>{'blockedUids':<String>[]});
    final confirm=Completer<bool>();int writes=0;
    final pending=state.toggle(confirm:(_)=>confirm.future,update:(target,blocked)async{writes++;return null;},read:()async=>null);
    expect(state.busy,isTrue);expect(state.clear,isFalse);
    await state.toggle(confirm:(_)async=>true,update:(target,blocked)async{writes++;return null;},read:()async=>null);
    session=false;state.invalidate();session=true;confirm.complete(true);
    expect(await pending,isFalse);expect(writes,0);expect(state.clear,isFalse);
    final fresh=DirectChatBlockState(sessionCurrent:()=>session,currentPeer:()=>peer);
    await fresh.refresh(()async=>{'blockedUids':<String>[]});expect(fresh.clear,isTrue);
    peer='peer-2';expect(fresh.clear,isFalse);expect(fresh.blocked,isNull);
  });
  test('delayed block read from previous peer cannot authorize another peer',()async{
    String? peer='peer-1';
    final state=DirectChatBlockState(sessionCurrent:()=>true,currentPeer:()=>peer);
    final reply=Completer<Object?>();
    final reading=state.refresh(()=>reply.future);
    peer='peer-2';reply.complete({'blockedUids':<String>[]});
    await reading;expect(state.blocked,isNull);expect(state.clear,isFalse);
    await state.refresh(()async=>{'blockedUids':['peer-2']});expect(state.blocked,isTrue);
  });
}
