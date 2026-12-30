import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/widgets/profile_member_block_controls.dart';

const blockKey = ValueKey('profile-member-block');
const messageKey = ValueKey('profile-message-member');
const retryKey = ValueKey('profile-retry-block-status');
const confirmKey = ValueKey('profile-confirm-block');

Widget fixture({
  String target = 'member-A',
  bool Function()? sessionCurrent,
  required Future<bool> Function(String) readBlocked,
  required Future<void> Function(String, bool) setBlocked,
  required Future<void> Function(String) openMessage,
}) =>
    MaterialApp(
      home: Directionality(
        textDirection: TextDirection.rtl,
        child: Scaffold(
          body: SafeArea(
            child: ListView(children: [
              ProfileMemberBlockControls(
                targetUid: target,
                sessionCurrent: sessionCurrent ?? () => true,
                readBlocked: readBlocked,
                setBlocked: setBlocked,
                openMessage: openMessage,
              ),
            ]),
          ),
        ),
      ),
    );

void main() {
  testWidgets('unknown and failed block status never invents unblocked; retry succeeds', (tester) async {
    final initial = Completer<bool>();
    var reads = 0;
    await tester.pumpWidget(fixture(
      readBlocked: (_) => ++reads == 1 ? initial.future : Future.value(false),
      setBlocked: (_, __) async {},
      openMessage: (_) async {},
    ));
    expect(find.byKey(blockKey), findsNothing);
    expect(find.byKey(messageKey), findsNothing);
    initial.completeError(StateError('unavailable'));
    await tester.pumpAndSettle();
    expect(find.byKey(retryKey), findsOneWidget);
    expect(find.byKey(messageKey), findsNothing);
    await tester.tap(find.byKey(retryKey));
    await tester.pumpAndSettle();
    expect(find.byKey(blockKey), findsOneWidget);
    expect(find.byKey(messageKey), findsOneWidget);
    expect(reads, 2);
  });

  testWidgets('confirmed block and unblock use one matching target; chat disabled until confirmation', (tester) async {
    final updates = <(String, bool)>[];
    final pending = Completer<void>();
    await tester.pumpWidget(fixture(
      readBlocked: (_) async => false,
      setBlocked: (uid, blocked) {
        updates.add((uid, blocked));
        return blocked ? pending.future : Future.value();
      },
      openMessage: (_) async {},
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(blockKey));
    await tester.pump(); await tester.pump(const Duration(milliseconds: 350));
    expect(tester.widget<OutlinedButton>(find.byKey(messageKey)).onPressed, isNull);
    await tester.tap(find.byKey(confirmKey));
    await tester.pump(); await tester.pump(const Duration(milliseconds: 350));
    expect(updates, [('member-A', true)]);
    expect(tester.widget<OutlinedButton>(find.byKey(messageKey)).onPressed, isNull);
    pending.complete();
    await tester.pumpAndSettle();
    expect(find.byKey(messageKey), findsNothing);
    await tester.tap(find.byKey(blockKey));
    await tester.pump(); await tester.pump(const Duration(milliseconds: 350));
    await tester.tap(find.byKey(confirmKey));
    await tester.pumpAndSettle();
    expect(updates, [('member-A', true), ('member-A', false)]);
    expect(find.byKey(messageKey), findsOneWidget);
  });

  testWidgets('ambiguous block submission fails closed until a verified re-read', (tester) async {
    var count = 0;
    await tester.pumpWidget(fixture(
      readBlocked: (_) async => ++count > 1,
      setBlocked: (_, __) async => throw StateError('unconfirmed'),
      openMessage: (_) async {},
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(blockKey));
    await tester.pump(); await tester.pump(const Duration(milliseconds: 350));
    await tester.tap(find.byKey(confirmKey));
    await tester.pumpAndSettle();
    expect(find.byKey(retryKey), findsOneWidget);
    expect(find.byKey(messageKey), findsNothing);
    await tester.tap(find.byKey(retryKey));
    await tester.pumpAndSettle();
    expect(find.byKey(blockKey), findsOneWidget);
    expect(find.byKey(messageKey), findsNothing);
  });

  testWidgets('late response for previous profile never changes new profile block state', (tester) async {
    final oldRead = Completer<bool>();
    Future<bool> read(String uid) => uid == 'member-A' ? oldRead.future : Future.value(true);
    Widget screen(String target) => fixture(
      target: target,
      readBlocked: read,
      setBlocked: (_, __) async {},
      openMessage: (_) async {},
    );
    await tester.pumpWidget(screen('member-A'));
    await tester.pumpWidget(screen('member-B'));
    await tester.pumpAndSettle();
    expect(find.byKey(blockKey), findsOneWidget);
    expect(find.byKey(messageKey), findsNothing);
    oldRead.complete(false);
    await tester.pumpAndSettle();
    expect(find.byKey(messageKey), findsNothing);
  });

  testWidgets('message tap rechecks status and retains existing route only when still clear', (tester) async {
    var readCount = 0;
    final opened = <String>[];
    await tester.pumpWidget(fixture(
      readBlocked: (_) async => ++readCount > 1,
      setBlocked: (_, __) async {},
      openMessage: (uid) async { opened.add(uid); },
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(messageKey));
    await tester.pumpAndSettle();
    expect(opened, isEmpty);
    expect(find.byKey(messageKey), findsNothing);
  });

  testWidgets('session invalidated during confirmation never calls update adapter', (tester) async {
    var active = true;
    var writes = 0;
    await tester.pumpWidget(fixture(
      sessionCurrent: () => active,
      readBlocked: (_) async => false,
      setBlocked: (_, __) async { writes++; },
      openMessage: (_) async {},
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(blockKey));
    await tester.pump(); await tester.pump(const Duration(milliseconds: 350));
    active = false;
    await tester.tap(find.byKey(confirmKey));
    await tester.pumpAndSettle();
    expect(writes, 0);
  });

  for (final viewport in [const Size(320, 568), const Size(768, 1024)]) {
    testWidgets('profile controls remain reachable at ${viewport.width}', (tester) async {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
      var opened = '';
      await tester.pumpWidget(fixture(
        readBlocked: (_) async => false,
        setBlocked: (_, __) async {},
        openMessage: (uid) async { opened = uid; },
      ));
      await tester.pumpAndSettle();
      expect(find.byKey(blockKey), findsOneWidget);
      await tester.ensureVisible(find.byKey(messageKey));
      await tester.tap(find.byKey(messageKey));
      await tester.pumpAndSettle();
      expect(opened, 'member-A');
      expect(tester.takeException(), isNull);
    });
  }
}
