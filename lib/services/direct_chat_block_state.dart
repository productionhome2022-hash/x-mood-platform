/// Client-side guard only. The existing server still decides reciprocal
/// block, membership, privacy, retention and authorization on every action.
class DirectChatBlockState {
  DirectChatBlockState({required this.sessionCurrent, required this.currentPeer});
  final bool Function() sessionCurrent;
  final String? Function() currentPeer;
  bool? _blocked;
  String? _verifiedPeer;
  bool _busy=false;
  bool _closed=false;
  int _revision=0;
  bool get available=>!_closed&&sessionCurrent()&&validUid(currentPeer());
  bool? get blocked=>available&&_verifiedPeer==currentPeer()?_blocked:null;
  bool get busy=>_busy;
  bool get clear=>available&&!busy&&blocked==false;
  static bool validUid(Object? value)=>value is String&&value.isNotEmpty&&
    value.length<=128&&value.trim()==value&&value!='.'&&value!='..'&&
    !RegExp(r'[/\x00-\x1f]').hasMatch(value);
  bool _current(int revision,String target)=>available&&revision==_revision&&currentPeer()==target;
  void invalidate(){_closed=true;_revision++;_blocked=null;_verifiedPeer=null;_busy=false;}
  void unknown(){_revision++;_blocked=null;_verifiedPeer=null;_busy=false;}
  static bool parse(Object? raw,String target){
    if(!validUid(target)||raw is! Map||raw['blockedUids'] is! List||
        !(raw['blockedUids'] as List).every(validUid)){
      throw const FormatException('BLOCK_LIST_UNCONFIRMED');
    }
    return (raw['blockedUids'] as List).contains(target);
  }
  Future<void> refresh(Future<Object?> Function() read) async{
    if(!available||_busy)return;
    final target=currentPeer()!,revision=++_revision;
    _blocked=null;_verifiedPeer=null;_busy=true;
    try{
      final result=await read();
      if(_current(revision,target)){_blocked=parse(result,target);_verifiedPeer=target;}
    }catch(_){if(_current(revision,target))_blocked=null;}
    finally{if(_revision==revision)_busy=false;}
  }
  /// Lock before confirmation; malformed/uncertain acknowledgements can only
  /// be recovered via a new read, not an optimistic state or a second write.
  Future<bool> toggle({required Future<bool> Function(bool) confirm,
    required Future<Object?> Function(String,bool) update,
    required Future<Object?> Function() read}) async{
    if(!available||_busy||blocked==null)return false;
    final target=currentPeer()!,revision=++_revision,next=!_blocked!;
    _busy=true;
    try{
      if(!await confirm(next)||!_current(revision,target))return false;
      final reply=await update(target,next);
      if(!_current(revision,target))return false;
      if(reply is! Map||reply['targetUid']!=target||reply['blocked']!=next)throw const FormatException('BLOCK_ACK_UNCONFIRMED');
      final status=await read();
      if(!_current(revision,target))return false;
      if(parse(status,target)!=next)throw const FormatException('BLOCK_READ_UNCONFIRMED');
      _blocked=next;
      return true;
    }catch(_){if(_current(revision,target))_blocked=null;return false;}
    finally{if(_revision==revision)_busy=false;}
  }
}
