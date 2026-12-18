import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  Widget harness() => const MaterialApp(
        home: Scaffold(body: SingleChildScrollView(child: MawddaAppDownloads())),
      );

  testWidgets('Android and iOS controls remain visible but disabled while frozen',
      (tester) async {
    await tester.pumpWidget(harness());

    final androidButton = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Android APK — مجمّد حتى اعتماد مرحلة Android'),
    );
    final iosButton = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'iOS — مجمّد حتى اعتماد مرحلة iOS'),
    );
    expect(androidButton.onPressed, isNull);
    expect(iosButton.onPressed, isNull);
    expect(find.text('Android APK — مجمّد حتى اعتماد مرحلة Android'), findsOneWidget);
    expect(find.text('iOS — مجمّد حتى اعتماد مرحلة iOS'), findsOneWidget);
  });

  testWidgets('PWA option remains available and reports missing native web URL safely',
      (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('PWA — استخدام نسخة الويب'));
    await tester.pump();
    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
  });

  testWidgets('separate install button presents localized browser fallback', (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('تثبيت المنصة على جهازي'));
    await tester.pumpAndSettle();

    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
  });
}
