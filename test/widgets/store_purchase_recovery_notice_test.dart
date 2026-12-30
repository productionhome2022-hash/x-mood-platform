import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/store_purchase_intent.dart';
import 'package:x_mood_app/widgets/store_purchase_recovery_notice.dart';

StorePurchaseIntent intent() => StorePurchaseIntent.fromCatalog(
  memberUid: 'member-A',
  item: {'itemId':'feature_24h','name':'Example feature','priceCoins':25,'version':3,'durationDays':1,
    'purchaseEnabled':true,'fulfillmentReady':true},
  requestId: 'original_request_1',
)!;

Map<String,dynamic> receipt(StorePurchaseIntent i) => {
  'purchaseId':i.expectedPurchaseId,'itemId':i.itemId,'priceCoins':i.priceCoins,
  'catalogVersion':i.catalogVersion,'newBalance':75,'expiresAt':200000,
  'idempotentReplay':false,
};

void main() {
  test('saved confirmation restores original request and rejects another UID', () {
    final i=intent();
    final restored=StorePurchaseIntent.decode(i.encode(),'member-A');
    expect(restored.request,i.request);
    expect(restored.durationDays,1);
    expect(restored.expectedPurchaseId,'member-A_original_request_1');
    expect(() => StorePurchaseIntent.decode(i.encode(),'member-B'),throwsFormatException);
    expect(() => StorePurchaseIntent.decode('{"requestId":"other"}','member-A'),throwsFormatException);
  });

  test('exact server receipt, price, version, account, balance and replay metadata required', () {
    final i=intent(); final good=receipt(i);
    expect(i.confirmReceipt(good),75);
    expect(i.confirmReceipt({...good,'idempotentReplay':true}),75);
    for(final invalid in [
      {...good,'purchaseId':'member-B_original_request_1'},
      {...good,'itemId':'different'},
      {...good,'priceCoins':25.5},
      {...good,'catalogVersion':4},
      {...good,'newBalance':-1},
      {...good,'newBalance':1.5},
      {...good,'idempotentReplay':null},
      {...good}..remove('expiresAt'),
    ]) {
      expect(() => i.confirmReceipt(invalid),throwsFormatException);
    }
  });

  test('unpublished, unfulfilled, invalid and fractional catalog terms fail closed', () {
    final valid={'itemId':'feature_24h','name':'Example feature','priceCoins':25,
      'version':3,'purchaseEnabled':true,'fulfillmentReady':true};
    expect(StorePurchaseIntent.hasValidCatalogTerms(valid),isTrue);
    for(final invalid in [
      {...valid,'purchaseEnabled':false},{...valid,'fulfillmentReady':false},
      {...valid,'priceCoins':1.5},{...valid,'version':0},
      {...valid,'priceCoins':double.infinity},{...valid,'itemId':'bad/path'},
    ]) {
      expect(StorePurchaseIntent.hasValidCatalogTerms(invalid),isFalse);
    }
  });

  const reload=ValueKey('store-purchase-journal-reload');
  const retry=ValueKey('store-purchase-retry-original');
  Widget fixture({required bool ready,required bool busy,StorePurchaseIntent? pending,
      required VoidCallback onReload,required VoidCallback onRetry}) => MaterialApp(
    home: Directionality(textDirection: TextDirection.rtl,child: Scaffold(
      body: SafeArea(child: StorePurchaseRecoveryNotice(ready:ready,busy:busy,
        pending:pending,onReload:onReload,onRetry:onRetry)),
    )),
  );
  testWidgets('journal unavailable only offers verified reload, no retry purchase', (tester) async {
    var reloads=0,retries=0;
    await tester.pumpWidget(fixture(ready:false,busy:false,pending:intent(),
      onReload:()=>reloads++,onRetry:()=>retries++));
    expect(find.byKey(reload),findsOneWidget);
    expect(find.byKey(retry),findsNothing);
    await tester.tap(find.byKey(reload));
    expect(reloads,1);expect(retries,0);
  });
  for(final size in [const Size(320,568),const Size(768,1024)]) {
    testWidgets('pending purchase recovery remains single and reachable at ${size.width}',(tester) async {
      tester.view.physicalSize=size;tester.view.devicePixelRatio=1;
      addTearDown(() {tester.view.resetPhysicalSize();tester.view.resetDevicePixelRatio();});
      var retries=0;
      final i=intent();
      await tester.pumpWidget(fixture(ready:true,busy:false,pending:i,onReload:(){},onRetry:()=>retries++));
      expect(find.byKey(retry),findsOneWidget);expect(find.byKey(reload),findsNothing);
      await tester.tap(find.byKey(retry));expect(retries,1);
      await tester.pumpWidget(fixture(ready:true,busy:true,pending:i,onReload:(){},onRetry:()=>retries++));
      expect(tester.widget<OutlinedButton>(find.byKey(retry)).onPressed,isNull);
      expect(tester.takeException(),isNull);
    });
  }
}
