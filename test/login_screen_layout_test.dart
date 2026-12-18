import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/screens/login_screen.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('pre-auth landing renders reference navigation, login fields, in-card distribution and five feature items', (tester) async {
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
    expect(find.text('Features'), findsOneWidget);
    expect(find.text('Community'), findsOneWidget);
    expect(find.text('Store & Economy'), findsOneWidget);
    expect(find.text('Advertising'), findsOneWidget);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(find.ancestor(of: find.byType(MawddaAppDownloads), matching: find.byType(Form)), findsOneWidget);
    expect(find.text('Safe, distinctive community'), findsOneWidget);
    expect(find.text('Unique features'), findsOneWidget);
    expect(find.text('Integrated media ecosystem'), findsOneWidget);
    expect(find.text('Integrated economy'), findsOneWidget);
    expect(find.text('Gift economy'), findsOneWidget);
    expect(find.text('Terms — pending approval'), findsOneWidget);
    expect(find.text('Support — pending activation'), findsOneWidget);
  });
}
