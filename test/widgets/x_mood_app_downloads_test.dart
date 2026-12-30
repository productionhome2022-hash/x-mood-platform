import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';
import 'package:x_mood_app/services/app_language_service.dart';

void main() {
  Widget harness({Future<bool> Function(Uri)? launcher}) => MaterialApp(home: Scaffold(
    body: SingleChildScrollView(child: MawddaAppDownloads(launchExternal: launcher))));
  final official = Uri.parse('https://x-mood-platform.web.app/');

  for (final (locale, notice) in [
    ('ar', 'قريباً، سيتم تفعيل الخدمة'),
    ('en', 'This service will be available soon.'),
    ('es', 'Este servicio estará disponible pronto.'),
    ('fr', 'Ce service sera bientôt disponible.'),
  ]) {
    testWidgets('Frozen native controls show only the truthful notice: $locale', (tester) async {
      final original = AppLanguageService.currentLocale.value;
      AppLanguageService.currentLocale.value = Locale(locale);
      addTearDown(() => AppLanguageService.currentLocale.value = original);
      final opened = <Uri>[];
      await tester.pumpWidget(harness(launcher: (uri) async {opened.add(uri); return true;}));
      for (final label in ['Android', 'iOS']) {
        final button = find.widgetWithText(OutlinedButton, label);
        expect(tester.widget<OutlinedButton>(button).onPressed, isNotNull);
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(find.text(notice), findsOneWidget);
        expect(opened, isEmpty);
        expect(find.text('PWA'), findsOneWidget);
        await tester.pump(const Duration(seconds: 4));
        await tester.pumpAndSettle();
        expect(find.text(notice), findsNothing);
      }
    });
  }

  testWidgets('Both PWA install controls open the exact verified web fallback URL off web without invoking a native download', (tester) async {
    final opened = <Uri>[];
    await tester.pumpWidget(harness(launcher: (uri) async {opened.add(uri); return true;}));
    expect(find.text('PWA'), findsOneWidget);
    expect(find.text('تثبيت المنصة على جهازي'), findsOneWidget);
    await tester.tap(find.text('PWA'));
    await tester.pumpAndSettle();
    expect(opened, [official]);
    await tester.tap(find.text('تثبيت المنصة على جهازي'));
    await tester.pumpAndSettle();
    expect(opened, [official, official]);
  });

  testWidgets('a failed external launch preserves the install control and reports the genuine problem', (tester) async {
    final opened = <Uri>[];
    await tester.pumpWidget(harness(launcher: (uri) async {opened.add(uri); return false;}));
    await tester.tap(find.text('تثبيت المنصة على جهازي'));
    await tester.pump();
    expect(opened, [official]);
    expect(find.textContaining('تعذر فتح نسخة الويب'), findsOneWidget);
    expect(find.text('تثبيت المنصة على جهازي'), findsOneWidget);
  });
}
