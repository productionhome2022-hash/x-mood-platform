import '../widgets/language_switcher_button.dart';
import '../widgets/member_totp_status_card.dart';
import 'dart:async';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../services/safety_report_submission.dart';
import '../widgets/safety_report_form.dart';
import '../services/app_language_service.dart';
import 'package:flutter/material.dart';

class SafetyCenterScreen extends StatefulWidget {
  const SafetyCenterScreen({super.key, this.initialTargetUid});

  final String? initialTargetUid;

  @override
  State<SafetyCenterScreen> createState() => _SafetyCenterScreenState();
}

class _SafetyCenterScreenState extends State<SafetyCenterScreen> {
  bool _busy = false;
  late Future<Map<String, dynamic>> _cases;
  late final String? _memberUid;
  late final SafetyReportSubmission _report;
  static SafetyReportSession? _session;
  static const _categories = <String,String>{
    'harassment': 'مضايقة أو تحرش', 'hate_or_threats': 'كراهية أو تهديد',
    'sexual_content': 'محتوى جنسي مخالف', 'spam_or_scam': 'رسائل مزعجة أو احتيال',
    'impersonation': 'انتحال شخصية','minor_safety':'سلامة القاصرين',
    'privacy_violation':'انتهاك الخصوصية','other':'سبب آخر',
  };
  static String? _authenticatedMember() {
    final user=FirebaseAuth.instance.currentUser;
    return user!=null&&!user.isAnonymous?user.uid:null;
  }
  static SafetyReportSession _sessionForAuth() {
    if(_session!=null)return _session!;
    final session=SafetyReportSession(_authenticatedMember);
    FirebaseAuth.instance.authStateChanges().listen(
      (user)=>session.authChanged(user!=null&&!user.isAnonymous?user.uid:null),
      onError:(Object _)=>session.authChanged(null),
    );
    _session=session;
    return session;
  }
  bool get _sessionCurrent=>mounted&&_report.available&&_memberUid!=null&&_authenticatedMember()==_memberUid;
  bool get _actionsBusy=>_busy||_report.busy;
  @override
  void initState() {
    super.initState();
    _memberUid=_authenticatedMember();
    _report=_sessionForAuth().journal();
    _report.addListener(_reportChanged);
    _cases=_sessionCurrent?_loadCases():Future.value(const <String,dynamic>{});
  }
  void _reportChanged(){if(mounted)setState((){});}
  @override
  void dispose(){
    _report.removeListener(_reportChanged);
    super.dispose();
  }
  Future<HttpsCallableResult<dynamic>> _callSafetyService(HttpsCallable callable,[Map<String,dynamic>? payload]) async{
    if(!_sessionCurrent)throw FirebaseFunctionsException(code:'permission-denied',message:'Session changed');
    final response=await callable.call(payload);
    if(!_sessionCurrent)throw FirebaseFunctionsException(code:'permission-denied',message:'Session changed');
    return response;
  }
  Future<Map<String,dynamic>> _loadCases() async{
    final results=await Future.wait([
      _callSafetyService(FirebaseFunctions.instance.httpsCallable('getMySafetyCases')),_callSafetyService(FirebaseFunctions.instance.httpsCallable('getMyBlockedUsers')),
    ]);
    if(!_sessionCurrent)throw StateError('SAFETY_SESSION_CHANGED');
    final cases=results[0].data,blocks=results[1].data;
    if(cases is! Map||cases['reports'] is! List||cases['decisions'] is! List||blocks is! Map||
      blocks['blockedUids'] is! List)throw const FormatException('INVALID_SAFETY_CASE_PROJECTION');
    return {'reports':cases['reports'],'decisions':cases['decisions'],'blockedUids':blocks['blockedUids']};
  }
  static bool _isValidationRejection(Object error)=>error is FirebaseFunctionsException&&
    error.code=='invalid-argument'&&const {
      'UNSUPPORTED_SAFETY_REPORT_FIELDS','INVALID_SAFETY_TARGET','INVALID_SAFETY_CATEGORY',
      'INVALID_SAFETY_CONTEXT','INVALID_SAFETY_CONTEXT_ID','SAFETY_CONTEXT_ID_REQUIRED',
      'INVALID_SAFETY_DESCRIPTION','INVALID_SAFETY_REQUEST_ID',
      'لا يمكن تقديم بلاغ ضد حسابك.',
    }.contains(error.message);

  Future<void> _unblockMember(String targetUid) async {
    if (!_sessionCurrent || _actionsBusy) return;
    setState(() => _busy = true);
    try {
      await _callSafetyService(FirebaseFunctions.instance.httpsCallable('setMemberBlock'), {
        'targetUid': targetUid,
        'blocked': false,
      });
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم إلغاء الحظر.')),
      );
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر إلغاء الحظر.')),
      );
    } finally {
      if (_sessionCurrent) setState(() => _busy = false);
    }
  }

  Future<void> _refresh() async {
    if(!_sessionCurrent)return;
    setState(()=>_cases=_loadCases());
    try{await _cases;}catch(_){}
  }

  Future<void> _appeal(String caseId) async {
    if(!_sessionCurrent||_actionsBusy)return;
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('استئناف قرار السلامة'),
        content: TextField(
          controller: controller,
          minLines: 3,
          maxLines: 6,
          maxLength: 2000,
          decoration: const InputDecoration(
            labelText: 'اشرح سبب الاستئناف (20 حرفاً على الأقل)',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('إلغاء')),
          FilledButton(
            onPressed: () {
              if (controller.text.trim().length >= 20) {
                Navigator.pop(dialogContext, controller.text.trim());
              }
            },
            child: const Text('إرسال الاستئناف'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (reason == null || !_sessionCurrent || _actionsBusy) return;
    setState(() => _busy = true);
    try {
      await _callSafetyService(FirebaseFunctions.instance.httpsCallable('submitSafetyAppeal'), {
        'caseId': caseId,
        'reason': reason,
        'requestId': 'appeal_${DateTime.now().microsecondsSinceEpoch}',
      });
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم استلام الاستئناف لإعادة المراجعة.')),
      );
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر إرسال الاستئناف.')),
      );
    } catch (_) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر إرسال الاستئناف؛ لم يتم تأكيد نجاح العملية.')),
      );
    } finally {
      if (_sessionCurrent) setState(() => _busy = false);
    }
  }

  Widget _caseCard(Map<String, dynamic> item, {required bool decision}) {
    final caseId = item['caseId'] as String? ?? '';
    final status = item['status'] as String? ?? 'unknown';
    final appealStatus = item['appealStatus'] as String? ?? 'not_available';
    final canAppeal = decision && status == 'action_taken' && appealStatus == 'available';
    return Card(
      child: ListTile(
        title: Text(decision ? 'قرار إداري على الحساب' : 'بلاغ مقدم من حسابك'),
        subtitle: Text(decision
            ? 'القرار: ${status == 'action_taken' ? 'إجراء اتُخذ' : status}\nالسبب: ${item['decisionReason'] ?? 'غير متاح'}'
            : 'الفئة: ${_categories[item['category']] ?? item['category']} • الحالة: $status'),
        isThreeLine: decision,
        trailing: canAppeal
            ? TextButton(
                onPressed: _actionsBusy ? null : () => _appeal(caseId),
                child: const Text('استئناف'),
              )
            : null,
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('مركز الأمان والخصوصية')),
        body: !_sessionCurrent ? Center(child: Text(AppLanguageService.tr(
          ar:'انتهت صلاحية الجلسة. افتح مركز الأمان بعد تسجيل الدخول.',en:'This session is no longer valid. Open Safety Center after signing in.',
          es:'Esta sesión ya no es válida. Abre el Centro de seguridad después de iniciar sesión.',fr:'Cette session n’est plus valide. Ouvrez le Centre de sécurité après connexion.')))
        : FutureBuilder<Map<String, dynamic>>(
          future: _cases,
          builder: (context, snapshot) => RefreshIndicator(
            onRefresh: () async => _refresh(),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                const MemberTotpStatusCard(),
                SafetyReportForm(submission:_report,initialTargetUid:widget.initialTargetUid,
                  otherActionBusy:_busy,
                  submit:(payload)async=>(await _callSafetyService(FirebaseFunctions.instance.httpsCallable('submitSafetyReport'),payload)).data,
                  isDefiniteValidationRejection:_isValidationRejection,
                  onVerified:_refresh),
                const SizedBox(height: 24),
                Text('بلاغاتي', style: Theme.of(context).textTheme.titleLarge),
                if (snapshot.connectionState == ConnectionState.waiting)
                  const Center(child: CircularProgressIndicator())
                else if (snapshot.hasError)
                  TextButton(onPressed: _refresh, child: const Text('تعذر تحميل السجل؛ أعد المحاولة'))
                else ...[
                  for (final item in (snapshot.data?['reports'] as List<dynamic>? ?? const [])
                      .whereType<Map>().map((value) => Map<String, dynamic>.from(value)))
                    _caseCard(item, decision: false),
                  const SizedBox(height: 16),
                  Text('قرارات قابلة للاستئناف', style: Theme.of(context).textTheme.titleLarge),
                  for (final item in (snapshot.data?['decisions'] as List<dynamic>? ?? const [])
                      .whereType<Map>().map((value) => Map<String, dynamic>.from(value)))
                    _caseCard(item, decision: true),
                  const SizedBox(height: 20),
                  Text('قائمة الحظر', style: Theme.of(context).textTheme.titleLarge),
                  for (final targetUid in (snapshot.data?['blockedUids'] as List<dynamic>? ?? const [])
                      .whereType<String>())
                    Card(
                      child: ListTile(
                        leading: const Icon(Icons.block_outlined),
                        title: Text(targetUid, maxLines: 1, overflow: TextOverflow.ellipsis),
                        trailing: TextButton(
                          onPressed: _actionsBusy ? null : () => _unblockMember(targetUid),
                          child: const Text('إلغاء الحظر'),
                        ),
                      ),
                    ),
                  if ((snapshot.data?['blockedUids'] as List<dynamic>? ?? const []).isEmpty)
                    const ListTile(
                      leading: Icon(Icons.check_circle_outline),
                      title: Text('لا توجد حسابات محظورة.'),
                    ),
                ],
              ],
            ),
          ),
        ),
      );
}
