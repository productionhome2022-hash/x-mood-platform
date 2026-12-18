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

  testWidgets('official logo and name remain visible without overflow on narrow screens',
      (tester) async {
    for (final width in [320.0, 360.0, 390.0, 768.0]) {
      await tester.binding.setSurfaceSize(Size(width, 800));
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: SizedBox(
                width: width - 24,
                child: const PlatformBrandLockup(lightForeground: true),
              ),
            ),
          ),
        ),
      );
      expect(find.text('X-MOOD PLATFORM'), findsOneWidget);
      expect(tester.takeException(), isNull, reason: 'viewport width: $width');
    }
    await tester.binding.setSurfaceSize(null);
  });
}
