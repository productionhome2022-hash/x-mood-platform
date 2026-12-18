import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/screens/login_screen.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('pre-auth landing renders public controls, login fields, in-card distribution and five static marketing benefits', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);
    expect(find.byIcon(Icons.logout), findsOneWidget);
    expect(find.text('Features'), findsOneWidget);
    expect(find.text('Community'), findsOneWidget);
    expect(find.text('Store & Economy'), findsOneWidget);
    expect(find.text('Advertisements'), findsOneWidget);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(find.ancestor(of: find.byType(MawddaAppDownloads), matching: find.byType(Form)), findsOneWidget);
    expect(find.text('High Security & Privacy'), findsOneWidget);
    expect(find.text('Instant & Secure Communication'), findsOneWidget);
    expect(find.text('A Diverse Global Community'), findsOneWidget);
    expect(find.text('A Fully Integrated Digital Economy'), findsOneWidget);
    expect(find.text('Unique Features & Exceptional Experience'), findsOneWidget);
    expect(find.text('Terms — pending approval'), findsOneWidget);
    expect(find.text('Support — pending activation'), findsOneWidget);
  });
}
