/// Provider-free navigation proof coordinator used by the member shell.
class IncomingCallRouteGuard {
  bool _closed=false,_busy=false;
  final Set<String> _opened={};
  bool get busy=>_busy;
  void close(){_closed=true;_opened.clear();}
  static Map<String,dynamic>? intent(Object? raw){
    if(raw is! Map||raw['type']!='incoming_call')return null;
    final id=raw['callId'],scope=raw['scope'],target=raw['targetId'];
    if(id is! String||!RegExp(r'^[A-Za-z0-9_-]{16,80}$').hasMatch(id)||
        (scope!='direct'&&scope!='room')||target is! String||
        !RegExp(r'^[A-Za-z0-9_-]{3,128}$').hasMatch(target)||
        (scope=='direct'&&!RegExp(r'^[a-f0-9]{64}$').hasMatch(target)))return null;
    return Map<String,dynamic>.unmodifiable({'callId':id,'scope':scope,'targetId':target});
  }
  static Map<String,dynamic>? proof(Object? raw,Map<String,dynamic> request,String memberUid,int now){
    if(raw is! Map||raw['navigationAllowed']!=true||
        raw['callId']!=request['callId']||raw['scope']!=request['scope']||raw['targetId']!=request['targetId'])return null;
    final expires=raw['expiresAtMs'];
    if(expires is! num||!expires.isFinite||expires!=expires.truncate()||expires<=now||expires>9007199254740991)return null;
    final keys=<String>{'navigationAllowed','callId','scope','targetId','expiresAtMs'};
    if(request['scope']=='direct'){
      final peer=raw['peerUid'];
      if(peer is! String||peer.isEmpty||peer.length>128||peer.trim()!=peer||peer==memberUid||
          peer=='.'||peer=='..'||RegExp(r'[/\x00-\x1f]').hasMatch(peer))return null;
      keys.add('peerUid');
    }else{
      // Current group-call policy authorizes only active rented private rooms.
      // No default public kind, role, owner or moderator grant from a push.
      if(raw['roomKind']!='private')return null;
      keys.add('roomKind');
    }
    if(raw.length!=keys.length||!raw.keys.every(keys.contains))return null;
    return Map<String,dynamic>.unmodifiable(Map<String,dynamic>.from(raw));
  }
  Future<bool> open(Object? hint,{required String memberUid,required bool Function() sessionCurrent,
      required Future<Object?> Function(Map<String,dynamic>) readProof,required int Function() now,
      required bool Function(Map<String,dynamic>) navigate})async{
    final request=intent(hint);
    if(_closed||_busy||request==null||!sessionCurrent()||_opened.contains(request['callId']))return false;
    _busy=true;
    try{
      final response=await readProof(request);
      if(_closed||!sessionCurrent())return false;
      final route=proof(response,request,memberUid,now());
      if(route==null||_closed||!sessionCurrent())return false;
      if(!navigate(route))return false;
      _opened.add(request['callId'] as String);
      if(_opened.length>128)_opened.remove(_opened.first);
      return true;
    } catch(_){return false;} finally{_busy=false;}
  }
}
