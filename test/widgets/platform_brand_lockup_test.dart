import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/platform_brand_lockup.dart';

void main() {
  testWidgets('the source-derived images form one official accessible identity',
      (tester) async {
    final semantics = tester.ensureSemantics();
    try {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: PlatformBrandLockup())),
    );
    final logo = tester.widget<Image>(find.byKey(PlatformBrandLockup.logoKey));
    final wordmark =
        tester.widget<Image>(find.byKey(PlatformBrandLockup.wordmarkKey));
    expect((logo.image as AssetImage).assetName, PlatformBrandLockup.logoAsset);
    expect((wordmark.image as AssetImage).assetName,
        PlatformBrandLockup.wordmarkAsset);
    expect(logo.excludeFromSemantics, isTrue);
    expect(wordmark.excludeFromSemantics, isTrue);
    expect(find.bySemanticsLabel(PlatformBrandLockup.officialName),
        findsOneWidget);
    expect(find.text(PlatformBrandLockup.officialName), findsNothing);
    expect(tester.takeException(), isNull);
    } finally {
      semantics.dispose();
    }
  });

  testWidgets('physical logo then complete wordmark fit bounded LTR and RTL layouts',
      (tester) async {
    addTearDown(() => tester.binding.setSurfaceSize(null));
    for (final direction in [TextDirection.ltr, TextDirection.rtl]) {
      for (final width in [150.0, 220.0, 320.0, 360.0, 390.0, 768.0]) {
        await tester.binding.setSurfaceSize(Size(width + 24, 800));
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: Directionality(
                textDirection: direction,
                child: Center(
                  child: SizedBox(
                    width: width,
                    child: const PlatformBrandLockup(lightForeground: true),
                  ),
                ),
              ),
            ),
          ),
        );
        final bounds = tester.getRect(find.byType(PlatformBrandLockup));
        final logo = tester.getRect(find.byKey(PlatformBrandLockup.logoKey));
        final name = tester.getRect(find.byKey(PlatformBrandLockup.wordmarkKey));
        expect(logo.right, lessThanOrEqualTo(name.left));
        expect(bounds.left, lessThanOrEqualTo(logo.left + 0.01));
        expect(name.right, lessThanOrEqualTo(bounds.right + 0.01));
        expect(logo.width, greaterThan(0));
        expect(name.width, greaterThan(0));
        expect(find.text(PlatformBrandLockup.officialName), findsNothing);
        expect(tester.takeException(), isNull,
            reason: 'width: $width; direction: $direction');
      }
    }
  });

  testWidgets('compact header respects leading and trailing controls',
      (tester) async {
    addTearDown(() => tester.binding.setSurfaceSize(null));
    for (final direction in [TextDirection.ltr, TextDirection.rtl]) {
      await tester.binding.setSurfaceSize(const Size(360, 800));
      await tester.pumpWidget(
        MaterialApp(
          home: Directionality(
            textDirection: direction,
            child: Scaffold(
              appBar: AppBar(
                leading: IconButton(
                  icon: const Icon(Icons.menu),
                  onPressed: () {},
                ),
                title: const PlatformBrandLockup(compact: true),
                actions: [
                  IconButton(icon: const Icon(Icons.logout), onPressed: () {}),
                  IconButton(icon: const Icon(Icons.light_mode), onPressed: () {}),
                ],
              ),
            ),
          ),
        ),
      );
      final logo = tester.getRect(find.byKey(PlatformBrandLockup.logoKey));
      final name = tester.getRect(find.byKey(PlatformBrandLockup.wordmarkKey));
      final lockup = logo.expandToInclude(name);
      expect(logo.right, lessThanOrEqualTo(name.left));
      for (final icon in [Icons.menu, Icons.logout, Icons.light_mode]) {
        final control = tester.getRect(find.widgetWithIcon(IconButton, icon));
        expect(lockup.overlaps(control), isFalse, reason: '$direction $icon');
      }
      expect(tester.takeException(), isNull);
    }
  });
}
