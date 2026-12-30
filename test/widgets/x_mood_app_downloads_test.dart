import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  Widget harness({Future<bool> Function(Uri)? launcher}) => MaterialApp(home: Scaffold(
    body: SingleChildScrollView(child: MawddaAppDownloads(launchExternal: launcher))));
  final official = Uri.parse('https://x-mood-platform.web.app/');

  testWidgets('Android and iOS controls remain visible but disabled while frozen', (tester) async {
    await tester.pumpWidget(harness());
    final androidButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Android'));
    final iosButton = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'iOS'));
    expect(androidButton.onPressed, isNull);
    expect(iosButton.onPressed, isNull);
  });

  testWidgets('PWA access and dedicated install controls open the exact verified URL without invoking a native download', (tester) async {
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
