import 'dart:convert';

/// User-confirmed operation snapshot. This is only an idempotency intent,
/// never a payment authorization, account credential or local balance.
class StorePurchaseIntent {
  const StorePurchaseIntent._({
    required this.memberUid,
    required this.itemId,
    required this.name,
    required this.priceCoins,
    required this.catalogVersion,
    required this.durationDays,
    required this.requestId,
  });

  final String memberUid;
  final String itemId;
  final String name;
  final int priceCoins;
  final int catalogVersion;
  final int? durationDays;
  final String requestId;

  static int? exactInteger(Object? value, {required int min}) {
    if (value is! num || !value.isFinite || value < min ||
        value > 9007199254740991 || value != value.truncate()) return null;
    return value.toInt();
  }

  static bool _validUid(String uid) =>
      uid.isNotEmpty && uid.length <= 128 && !uid.contains('/');
  static bool _validItem(Object? id) =>
      id is String && RegExp(r'^[A-Za-z0-9_-]{3,64}$').hasMatch(id);
  static bool _validRequest(Object? id) =>
      id is String && RegExp(r'^[A-Za-z0-9_-]{8,80}$').hasMatch(id);

  static bool hasValidCatalogTerms(Map<String, dynamic> item) {
    final name = item['name'];
    return _validItem(item['itemId']) &&
        name is String && name.trim().isNotEmpty && name.length <= 120 &&
        exactInteger(item['priceCoins'], min: 1) != null &&
        exactInteger(item['version'], min: 1) != null &&
        (item['durationDays'] == null || exactInteger(item['durationDays'], min: 1) != null) &&
        item['purchaseEnabled'] == true && item['fulfillmentReady'] == true;
  }

  static StorePurchaseIntent? fromCatalog({
    required String memberUid,
    required Map<String, dynamic> item,
    required String requestId,
  }) {
    final id = item['itemId'];
    final name = item['name'];
    final price = exactInteger(item['priceCoins'], min: 1);
    final version = exactInteger(item['version'], min: 1);
    if (!hasValidCatalogTerms(item) || !_validUid(memberUid) || !_validItem(id) || !_validRequest(requestId) ||
        name is! String || name.trim().isEmpty || name.length > 120 ||
        price == null || version == null ||
        item['purchaseEnabled'] != true || item['fulfillmentReady'] != true) return null;
    return StorePurchaseIntent._(
      memberUid: memberUid, itemId: id as String, name: name,
      priceCoins: price, catalogVersion: version, durationDays: exactInteger(item['durationDays'], min: 1),
      requestId: requestId,
    );
  }

  String get storageKey => 'x_mood_pending_store_purchase_${Uri.encodeComponent(memberUid)}';
  String get expectedPurchaseId => '${memberUid}_$requestId';

  Map<String, dynamic> get request => {
    'itemId': itemId,
    'requestId': requestId,
    'expectedPriceCoins': priceCoins,
    'expectedCatalogVersion': catalogVersion,
  };

  String encode() => jsonEncode({
    'memberUid': memberUid, 'itemId': itemId, 'name': name,
    'priceCoins': priceCoins, 'catalogVersion': catalogVersion, 'durationDays': durationDays,
    'requestId': requestId,
  });

  static String keyFor(String memberUid) =>
      'x_mood_pending_store_purchase_${Uri.encodeComponent(memberUid)}';

  static StorePurchaseIntent decode(String raw, String memberUid) {
    final data = jsonDecode(raw);
    if (data is! Map || data.length != 7 || data['memberUid'] != memberUid ||
        !data.keys.toSet().containsAll({
          'memberUid','itemId','name','priceCoins','catalogVersion','durationDays','requestId',
        })) throw const FormatException('INVALID_PENDING_STORE_PURCHASE');
    final intent = fromCatalog(
      memberUid: memberUid,
      item: {
        'itemId': data['itemId'], 'name': data['name'],
        'priceCoins': data['priceCoins'], 'version': data['catalogVersion'],
        'durationDays': data['durationDays'],
        // These describe the previously confirmed intent only. The server
        // independently rechecks published catalog availability on each call.
        'purchaseEnabled': true, 'fulfillmentReady': true,
      },
      requestId: data['requestId'] is String ? data['requestId'] as String : '',
    );
    if (intent == null) throw const FormatException('INVALID_PENDING_STORE_PURCHASE');
    return intent;
  }

  /// The server binds replay to UID/requestId/item/price/version and returns
  /// original transaction balance, not necessarily today's current balance.
  int confirmReceipt(Object? raw) {
    if (raw is! Map || raw['purchaseId'] != expectedPurchaseId ||
        raw['itemId'] != itemId ||
        exactInteger(raw['priceCoins'], min: 1) != priceCoins ||
        exactInteger(raw['catalogVersion'], min: 1) != catalogVersion ||
        raw['idempotentReplay'] is! bool ||
        !raw.containsKey('expiresAt') ||
        (raw['expiresAt'] != null && exactInteger(raw['expiresAt'], min: 1) == null)) {
      throw const FormatException('STORE_PURCHASE_RECEIPT_MISMATCH');
    }
    final balance = exactInteger(raw['newBalance'], min: 0);
    if (balance == null) throw const FormatException('STORE_PURCHASE_RECEIPT_MISMATCH');
    return balance;
  }
}
