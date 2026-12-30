import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import '../services/app_language_service.dart';
import '../services/safety_report_submission.dart';

String _text(String ar,String en,String es,String fr)=>AppLanguageService.tr(ar:ar,en:en,es:es,fr:fr);

/// Real member safety report UI. No provider or administrative adapter imports.
class SafetyReportForm extends StatefulWidget {
  const SafetyReportForm({super.key,required this.submission,required this.submit,
    required this.isDefiniteValidationRejection,required this.onVerified,
    this.initialTargetUid,this.otherActionBusy=false});
  final SafetyReportSubmission submission;
  final Future<Object?> Function(Map<String,dynamic>) submit;
  final bool Function(Object) isDefiniteValidationRejection;
  final Future<void> Function() onVerified;
  final String? initialTargetUid;
  final bool otherActionBusy;
  @override
  State<SafetyReportForm> createState()=>_SafetyReportFormState();
}
class _SafetyReportFormState extends State<SafetyReportForm>{
  final _target=TextEditingController(),_context=TextEditingController(),_description=TextEditingController();
  String _category='harassment',_contextType='member';
  bool _invalidInput=false;
  static const _categories={'harassment':'مضايقة أو تحرش','hate_or_threats':'كراهية أو تهديد',
    'sexual_content':'محتوى جنسي مخالف','spam_or_scam':'رسائل مزعجة أو احتيال',
    'impersonation':'انتحال شخصية','minor_safety':'سلامة القاصرين','privacy_violation':'انتهاك الخصوصية','other':'سبب آخر'};
  @override
  void initState(){super.initState();_target.text=widget.initialTargetUid??'';widget.submission.addListener(_changed);}
  @override
  void didUpdateWidget(covariant SafetyReportForm oldWidget){
    super.didUpdateWidget(oldWidget);
    if(!identical(oldWidget.submission,widget.submission)){
      oldWidget.submission.removeListener(_changed);
      widget.submission.addListener(_changed);
      _target.text=widget.initialTargetUid??'';
      _context.clear();_description.clear();_invalidInput=false;
      _category='harassment';_contextType='member';
    }
  }
  void _changed(){
    if(!mounted)return;
    if(!widget.submission.available||widget.submission.caseId!=null){
      _target.clear();_context.clear();_description.clear();_invalidInput=false;
    }
    setState((){});
  }
  @override
  void dispose(){
    widget.submission.removeListener(_changed);
    _target.dispose();_context.dispose();_description.dispose();super.dispose();
  }
  Future<void> _send()async{
    final journal=widget.submission;
    if(!journal.available||journal.busy||widget.otherActionBusy)return;
    Map<String,dynamic>? payload;
    if(!journal.locked){
      payload=SafetyReportSubmission.snapshot(memberUid:journal.memberUid!,
        targetUid:_target.text,category:_category,contextType:_contextType,
        contextId:_context.text,description:_description.text,
        requestId:'report_${const Uuid().v4().replaceAll('-','')}');
      if(payload==null){setState(()=>_invalidInput=true);return;}
    }
    FocusScope.of(context).unfocus();
    setState(()=>_invalidInput=false);
    await journal.send(initialPayload:payload,submit:widget.submit,
      isDefiniteValidationRejection:widget.isDefiniteValidationRejection);
    if(mounted&&identical(widget.submission,journal)&&journal.available&&journal.caseId!=null)await widget.onVerified();
  }
  @override
  Widget build(BuildContext context){
    final journal=widget.submission;
    if(!journal.available)return const SizedBox.shrink();
    final caseId=journal.caseId;
    if(caseId!=null)return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Text(_text('تم استلام البلاغ بسرية للمراجعة؛ لا يعني ذلك اتخاذ قرار.','Your report was received confidentially for review; no decision is implied.','Tu denuncia se recibió de forma confidencial para revisión; no implica una decisión.','Votre signalement a été reçu confidentiellement pour examen ; aucune décision n’est implicite.')),
      SelectableText(caseId,key:const ValueKey('verified-safety-report-case-id')),
      OutlinedButton(onPressed:journal.beginNewReport,child:Text(_text('بلاغ جديد مستقل','New separate report','Nueva denuncia independiente','Nouveau signalement distinct'))),
    ]);
    if(journal.locked)return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Text(journal.busy?_text('جارٍ إرسال البلاغ...','Sending report...','Enviando denuncia...','Envoi du signalement...'):
        _text('لم نتأكد من الاستلام. أعد إرسال البلاغ نفسه دون إنشاء بلاغ آخر.','Receipt unconfirmed. Retry the same report without creating another.','Recepción sin confirmar. Reintenta la misma denuncia sin crear otra.','Réception non confirmée. Réessayez le même signalement sans en créer un autre.'),key:const ValueKey('pending-safety-report')),
      if(journal.pendingTargetUid!=null) Text(_text('العضو في البلاغ الأصلي','Original report target','Destino de la denuncia original','Cible du signalement initial')+': '+journal.pendingTargetUid!,key:const ValueKey('pending-safety-report-target')),
      FilledButton(onPressed:journal.busy||widget.otherActionBusy?null:_send,child:Text(_text('إعادة محاولة البلاغ نفسه','Retry the same report','Reintentar la misma denuncia','Réessayer le même signalement'))),
    ]);
    return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Text(_text('تقديم بلاغ','Submit a report','Enviar denuncia','Envoyer un signalement'),style:Theme.of(context).textTheme.titleLarge),
      const SizedBox(height:8),
      TextField(key:const ValueKey('safety-report-target'),controller:_target,
        enabled:!widget.otherActionBusy,decoration:const InputDecoration(labelText:'معرف العضو موضوع البلاغ',border:OutlineInputBorder())),
      const SizedBox(height:8),
      DropdownButtonFormField<String>(isExpanded:true,initialValue:_category,decoration:const InputDecoration(labelText:'نوع البلاغ'),
        items:_categories.entries.map((e)=>DropdownMenuItem(value:e.key,child:Text(e.value))).toList(),
        onChanged:widget.otherActionBusy?null:(v)=>setState(()=>_category=v??'other')),
      const SizedBox(height:8),
      DropdownButtonFormField<String>(isExpanded:true,initialValue:_contextType,decoration:const InputDecoration(labelText:'مكان الواقعة'),
        items:const [DropdownMenuItem(value:'member',child:Text('الحساب')),DropdownMenuItem(value:'profile',child:Text('الملف الشخصي')),
          DropdownMenuItem(value:'direct_message',child:Text('محادثة خاصة')),DropdownMenuItem(value:'room',child:Text('غرفة')),
          DropdownMenuItem(value:'room_message',child:Text('رسالة داخل غرفة'))],
        onChanged:widget.otherActionBusy?null:(v)=>setState(()=>_contextType=v??'member')),
      const SizedBox(height:8),
      TextField(key:const ValueKey('safety-report-context'),controller:_context,enabled:!widget.otherActionBusy,
        decoration:const InputDecoration(labelText:'معرف الرسالة أو الغرفة (إن وجد)',border:OutlineInputBorder())),
      const SizedBox(height:8),
      TextField(key:const ValueKey('safety-report-description'),controller:_description,enabled:!widget.otherActionBusy,minLines:3,maxLines:6,maxLength:2000,
        decoration:const InputDecoration(labelText:'اشرح ما حدث (10 أحرف على الأقل)',border:OutlineInputBorder())),
      if(_invalidInput||journal.rejected)Text(_text('راجع بيانات البلاغ قبل الإرسال.','Review the report details before sending.','Revisa los datos antes de enviar.','Vérifiez les données avant l’envoi.')),
      FilledButton(onPressed:widget.otherActionBusy?null:_send,child:Text(_text('إرسال البلاغ بسرية','Submit report confidentially','Enviar denuncia confidencialmente','Envoyer confidentiellement'))),
    ]);
  }
}
