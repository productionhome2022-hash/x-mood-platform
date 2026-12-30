import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';

class RoomBillingService {
  final FirebaseFunctions _functions;

  RoomBillingService({
    FirebaseFunctions? functions,
  }) : _functions = functions ?? FirebaseFunctions.instance;

  /// Room rental policy mutations are server-authoritative; direct client writes are disabled.
  Future<void> setRoomRentalPolicy({
    required int rentalCost,
    required int durationDays,
  }) async {
    throw UnsupportedError(
      'Room rental policy must be updated via server-authoritative functions.',
    );
  }

  /// Room expiry and freeze transitions are server-authoritative; client writes are disabled.
  Future<void> checkAndProcessExpiredRooms() async {
    throw UnsupportedError(
      'Room expiry and freeze state transitions are enforced server-side.',
    );
  }

  /// Delegates only a previously confirmed, complete quote. No implicit plan,
  /// fresh request ID, or guessed terms may submit a financial renewal.
  Future<bool> attemptAutoRenewal(
    String roomId,
    String ownerId,
    int cost, {
    required String planId,
    required int expectedDurationDays,
    required int expectedCatalogVersion,
    required String expectedCurrency,
    required int expectedCapacity,
    required int expectedPriorExpiry,
    required String requestId,
  }) async {
    final trimmedRoomId = roomId.trim();
    final trimmedOwnerId = ownerId.trim();
    if (trimmedRoomId.isEmpty || trimmedOwnerId.isEmpty || cost <= 0 ||
        expectedDurationDays <= 0 || expectedCatalogVersion <= 0 ||
        expectedCurrency != 'BetaCoins' || expectedCapacity <= 0 ||
        expectedPriorExpiry <= 0 || requestId.trim().isEmpty || planId.trim().isEmpty) {
      return false;
    }
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || user.uid != trimmedOwnerId || user.isAnonymous || !user.emailVerified) return false;
    final callable = _functions.httpsCallable('renewRoomRental');
    final result = await callable.call(<String, dynamic>{
      'roomId': trimmedRoomId,
      'planId': planId,
      'expectedPriceCoins': cost,
      'expectedDurationDays': expectedDurationDays,
      'expectedCatalogVersion': expectedCatalogVersion,
      'expectedCurrency': expectedCurrency,
      'expectedCapacity': expectedCapacity,
      'expectedPriorExpiry': expectedPriorExpiry,
      'requestId': requestId,
    });
    final current = FirebaseAuth.instance.currentUser;
    if (current == null || current.uid != trimmedOwnerId || current.isAnonymous || !current.emailVerified) return false;
    final data = result.data;
    return data is Map && data['renewed'] == true &&
        data['roomId'] == trimmedRoomId && data['planId'] == planId &&
        data['requestId'] == requestId && data['priceCoins'] == cost &&
        data['durationDays'] == expectedDurationDays &&
        data['catalogVersion'] == expectedCatalogVersion &&
        data['currency'] == expectedCurrency && data['capacity'] == expectedCapacity &&
        data['previousExpiry'] == expectedPriorExpiry && data['idempotentReplay'] is bool &&
        data['expiresAt'] is int && (data['expiresAt'] as int) > expectedPriorExpiry &&
        data['newBalance'] is int && (data['newBalance'] as int) >= 0 &&
        data['rentalId'] is String && (data['rentalId'] as String).isNotEmpty;
  }
}
