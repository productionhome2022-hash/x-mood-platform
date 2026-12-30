import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'room_entry_projection.dart';

class RoomRenewalPlan {
  const RoomRenewalPlan(this.id,this.name,this.days,this.price,this.version);
  final String id,name;
  final int days,price,version;
  static bool validPlanId(Object? id)=>id is String&&RegExp(r'^[a-z0-9][a-z0-9_-]{2,40}$').hasMatch(id);
  static List<RoomRenewalPlan> parse(Object? raw){
    if(raw is! Map||raw['plans'] is! List||raw['currency']!='BetaCoins')throw const FormatException('INVALID_RENEWAL_PLANS');
    final version=RoomEntryProjection.exactInt(raw['version']);final plans=raw['plans'] as List;
    if(version==null||plans.length>12)throw const FormatException('INVALID_RENEWAL_PLANS');
    final ids=<String>{};
    return List<RoomRenewalPlan>.unmodifiable(plans.map((row){
      if(row is! Map)throw const FormatException('INVALID_RENEWAL_PLAN');
      final id=row['planId'],name=row['name'],days=RoomEntryProjection.exactInt(row['durationDays']),price=RoomEntryProjection.exactInt(row['priceCoins']);
      if(!validPlanId(id)||!ids.add(id as String)||name is! String||name.trim().length<3||name.trim().length>80||
        days==null||days<1||days>3650||price==null||price<1||price>100000000||row['active']!=true){throw const FormatException('INVALID_RENEWAL_PLAN');}
      return RoomRenewalPlan(id as String,name.trim(),days,price,version);
    }));
  }
  bool same(RoomRenewalPlan other)=>id==other.id&&name==other.name&&days==other.days&&price==other.price&&version==other.version;
}

/// The stored entry records a member-confirmed request, not authority to charge.
/// No token, balance, credentials or profile data are persisted.
class RoomRenewalIntent {
  const RoomRenewalIntent(this.memberUid,this.roomId,this.requestId,this.priorExpiry,this.capacity,this.plan);
  final String memberUid,roomId,requestId;
  final int priorExpiry,capacity;
  final RoomRenewalPlan plan;
  static String keyFor(String uid)=>'x_mood_pending_room_renewal_${Uri.encodeComponent(uid)}';
  static bool validRequest(Object? id)=>id is String&&RegExp(r'^room_renew_[0-9a-f]{32}$').hasMatch(id);
  static bool eligible(Map<String,dynamic>? room)=>room!=null&&room['kind']=='private'&&room['isMember']==true&&
    room['isRoomOwner']==true&&room['isRented']==true&&const ['active','frozen'].contains(room['status'])&&
    RoomEntryProjection.validId(room['roomId'])&&RoomEntryProjection.exactInt(room['expiresAt'])!=null&&
    const [5,10,25,50,100,500,1000].contains(RoomEntryProjection.exactInt(room['capacity']));
  String encode()=>jsonEncode({'memberUid':memberUid,'roomId':roomId,'requestId':requestId,'priorExpiry':priorExpiry,'capacity':capacity,
    'planId':plan.id,'name':plan.name,'durationDays':plan.days,'priceCoins':plan.price,'version':plan.version});
  static RoomRenewalIntent decode(String raw,String uid){
    final data=jsonDecode(raw);
    if(data is! Map||data.length!=10||data['memberUid']!=uid||!RoomEntryProjection.validId(uid)||
      !RoomEntryProjection.validId(data['roomId'])||!validRequest(data['requestId']))throw const FormatException('INVALID_RENEWAL_INTENT');
    final expiry=RoomEntryProjection.exactInt(data['priorExpiry']);
    final capacity=RoomEntryProjection.exactInt(data['capacity']);
    if(expiry==null||!const [5,10,25,50,100,500,1000].contains(capacity))throw const FormatException('INVALID_RENEWAL_INTENT');
    final plan=RoomRenewalPlan.parse({'currency':'BetaCoins','version':data['version'],'plans':[{'planId':data['planId'],'name':data['name'],
      'durationDays':data['durationDays'],'priceCoins':data['priceCoins'],'active':true}]}).single;
    return RoomRenewalIntent(uid,data['roomId'] as String,data['requestId'] as String,expiry,capacity!,plan);
  }
  Map<String,dynamic> get request=>{'roomId':roomId,'planId':plan.id,'expectedPriceCoins':plan.price,'expectedDurationDays':plan.days,'expectedCatalogVersion':plan.version,
    'expectedCurrency':'BetaCoins','expectedCapacity':capacity,'expectedPriorExpiry':priorExpiry,'requestId':requestId};
  int? receiptExpiry(Object? raw){
    if(raw is! Map||raw.length!=14||raw['renewed']!=true||raw['idempotentReplay'] is! bool||
      raw['roomId']!=roomId||raw['rentalId']!='${memberUid}_$requestId'||raw['requestId']!=requestId||raw['planId']!=plan.id||
      raw['currency']!='BetaCoins'||RoomEntryProjection.exactInt(raw['previousExpiry'])!=priorExpiry||RoomEntryProjection.exactInt(raw['priceCoins'])!=plan.price||
      RoomEntryProjection.exactInt(raw['durationDays'])!=plan.days||RoomEntryProjection.exactInt(raw['catalogVersion'])!=plan.version||
      RoomEntryProjection.exactInt(raw['capacity'])!=capacity||RoomEntryProjection.exactInt(raw['newBalance'])==null)return null;
    final expiry=RoomEntryProjection.exactInt(raw['expiresAt']);
    if(expiry==null||expiry<=priorExpiry||expiry-priorExpiry<plan.days*86400000)return null;
    return expiry;
  }
}

enum RoomRenewalResult {confirmed,unavailable,uncertain,ignored,cancelled}

/// Single in-flight operation; recovery never submits automatically and never
/// changes a stored request. The caller still enforces the real auth session.
class RoomRenewalController extends ChangeNotifier {
  RoomRenewalController({required this.memberUid,required this.sessionCurrent,required this.stageEpoch,
    required this.readRooms,required this.readPlans,required this.submit,required this.readJournal,required this.saveJournal,required this.clearJournal,
    required this.newRequestId});
  final String memberUid;
  final bool Function() sessionCurrent;
  final int? Function() stageEpoch;
  final Future<RoomEntryProjection> Function() readRooms;
  final Future<Object?> Function() readPlans;
  final Future<Object?> Function(Map<String,dynamic>) submit;
  final Future<String?> Function() readJournal;
  final Future<void> Function(String) saveJournal;
  final Future<void> Function() clearJournal;
  final String Function() newRequestId;
  RoomRenewalIntent? pending;
  bool _ready=false,_busy=false,_closed=false,_journalInvalid=false;
  bool get busy=>_busy;
  bool get blocksNew=>!_ready||_journalInvalid||pending!=null;
  bool get journalInvalid=>_journalInvalid;
  bool get _current=>!_closed&&sessionCurrent();
  bool _active(int epoch)=>_current&&stageEpoch()==epoch;
  void _notify(){if(!_closed)notifyListeners();}
  Future<void> initialize()async{
    if(_ready||_busy||!_current)return;
    _busy=true;_notify();
    try{final raw=await readJournal();if(!_current)return;if(raw!=null)pending=RoomRenewalIntent.decode(raw,memberUid);}
    catch(_){if(_current)_journalInvalid=true;}
    finally{if(_current){_ready=true;_busy=false;_notify();}}
  }
  Future<RoomRenewalResult> start(String roomId,Future<RoomRenewalPlan?> Function(List<RoomRenewalPlan>,Map<String,dynamic>) choose)async{
    final epoch=stageEpoch();
    if(epoch==null||!_active(epoch)||blocksNew||_busy||!RoomEntryProjection.validId(roomId))return RoomRenewalResult.ignored;
    _busy=true;_notify();
    try{
      final before=(await readRooms()).find(roomId,'private',member:true);
      if(!_active(epoch))return RoomRenewalResult.ignored;
      if(!RoomRenewalIntent.eligible(before)||before==null)return RoomRenewalResult.unavailable;
      final plans=RoomRenewalPlan.parse(await readPlans());
      if(!_active(epoch))return RoomRenewalResult.ignored;
      if(plans.isEmpty)return RoomRenewalResult.unavailable;
      final selected=await choose(plans,before);
      if(!_active(epoch))return RoomRenewalResult.ignored;
      if(selected==null)return RoomRenewalResult.cancelled;
      if(!plans.any(selected.same))return RoomRenewalResult.unavailable;
      final expiry=RoomEntryProjection.exactInt(before['expiresAt'])!;
      final requestId=newRequestId();
      if(!RoomRenewalIntent.validRequest(requestId))return RoomRenewalResult.unavailable;
      final intent=RoomRenewalIntent(memberUid,roomId,requestId,expiry,RoomEntryProjection.exactInt(before['capacity'])!,selected);
      if(!await _unchanged(intent,epoch)||!_active(epoch))return RoomRenewalResult.unavailable;
      // Write-ahead before any possible server effect. A failed write must
      // never submit, and no new request is allowed until journal recovery.
      pending=intent;_notify();
      try{await saveJournal(intent.encode());}catch(_){_journalInvalid=true;return RoomRenewalResult.uncertain;}
      if(!_active(epoch))return RoomRenewalResult.uncertain;
      return await _send(intent);
    }catch(_){return pending!=null?RoomRenewalResult.uncertain:RoomRenewalResult.unavailable;}
    finally{if(_current){_busy=false;_notify();}}
  }
  Future<bool> _unchanged(RoomRenewalIntent intent,int epoch)async{
    final latest=(await readRooms()).find(intent.roomId,'private',member:true);
    if(!_active(epoch)||latest==null||!RoomRenewalIntent.eligible(latest)||RoomEntryProjection.exactInt(latest['expiresAt'])!=intent.priorExpiry||RoomEntryProjection.exactInt(latest['capacity'])!=intent.capacity)return false;
    final fresh=RoomRenewalPlan.parse(await readPlans());
    return _active(epoch)&&fresh.any(intent.plan.same);
  }
  Future<RoomRenewalResult> retry()async{
    final intent=pending,epoch=stageEpoch();
    if(epoch==null||!_active(epoch)||!_ready||_journalInvalid||_busy||intent==null)return RoomRenewalResult.ignored;
    _busy=true;_notify();
    try{
      // The exact expected prior expiry and quote are enforced atomically by
      // the server on a new commit. A historical replay must match the same
      // UID/request/terms; an already changed room cannot fund a new charge.
      if(!_active(epoch))return RoomRenewalResult.uncertain;
      return await _send(intent);
    }catch(_){return RoomRenewalResult.uncertain;}
    finally{if(_current){_busy=false;_notify();}}
  }
  Future<RoomRenewalResult> _send(RoomRenewalIntent intent)async{
    final reply=await submit(intent.request);
    if(!_current)return RoomRenewalResult.ignored;
    final expiry=intent.receiptExpiry(reply);
    if(expiry==null)return RoomRenewalResult.uncertain;
    final fresh=(await readRooms()).find(intent.roomId,'private',member:true);
    if(!_current)return RoomRenewalResult.ignored;
    if(fresh==null||!RoomRenewalIntent.eligible(fresh)||fresh['status']!='active'||fresh['rentalPlanId']!=intent.plan.id||RoomEntryProjection.exactInt(fresh['capacity'])!=intent.capacity||
      RoomEntryProjection.exactInt(fresh['expiresAt'])!=expiry)return RoomRenewalResult.uncertain;
    await clearJournal();
    if(!_current)return RoomRenewalResult.ignored;
    pending=null;_notify();return RoomRenewalResult.confirmed;
  }
  void close(){_closed=true;pending=null;super.dispose();}
}
