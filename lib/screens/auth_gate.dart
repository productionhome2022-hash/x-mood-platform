import '../widgets/language_switcher_button.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../services/auth_service.dart';
import '../services/app_language_service.dart';
import 'login_screen.dart';
import 'main_user_screen.dart';
import 'guest_session_screen.dart';
import 'owner_mfa_enrollment_screen.dart';
import 'privacy_acknowledgement_screen.dart';
import '../privacy_policy.dart';
import '../widgets/member_activity_meter.dart';
import '../widgets/platform_brand_lockup.dart';

String _authText({
  required String ar,
  required String en,
  required String es,
  required String fr,
}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);


class AuthGate extends StatelessWidget {
  AuthGate({super.key});
  final AuthService _auth = AuthService();

  @override
  Widget build(BuildContext context) => StreamBuilder<User?>(
    stream: _auth.authStateChanges,
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) {
        return const Scaffold(body: Center(child: PlatformBrandLockup()));
      }
      final user = snapshot.data;
      if (user == null) return const LoginScreen();
      if (user.isAnonymous) {
        return _PrivacyAcknowledgementGate(key: ValueKey('guest:${user.uid}'), userId: user.uid, actorType: 'guest');
      }
      if (!user.emailVerified) return const _EmailVerificationScreen();
      return _PrivacyAcknowledgementGate(key: ValueKey('member:${user.uid}'), userId: user.uid, actorType: 'member');
    },
  );
}

class _PrivacyAcknowledgementGate extends StatefulWidget {
  const _PrivacyAcknowledgementGate({super.key, required this.userId, required this.actorType});
  final String userId;
  final String actorType;

  @override
  State<_PrivacyAcknowledgementGate> createState() =>
      _PrivacyAcknowledgementGateState();
}

class _PrivacyAcknowledgementGateState
    extends State<_PrivacyAcknowledgementGate> {
  final AuthService _auth = AuthService();
  late Future<bool> _status;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _status = _loadStatus();
  }

  bool _sessionMatches() {
    final user = _auth.currentUser;
    return user != null && user.uid == widget.userId &&
        (widget.actorType == 'guest' ? user.isAnonymous :
          !user.isAnonymous && user.emailVerified);
  }

  Future<bool> _loadStatus() async {
    if (!_sessionMatches()) throw StateError('PRIVACY_SESSION_CHANGED');
    final response = await FirebaseFunctions.instance
        .httpsCallable('getPrivacyAcknowledgementStatus')
        .call();
    if (!mounted || !_sessionMatches()) {
      throw StateError('PRIVACY_SESSION_CHANGED');
    }
    if (response.data is! Map) throw StateError('PRIVACY_STATUS_INVALID');
    final data = Map<String, dynamic>.from(response.data as Map);
    return data['acknowledged'] == true &&
        data['policyVersion'] == x_moodPrivacyPolicyVersion &&
        data['policyHash'] == x_moodPrivacyPolicyHash;
  }

  Future<void> _accept() async {
    if (_saving || !_sessionMatches()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final locale = Localizations.localeOf(context).languageCode;
      await FirebaseFunctions.instance
          .httpsCallable('recordPrivacyAcknowledgement')
          .call({
        'policyVersion': x_moodPrivacyPolicyVersion,
        'policyHash': x_moodPrivacyPolicyHash,
        'locale': ['ar', 'en', 'fr', 'es'].contains(locale) ? locale : 'ar',
        'actorType': widget.actorType,
        'appVersion': x_moodAppVersion,
      });
      if (!mounted || !_sessionMatches()) return;
      // A successful write response alone does not grant session access.
      // Re-read the canonical server-owned record for this exact identity.
      final verified = await _loadStatus();
      if (!mounted || !_sessionMatches()) return;
      if (!verified) throw StateError('PRIVACY_READBACK_NOT_VERIFIED');
      setState(() => _status = Future<bool>.value(verified));
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _authText(ar: 'تعذر حفظ الإقرار.', en: 'Could not save the acknowledgement.', es: 'No se pudo guardar la confirmación.', fr: 'Impossible d’enregistrer l’accusé de réception.'));
    } catch (_) {
      if (mounted) setState(() => _error = _authText(ar: 'تعذر حفظ الإقرار. تحقق من الاتصال وحاول مجدداً.', en: 'Could not save the acknowledgement. Check your connection and try again.', es: 'No se pudo guardar la confirmación. Comprueba la conexión e inténtalo de nuevo.', fr: 'Impossible d’enregistrer l’accusé de réception. Vérifiez votre connexion et réessayez.'));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<bool>(
        future: _status,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            );
          }
          if (snapshot.hasError) {
            final error = snapshot.error;
            final diagnostic = error is FirebaseFunctionsException
                ? _authText(ar: 'رمز التشخيص: ${error.code}', en: 'Diagnostic code: ${error.code}', es: 'Código de diagnóstico: ${error.code}', fr: 'Code de diagnostic : ${error.code}')
                : error is FirebaseException
                    ? _authText(ar: 'رمز التشخيص: ${error.code}', en: 'Diagnostic code: ${error.code}', es: 'Código de diagnóstico: ${error.code}', fr: 'Code de diagnostic : ${error.code}')
                    : _authText(ar: 'رمز التشخيص: PRIVACY_STATUS_UNAVAILABLE', en: 'Diagnostic code: PRIVACY_STATUS_UNAVAILABLE', es: 'Código de diagnóstico: PRIVACY_STATUS_UNAVAILABLE', fr: 'Code de diagnostic : PRIVACY_STATUS_UNAVAILABLE');
            final explanation = error is FirebaseFunctionsException
                ? (error.message ?? _authText(ar: 'تعذر الوصول إلى خدمة الخصوصية.', en: 'Could not reach the privacy service.', es: 'No se pudo acceder al servicio de privacidad.', fr: 'Impossible d’accéder au service de confidentialité.'))
                : _authText(ar: 'تعذر الوصول إلى خدمة الخصوصية.', en: 'Could not reach the privacy service.', es: 'No se pudo acceder al servicio de privacidad.', fr: 'Impossible d’accéder au service de confidentialité.');
            return Scaffold(
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                      const Icon(Icons.privacy_tip_outlined, size: 48),
                      const SizedBox(height: 12),
                      Text(
                        _authText(ar: 'لم نتمكن من التحقق من إقرار الخصوصية. لن نفتح المحتوى المحمي قبل نجاح التحقق.', en: 'We could not verify your privacy acknowledgement. Protected content remains unavailable until verification succeeds.', es: 'No pudimos verificar tu confirmación de privacidad. El contenido protegido seguirá bloqueado hasta que la verificación se complete.', fr: 'Nous n’avons pas pu vérifier votre accusé de réception de confidentialité. Le contenu protégé reste indisponible jusqu’à la réussite de la vérification.'),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 8),
                      Text(explanation, textAlign: TextAlign.center),
                      const SizedBox(height: 8),
                      SelectableText(diagnostic),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () => setState(() => _status = _loadStatus()),
                        child: Text(_authText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                      ),
                      TextButton(
                        onPressed: () => _auth.signOut(),
                        child: Text(_authText(ar: 'العودة إلى شاشة الدخول', en: 'Return to sign-in', es: 'Volver a iniciar sesión', fr: 'Retour à la connexion')),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }
          if (snapshot.data == true && _sessionMatches()) {
            return widget.actorType == 'guest'
                ? const GuestSessionScreen()
                : _OwnerMfaGate(
                    userId: widget.userId,
                    child: MemberActivityMeter(child: MainUserScreen(userId: widget.userId)),
                  );
          }
          return PrivacyAcknowledgementScreen(
            busy: _saving,
            error: _error,
            onAccepted: _accept,
          );
        },
      );
}

class _EmailVerificationScreen extends StatefulWidget {
  const _EmailVerificationScreen();
  @override
  State<_EmailVerificationScreen> createState() => _EmailVerificationScreenState();
}

class _EmailVerificationScreenState extends State<_EmailVerificationScreen> {
  final AuthService _auth = AuthService();
  bool _busy = false;
  String? _message;

  Future<void> _refresh() async {
    setState(() => _busy = true);
    try {
      await _auth.reloadCurrentUser();
      if (mounted) setState(() => _message = _auth.currentUser?.emailVerified == true
        ? _authText(ar: 'تم التحقق. جارٍ تحديث حالة الدخول.', en: 'Verified. Updating your sign-in status.', es: 'Verificado. Actualizando tu estado de inicio de sesión.', fr: 'Vérification réussie. Mise à jour de votre état de connexion.')
        : _authText(ar: 'لم يظهر التحقق بعد. افتح رابط البريد ثم أعد المحاولة.', en: 'Verification is not visible yet. Open the email link, then try again.', es: 'La verificación aún no aparece. Abre el enlace del correo y vuelve a intentarlo.', fr: 'La vérification n’apparaît pas encore. Ouvrez le lien reçu par e-mail, puis réessayez.'));
    } catch (_) {
      if (mounted) setState(() => _message = _authText(ar: 'تعذر تحديث الحالة. حاول مجدداً.', en: 'Could not refresh the status. Try again.', es: 'No se pudo actualizar el estado. Inténtalo de nuevo.', fr: 'Impossible d’actualiser le statut. Réessayez.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resend() async {
    setState(() => _busy = true);
    try {
      await _auth.sendEmailVerification();
      if (mounted) setState(() => _message = _authText(ar: 'أعدنا إرسال رسالة التحقق.', en: 'Verification email sent again.', es: 'Se ha vuelto a enviar el correo de verificación.', fr: 'L’e-mail de vérification a été renvoyé.'));
    } on FirebaseAuthException catch (e) {
      if (mounted) setState(() => _message = e.message ?? _authText(ar: 'تعذر إرسال الرسالة.', en: 'Could not send the email.', es: 'No se pudo enviar el correo.', fr: 'Impossible d’envoyer l’e-mail.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(_authText(ar: 'تأكيد البريد الإلكتروني', en: 'Verify your email', es: 'Verifica tu correo electrónico', fr: 'Vérifiez votre e-mail')),
      actions: [IconButton(onPressed: _auth.signOut, icon: const Icon(Icons.logout))]),
    body: Center(child: Padding(padding: const EdgeInsets.all(24),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.mark_email_unread_outlined, size: 64),
        const SizedBox(height: 16),
        const PlatformBrandLockup(),
        const SizedBox(height: 16),
        Text(
          _authText(ar: 'تحقق من صندوق الوارد (Inbox) ومجلد الرسائل غير المرغوب فيها (Spam/Junk). إذا وجدت رسالة X-MOOD PLATFORM في Spam، انقلها إلى Inbox أو أضف المرسل إلى جهات الاتصال الموثوقة إن كان مزود بريدك يتيح ذلك، ثم افتح رابط التحقق.', en: 'Check your Inbox and Spam/Junk folders. If you find an X-MOOD PLATFORM message in Spam, move it to Inbox or add the sender to trusted contacts if your email provider supports this, then open the verification link.', es: 'Revisa las carpetas Recibidos y Spam/Correo no deseado. Si encuentras un mensaje de X-MOOD PLATFORM en Spam, muévelo a Recibidos o añade el remitente a tus contactos de confianza si tu proveedor lo permite y, después, abre el enlace de verificación.', fr: 'Vérifiez les dossiers Boîte de réception et Indésirables. Si un message de X-MOOD PLATFORM se trouve dans les indésirables, déplacez-le vers la boîte de réception ou ajoutez l’expéditeur aux contacts fiables si votre fournisseur le permet, puis ouvrez le lien de vérification.'),
          textAlign: TextAlign.center,
        ),
        if (_message != null) ...[const SizedBox(height: 12), Text(_message!, textAlign: TextAlign.center)],
        const SizedBox(height: 20),
        FilledButton(onPressed: _busy ? null : _refresh, child: Text(_authText(ar: 'لقد تحققت، تحديث الحالة', en: 'I have verified — refresh status', es: 'Ya he verificado — actualizar el estado', fr: 'J’ai vérifié — actualiser le statut'))),
        TextButton(onPressed: _busy ? null : _resend, child: Text(_authText(ar: 'إعادة إرسال رسالة التحقق', en: 'Resend verification email', es: 'Reenviar correo de verificación', fr: 'Renvoyer l’e-mail de vérification'))),
      ]),
    )),
  );
}


/// Claim-bearing accounts cannot enter the app as owner before canonical
/// server admission. A factor being enrolled is not proof of an MFA sign-in.
/// The absent canonical adapter is an interlock, not a way to bypass MFA.
class _OwnerMfaGate extends StatefulWidget {
  const _OwnerMfaGate({required this.child, required this.userId});
  final Widget child;
  final String userId;

  @override
  State<_OwnerMfaGate> createState() => _OwnerMfaGateState();
}

class _OwnerMfaGateState extends State<_OwnerMfaGate> {
  late Future<bool> _ownerAccessBlocked;

  @override
  void initState() {
    super.initState();
    _ownerAccessBlocked = _isOwnerAccessBlocked();
  }

  Future<bool> _isOwnerAccessBlocked() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || user.uid != widget.userId ||
        user.isAnonymous || !user.emailVerified) return true;
    final token = await user.getIdTokenResult(true);
    final current = FirebaseAuth.instance.currentUser;
    if (current == null || current.uid != widget.userId ||
        current.uid != user.uid || current.isAnonymous ||
        !current.emailVerified) return true;
    // Even an inconsistent legacy owner claim must fail closed, not fall
    // through as ordinary membership. Existing ordinary accounts are unchanged.
    return token.claims?['platformOwner'] == true ||
        token.claims?.containsKey('platformOwnerUid') == true;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<bool>(
        future: _ownerAccessBlocked,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            );
          }
          if (snapshot.hasError) {
            return Scaffold(
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        _authText(ar: 'تعذر التحقق من إعداد MFA لحساب المالك. لن نفتح لوحة Super Owner قبل نجاح الفحص.', en: 'Could not verify MFA setup for the owner account. The Super Owner dashboard remains locked until the check succeeds.', es: 'No se pudo verificar la configuración de MFA de la cuenta del propietario. El panel de Super Owner permanecerá bloqueado hasta que la comprobación sea correcta.', fr: 'Impossible de vérifier la configuration MFA du compte propriétaire. Le tableau de bord Super Owner reste verrouillé jusqu’à la réussite du contrôle.'),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: () => setState(
                          () => _ownerAccessBlocked = _isOwnerAccessBlocked(),
                        ),
                        child: Text(_authText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                      ),
                      TextButton(
                        onPressed: () => AuthService().signOut(),
                        child: Text(_authText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter')),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }
          final current = FirebaseAuth.instance.currentUser;
          if (current == null || current.uid != widget.userId ||
              current.isAnonymous || !current.emailVerified) {
            return const Scaffold(body: Center(child: CircularProgressIndicator()));
          }
          if (snapshot.data != false) {
            return const OwnerMfaEnrollmentScreen();
          }
          return widget.child;
        },
      );
}
