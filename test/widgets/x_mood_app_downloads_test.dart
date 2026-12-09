import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  Widget harness() => const MaterialApp(
        home: Scaffold(body: SingleChildScrollView(child: MawaddaAppDownloads())),
      );

  testWidgets('keeps Android download disabled until a verified release URL is configured',
      (tester) async {
    await tester.pumpWidget(harness());

    final androidButton = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Android APK — جارٍ تجهيز الإصدار الموقّع'),
    );
    expect(androidButton.onPressed, isNull);
  });

  testWidgets('iOS option opens the coming-soon notice and web fallback',
      (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('iPhone / iPad — معلومات التوفر'));
    await tester.pumpAndSettle();

    expect(find.text('تطبيق X-MOOD PLATFORM لنظام iOS'), findsOneWidget);
    expect(find.textContaining('تطبيق iOS الأصلي قريباً سيكون جاهزاً للتنزيل وتجربة المستخدمين.'), findsOneWidget);
    expect(find.textContaining('نسخة PWA أو تثبيت المنصة'), findsOneWidget);
    expect(find.text('المتابعة إلى نسخة الويب'), findsOneWidget);
  });

  testWidgets('iOS fallback action reports missing native web URL safely', (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('iPhone / iPad — معلومات التوفر'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('المتابعة إلى نسخة الويب'));
    await tester.pump();
    expect(find.textContaining('رابط نسخة الويب الرسمية غير مضبوط بعد'), findsOneWidget);
    expect(find.text('تطبيق X-MOOD PLATFORM لنظام iOS'), findsOneWidget);
  });

  testWidgets('separate install button presents localized browser fallback', (tester) async {
    await tester.pumpWidget(harness());
    await tester.tap(find.text('تثبيت المنصة على جهازي'));
    await tester.pumpAndSettle();

    expect(find.textContaining('استخدم أيقونة التثبيت في شريط العنوان أو قائمة المتصفح.'), findsOneWidget);
  });
}
