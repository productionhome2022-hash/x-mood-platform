import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/owner_workspace_sections.dart';

void main() {
  final ids = [
    'overview', 'rooms', 'cloud', 'store', 'registration',
    'media', 'finance', 'members', 'security',
  ];
  Widget fixture(TextDirection direction) => MaterialApp(
    home: Directionality(
      textDirection: direction,
      child: Scaffold(
        body: OwnerWorkspaceSections(
          sections: [
            for (final id in ids)
              OwnerWorkspaceSection(
                id: id,
                label: 'Section $id',
                icon: Icons.settings,
                children: [Text('Real control slot $id')],
              ),
          ],
        ),
      ),
    ),
  );

  for (final viewport in [const Size(360, 640), const Size(768, 1024), const Size(1440, 900)]) {
    testWidgets('all nine owner section entries accessible at ${viewport.width}', (tester) async {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
      await tester.pumpWidget(fixture(TextDirection.rtl));
      await tester.pumpAndSettle();
      expect(find.text('Real control slot overview'), findsOneWidget);
      for (final id in ids.skip(1)) {
        if (viewport.width >= 900) {
          final destination = find.byKey(ValueKey('owner-nav-$id'));
          await tester.ensureVisible(destination);
          await tester.tap(destination);
        } else {
          await tester.tap(find.byKey(const ValueKey('owner-section-selector')));
          await tester.pumpAndSettle();
          await tester.tap(find.text('Section $id').last);
        }
        await tester.pumpAndSettle();
        expect(find.text('Real control slot $id'), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
    });
  }

  testWidgets('rotation retains the selected owner section', (tester) async {
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(fixture(TextDirection.ltr));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('owner-nav-finance')));
    await tester.pumpAndSettle();
    tester.view.physicalSize = const Size(390, 844);
    await tester.pumpAndSettle();
    expect(find.text('Real control slot finance'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
