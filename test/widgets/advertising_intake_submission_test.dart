import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:x_mood_app/screens/advertising_intake_screen.dart';
import 'package:x_mood_app/services/advertising_intake_submission.dart';

Map<String, dynamic> payload([String key = 'original-request-id-12345']) => {
  'kind': 'direct_advertiser',
  'idempotencyKey': key,
  'displayName': 'Synthetic applicant',
  'targetGeographies': <String>['syria'],
};
Map<String, dynamic> receipt({bool duplicate = false}) => {
  'requestId': 'abcdefghij1234567890',
  'status': 'submitted_pending_review',
  'duplicate': duplicate,
  'contractRequired': true,
};

void main() {
  test('concurrent entry points cannot edit or duplicate a pending request', () async {
    final session = AdvertisingIntakeSession(() => 'synthetic-uid');
    final first = session.entry('direct_advertiser');
    final second = session.entry('direct_advertiser');
    expect(second, same(first));
    final input = payload();
    final pending = Completer<Object?>();
    final sent = <Map<String, dynamic>>[];
    Future<Object?> submit(Map<String, dynamic> data) {
      sent.add(data); return pending.future;
    }
    final future = first.send(initialPayload: input, submit: submit,
      isDefiniteValidationRejection: (_) => false);
    input['displayName'] = 'edited';
    (input['targetGeographies'] as List<String>).add('egypt');
    await second.send(initialPayload: payload('second-request-id-12345'),
      submit: submit, isDefiniteValidationRejection: (_) => false);
    expect(sent.length, 1);
    expect(sent.single['displayName'], 'Synthetic applicant');
    expect(sent.single['targetGeographies'], ['syria']);
    pending.completeError(StateError('simulated lost response'));
    await future;
    expect(first.locked, isTrue);
    expect(first.requestId, isNull);
    await second.send(initialPayload: payload('different-request-id'),
      submit: (data) async { sent.add(data); return receipt(duplicate: true); },
      isDefiniteValidationRejection: (_) => true);
    expect(sent[1], same(sent[0]));
    expect(second.requestId, 'abcdefghij1234567890');
    expect(second.locked, isFalse);
    second.beginNewRequest();
    expect(second.requestId, isNull);
  });

  test('invalid acknowledgement stays pending and replay rejection cannot clear it', () async {
    final item = AdvertisingIntakeSession(() => 'synthetic-uid').entry('direct_advertiser');
    await item.send(initialPayload: payload(), submit: (_) async => {'requestId':'fabricated'},
      isDefiniteValidationRejection: (_) => false);
    expect(item.locked, isTrue);
    expect(item.requestId, isNull);
    await item.send(submit: (_) async => throw StateError('replay rejected'),
      isDefiniteValidationRejection: (_) => true);
    expect(item.locked, isTrue);
  });

  test('known first validation failure unlocks the form only before replay', () async {
    final item = AdvertisingIntakeSession(() => 'synthetic-uid').entry('direct_advertiser');
    await item.send(initialPayload: payload(), submit: (_) async => throw FormatException('invalid_budget'),
      isDefiniteValidationRejection: (e) => e is FormatException);
    expect(item.locked, isFalse);
    expect(item.uncertain, isTrue);
    expect(item.requestId, isNull);
  });

  test('logout and same UID re-entry invalidate previous in-flight attempt', () async {
    String? uid = 'synthetic-uid';
    final session = AdvertisingIntakeSession(() => uid);
    final old = session.entry('direct_advertiser');
    final pending = Completer<Object?>();
    final future = old.send(initialPayload: payload(), submit: (_) => pending.future,
      isDefiniteValidationRejection: (_) => false);
    uid = null; session.authChanged(uid);
    uid = 'synthetic-uid'; session.authChanged(uid);
    final fresh = session.entry('direct_advertiser');
    expect(fresh, isNot(same(old)));
    pending.complete(receipt());
    await future;
    expect(old.available, isFalse);
    expect(old.requestId, isNull);
    expect(fresh.requestId, isNull);
    expect(fresh.locked, isFalse);
    expect(session.entry('representative_application'), isNot(same(fresh)));
  });
  testWidgets('actual intake screen hides form while pending and shows only verified receipt',
      (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final item = AdvertisingIntakeSession(() => 'synthetic-uid').entry('direct_advertiser');
    final pending = Completer<Object?>();
    final future = item.send(initialPayload: payload(), submit: (_) => pending.future,
      isDefiniteValidationRejection: (_) => false);
    await tester.pumpWidget(MaterialApp(
      home: Directionality(textDirection: TextDirection.rtl,
        child: AdvertisingIntakeScreen.forTest(kind: 'direct_advertiser', submission: item))));
    expect(find.byType(TextFormField), findsNothing);
    final retry = tester.widget<FilledButton>(find.byWidgetPredicate((w) => w is FilledButton));
    expect(retry.onPressed, isNull);
    pending.complete(receipt());
    await future;
    await tester.pumpAndSettle();
    expect(find.text('رقم الطلب: abcdefghij1234567890'), findsOneWidget);
    expect(find.text('إنشاء طلب جديد مستقل'), findsOneWidget);
    expect(tester.takeException(), isNull);
    item.invalidate();
    await tester.pumpAndSettle();
    expect(find.text('رقم الطلب: abcdefghij1234567890'), findsNothing);
    expect(find.text('انتهت الجلسة. افتح القسم بعد تسجيل الدخول.'), findsOneWidget);
  });

}
