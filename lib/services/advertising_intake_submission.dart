import 'package:flutter/foundation.dart';

/// In-memory session journal for the two real advertising intake routes.
/// Never persists contact information or grants advertising/payment authority.
class AdvertisingIntakeSubmission extends ChangeNotifier {
  AdvertisingIntakeSubmission({required this.kind, required this.isCurrent});
  final String kind;
  final bool Function() isCurrent;

  Map<String, dynamic>? _pending;
  String? _requestId;
  bool _busy = false;
  bool _invalidated = false;
  bool _uncertain = false;
  bool get available => !_invalidated && isCurrent();
  bool get busy => _busy;
  bool get uncertain => _uncertain;
  bool get locked => _pending != null;
  String? get requestId => available ? _requestId : null;

  void beginNewRequest() {
    if (!available || _busy || _requestId == null) return;
    _requestId = null;
    _uncertain = false;
    notifyListeners();
  }

  void invalidate() {
    _invalidated = true;
    _pending = null;
    _requestId = null;
    _uncertain = false;
    notifyListeners();
  }

  /// Each entry point shares this journal. Lock synchronously before sending.
  Future<void> send({
    Map<String, dynamic>? initialPayload,
    required Future<Object?> Function(Map<String, dynamic>) submit,
    required bool Function(Object) isDefiniteValidationRejection,
  }) async {
    if (!available || _busy || _requestId != null) return;
    final first = _pending == null;
    if (first) {
      final key = initialPayload?['idempotencyKey'];
      final regions = initialPayload?['targetGeographies'];
      if (initialPayload == null || initialPayload['kind'] != kind ||
          key is! String || !RegExp(r'^[A-Za-z0-9_-]{16,100}$').hasMatch(key) ||
          regions is! List<String>) return;
      _pending = Map<String, dynamic>.unmodifiable({
        ...initialPayload,
        'targetGeographies': List<String>.unmodifiable(regions),
      });
    }
    final snapshot = _pending!;
    _busy = true;
    _uncertain = false;
    notifyListeners();
    try {
      if (!available) return;
      final data = await submit(snapshot);
      if (!available) return;
      final id = data is Map ? data['requestId'] : null;
      if (data is! Map ||
          id is! String || !RegExp(r'^[A-Za-z0-9_-]{16,100}$').hasMatch(id) ||
          data['status'] != 'submitted_pending_review' ||
          data['duplicate'] is! bool || data['contractRequired'] != true) {
        throw const FormatException('INVALID_ADVERTISING_INTAKE_RECEIPT');
      }
      _requestId = id;
      _pending = null;
    } catch (error) {
      if (!available) return;
      // Only a known validation rejection before the first transaction is
      // editable. A replay error cannot establish the original did not commit.
      if (first && isDefiniteValidationRejection(error)) {
        _pending = null;
      }
      _uncertain = true;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }
}

/// One journal per kind per actual login session, shared across Ads Center,
/// direct member navigation and Media Workspace. A sign-out/account switch
/// invalidates every old screen's journal, even if a request is in flight.
class AdvertisingIntakeSession {
  AdvertisingIntakeSession(this.currentUid);
  final String? Function() currentUid;
  String? _uid;
  final Map<String, AdvertisingIntakeSubmission> _entries = {};

  void authChanged(String? uid) {
    if (_uid == uid) return;
    _uid = uid;
    final old = _entries.values.toList(growable: false);
    _entries.clear();
    for (final entry in old) {
      entry.invalidate();
    }
  }

  AdvertisingIntakeSubmission entry(String kind) {
    final uid = currentUid();
    authChanged(uid);
    return _entries.putIfAbsent(kind, () => AdvertisingIntakeSubmission(
      kind: kind,
      isCurrent: () => uid != null && _uid == uid && currentUid() == uid,
    ));
  }
}
