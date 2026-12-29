import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb, TargetPlatform;
import 'package:flutter/material.dart';
import '../services/auth_service.dart';
import '../privacy_policy.dart';
import '../widgets/x_mood_app_downloads.dart';
import '../widgets/platform_brand_lockup.dart';
import '../widgets/platform_brand_tagline.dart';
import '../widgets/theme_switcher_button.dart';
import '../services/app_theme_service.dart';
import '../services/app_language_service.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _auth = AuthService();
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _register = false;
  bool _busy = false;
  bool _obscure = true;
  bool _rememberMe = true;
  int _mfaAttemptGeneration = 0;
  String? _message;
  final ScrollController _landingScrollController = ScrollController();
  final GlobalKey _loginCardKey = GlobalKey();
  final GlobalKey _marketingStripKey = GlobalKey();

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  @override
  void dispose() {
    _mfaAttemptGeneration++;
    _password.clear();
    _email.dispose();
    _password.dispose();
    _landingScrollController.dispose();
    super.dispose();
  }

  Future<bool?> _confirmPrivacyBeforeRegistration() async {
    var accepted = false;
    return showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(_tr(ar: 'إشعار خصوصية X-MOOD PLATFORM', en: 'X-MOOD PLATFORM privacy notice', es: 'Aviso de privacidad de X-MOOD PLATFORM', fr: 'Avis de confidentialité X-MOOD PLATFORM')), 
          content: SizedBox(
            width: 520,
            height: MediaQuery.sizeOf(context).height * 0.58,
            child: Column(
              children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.errorContainer.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    _tr(ar: 'تنبيه: هذه نسخة تقنية أولية وليست السياسة القانونية النهائية. لا يُعتمد التسجيل العام قبل استكمال السياسة ومراجعتها قانونياً.', en: 'Notice: this is a technical draft, not the final legal policy. Public registration must not be approved until the policy is completed and legally reviewed. The policy text below is currently provided in Arabic.', es: 'Aviso: esta es una versión técnica preliminar, no la política legal definitiva. El registro público no debe aprobarse hasta completar y revisar legalmente la política. El texto siguiente se proporciona actualmente en árabe.', fr: 'Avis : ceci est une version technique préliminaire, et non la politique juridique finale. L’inscription publique ne doit pas être approuvée avant l’achèvement et la révision juridique de la politique. Le texte ci-dessous est actuellement fourni en arabe.'),
                    textAlign: TextAlign.center,
                  ),
                ),
                const SizedBox(height: 10),
                Expanded(
                  child: SingleChildScrollView(
                    child: SelectableText(
                      'الإصدار $x_moodPrivacyPolicyVersion\n\n$x_moodPrivacyNoticeArabic',
                    ),
                  ),
                ),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: accepted,
                  onChanged: (value) => setDialogState(() => accepted = value == true),
                  controlAffinity: ListTileControlAffinity.leading,
                  title: Text(_tr(ar: 'قرأت إشعار الخصوصية وأقر بالاطلاع على هذا الإصدار.', en: 'I have read and acknowledge this version of the privacy notice.', es: 'He leído y reconozco esta versión del aviso de privacidad.', fr: 'J’ai lu et pris connaissance de cette version de l’avis de confidentialité.')), 
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_tr(ar: 'رفض وإلغاء التسجيل', en: 'Decline and cancel registration', es: 'Rechazar y cancelar el registro', fr: 'Refuser et annuler l’inscription')), 
            ),
            FilledButton(
              onPressed: accepted ? () => Navigator.pop(dialogContext, true) : null,
              child: Text(_tr(ar: 'أوافق وأتابع', en: 'Agree and continue', es: 'Aceptar y continuar', fr: 'Accepter et continuer')), 
            ),
          ],
        ),
      ),
    );
  }

  Future<String?> _requestSecondFactorCode({
    required String title,
    required String instruction,
  }) async {
    final controller = TextEditingController();
    Timer? expiry;
    try {
      return await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) {
        expiry ??= Timer(const Duration(minutes: 2), () {
          controller.clear();
          if (dialogContext.mounted && ModalRoute.of(dialogContext)?.isCurrent == true) {
            Navigator.pop(dialogContext);
          }
        });
        return AlertDialog(
        title: Text(title),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(instruction),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              autofocus: true,
              obscureText: true,
              autocorrect: false,
              enableSuggestions: false,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: InputDecoration(
                labelText: _tr(ar: 'رمز التحقق المكوّن من 6 أرقام', en: '6-digit verification code', es: 'Código de verificación de 6 dígitos', fr: 'Code de vérification à 6 chiffres'),
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(_tr(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')), 
          ),
          FilledButton(
            onPressed: () {
              final value = controller.text.trim();
              if (RegExp(r'^\d{6}$').hasMatch(value)) {
                Navigator.pop(dialogContext, value);
              }
            },
            child: Text(_tr(ar: 'تأكيد الدخول', en: 'Confirm sign-in', es: 'Confirmar inicio de sesión', fr: 'Confirmer la connexion')), 
          ),
        ],
        );
      },
    );
    } finally {
      expiry?.cancel();
      controller.clear();
      controller.dispose();
    }
  }

  Future<void> _resolveMultiFactorSignIn(
    FirebaseAuthMultiFactorException exception,
  ) async {
    final resolver = exception.resolver;
    final generation = ++_mfaAttemptGeneration;
    final expectedEmail = _email.text.trim();
    final elapsed = Stopwatch()..start();
    bool stillCurrent() => mounted &&
        generation == _mfaAttemptGeneration &&
        _auth.currentUser == null &&
        _email.text.trim() == expectedEmail &&
        elapsed.elapsed < const Duration(minutes: 2);
    try {
      if (!stillCurrent()) return;
      // Prefer TOTP over SMS when both are enrolled.
      final totpHints = resolver.hints.whereType<TotpMultiFactorInfo>();
      final totpHint = totpHints.isEmpty ? null : totpHints.first;
      if (totpHint != null) {
        final code = await _requestSecondFactorCode(
          title: _tr(ar: 'التحقق بخطوتين', en: 'Two-step verification', es: 'Verificación en dos pasos', fr: 'Vérification en deux étapes'),
          instruction: _tr(ar: 'افتح تطبيق المصادقة الذي ربطته بحسابك وأدخل الرمز الحالي.', en: 'Open your linked authenticator app and enter the current code.', es: 'Abre la aplicación de autenticación vinculada e introduce el código actual.', fr: 'Ouvrez l’application d’authentification associée et saisissez le code actuel.'),
        );
        if (code == null || !stillCurrent()) {
          if (mounted) setState(() => _message = _tr(ar: 'أُلغيت خطوة التحقق؛ لم يكتمل تسجيل الدخول.', en: 'Verification was cancelled; sign-in was not completed.', es: 'Se canceló la verificación; no se completó el inicio de sesión.', fr: 'La vérification a été annulée ; la connexion n’a pas été terminée.'));
          return;
        }
        final assertion = await TotpMultiFactorGenerator.getAssertionForSignIn(
          totpHint.uid,
          code,
        );
        if (!stillCurrent()) return;
        await resolver.resolveSignIn(assertion);
        return;
      }

      // SMS sending requires a verified provider capability and explicit cost
      // approval. Neither is active in this release. Do not send an SMS or
      // silently downgrade an already MFA-protected account to first factor.
      if (resolver.hints.whereType<PhoneMultiFactorInfo>().isNotEmpty) {
        if (mounted) setState(() => _message = _tr(ar: 'التحقق عبر الرسائل النصية غير متاح حالياً. لا يمكن تجاوز العامل الثاني.', en: 'SMS verification is currently unavailable. The second factor cannot be bypassed.', es: 'La verificación por SMS no está disponible actualmente. No se puede omitir el segundo factor.', fr: 'La vérification par SMS est actuellement indisponible. Le second facteur ne peut pas être contourné.'));
        return;
      }

      if (mounted) {
        setState(() => _message =
            _tr(ar: 'حسابك يتطلب عاملاً ثانياً غير مدعوم في هذه النسخة. لا يمكن تجاوز التحقق؛ تواصل مع مالك المنصة لاستعادة وسيلة MFA المعتمدة.', en: 'Your account requires a second factor that this version does not support. Verification cannot be bypassed; contact the platform owner to restore an approved MFA method.', es: 'Tu cuenta requiere un segundo factor no compatible con esta versión. No se puede omitir la verificación; contacta con el propietario de la plataforma para restablecer un método MFA aprobado.', fr: 'Votre compte exige un second facteur non pris en charge par cette version. La vérification ne peut pas être contournée ; contactez le propriétaire de la plateforme pour rétablir une méthode MFA approuvée.'));
      }
    } catch (_) {
      if (mounted) setState(() => _message = _tr(ar: 'تعذر إكمال التحقق بخطوتين. لم يتم تجاوز حماية الحساب.', en: 'Two-step verification could not be completed. Account protection was not bypassed.', es: 'No se pudo completar la verificación en dos pasos. No se eludió la protección de la cuenta.', fr: 'La vérification en deux étapes n’a pas pu être terminée. La protection du compte n’a pas été contournée.'));
    } finally {
      elapsed.stop();
      if (generation == _mfaAttemptGeneration) _mfaAttemptGeneration++;
    }
  }

  Future<void> _submit() async {
    if (Theme.of(context).platform == TargetPlatform.android || Theme.of(context).platform == TargetPlatform.iOS) return;
    final form = _formKey.currentState;
    if (_busy || form == null || !form.validate()) return;
    if (_register) {
      final accepted = await _confirmPrivacyBeforeRegistration();
      if (accepted != true || !mounted) return;
    }
    setState(() { _busy = true; _message = null; });
    try {
      if (kIsWeb) {
        await FirebaseAuth.instance.setPersistence(
          _rememberMe ? Persistence.LOCAL : Persistence.SESSION,
        );
      }
      if (_register) {
        final result = await _auth.signUpWithEmail(email: _email.text, password: _password.text);
        await result.user?.sendEmailVerification();
        try {
          final locale = Localizations.localeOf(context).languageCode;
          await FirebaseFunctions.instance
              .httpsCallable('recordPrivacyAcknowledgement')
              .call({
            'policyVersion': x_moodPrivacyPolicyVersion,
            'policyHash': x_moodPrivacyPolicyHash,
            'locale': ['ar', 'en', 'fr', 'es'].contains(locale) ? locale : 'ar',
            'actorType': 'member',
            'appVersion': x_moodAppVersion,
          });
        } catch (_) {
          // Keep the newly-created session alive. AuthGate will show the
          // verification screen, then the privacy-acknowledgement gate if the
          // acknowledgement call needs to be retried. Signing out here made
          // the user lose the in-app verification continuation.
          if (mounted) setState(() {
            _register = false;
            _message = _tr(ar: 'تم إنشاء الحساب وإرسال رسالة التحقق، لكن تعذر حفظ إقرار الخصوصية الآن. أكّد بريدك أولاً؛ ستظهر لك خطوة إقرار الخصوصية قبل دخول المنصة.', en: 'Your account was created and a verification email was sent, but the privacy acknowledgement could not be saved. Verify your email first; the acknowledgement step will appear before platform access.', es: 'Se creó tu cuenta y se envió un correo de verificación, pero no se pudo guardar el acuse de privacidad. Verifica tu correo primero; el paso de aceptación aparecerá antes de acceder a la plataforma.', fr: 'Votre compte a été créé et un e-mail de vérification a été envoyé, mais l’accusé de confidentialité n’a pas pu être enregistré. Vérifiez d’abord votre adresse ; l’étape de confirmation apparaîtra avant l’accès à la plateforme.');
          });
          return;
        }
        // Do not sign out after registration. The AuthGate keeps this session
        // on the verification screen and reloads it when the user returns.
        if (mounted) setState(() {
          _register = false;
          _message = _tr(ar: 'تم إنشاء الحساب وحفظ إقرار الخصوصية. افتح رسالة التحقق ثم ارجع إلى X-MOOD PLATFORM واضغط «لقد تحققت، تحديث الحالة».', en: 'Your account was created and the privacy acknowledgement saved. Open the verification email, return to X-MOOD PLATFORM, and select “I have verified; refresh status”.', es: 'Se creó tu cuenta y se guardó el acuse de privacidad. Abre el correo de verificación, vuelve a X-MOOD PLATFORM y selecciona «Ya verifiqué; actualizar estado».', fr: 'Votre compte a été créé et l’accusé de confidentialité enregistré. Ouvrez l’e-mail de vérification, revenez à X-MOOD PLATFORM et sélectionnez « J’ai vérifié ; actualiser le statut ».');
        });
      } else {
        try {
          final result = await _auth.signInWithEmail(email: _email.text, password: _password.text);
          await result.user?.reload();
          final refreshedUser = _auth.currentUser;
          if (refreshedUser == null || !refreshedUser.emailVerified) {
            // Keep the authenticated session so AuthGate can offer the
            // in-app resend/refresh verification actions instead of forcing
            // the user through another sign-in attempt.
            if (mounted) setState(() => _message = _tr(ar: 'تم تسجيل الدخول، لكن البريد لم يظهر مؤكداً بعد. افتح رسالة التحقق ثم اضغط «لقد تحققت، تحديث الحالة».', en: 'You are signed in, but your email is not verified yet. Open the verification email, then select “I have verified; refresh status”.', es: 'Has iniciado sesión, pero tu correo aún no está verificado. Abre el correo de verificación y selecciona «Ya verifiqué; actualizar estado».', fr: 'Vous êtes connecté, mais votre adresse e-mail n’est pas encore vérifiée. Ouvrez l’e-mail de vérification, puis sélectionnez « J’ai vérifié ; actualiser le statut ».'));
          }
        } on FirebaseAuthMultiFactorException catch (error) {
          await _resolveMultiFactorSignIn(error);
        }
      }
    } on FirebaseAuthException catch (e) {
      if (mounted) setState(() => _message = _friendlyError(e));
    } catch (_) {
      if (mounted) setState(() => _message = _tr(ar: 'تعذر إكمال العملية. تحقق من الاتصال وحاول مجدداً.', en: 'The operation could not be completed. Check your connection and try again.', es: 'No se pudo completar la operación. Comprueba tu conexión e inténtalo de nuevo.', fr: 'L’opération n’a pas pu être terminée. Vérifiez votre connexion et réessayez.'));
    } finally {
      if (mounted) {
        _password.clear();
        setState(() => _busy = false);
      }
    }
  }

  Future<void> _continueAsGuest() async {
    if (_busy) return;
    setState(() { _busy = true; _message = null; });
    try {
      if (kIsWeb) {
        await FirebaseAuth.instance.setPersistence(Persistence.SESSION);
      }
      await _auth.signInAsGuest();
    } on FirebaseAuthException catch (error) {
      if (mounted) setState(() => _message = _friendlyError(error));
    } catch (_) {
      if (mounted) setState(() => _message = _tr(ar: 'تعذر بدء جلسة الضيف. تحقق من الاتصال وإعدادات المصادقة.', en: 'The guest session could not start. Check your connection and authentication settings.', es: 'No se pudo iniciar la sesión de invitado. Comprueba la conexión y la configuración de autenticación.', fr: 'La session invité n’a pas pu démarrer. Vérifiez la connexion et les paramètres d’authentification.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _friendlyError(FirebaseAuthException e) {
    switch (e.code) {
      case 'email-already-in-use': return _tr(ar: 'هذا البريد مرتبط بحساب موجود.', en: 'This email is already associated with an account.', es: 'Este correo ya está asociado a una cuenta.', fr: 'Cette adresse e-mail est déjà associée à un compte.');
      case 'invalid-email': return _tr(ar: 'صيغة البريد الإلكتروني غير صحيحة.', en: 'The email address is invalid.', es: 'El formato del correo electrónico no es válido.', fr: 'Le format de l’adresse e-mail est invalide.');
      case 'weak-password': return _tr(ar: 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.', en: 'The password is weak. Use at least 8 characters.', es: 'La contraseña es débil. Usa al menos 8 caracteres.', fr: 'Le mot de passe est faible. Utilisez au moins 8 caractères.');
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential': return _tr(ar: 'بيانات الدخول غير صحيحة.', en: 'The sign-in details are incorrect.', es: 'Los datos de acceso son incorrectos.', fr: 'Les identifiants de connexion sont incorrects.');
      case 'too-many-requests': return _tr(ar: 'محاولات كثيرة. انتظر قليلاً ثم حاول.', en: 'Too many attempts. Wait a moment and try again.', es: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.', fr: 'Trop de tentatives. Attendez un instant puis réessayez.');
      case 'network-request-failed': return _tr(ar: 'تعذر الاتصال. تحقق من الإنترنت.', en: 'Connection failed. Check your internet access.', es: 'No se pudo conectar. Comprueba tu conexión a Internet.', fr: 'Connexion impossible. Vérifiez votre accès à Internet.');
      case 'operation-not-allowed':
        return _tr(ar: 'طريقة الدخول هذه غير مفعّلة في إعدادات Firebase لهذا المشروع. أبلغ فريق التطوير برمز: operation-not-allowed.', en: 'This sign-in method is not enabled in this project’s Firebase settings. Contact the development team with code: operation-not-allowed.', es: 'Este método de acceso no está habilitado en Firebase para este proyecto. Contacta con el equipo de desarrollo e indica el código: operation-not-allowed.', fr: 'Cette méthode de connexion n’est pas activée dans les paramètres Firebase de ce projet. Contactez l’équipe de développement avec le code : operation-not-allowed.');
      case 'app-not-authorized':
      case 'unauthorized-domain':
        return _tr(ar: 'إعدادات اعتماد التطبيق أو النطاق غير مكتملة في Firebase. أبلغ فريق التطوير برمز: ${e.code}.', en: 'Firebase app authorization or domain settings are incomplete. Contact the development team with code: ${e.code}.', es: 'La autorización de la aplicación o la configuración del dominio en Firebase está incompleta. Contacta con el equipo de desarrollo e indica el código: ${e.code}.', fr: 'L’autorisation de l’application ou la configuration du domaine dans Firebase est incomplète. Contactez l’équipe de développement avec le code : ${e.code}.');
      case 'account-exists-with-different-credential':
        return _tr(ar: 'هذا البريد مرتبط بطريقة دخول أخرى. استخدم طريقة الدخول الأصلية أو استعادة الحساب.', en: 'This email is linked to another sign-in method. Use the original method or recover your account.', es: 'Este correo está vinculado a otro método de acceso. Usa el método original o recupera tu cuenta.', fr: 'Cette adresse e-mail est associée à une autre méthode de connexion. Utilisez la méthode d’origine ou récupérez votre compte.');
      default: return _tr(ar: 'تعذر إكمال العملية (${e.code}).', en: 'The operation could not be completed (${e.code}).', es: 'No se pudo completar la operación (${e.code}).', fr: 'L’opération n’a pas pu être terminée (${e.code}).');
    }
  }

  Future<void> _resetPassword() async {
    if (Theme.of(context).platform == TargetPlatform.android || Theme.of(context).platform == TargetPlatform.iOS) return;
    final email = _email.text.trim();
    if (!email.contains('@')) {
      setState(() => _message = _tr(ar: 'اكتب بريدك الإلكتروني أولاً.', en: 'Enter your email address first.', es: 'Introduce primero tu correo electrónico.', fr: 'Saisissez d’abord votre adresse e-mail.'));
      return;
    }
    setState(() { _busy = true; _message = null; });
    try {
      await _auth.sendPasswordResetEmail(email);
      if (mounted) setState(() => _message = _tr(ar: 'إذا كان البريد مسجلاً، فستصلك رسالة لإعادة تعيين كلمة المرور.', en: 'If the address is registered, you will receive a password reset email.', es: 'Si la dirección está registrada, recibirás un correo para restablecer la contraseña.', fr: 'Si cette adresse est enregistrée, vous recevrez un e-mail de réinitialisation du mot de passe.'));
    } on FirebaseAuthException catch (e) {
      if (mounted) setState(() => _message = _friendlyError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _showPrivacyNotice() async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_tr(ar: 'إشعار خصوصية X-MOOD PLATFORM', en: 'X-MOOD PLATFORM privacy notice', es: 'Aviso de privacidad de X-MOOD PLATFORM', fr: 'Avis de confidentialité X-MOOD PLATFORM')), 
        content: SizedBox(
          width: 560,
          child: SingleChildScrollView(
            child: SelectableText(
              'الإصدار $x_moodPrivacyPolicyVersion\n\n$x_moodPrivacyNoticeArabic',
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: Text(_tr(ar: 'إغلاق', en: 'Close', es: 'Cerrar', fr: 'Fermer')), 
          ),
        ],
      ),
    );
  }

  void _showPreAuthAccessNotice({
    required String ar,
    required String en,
    required String es,
    required String fr,
  }) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(_tr(ar: ar, en: en, es: es, fr: fr))),
    );
  }

  Future<void> _scrollTo(GlobalKey key) async {
    final target = key.currentContext;
    if (target == null) return;
    await Scrollable.ensureVisible(target, duration: const Duration(milliseconds: 320), curve: Curves.easeInOut, alignment: 0.12);
  }

  Future<void> _showCommunityEntry() async {
    final continueAsGuest = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_tr(ar: 'استكشف المجتمع', en: 'Explore the community', es: 'Explora la comunidad', fr: 'Explorer la communauté')),
        content: Text(_tr(
          ar: 'يمكنك الدخول كضيف إلى المساحات المتاحة للضيوف، أو تسجيل الدخول للوصول إلى المساحات المرتبطة بحسابك.',
          en: 'Continue as a guest to enter guest-enabled spaces, or sign in to access spaces linked to your account.',
          es: 'Continúa como invitado para acceder a los espacios habilitados, o inicia sesión para acceder a los espacios de tu cuenta.',
          fr: 'Continuez en invité pour accéder aux espaces autorisés, ou connectez-vous pour accéder aux espaces liés à votre compte.',
        )),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(_tr(ar: 'تسجيل الدخول', en: 'Sign in', es: 'Iniciar sesión', fr: 'Se connecter'))),
          FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(_tr(ar: 'الدخول كضيف', en: 'Continue as guest', es: 'Entrar como invitado', fr: 'Continuer en invité'))),
        ],
      ),
    );
    if (!mounted) return;
    if (continueAsGuest == true) {
      await _continueAsGuest();
    } else if (continueAsGuest == false) {
      await _scrollTo(_loginCardKey);
    }
  }

  Widget _preAuthNavButton({
    required IconData icon,
    required String label,
    required VoidCallback? onPressed,
    required bool isLight,
    bool selected = false,
  }) {
    final foreground = isLight ? const Color(0xFF123B63) : Colors.white;
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 3),
      child: TextButton.icon(
        onPressed: onPressed,
        icon: Icon(icon, size: 18),
        label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis,
          textDirection: AppLanguageService.isRtl() ? TextDirection.rtl : TextDirection.ltr),
        style: TextButton.styleFrom(
          foregroundColor: foreground,
          backgroundColor: selected ? (isLight ? const Color(0xFFDBF1FF) : const Color(0xFF126CDE)) : Colors.transparent,
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 9),
          minimumSize: const Size(0, 42),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
        ),
      ),
    );
  }

  Widget _buildPreAuthNavigationBar({required bool isLight}) {
    final handheldWeb = kIsWeb &&
        (Theme.of(context).platform == TargetPlatform.android ||
            Theme.of(context).platform == TargetPlatform.iOS);
    if (handheldWeb) {
      final foreground = isLight ? const Color(0xFF123B63) : Colors.white;
      Widget compactAction({
        required String tooltip,
        required IconData icon,
        required VoidCallback onPressed,
      }) => IconButton(
        tooltip: tooltip,
        visualDensity: VisualDensity.compact,
        constraints: const BoxConstraints(minWidth: 42, minHeight: 42),
        onPressed: onPressed,
        icon: Icon(icon, color: foreground, size: 21),
      );
      return Container(
        decoration: BoxDecoration(
          color: isLight ? const Color(0xF4FFFFFF) : const Color(0xE6101F35),
          border: Border(bottom: BorderSide(
            color: isLight ? const Color(0x8876BFEF) : const Color(0x6676D9FF),
          )),
        ),
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
            child: Wrap(
              alignment: WrapAlignment.spaceEvenly,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const ThemeSwitcherButton(),
                compactAction(
                  tooltip: _tr(ar: 'الرئيسية', en: 'Home', es: 'Inicio', fr: 'Accueil'),
                  icon: Icons.home_rounded,
                  onPressed: () => _landingScrollController.animateTo(
                    0, duration: const Duration(milliseconds: 300),
                    curve: Curves.easeInOut,
                  ),
                ),
                compactAction(
                  tooltip: _tr(ar: 'الغرف العامة والخاصة', en: 'Public & Private Rooms', es: 'Salas públicas y privadas', fr: 'Salons publics et privés'),
                  icon: Icons.meeting_room_outlined,
                  onPressed: _showCommunityEntry,
                ),
                compactAction(
                  tooltip: 'Media Workspace',
                  icon: Icons.perm_media_outlined,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'مساحة العمل الإعلامي تتطلب تسجيل الدخول والصلاحية المناسبة.',
                    en: 'Media Workspace requires sign-in and the appropriate permission.',
                    es: 'Media Workspace requiere iniciar sesión y el permiso adecuado.',
                    fr: 'Media Workspace nécessite une connexion et l’autorisation appropriée.',
                  ),
                ),
                compactAction(
                  tooltip: 'Ads',
                  icon: Icons.campaign_outlined,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'مركز الإعلانات يتطلب حساباً وصلاحية معلن معتمدة.',
                    en: 'Advertising requires an account and approved advertiser permission.',
                    es: 'La publicidad requiere una cuenta y permiso de anunciante aprobado.',
                    fr: 'La publicité nécessite un compte et une autorisation annonceur approuvée.',
                  ),
                ),
                compactAction(
                  tooltip: _tr(ar: 'المتاجر الخاصة والاقتصاد', en: 'Private Stores & Economy', es: 'Tiendas privadas y economía', fr: 'Boutiques privées et économie'),
                  icon: Icons.account_balance_wallet_outlined,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'تسجيل الدخول مطلوب للوصول إلى المتجر والمحفظة والاقتصاد.',
                    en: 'Sign in to access the store, wallet and economy.',
                    es: 'Inicia sesión para acceder a la tienda, la cartera y la economía.',
                    fr: 'Connectez-vous pour accéder à la boutique, au portefeuille et à l’économie.',
                  ),
                ),
                compactAction(
                  tooltip: _tr(ar: 'الملف الشخصي', en: 'Profile', es: 'Perfil', fr: 'Profil'),
                  icon: Icons.person_outline,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'سجّل الدخول لفتح ملفك الشخصي.',
                    en: 'Sign in to open your profile.',
                    es: 'Inicia sesión para abrir tu perfil.',
                    fr: 'Connectez-vous pour ouvrir votre profil.',
                  ),
                ),
                compactAction(
                  tooltip: _tr(ar: 'المحادثات', en: 'Chats', es: 'Chats', fr: 'Discussions'),
                  icon: Icons.chat_bubble_outline,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'سجّل الدخول لفتح محادثاتك.',
                    en: 'Sign in to open your chats.',
                    es: 'Inicia sesión para abrir tus chats.',
                    fr: 'Connectez-vous pour ouvrir vos discussions.',
                  ),
                ),
                compactAction(
                  tooltip: _tr(ar: 'الإشعارات', en: 'Notifications', es: 'Notificaciones', fr: 'Notifications'),
                  icon: Icons.notifications_none_outlined,
                  onPressed: () => _showPreAuthAccessNotice(
                    ar: 'سجّل الدخول لعرض إشعاراتك.',
                    en: 'Sign in to view your notifications.',
                    es: 'Inicia sesión para ver tus notificaciones.',
                    fr: 'Connectez-vous pour voir vos notifications.',
                  ),
                ),
                const LanguageSwitcherButton(),
              ],
            ),
          ),
        ),
      );
    }
    final foreground = isLight ? const Color(0xFF123B63) : Colors.white;
    final separator = Container(
      width: 1, height: 28,
      margin: const EdgeInsets.symmetric(horizontal: 3),
      color: isLight ? const Color(0x8876BFEF) : const Color(0x6676D9FF),
    );
    return Container(
      decoration: BoxDecoration(
        color: isLight ? const Color(0xF4FFFFFF) : const Color(0xE6101F35),
        border: Border(bottom: BorderSide(color: isLight ? const Color(0x8876BFEF) : const Color(0x6676D9FF))),
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 12, offset: Offset(0, 4))],
      ),
      child: SafeArea(
        bottom: false,
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          child: Directionality(
            textDirection: TextDirection.ltr,
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              const ThemeSwitcherButton(), separator,
              _preAuthNavButton(icon: Icons.home_rounded,
                label: _tr(ar: 'الرئيسية', en: 'Home', es: 'Inicio', fr: 'Accueil'),
                onPressed: () => _landingScrollController.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeInOut),
                isLight: isLight, selected: true),
              separator,
              _preAuthNavButton(icon: Icons.meeting_room_outlined,
                label: _tr(ar: 'الغرف العامة والخاصة', en: 'Public & Private Rooms', es: 'Salas públicas y privadas', fr: 'Salons publics et privés'),
                onPressed: _showCommunityEntry, isLight: isLight),
              separator,
              _preAuthNavButton(icon: Icons.perm_media_outlined,
                label: 'Media Workspace',
                onPressed: () => _showPreAuthAccessNotice(
                  ar: 'مساحة العمل الإعلامي تتطلب تسجيل الدخول والصلاحية المناسبة.',
                  en: 'Media Workspace requires sign-in and the appropriate permission.',
                  es: 'Media Workspace requiere iniciar sesión y el permiso adecuado.',
                  fr: 'Media Workspace nécessite une connexion et l’autorisation appropriée.',
                ), isLight: isLight),
              separator,
              _preAuthNavButton(icon: Icons.campaign_outlined,
                label: 'Ads',
                onPressed: () => _showPreAuthAccessNotice(
                  ar: 'مركز الإعلانات يتطلب حساباً وصلاحية معلن معتمدة.',
                  en: 'Advertising requires an account and approved advertiser permission.',
                  es: 'La publicidad requiere una cuenta y permiso de anunciante aprobado.',
                  fr: 'La publicité nécessite un compte et une autorisation annonceur approuvée.',
                ), isLight: isLight),
              _preAuthNavButton(icon: Icons.account_balance_wallet_outlined,
                label: _tr(ar: 'المتاجر الخاصة والاقتصاد', en: 'Private Stores & Economy', es: 'Tiendas privadas y economía', fr: 'Boutiques privées et économie'),
                onPressed: () => _showPreAuthAccessNotice(
                  ar: 'تسجيل الدخول مطلوب للوصول إلى المتجر والمحفظة والاقتصاد.',
                  en: 'Sign in to access the store, wallet and economy.',
                  es: 'Inicia sesión para acceder a la tienda, la cartera y la economía.',
                  fr: 'Connectez-vous pour accéder à la boutique, au portefeuille et à l’économie.',
                ), isLight: isLight),
              separator,
              Tooltip(message: _tr(ar: 'الملف الشخصي — يتطلب تسجيل الدخول', en: 'Profile — sign-in required', es: 'Perfil — requiere iniciar sesión', fr: 'Profil — connexion requise'),
                child: IconButton(onPressed: () => _showPreAuthAccessNotice(
                  ar: 'سجّل الدخول لفتح ملفك الشخصي.', en: 'Sign in to open your profile.',
                  es: 'Inicia sesión para abrir tu perfil.', fr: 'Connectez-vous pour ouvrir votre profil.',
                ), icon: Icon(Icons.person_outline, color: foreground))),
              Tooltip(message: _tr(ar: 'المحادثات — يتطلب تسجيل الدخول', en: 'Chats — sign-in required', es: 'Chats — requiere iniciar sesión', fr: 'Discussions — connexion requise'),
                child: IconButton(onPressed: () => _showPreAuthAccessNotice(
                  ar: 'سجّل الدخول لفتح محادثاتك.', en: 'Sign in to open your chats.',
                  es: 'Inicia sesión para abrir tus chats.', fr: 'Connectez-vous pour ouvrir vos discussions.',
                ), icon: Icon(Icons.chat_bubble_outline, color: foreground))),
              Tooltip(message: _tr(ar: 'الإشعارات — يتطلب تسجيل الدخول', en: 'Notifications — sign-in required', es: 'Notificaciones — requiere iniciar sesión', fr: 'Notifications — connexion requise'),
                child: IconButton(onPressed: () => _showPreAuthAccessNotice(
                  ar: 'سجّل الدخول لعرض إشعاراتك.', en: 'Sign in to view your notifications.',
                  es: 'Inicia sesión para ver tus notificaciones.', fr: 'Connectez-vous pour voir vos notifications.',
                ), icon: Icon(Icons.notifications_none_outlined, color: foreground))),
              _preAuthNavButton(
                icon: Icons.logout,
                label: _tr(ar: 'تسجيل الخروج', en: 'Log Out', es: 'Cerrar sesión', fr: 'Déconnexion'),
                onPressed: null,
                isLight: isLight,
              ),
              separator,
              const LanguageSwitcherButton(),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _buildHeroIntro({
    required bool isLight,
    required bool handheldPlatform,
  }) {
    final brandColor = isLight ? const Color(0xFF123B78) : Colors.white;
    final veryNarrowHandheld = handheldPlatform &&
        MediaQuery.sizeOf(context).width < 280;
    return Padding(
      padding: EdgeInsetsDirectional.fromSTEB(
        handheldPlatform ? 8 : 12,
        handheldPlatform ? 4 : 12,
        handheldPlatform ? 8 : 12,
        handheldPlatform ? 7 : 18,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          PlatformBrandLockup(
            prominent: !handheldPlatform,
            lightForeground: !isLight,
            alignment: MainAxisAlignment.center,
          ),
          SizedBox(height: handheldPlatform ? 6 : 10),
          PlatformBrandTagline(
            textAlign: TextAlign.center,
            style: TextStyle(
              color: brandColor,
              fontSize: veryNarrowHandheld ? 11 : (handheldPlatform ? 14 : 22),
              height: veryNarrowHandheld ? 1.15 : (handheldPlatform ? 1.2 : 1.35),
              fontWeight: FontWeight.w800,
              shadows: isLight
                  ? const [
                      Shadow(color: Color(0x99FFFFFF), blurRadius: 8),
                      Shadow(color: Color(0x667A27C8), blurRadius: 10),
                    ]
                  : const [Shadow(color: Color(0xCC000000), blurRadius: 14)],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLandingMarketingBar({required bool isLight}) {
    final handheldWeb = kIsWeb &&
        (Theme.of(context).platform == TargetPlatform.android ||
            Theme.of(context).platform == TargetPlatform.iOS);
    final foreground = isLight ? const Color(0xFF173B63) : Colors.white;
    final benefits = <(IconData, String)>[
      (Icons.verified_user_outlined, _tr(ar: 'أمان وخصوصية عالية', en: 'High Security & Privacy', es: 'Alta seguridad y privacidad', fr: 'Sécurité et confidentialité élevées')),
      (Icons.bolt, _tr(ar: 'تواصل فوري وآمن', en: 'Instant & Secure Communication', es: 'Comunicación instantánea y segura', fr: 'Communication instantanée et sécurisée')),
      (Icons.groups_2_outlined, _tr(ar: 'مجتمع عالمي متنوع', en: 'A Diverse Global Community', es: 'Una comunidad global y diversa', fr: 'Une communauté mondiale et diversifiée')),
      (Icons.account_balance_wallet_outlined, _tr(ar: 'اقتصاد رقمي متكامل', en: 'A Fully Integrated Digital Economy', es: 'Una economía digital totalmente integrada', fr: 'Une économie numérique entièrement intégrée')),
      (Icons.all_inclusive, _tr(ar: 'مزايا استثنائية وتجربة مميزة', en: 'Unique Features & Exceptional Experience', es: 'Funciones únicas y una experiencia excepcional', fr: 'Des fonctionnalités uniques et une expérience exceptionnelle')),
    ];
    return Container(
      key: _marketingStripKey,
      height: handheldWeb ? 58 : 76,
      decoration: BoxDecoration(
        color: isLight ? const Color(0xEAF5FBFF) : const Color(0xE6101F35),
        border: Border(
          top: BorderSide(
            color: isLight ? const Color(0x8876BFEF) : const Color(0x6676D9FF),
          ),
        ),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: handheldWeb ? 6 : 12, vertical: handheldWeb ? 6 : 10),
        child: Row(
          children: [
              for (var index = 0; index < benefits.length; index++) ...[
                if (index > 0)
                  Container(
                    width: 1,
                    height: 38,
                    margin: EdgeInsets.symmetric(horizontal: handheldWeb ? 7 : 12),
                    color: isLight ? const Color(0xFFB7D5EF) : const Color(0x6676D9FF),
                  ),
                SizedBox(
                  width: handheldWeb ? 172 : 220,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(benefits[index].$1, color: const Color(0xFFE0A800), size: handheldWeb ? 19 : 25),
                      SizedBox(width: handheldWeb ? 5 : 9),
                      Expanded(
                        child: Text(
                          benefits[index].$2,
                          textAlign: TextAlign.center,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: foreground,
                            fontWeight: FontWeight.w800,
                            fontSize: handheldWeb ? 10 : 12,
                            height: 1.2,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
          ],
        ),
      ),
    );
  }

  Widget _buildLoginCard({required bool isLight, required bool handheldPlatform}) {
    final foreground = isLight ? const Color(0xFF172E46) : const Color(0xFFF4F8FF);
    final muted = isLight ? const Color(0xFF526B82) : const Color(0xFFB7C7DA);
    final fieldFill = isLight ? const Color(0xFFF8FCFF) : const Color(0xFF172A42);
    final fieldBorder = isLight ? const Color(0xFFB7CCE0) : const Color(0xFF49627F);
    final panel = isLight ? const Color(0xF2FFFFFF) : const Color(0xED101B31);
    const gradient = LinearGradient(begin: Alignment.centerLeft, end: Alignment.centerRight,
      colors: [Color(0xFF00BDF2), Color(0xFF315CEB), Color(0xFFE82EAE)]);
    Widget gradientAction({required String label, required IconData icon, required VoidCallback? onTap, bool primary = false}) {
      return Opacity(
        opacity: onTap == null ? 0.58 : 1,
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(28),
            child: Ink(
              height: primary ? 52 : 46,
              decoration: BoxDecoration(
                gradient: gradient, borderRadius: BorderRadius.circular(28),
                border: Border.all(color: const Color(0xAAFFFFFF)),
                boxShadow: [BoxShadow(color: isLight ? const Color(0x667A42D7) : const Color(0x887D45FF), blurRadius: primary ? 18 : 13, spreadRadius: 1)],
              ),
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(icon, color: Colors.white, size: 21), const SizedBox(width: 10),
                Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w900))),
              ]),
            ),
          ),
        ),
      );
    }
    InputDecoration fieldDecoration({required String label, required IconData icon, Widget? suffix}) => InputDecoration(
      labelText: label, labelStyle: TextStyle(color: muted, fontWeight: FontWeight.w600),
      filled: true, fillColor: fieldFill,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide(color: fieldBorder)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide(color: fieldBorder)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: const BorderSide(color: Color(0xFF168BEE), width: 1.8)),
      prefixIcon: Icon(icon, color: const Color(0xFF168BEE)), suffixIcon: suffix,
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
    );
    // Mobile routes must not fall through to the desktop password form. The
    // real Google/Email Secure Link ceremonies are not accepted yet; show
    // their status, not a fake success or an unauthorized primary method.
    if (handheldPlatform) {
      return ConstrainedBox(
        key: _loginCardKey, constraints: const BoxConstraints(maxWidth: 390),
        child: Card(
          color: panel,
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(_tr(ar: 'تسجيل الدخول أو إنشاء الحساب', en: 'Sign in or create an account', es: 'Iniciar sesión o crear una cuenta', fr: 'Se connecter ou créer un compte'), textAlign: TextAlign.center, style: TextStyle(color: foreground, fontSize: 19, fontWeight: FontWeight.w900)),
              const SizedBox(height: 12),
              gradientAction(label: 'Google Sign-In', icon: Icons.login, onTap: null),
              const SizedBox(height: 8),
              gradientAction(label: 'Email Secure Link', icon: Icons.mail_outline, onTap: null),
              const SizedBox(height: 8),
              Text(_tr(ar: 'وسيلتا الدخول غير متاحتين حتى اكتمال التحقق من الربط الخادمي. لا يتم إنشاء حساب أو جلسة عضو.', en: 'These sign-in methods are unavailable until server integration is verified. No member account or session is created.', es: 'Estos métodos no están disponibles hasta verificar la integración del servidor. No se crea ninguna cuenta ni sesión de miembro.', fr: 'Ces modes sont indisponibles jusqu’à la vérification de l’intégration serveur. Aucun compte ni session de membre n’est créé.'), textAlign: TextAlign.center, style: TextStyle(color: foreground)),
              const SizedBox(height: 12),
              gradientAction(label: _tr(ar: 'الدخول كضيف', en: 'Continue as Guest', es: 'Ingresar como invitado', fr: 'Continuer en tant qu’invité'), icon: Icons.supervised_user_circle_outlined, onTap: _busy ? null : _continueAsGuest),
              const SizedBox(height: 10),
              MawddaAppDownloads(isLight: isLight),
              Wrap(alignment: WrapAlignment.center, children: [
                TextButton(onPressed: _showPrivacyNotice, child: Text(_tr(ar: 'الخصوصية', en: 'Privacy Policy', es: 'Privacidad', fr: 'Confidentialité'))),
                TextButton(onPressed: null, child: Text(_tr(ar: 'الشروط — بانتظار الاعتماد', en: 'Terms — pending approval', es: 'Términos — pendientes de aprobación', fr: 'Conditions — en attente d’approbation'))),
                TextButton(onPressed: null, child: Text(_tr(ar: 'الدعم — بانتظار التفعيل', en: 'Support — pending activation', es: 'Soporte — pendiente de activación', fr: 'Assistance — activation en attente'))),
              ]),
            ]),
          ),
        ),
      );
    }
    return ConstrainedBox(
      key: _loginCardKey, constraints: const BoxConstraints(maxWidth: 390),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Container(
          decoration: BoxDecoration(
            color: panel, borderRadius: BorderRadius.circular(28),
            border: Border.all(color: isLight ? const Color(0xCCFFFFFF) : const Color(0xFF6B83B6), width: 1.4),
            boxShadow: [
              const BoxShadow(color: Color(0x990A1A38), blurRadius: 34, offset: Offset(0, 18)),
              BoxShadow(color: isLight ? const Color(0x6676D9FF) : const Color(0x887C38D8), blurRadius: 22),
            ],
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 18, 18, 14),
            child: Form(
              key: _formKey,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  const Icon(Icons.person_pin, color: Color(0xFFE13BAF), size: 25), const SizedBox(width: 8),
                  Flexible(child: Text(
                    _register
                      ? _tr(ar: 'إنشاء حساب جديد', en: 'Create a new account', es: 'Crear una cuenta nueva', fr: 'Créer un nouveau compte')
                      : _tr(ar: 'تسجيل الدخول إلى حسابك', en: 'Log In to Your Account', es: 'Inicia sesión en tu cuenta', fr: 'Connectez-vous à votre compte'),
                    textAlign: TextAlign.center, style: TextStyle(color: foreground, fontSize: 19, fontWeight: FontWeight.w900))),
                ]),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _email, keyboardType: TextInputType.emailAddress,
                  autofillHints: const [AutofillHints.email], style: TextStyle(color: foreground),
                  decoration: fieldDecoration(label: _tr(ar: 'البريد الإلكتروني', en: 'Email Address', es: 'Correo electrónico', fr: 'Adresse e-mail'), icon: Icons.mail_outline),
                  validator: (value) {
                    final email = value?.trim() ?? '';
                    return email.contains('@') && !email.startsWith('@') && !email.endsWith('@') ? null
                      : _tr(ar: 'أدخل بريداً إلكترونياً صحيحاً', en: 'Enter a valid email address', es: 'Introduce una dirección de correo válida', fr: 'Saisissez une adresse e-mail valide');
                  },
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _password, obscureText: _obscure,
                  autofillHints: _register ? const [AutofillHints.newPassword] : const [AutofillHints.password],
                  style: TextStyle(color: foreground),
                  decoration: fieldDecoration(
                    label: _tr(ar: 'كلمة المرور', en: 'Password', es: 'Contraseña', fr: 'Mot de passe'),
                    icon: Icons.lock_outline,
                    suffix: IconButton(onPressed: () => setState(() => _obscure = !_obscure),
                      icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined, color: const Color(0xFF168BEE))),
                  ),
                  validator: (value) {
                    final password = value ?? '';
                    if (_register && password.length < 8) return _tr(ar: 'استخدم 8 أحرف على الأقل', en: 'Use at least 8 characters', es: 'Usa al menos 8 caracteres', fr: 'Utilisez au moins 8 caractères');
                    return password.isEmpty ? _tr(ar: 'أدخل كلمة المرور', en: 'Enter your password', es: 'Introduce tu contraseña', fr: 'Saisissez votre mot de passe') : null;
                  },
                ),
                if (!_register) ...[
                  const SizedBox(height: 4),
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 4,
                    runSpacing: 0,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Checkbox(
                            value: _rememberMe,
                            onChanged: _busy
                                ? null
                                : (value) => setState(
                                      () => _rememberMe = value == true,
                                    ),
                            activeColor: const Color(0xFF168BEE),
                            visualDensity: VisualDensity.compact,
                          ),
                          Text(
                            _tr(
                              ar: 'تذكرني',
                              en: 'Remember Me',
                              es: 'Recuérdame',
                              fr: 'Se souvenir de moi',
                            ),
                            style: TextStyle(
                              color: foreground,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                      TextButton(
                        onPressed: _busy ? null : _resetPassword,
                        child: Text(
                          _tr(
                            ar: 'نسيت كلمة المرور؟',
                            en: 'Forgot Your Password?',
                            es: '¿Olvidaste tu contraseña?',
                            fr: 'Mot de passe oublié ?',
                          ),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                if (_message != null) ...[
                  const SizedBox(height: 8),
                  Text(_message ?? '', textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFDC6B38), fontSize: 12)),
                ],
                const SizedBox(height: 8),
                gradientAction(
                  label: _register ? _tr(ar: 'إنشاء الحساب', en: 'Create Account', es: 'Crear cuenta', fr: 'Créer un compte')
                    : _tr(ar: 'الدخول الآمن', en: 'Secure Login', es: 'Iniciar sesión de forma segura', fr: 'Connexion sécurisée'),
                  icon: Icons.shield_outlined, onTap: _busy ? null : _submit, primary: true),
                const SizedBox(height: 7),
                Row(children: [
                  Expanded(child: Divider(color: fieldBorder)),
                  Padding(padding: const EdgeInsets.symmetric(horizontal: 10),
                    child: Text(_tr(ar: 'أو', en: 'Or', es: 'O', fr: 'Ou'), style: TextStyle(color: muted, fontWeight: FontWeight.w800))),
                  Expanded(child: Divider(color: fieldBorder)),
                ]),
                const SizedBox(height: 7),
                if (!_register) ...[
                  gradientAction(label: _tr(ar: 'إنشاء حساب جديد', en: 'Create a New Account', es: 'Crear una nueva cuenta', fr: 'Créer un nouveau compte'),
                    icon: Icons.person_add_alt_1, onTap: _busy ? null : () => setState(() { _register = true; _message = null; })),
                  const SizedBox(height: 8),
                  gradientAction(label: _tr(ar: 'الدخول كضيف', en: 'Continue as Guest', es: 'Ingresar como invitado', fr: 'Continuer en tant qu’invité'),
                    icon: Icons.supervised_user_circle_outlined, onTap: _busy ? null : _continueAsGuest),
                  const SizedBox(height: 10),
                  MawddaAppDownloads(isLight: isLight),
                ] else ...[
                  TextButton(onPressed: _busy ? null : () => setState(() { _register = false; _message = null; }),
                    child: Text(_tr(ar: 'لديك حساب؟ تسجيل الدخول', en: 'Already have an account? Sign in', es: '¿Ya tienes una cuenta? Inicia sesión', fr: 'Vous avez déjà un compte ? Connectez-vous'))),
                ],
                const SizedBox(height: 8),
                Wrap(alignment: WrapAlignment.center, spacing: 4, runSpacing: 0, children: [
                  TextButton(onPressed: _showPrivacyNotice, child: Text(_tr(ar: 'الخصوصية', en: 'Privacy Policy', es: 'Privacidad', fr: 'Confidentialité'))),
                  Tooltip(message: _tr(ar: 'لم تُعتمد الشروط القانونية بعد', en: 'Terms are not approved yet', es: 'Los términos aún no están aprobados', fr: 'Les conditions ne sont pas encore approuvées'),
                    child: TextButton(onPressed: null, child: Text(_tr(ar: 'الشروط — بانتظار الاعتماد', en: 'Terms — pending approval', es: 'Términos — pendientes de aprobación', fr: 'Conditions — en attente d’approbation')))),
                  Tooltip(message: _tr(ar: 'قناة الدعم الموثقة لم تُفعّل بعد', en: 'The verified support channel is not active yet', es: 'El canal de soporte verificado aún no está activo', fr: 'Le canal d’assistance vérifié n’est pas encore actif'),
                    child: TextButton(onPressed: null, child: Text(_tr(ar: 'الدعم — بانتظار التفعيل', en: 'Support — pending activation', es: 'Soporte — pendiente de activación', fr: 'Assistance — activation en attente')))),
                ]),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Locale>(
      valueListenable: AppLanguageService.currentLocale,
      builder: (context, locale, _) => ValueListenableBuilder<ThemeMode>(
        valueListenable: AppThemeService.currentMode,
        builder: (context, mode, _) {
        final isLight = mode == ThemeMode.light;
        final isArabic = locale.languageCode.toLowerCase() == 'ar';
        // Device class and viewport orientation are independent of the
        // browser's requested desktop CSS viewport. Android/iOS devices retain
        // a handheld composition in portrait, but may use the cinematic
        // two-column composition in landscape when real width is available.
        final handheldPlatform =
            Theme.of(context).platform == TargetPlatform.android ||
            Theme.of(context).platform == TargetPlatform.iOS;
        final heroAsset = isLight
            ? 'assets/landing_cinematic_hero.webp'
            : 'assets/file_000000006c9c8210a6de5d8d15df75c3.png';
        final handheldPortraitViewport = handheldPlatform &&
            MediaQuery.sizeOf(context).height >= MediaQuery.sizeOf(context).width;
        return Scaffold(
          backgroundColor: isLight ? const Color(0xFFBFE8FF) : const Color(0xFF071A2B),
          body: Stack(
            fit: StackFit.expand,
            children: [
              Transform.flip(
                flipX: !isArabic,
                child: Align(
                  alignment: Alignment.topCenter,
                  child: Image.asset(
                  key: const ValueKey('landing-cinematic-background'),
                  heroAsset,
                  width: handheldPortraitViewport
                      ? MediaQuery.sizeOf(context).width
                      : null,
                  fit: handheldPortraitViewport ? BoxFit.fitWidth : BoxFit.cover,
                  alignment: Alignment.topCenter,
                  errorBuilder: (context, error, stackTrace) => ColoredBox(
                    color: isLight ? const Color(0xFFBFE8FF) : const Color(0xFF071A2B),
                  ),
                  ),
                ),
              ),
              DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: isLight
                        ? const [Color(0x10071020), Color(0x080B1427), Color(0x22071020)]
                        : const [Color(0xD9071020), Color(0xA90B1427), Color(0xE6071020)],
                  ),
                ),
              ),
              SafeArea(
                child: Column(
                  children: [
                    _buildPreAuthNavigationBar(isLight: isLight),
                    Expanded(
                      child: LayoutBuilder(
                        builder: (context, constraints) {
                          final handheldPortrait = handheldPlatform &&
                              constraints.maxHeight >= constraints.maxWidth;
                          final wide = handheldPlatform
                               ? (!handheldPortrait && constraints.maxWidth >= 780)
                               : constraints.maxWidth >= 980;
                           final compactHandheldWide = handheldPlatform && wide;
                          final hero = _buildHeroIntro(
                            isLight: isLight,
                            handheldPlatform: handheldPlatform,
                          );
                          final loginCard = _buildLoginCard(isLight: isLight, handheldPlatform: handheldPlatform);
                          return SingleChildScrollView(
                            controller: _landingScrollController,
                            padding: EdgeInsets.symmetric(
                              horizontal: compactHandheldWide ? 8 : (wide ? 36 : 16),
                              vertical: 20,
                            ),
                            child: ConstrainedBox(
                              constraints: BoxConstraints(
                                minHeight: constraints.maxHeight - 40,
                              ),
                              child: wide
                                  ? Directionality(
                                      // Keep the visual columns independent of the
                                      // localized text direction. Arabic places the
                                      // account/services panel on the right; LTR
                                      // languages place it on the left.
                                      textDirection: TextDirection.ltr,
                                      child: Row(
                                        crossAxisAlignment: CrossAxisAlignment.center,
                                        children: isArabic
                                            ? [
                                                Expanded(
                                                  flex: compactHandheldWide ? 1 : 7,
                                                  child: Directionality(
                                                    textDirection: TextDirection.rtl,
                                                    child: hero,
                                                  ),
                                                ),
                                                SizedBox(width: compactHandheldWide ? 12 : 28),
                                                Expanded(
                                                  flex: compactHandheldWide ? 1 : 3,
                                                  child: Align(
                                                    alignment: Alignment.centerRight,
                                                    child: Directionality(
                                                      textDirection: TextDirection.rtl,
                                                      child: loginCard,
                                                    ),
                                                  ),
                                                ),
                                              ]
                                            : [
                                                Expanded(
                                                  flex: compactHandheldWide ? 1 : 3,
                                                  child: Align(
                                                    alignment: Alignment.centerLeft,
                                                    child: Directionality(
                                                      textDirection: TextDirection.ltr,
                                                      child: loginCard,
                                                    ),
                                                  ),
                                                ),
                                                const SizedBox(width: 28),
                                                Expanded(
                                                  flex: compactHandheldWide ? 1 : 7,
                                                  child: Directionality(
                                                    textDirection: TextDirection.ltr,
                                                    child: hero,
                                                  ),
                                                ),
                                              ],
                                      ),
                                    )
                                  : Column(
                                      mainAxisAlignment: MainAxisAlignment.start,
                                      crossAxisAlignment: CrossAxisAlignment.stretch,
                                      children: [
                                        if (handheldPortrait)
                                          SizedBox(height: 190, child: hero)
                                        else
                                          Directionality(
                                            textDirection: isArabic
                                                ? TextDirection.rtl
                                                : TextDirection.ltr,
                                            child: hero,
                                          ),
                                        SizedBox(height: handheldPortrait ? 4 : 10),
                                        Center(
                                          child: SizedBox(
                                            width: constraints.maxWidth < 430
                                                ? constraints.maxWidth
                                                : 430,
                                            child: Directionality(
                                              textDirection: isArabic
                                                  ? TextDirection.rtl
                                                  : TextDirection.ltr,
                                              child: loginCard,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                            ),
                          );
                        },
                      ),
                    ),
                    _buildLandingMarketingBar(isLight: isLight),
                  ],
                ),
              ),
            ],
          ),
        );
        },
      ),
    );
  }
}
