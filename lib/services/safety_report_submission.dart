import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';

/// One confidential in-memory report per authenticated session. It never
/// persists report descriptions, targets, or account identity on the device.
class SafetyReportSubmission extends ChangeNotifier {
  SafetyReportSubmission({required this.memberUid,required this.isCurrent});
  final String? memberUid;
  final bool Function() isCurrent;
  Map<String,dynamic>? _pending;
  String? _caseId;
  bool _busy=false,_closed=false,_uncertain=false,_rejected=false;
  bool get available=>!_closed && memberUid!=null && isCurrent();
  bool get busy=>_busy;
  bool get locked=>_pending!=null;
  bool get uncertain=>available && _uncertain;
  bool get rejected=>available && _rejected;
  String? get caseId=>available?_caseId:null;
  String? get pendingTargetUid => available ? (_pending?['targetUid'] as String?) : null;
  static const categories=['harassment','hate_or_threats','sexual_content','spam_or_scam',
    'impersonation','minor_safety','privacy_violation','other'];
  static const contexts=['member','profile','direct_message','room','room_message'];

  static String expectedCaseId(String uid,String requestId) =>
      sha256.convert(utf8.encode('$uid:$requestId')).toString();

  static Map<String,dynamic>? snapshot({required String memberUid,required String targetUid,
    required String category,required String contextType,required String contextId,
    required String description,required String requestId}) {
    final target=targetUid.trim(), context=contextId.trim(), details=description.trim();
    if(target.isEmpty||target==memberUid||target.length>128||
        target=='.'||target=='..'||RegExp(r'[/\x00-\x1f]').hasMatch(target)||
        !categories.contains(category)||!contexts.contains(contextType)||
        context.length>160||(const ['direct_message','room_message','room'].contains(contextType)&&context.isEmpty)||
        details.length<10||details.length>2000||!RegExp(r'^[A-Za-z0-9_-]{8,80}$').hasMatch(requestId)) return null;
    return Map<String,dynamic>.unmodifiable({
      'targetUid':target,'category':category,'contextType':contextType,
      'contextId':context.isEmpty?null:context,'description':details,'requestId':requestId,
    });
  }

  void invalidate() {
    _closed=true;_pending=null;_caseId=null;_uncertain=false;_rejected=false;
    notifyListeners();
  }

  void beginNewReport(){
    if(!available||_busy||_caseId==null)return;
    _caseId=null;_uncertain=false;_rejected=false;notifyListeners();
  }

  Future<void> send({
    Map<String,dynamic>? initialPayload,
    required Future<Object?> Function(Map<String,dynamic>) submit,
    required bool Function(Object) isDefiniteValidationRejection,
  }) async {
    if(!available||_busy||_caseId!=null)return;
    final first=_pending==null;
    if(first){
      final input=initialPayload;
      if(input==null||input.length!=6||input['targetUid'] is! String||
          input['category'] is! String||input['contextType'] is! String||
          (input['contextId']!=null&&input['contextId'] is! String)||
          input['description'] is! String||input['requestId'] is! String)return;
      final exact=snapshot(memberUid:memberUid!,targetUid:input['targetUid'] as String,
        category:input['category'] as String,contextType:input['contextType'] as String,
        contextId:(input['contextId'] as String?)??'',description:input['description'] as String,
        requestId:input['requestId'] as String);
      if(exact==null)return;
      _pending=exact;
    }
    final original=_pending!;
    final expected=expectedCaseId(memberUid!,original['requestId'] as String);
    _busy=true;_uncertain=false;_rejected=false;notifyListeners();
    try {
      if(!available)return;
      final response=await submit(original);
      if(!available)return;
      if(response is! Map||response['caseId']!=expected||response['duplicate'] is! bool){
        throw const FormatException('SAFETY_REPORT_ACKNOWLEDGEMENT_MISMATCH');
      }
      _caseId=expected;_pending=null;
    } catch(error) {
      if(!available)return;
      if(first&&isDefiniteValidationRejection(error)){
        _pending=null;_rejected=true;
      }else{
        // Fail closed after a lost response or post-commit audit exception.
        // Never create a different request until this exact attempt resolves.
        _uncertain=true;
      }
    } finally {
      _busy=false;notifyListeners();
    }
  }
}

/// Shared across profile, private chat and Safety Center navigation.
class SafetyReportSession {
  SafetyReportSession(this.currentUid);
  final String? Function() currentUid;
  String? _uid;
  SafetyReportSubmission? _journal;
  void authChanged(String? uid){
    if(_uid==uid)return;
    _uid=uid;
    final old=_journal;_journal=null;
    old?.invalidate();
  }
  SafetyReportSubmission journal(){
    final uid=currentUid();authChanged(uid);
    return _journal??=SafetyReportSubmission(memberUid:uid,
      isCurrent:()=>uid!=null&&currentUid()==uid&&_uid==uid);
  }
}
