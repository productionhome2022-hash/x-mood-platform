import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/platform_brand_lockup.dart';

void main() {
  testWidgets('complete platform logo exposes the official accessible name', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: PlatformBrandLockup())),
    );
    final logo = tester.widget<Image>(find.byType(Image).first);
    expect(logo.semanticLabel, 'X-MOOD PLATFORM');
  });
}
