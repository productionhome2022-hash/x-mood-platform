import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/safety_report_submission.dart';
import 'package:x_mood_app/widgets/safety_report_form.dart';

Map<String,dynamic> input({String target='peer-1',String key='report_request_12345'}) => {
  'targetUid':target,'category':'harassment','contextType':'member','contextId':null,
  'description':'Synthetic confidential description','requestId':key,
};
Map<String,dynamic> ack(Map<String,dynamic> request,{bool duplicate=false}) => {
  'caseId':SafetyReportSubmission.expectedCaseId('member-1',request['requestId'] as String),'duplicate':duplicate,
};
void main(){
  test('exact server case ID hash and validation match canonical report contract',(){
    expect(SafetyReportSubmission.expectedCaseId('member-1','report_request_12345'),
      '7d23b57546f0fb33e28149b382a43f80f277788b35178c600158b0ed00531cda');
    expect(SafetyReportSubmission.snapshot(memberUid:'member-1',targetUid:'member-1',
      category:'harassment',contextType:'member',contextId:'',description:'Synthetic description',requestId:'report_request_12345'),isNull);
    expect(SafetyReportSubmission.snapshot(memberUid:'member-1',targetUid:'peer-1',
      category:'harassment',contextType:'direct_message',contextId:'',description:'Synthetic description',requestId:'report_request_12345'),isNull);
  });
  test('concurrent report entry shares immutable original key and mismatched receipt cannot succeed',()async{
    final session=SafetyReportSession(()=> 'member-1');
    final first=session.journal(),second=session.journal();
    expect(second,same(first));
    final request=input();
    final pending=Completer<Object?>();
    final sent=<Map<String,dynamic>>[];
    final attempt=first.send(initialPayload:request,submit:(p){sent.add(p);return pending.future;},
      isDefiniteValidationRejection:(_)=>false);
    request['targetUid']='edited';
    await second.send(initialPayload:input(target:'peer-2',key:'report_another_12345'),
      submit:(p) async {sent.add(p);return ack(p);},isDefiniteValidationRejection:(_)=>true);
    expect(sent.length,1);expect(sent.single['targetUid'],'peer-1');
    pending.complete({'caseId':'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','duplicate':false});
    await attempt;
    expect(first.caseId,isNull);expect(first.uncertain,isTrue);expect(first.locked,isTrue);
    expect(first.pendingTargetUid,'peer-1');
    // A replay rejection cannot prove the original transaction did not commit.
    await second.send(submit:(p)async{sent.add(p);throw const FormatException('known validator');},
      isDefiniteValidationRejection:(_)=>true);
    expect(second.locked,isTrue);
    await second.send(initialPayload:input(target:'peer-3'),submit:(p)async{sent.add(p);return ack(p,duplicate:true);},
      isDefiniteValidationRejection:(_)=>false);
    expect(sent.length,3);expect(sent[1],same(sent[0]));expect(sent[2],same(sent[0]));
    expect(second.caseId,ack(sent[0])['caseId']);expect(second.locked,isFalse);
  });
  test('known first input rejection unlocks only an uncommitted attempt',()async{
    final journal=SafetyReportSession(()=> 'member-1').journal();
    await journal.send(initialPayload:input(),submit:(_)async=>throw const FormatException('known input rejection'),
      isDefiniteValidationRejection:(e)=>e is FormatException);
    expect(journal.rejected,isTrue);expect(journal.locked,isFalse);expect(journal.caseId,isNull);
  });
  test('logout and same UID re-entry invalidate previous report and late response',()async{
    String? uid='member-1';
    final session=SafetyReportSession(()=>uid);
    final old=session.journal();
    final pending=Completer<Object?>();
    final attempt=old.send(initialPayload:input(),submit:(_)=>pending.future,
      isDefiniteValidationRejection:(_)=>false);
    uid=null;session.authChanged(uid);
    uid='member-1';session.authChanged(uid);
    final fresh=session.journal();
    pending.complete(ack(input()));await attempt;
    expect(old.available,isFalse);expect(old.caseId,isNull);expect(old.pendingTargetUid,isNull);
    expect(fresh.caseId,isNull);expect(fresh.locked,isFalse);expect(fresh,isNot(same(old)));
  });
  testWidgets('actual report form shows unconfirmed same-target retry until exact acknowledgement', (tester) async{
    tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    final journal=SafetyReportSession(()=> 'member-1').journal();
    final sent=<Map<String,dynamic>>[];
    final first=Completer<Object?>();
    int verified=0;
    await tester.pumpWidget(MaterialApp(home:Scaffold(body:ListView(children:[
      SafetyReportForm(submission:journal,initialTargetUid:'peer-1',
        submit:(request){
          sent.add(request);
          if(sent.length==1)return first.future;
          return Future<Object?>.value(ack(request,duplicate:true));
        },isDefiniteValidationRejection:(_)=>false,onVerified:()async{verified++;}),
    ]))));
    final description=find.byKey(const ValueKey('safety-report-description'));
    await tester.ensureVisible(description);await tester.enterText(description,'Synthetic confidential description');
    final submit=find.text('Submit report confidentially');
    await tester.ensureVisible(submit);await tester.tap(submit);await tester.pump();
    expect(sent.length,1);
    expect(find.byKey(const ValueKey('pending-safety-report')),findsOneWidget);
    expect(find.byKey(const ValueKey('verified-safety-report-case-id')),findsNothing);
    first.complete({'caseId':'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','duplicate':false});await tester.pumpAndSettle();
    expect(verified,0);
    expect(find.text('Original report target: peer-1'),findsOneWidget);
    await tester.ensureVisible(find.text('Retry the same report'));await tester.tap(find.text('Retry the same report'));await tester.pumpAndSettle();
    expect(sent.length,2);expect(sent[1],same(sent[0]));expect(verified,1);
    expect(find.byKey(const ValueKey('verified-safety-report-case-id')),findsOneWidget);
    expect(find.text('New separate report'),findsOneWidget);
    expect(tester.takeException(),isNull);
  });
  testWidgets('same UID relogin clears stale report form and ignores late acknowledgement', (tester) async{
    tester.view.physicalSize=const Size(320,640);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    AppLanguageService.currentLocale.value=const Locale('en');
    addTearDown(()=>AppLanguageService.currentLocale.value=const Locale('ar'));
    String? uid='member-1';
    final session=SafetyReportSession(()=>uid);
    final old=session.journal();
    final pending=Completer<Object?>();
    final sent=<Map<String,dynamic>>[];
    int verified=0;
    Widget page(SafetyReportSubmission journal,String target)=>MaterialApp(home:Scaffold(
      body:ListView(children:[SafetyReportForm(submission:journal,initialTargetUid:target,
        submit:(request){sent.add(request);return pending.future;},
        isDefiniteValidationRejection:(_)=>false,onVerified:()async{verified++;})])));
    await tester.pumpWidget(page(old,'peer-1'));
    final description=find.byKey(const ValueKey('safety-report-description'));
    await tester.ensureVisible(description);await tester.enterText(description,'Synthetic predecessor text');
    final submit=find.text('Submit report confidentially');
    await tester.ensureVisible(submit);await tester.tap(submit);await tester.pump();
    expect(sent.length,1);
    uid=null;session.authChanged(uid);
    await tester.pump();
    expect(find.byKey(const ValueKey('pending-safety-report')),findsNothing);
    uid='member-1';session.authChanged(uid);
    final fresh=session.journal();
    await tester.pumpWidget(page(fresh,'peer-2'));
    pending.complete(ack(sent.single));await tester.pumpAndSettle();
    expect(verified,0);expect(fresh.caseId,isNull);expect(fresh.locked,isFalse);
    expect(find.byKey(const ValueKey('verified-safety-report-case-id')),findsNothing);
    expect(find.text('Synthetic predecessor text'),findsNothing);
    expect(tester.widget<TextField>(find.byKey(const ValueKey('safety-report-target'))).controller!.text,'peer-2');
    expect(tester.widget<TextField>(description).controller!.text,isEmpty);
    expect(sent.length,1);
    expect(tester.takeException(),isNull);
  });
}
