import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  Widget harness() => const MaterialApp(home: Scaffold(body: SingleChildScrollView(child: MawddaAppDownloads())));

  testWidgets('Android and iOS controls remain visible but disabled while frozen', (tester) async {
    await tester.pumpWidget(harness());
    final androidButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Android APK — مجمّد'));
    final iosButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'iOS — مجمّد'));
    expect(androidButton.onPressed, isNull);
    expect(iosButton.onPressed, isNull);
    expect(find.text('Android APK — مجمّد'), findsOneWidget);
    expect(find.text('iOS — مجمّد'), findsOneWidget);
  });

  testWidgets('PWA is the single active distribution action and shows safe fallback', (tester) async {
    await tester.pumpWidget(harness());
    expect(find.text('PWA — استخدام وتثبيت نسخة الويب'), findsOneWidget);
    await tester.tap(find.text('PWA — استخدام وتثبيت نسخة الويب'));
    await tester.pump();
    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
    expect(find.text('تثبيت المنصة على جهازي'), findsNothing);
  });
}
