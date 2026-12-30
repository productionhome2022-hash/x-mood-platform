import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb;

// APPROVED-009 actual production Web/PWA identity. Android/iOS builds are
// frozen. Do not select another Firebase app or override its Auth domain.
const _projectId = 'mawda-app-2026';
const _webAppId = '1:697303475139:web:8869603bda6f1a3c3ed376';
const _publicHost = 'x-mood-platform.web.app';
const _authHandlerHost = 'mawda-app-2026.firebaseapp.com';
const _intentParam = 'xmp_intent';
final _opaque = RegExp(r'^[A-Za-z0-9_-]{32,128}$');

enum MobilePrimaryMethod { google, emailSecureLink }
enum MobilePrimaryPurpose { existingAccount, explicitNewAccount }

/// Must be minted by a future independently verified server, bound to its
/// own attested-device/installation proof and one-use registration intent.
/// No production implementation of that authority exists in this release.
class MobilePrimaryPermit {
  const MobilePrimaryPermit({
    required this.intent, required this.method, required this.purpose,
    required this.expiresAt, required this.providerConfigurationVerified,
    required this.deviceProofVerified, required this.registrationAuthorityVerified,
    required this.technicalIdentityQuarantineVerified,
    required this.protectedRouteInterlockVerified,
    required this.emailDeliveryQuotaReserved,
    this.expectedUid,
  });
  final String intent;
  final MobilePrimaryMethod method;
  final MobilePrimaryPurpose purpose;
  final DateTime expiresAt;
  final bool providerConfigurationVerified, deviceProofVerified;
  // Server-attested quarantine is distinct from a provider pre-creation hook.
  final bool registrationAuthorityVerified, technicalIdentityQuarantineVerified;
  final bool protectedRouteInterlockVerified, emailDeliveryQuotaReserved;
  final String? expectedUid;
}

/// This interface is only an integration seam: an implementation must prove
/// server-side eligibility, real provider config, recent auth/device evidence,
/// bounded quota, and suppress app navigation until atomic admission succeeds.
/// Never treat a client-created permit or Firebase provider login as authority.
abstract interface class MobilePrimaryAuthority {
  Future<MobilePrimaryPermit> prepare({required MobilePrimaryMethod method,
    required MobilePrimaryPurpose purpose, String? email});
  Future<MobilePrimaryPermit> resumeEmailLink({required String intent,
    required String email});
  Future<void> reconcileTechnicalIdentity({required MobilePrimaryPermit permit,
    required String uid, required bool providerCreatedIdentity});
  Future<void> abort(MobilePrimaryPermit permit);
}

/// Default/only connected implementation. No provider traffic can follow this.
class UnavailableMobilePrimaryAuthority implements MobilePrimaryAuthority {
  const UnavailableMobilePrimaryAuthority();
  Never _blocked() => throw StateError('MOBILE_PRIMARY_AUTHORITY_UNAVAILABLE');
  @override
  Future<MobilePrimaryPermit> prepare({required MobilePrimaryMethod method,
    required MobilePrimaryPurpose purpose, String? email}) async => _blocked();
  @override
  Future<MobilePrimaryPermit> resumeEmailLink({required String intent,
    required String email}) async => _blocked();
  @override
  Future<void> reconcileTechnicalIdentity({required MobilePrimaryPermit permit,
    required String uid, required bool providerCreatedIdentity}) async => _blocked();
  @override
  Future<void> abort(MobilePrimaryPermit permit) async {}
}

bool _secureOrigin(Uri uri, String host) => uri.scheme == 'https' &&
    uri.host == host && uri.userInfo.isEmpty && !uri.hasFragment &&
    (!uri.hasPort || uri.port == 443);

Uri mobilePrimaryContinueUrl(String intent) {
  if (!_opaque.hasMatch(intent)) throw StateError('MOBILE_PRIMARY_INTENT_INVALID');
  return Uri.https(_publicHost, '/', {_intentParam: intent});
}

/// Validate only the approved direct web return and exact technical handler.
/// Firebase SDK must independently verify the link; URI grammar isn't proof.
/// No arbitrary redirect destination, duplicate parameters or email in URL.
String? mobileEmailLinkIntent(Uri link, {required String expectedApiKey}) {
  if (link.toString().length > 4096 || link.queryParametersAll.values.any((v) => v.length != 1)) return null;
  final q = link.queryParameters;
  if (q['mode'] != 'signIn' || q['apiKey'] != expectedApiKey ||
      (q['oobCode']?.isEmpty ?? true)) return null;
  const keys = {'mode', 'apiKey', 'oobCode', 'lang', 'continueUrl', _intentParam};
  if (q.keys.any((key) => !keys.contains(key))) return null;
  String? intent;
  if (_secureOrigin(link, _publicHost) && link.path == '/' && !q.containsKey('continueUrl')) {
    intent = q[_intentParam];
  } else if (_secureOrigin(link, _authHandlerHost) && link.path == '/__/auth/action' && !q.containsKey(_intentParam)) {
    final target = Uri.tryParse(q['continueUrl'] ?? '');
    if (target == null || !_secureOrigin(target, _publicHost) || target.path != '/' ||
        target.queryParametersAll.length != 1 || target.queryParametersAll[_intentParam]?.length != 1) return null;
    intent = target.queryParameters[_intentParam];
  }
  return intent != null && _opaque.hasMatch(intent) ? intent : null;
}

/// Real Firebase SDK wrapper, web only, exact project/app/hosting origin.
/// These methods are private and can only be reached through the coordinator.
class FirebaseWebPrimaryProvider {
  FirebaseWebPrimaryProvider(this._auth);
  final FirebaseAuth _auth;
  void _requireExactWebApp() {
    final options = _auth.app.options;
    if (!kIsWeb || !_secureOrigin(Uri.base, _publicHost) ||
        options.projectId != _projectId || options.appId != _webAppId ||
        options.authDomain != _authHandlerHost ||
        (_auth.customAuthDomain != null && _auth.customAuthDomain != _authHandlerHost) ||
        _auth.tenantId != null) {
      throw StateError('MOBILE_PRIMARY_PROVIDER_BINDING_INVALID');
    }
  }
  String? get _currentUid => _auth.currentUser?.uid;
  String get _apiKey => _auth.app.options.apiKey;
  Future<UserCredential> _google() {
    _requireExactWebApp();
    final provider = GoogleAuthProvider();
    provider.setCustomParameters({'prompt': 'select_account'});
    // No extra OAuth scopes, token copying, credential linking or account deletion.
    return _auth.signInWithPopup(provider);
  }
  Future<void> _sendEmailLink(String email, String intent) {
    _requireExactWebApp();
    // Default Firebase action handler only; web.app is not a custom linkDomain.
    return _auth.sendSignInLinkToEmail(email: email,
      actionCodeSettings: ActionCodeSettings(
        url: mobilePrimaryContinueUrl(intent).toString(), handleCodeInApp: true));
  }
  bool _isEmailLink(String link) {
    _requireExactWebApp();
    return _auth.isSignInWithEmailLink(link);
  }
  Future<UserCredential> _completeEmailLink(String email, String link) {
    _requireExactWebApp();
    return _auth.signInWithEmailLink(email: email, emailLink: link);
  }
  Future<void> _signOutTechnicalIdentity(String uid) async {
    // Never sign a different user out due to a stale async flow.
    if (_auth.currentUser?.uid == uid) await _auth.signOut();
  }
}

/// Must be wired to the reviewed independent TOTP resolver. Never interpret
/// an enrolled factor list as successful MFA or fall back to SMS/password.
abstract interface class MobileIndependentFactorResolver {
  Future<UserCredential> resolve(FirebaseAuthMultiFactorException challenge,
      MobilePrimaryPermit permit);
}
class UnavailableMobileIndependentFactorResolver implements MobileIndependentFactorResolver {
  const UnavailableMobileIndependentFactorResolver();
  @override
  Future<UserCredential> resolve(FirebaseAuthMultiFactorException challenge,
      MobilePrimaryPermit permit) async => throw StateError('MOBILE_MFA_UNAVAILABLE');
}

/// A technical Firebase identity only. Not a member, a device grant, a
/// completed registration, a privileged/owner session or a navigation permit.
class MobilePrimaryTechnicalIdentity {
  const MobilePrimaryTechnicalIdentity({required this.uid, required this.providerCreatedIdentity});
  final String uid;
  final bool providerCreatedIdentity;
}

/// Unconnected candidate. Do not attach buttons/callback handlers until the
/// canonical authority and global AuthGate admission interlock are deployed.
class MobilePrimaryAuthCoordinator {
  MobilePrimaryAuthCoordinator(FirebaseWebPrimaryProvider provider,
      {MobilePrimaryAuthority authority = const UnavailableMobilePrimaryAuthority(),
       MobileIndependentFactorResolver factorResolver = const UnavailableMobileIndependentFactorResolver()})
    : _provider = provider, _authority = authority, _factorResolver = factorResolver;
  final FirebaseWebPrimaryProvider _provider;
  final MobilePrimaryAuthority _authority;
  final MobileIndependentFactorResolver _factorResolver;
  MobilePrimaryPermit? _googlePermit;
  bool _busy = false;

  void _checkPermit(MobilePrimaryPermit p, MobilePrimaryMethod method, MobilePrimaryPurpose purpose) {
    final now = DateTime.now().toUtc();
    if (!_opaque.hasMatch(p.intent) || p.method != method || p.purpose != purpose ||
        !p.expiresAt.isAfter(now) || p.expiresAt.difference(now) > const Duration(minutes: 5) ||
        !p.providerConfigurationVerified || !p.deviceProofVerified ||
        !p.registrationAuthorityVerified || !p.technicalIdentityQuarantineVerified ||
        !p.protectedRouteInterlockVerified ||
        (purpose == MobilePrimaryPurpose.existingAccount && (p.expectedUid?.isEmpty ?? true)) ||
        (purpose == MobilePrimaryPurpose.explicitNewAccount && p.expectedUid != null) ||
        (method == MobilePrimaryMethod.emailSecureLink && !p.emailDeliveryQuotaReserved)) {
      throw StateError('MOBILE_PRIMARY_ADMISSION_UNAVAILABLE');
    }
    _provider._requireExactWebApp();
    if (_provider._currentUid != null) throw StateError('MOBILE_PRIMARY_EXISTING_SESSION');
  }

  // Preflight must finish before the user clicks the enabled Google button,
  // preserving browser popup user activation. A permit is only kept in memory.
  Future<void> prepareGoogle(MobilePrimaryPurpose purpose) async {
    if (_busy || _googlePermit != null) throw StateError('MOBILE_PRIMARY_BUSY');
    _busy = true;
    MobilePrimaryPermit? pending;
    try {
      pending = await _authority.prepare(method: MobilePrimaryMethod.google, purpose: purpose);
      _checkPermit(pending, MobilePrimaryMethod.google, purpose);
      _googlePermit = pending;
    } catch (_) {
      if (pending != null) await _abortSafely(pending);
      throw StateError('MOBILE_PRIMARY_AUTHENTICATION_UNAVAILABLE');
    } finally { _busy = false; }
  }

  // Call directly from the user gesture, with no async preflight before popup.
  Future<MobilePrimaryTechnicalIdentity> signInWithPreparedGoogle() async {
    final p = _googlePermit;
    if (_busy || p == null) throw StateError('MOBILE_PRIMARY_ADMISSION_UNAVAILABLE');
    _googlePermit = null;
    _busy = true;
    try {
      _checkPermit(p, MobilePrimaryMethod.google, p.purpose);
      UserCredential result;
      try {
        result = await _provider._google();
      } on FirebaseAuthMultiFactorException catch (challenge) {
        _checkPermit(p, MobilePrimaryMethod.google, p.purpose);
        result = await _factorResolver.resolve(challenge, p);
      }
      return await _reconcile(p, result);
    } catch (_) {
      await _abortSafely(p);
      throw StateError('MOBILE_PRIMARY_AUTHENTICATION_UNAVAILABLE');
    } finally { _busy = false; }
  }

  Future<void> requestEmailLink({required String email, required MobilePrimaryPurpose purpose}) async {
    final address = _checkedEmail(email);
    if (_busy || _googlePermit != null) throw StateError('MOBILE_PRIMARY_BUSY');
    _busy = true;
    MobilePrimaryPermit? permit;
    try {
      permit = await _authority.prepare(method: MobilePrimaryMethod.emailSecureLink, purpose: purpose, email: address);
      _checkPermit(permit, MobilePrimaryMethod.emailSecureLink, purpose);
      await _provider._sendEmailLink(address, permit.intent);
      // Do not store an email address, action code, token or pending link in
      // URL/localStorage. The user must enter their email again on completion.
    } catch (_) {
      if (permit != null) await _abortSafely(permit);
      throw StateError('MOBILE_PRIMARY_AUTHENTICATION_UNAVAILABLE');
    } finally { _busy = false; }
  }

  Future<MobilePrimaryTechnicalIdentity> completeEmailLink({required String email, required String link}) async {
    if (_busy || _googlePermit != null) throw StateError('MOBILE_PRIMARY_BUSY');
    _busy = true;
    MobilePrimaryPermit? permit;
    try {
      final address = _checkedEmail(email);
      final uri = Uri.tryParse(link);
      final intent = uri == null ? null : mobileEmailLinkIntent(uri, expectedApiKey: _provider._apiKey);
      if (intent == null) throw StateError('MOBILE_PRIMARY_LINK_INVALID');
      _provider._requireExactWebApp();
      if (!_provider._isEmailLink(link)) throw StateError('MOBILE_PRIMARY_LINK_INVALID');
      permit = await _authority.resumeEmailLink(intent: intent, email: address);
      if (permit.intent != intent) throw StateError('MOBILE_PRIMARY_INTENT_INVALID');
      _checkPermit(permit, MobilePrimaryMethod.emailSecureLink, permit.purpose);
      UserCredential result;
      try {
        result = await _provider._completeEmailLink(address, link);
      } on FirebaseAuthMultiFactorException catch (challenge) {
        _checkPermit(permit, MobilePrimaryMethod.emailSecureLink, permit.purpose);
        result = await _factorResolver.resolve(challenge, permit);
      }
      return await _reconcile(permit, result);
    } catch (_) {
      if (permit != null) await _abortSafely(permit);
      throw StateError('MOBILE_PRIMARY_AUTHENTICATION_UNAVAILABLE');
    } finally { _busy = false; }
  }

  Future<void> cancelPreparedGoogle() async {
    final permit = _googlePermit;
    _googlePermit = null;
    if (permit != null) await _abortSafely(permit);
  }

  Future<void> _abortSafely(MobilePrimaryPermit permit) async {
    try { await _authority.abort(permit); } catch (_) {
      // A server-side one-use permit must expire even if cancellation cannot
      // reach it. Never propagate a provider response or credential in UI.
    }
  }

  Future<MobilePrimaryTechnicalIdentity> _reconcile(MobilePrimaryPermit p, UserCredential result) async {
    final user = result.user;
    if (user == null) throw StateError('MOBILE_PRIMARY_PROVIDER_IDENTITY_MISSING');
    final created = result.additionalUserInfo?.isNewUser;
    try {
      if (created == null || user.isAnonymous || !user.emailVerified || _provider._currentUid != user.uid ||
          !p.expiresAt.isAfter(DateTime.now().toUtc()) ||
          (p.purpose == MobilePrimaryPurpose.existingAccount && (created || user.uid != p.expectedUid)) ||
          (p.purpose == MobilePrimaryPurpose.explicitNewAccount && !created)) {
        throw StateError('MOBILE_PRIMARY_IDENTITY_MISMATCH');
      }
      await _authority.reconcileTechnicalIdentity(permit: p, uid: user.uid, providerCreatedIdentity: created);
      if (_provider._currentUid != user.uid) throw StateError('MOBILE_PRIMARY_SESSION_CHANGED');
      return MobilePrimaryTechnicalIdentity(uid: user.uid, providerCreatedIdentity: created);
    } catch (_) {
      // Never delete/merge a provider user or silently substitute another UID.
      await _provider._signOutTechnicalIdentity(user.uid);
      rethrow;
    }
  }

  String _checkedEmail(String input) {
    final address = input.trim();
    if (address.length > 254 || !RegExp(r'^[^\s@]+@[^\s@]+$').hasMatch(address)) throw StateError('MOBILE_PRIMARY_EMAIL_INVALID');
    return address;
  }
}
