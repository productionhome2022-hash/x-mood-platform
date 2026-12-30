import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/support_desk_unavailable_entry.dart';

Future<void> exercise(WidgetTester tester,Size size)async{
  tester.view.physicalSize=size;tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
  // Actual test window metrics, not a local override that the ListView
  // consumes before the entry's BuildContext receives it.
  tester.view.padding=const FakeViewPadding(bottom:16);
  tester.view.viewPadding=const FakeViewPadding(bottom:16);
  addTearDown(tester.view.resetPadding);addTearDown(tester.view.resetViewPadding);
  final previous=AppLanguageService.currentLocale.value;
  addTearDown(()=>AppLanguageService.currentLocale.value=previous);
  const notices={'ar':'قريباً، سيتم تفعيل الخدمة','en':'This service will be available soon.',
    'es':'Este servicio estará disponible pronto.','fr':'Ce service sera bientôt disponible.'};
  const external={'ar':'مركز الإبلاغ عن الشكاوى والدعم التقني','en':'Complaints Reporting & Technical Support Center',
    'es':'Centro de denuncias, quejas y soporte técnico','fr':'Centre de signalement des plaintes et assistance technique'};
  const customer={'ar':'التواصل وخدمة العملاء','en':'Contact & Customer Service',
    'es':'Contacto y atención al cliente','fr':'Contact et service client'};
  for(final language in notices.keys){
    AppLanguageService.currentLocale.value=Locale(language);
    for(final desk in UnavailableSupportDesk.values){
      await tester.pumpWidget(MaterialApp(builder:(context,child)=>Directionality(
        textDirection:language=='ar'?TextDirection.rtl:TextDirection.ltr,child:child!),
        home:Scaffold(body:ListView(children:[const Text('stage marker'),
          SupportDeskUnavailableEntry(desk:desk,bottomNavigationHeight:desk==UnavailableSupportDesk.external?0:69)]))));
      final entry=find.byKey(ValueKey('support-entry-${desk.name}'));
      expect(entry,findsOneWidget);
      // Negative control: the actual scrollable consumes local padding.
      // Without reading window metrics, the former helper yields 8/77.
      final entryContext=tester.element(entry);
      expect(MediaQuery.paddingOf(entryContext).bottom,0);
      expect(MediaQueryData.fromView(View.of(entryContext)).padding.bottom,16);
      expect(find.text((desk==UnavailableSupportDesk.external?external:customer)[language]!),findsOneWidget);
      await tester.ensureVisible(entry);await tester.tap(entry);await tester.pump();
      await tester.pump(const Duration(milliseconds:300));
      expect(find.text(notices[language]!),findsOneWidget);
      expect(find.text('stage marker'),findsOneWidget);
      final snack=tester.widget<SnackBar>(find.byType(SnackBar));
      expect(snack.behavior,SnackBarBehavior.floating);
      expect(snack.margin!.resolve(TextDirection.ltr).bottom,desk==UnavailableSupportDesk.external?24:93);
      expect(tester.takeException(),isNull);
      await tester.pump(const Duration(seconds:4));
      await tester.pumpAndSettle();
    }
  }
  // Also exercise a context with both local and physical padding intact;
  // the two readings identify the same safe area and must not be added.
  AppLanguageService.currentLocale.value=const Locale('en');
  await tester.pumpWidget(MaterialApp(home:Scaffold(body:Builder(builder:(context)=>MediaQuery(
    data:MediaQuery.of(context).copyWith(padding:const EdgeInsets.only(bottom:16)),
    child:const SupportDeskUnavailableEntry(desk:UnavailableSupportDesk.ads,bottomNavigationHeight:69),
  )))));
  final direct=find.byKey(const ValueKey('support-entry-ads'));
  final directContext=tester.element(direct);
  expect(MediaQuery.paddingOf(directContext).bottom,16);
  expect(MediaQueryData.fromView(View.of(directContext)).padding.bottom,16);
  await tester.tap(direct);await tester.pump();await tester.pump(const Duration(milliseconds:300));
  final directSnack=tester.widget<SnackBar>(find.byType(SnackBar));
  expect(directSnack.margin!.resolve(TextDirection.ltr).bottom,93);
  expect(find.text(notices['en']!),findsOneWidget);
  expect(tester.takeException(),isNull);
  await tester.pump(const Duration(seconds:4));await tester.pumpAndSettle();
}

void main(){
  testWidgets('support entries show exact localized notice and retain stage at 320.0',
    (tester)async=>exercise(tester,const Size(320,640)));
  testWidgets('support entries show exact localized notice and retain stage at 768.0',
    (tester)async=>exercise(tester,const Size(768,1024)));
}
