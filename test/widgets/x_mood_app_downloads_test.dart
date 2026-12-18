import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  Widget harness() => const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: MawddaAppDownloads())));

  testWidgets('Android and iOS controls remain visible but disabled while frozen', (tester) async {
    await tester.pumpWidget(harness());
    final androidButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Android APK — مجمّد حتى اعتماد مرحلة Android'));
    final iosButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'iOS — مجمّد حتى اعتماد مرحلة iOS'));
    expect(androidButton.onPressed, isNull);
    expect(iosButton.onPressed, isNull);
  });

  testWidgets('PWA access and dedicated install controls are both present', (tester) async {
    await tester.pumpWidget(harness());
    expect(find.text('PWA — استخدام نسخة الويب'), findsOneWidget);
    expect(find.text('تثبيت المنصة على جهازي'), findsOneWidget);
    await tester.tap(find.text('PWA — استخدام نسخة الويب'));
    await tester.pump();
    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
  });

  testWidgets('dedicated install action remains visible when native install API is unavailable', (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('تثبيت المنصة على جهازي'));
    await tester.pump();
    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
  });
}
