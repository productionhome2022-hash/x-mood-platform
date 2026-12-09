import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import '../services/auth_service.dart';
import '../privacy_policy.dart';
import '../widgets/x_mood_app_downloads.dart';
import '../widgets/platform_brand_lockup.dart';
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
  String? _message;

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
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
                  child: const Text(
                    'تنبيه: هذه نسخة تقنية أولية وليست السياسة القانونية النهائية. لا يُعتمد التسجيل العام قبل استكمال السياسة ومراجعتها قانونياً.',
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
                  title: const Text('قرأت إشعار الخصوصية وأقر بالاطلاع على هذا الإصدار.'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('رفض وإلغاء التسجيل'),
            ),
            FilledButton(
              onPressed: accepted ? () => Navigator.pop(dialogContext, true) : null,
              child: const Text('أوافق وأتابع'),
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
    final code = await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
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
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(
                labelText: 'رمز التحقق المكوّن من 6 أرقام',
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('إلغاء'),
          ),
          FilledButton(
            onPressed: () {
              final value = controller.text.trim();
              if (value.length == 6 && int.tryParse(value) != null) {
                Navigator.pop(dialogContext, value);
              }
            },
            child: const Text('تأكيد الدخول'),
          ),
        ],
      ),
    );
    controller.dispose();
    return code;
  }

  Future<void> _resolveMultiFactorSignIn(
    FirebaseAuthMultiFactorException exception,
  ) async {
    final resolver = exception.resolver;
    try {
      // Prefer TOTP over SMS when both are enrolled.
      final totpHints = resolver.hints.whereType<TotpMultiFactorInfo>();
      final totpHint = totpHints.isEmpty ? null : totpHints.first;
      if (totpHint != null) {
        final code = await _requestSecondFactorCode(
          title: 'التحقق بخطوتين',
          instruction: 'افتح تطبيق المصادقة الذي ربطته بحسابك وأدخل الرمز الحالي.',
        );
        if (code == null || !mounted) {
          if (mounted) setState(() => _message = 'أُلغيت خطوة التحقق؛ لم يكتمل تسجيل الدخول.');
          return;
        }
        final assertion = await TotpMultiFactorGenerator.getAssertionForSignIn(
          totpHint.uid,
          code,
        );
        await resolver.resolveSignIn(assertion);
        return;
      }

      final phoneHints = resolver.hints.whereType<PhoneMultiFactorInfo>();
      final phoneHint = phoneHints.isEmpty ? null : phoneHints.first;
      if (phoneHint != null) {
        final verificationId = Completer<String>();
        await FirebaseAuth.instance.verifyPhoneNumber(
          multiFactorSession: resolver.session,
          multiFactorInfo: phoneHint,
          verificationCompleted: (_) {
            // Keep explicit code confirmation in the UI.
          },
          verificationFailed: (error) {
            if (!verificationId.isCompleted) verificationId.completeError(error);
          },
          codeSent: (id, _) {
            if (!verificationId.isCompleted) verificationId.complete(id);
          },
          codeAutoRetrievalTimeout: (id) {
            if (!verificationId.isCompleted) verificationId.complete(id);
          },
        );
        final id = await verificationId.future.timeout(const Duration(minutes: 2));
        if (!mounted) return;
        final phone = phoneHint.phoneNumber;
        final maskedPhone = phone.length > 4
            ? '••••${phone.substring(phone.length - 4)}'
            : 'رقم الهاتف المسجل';
        final code = await _requestSecondFactorCode(
          title: 'تأكيد رقم الهاتف',
          instruction: 'أدخل رمز الرسالة المرسلة إلى $maskedPhone.',
        );
        if (code == null || !mounted) {
          if (mounted) setState(() => _message = 'أُلغيت خطوة التحقق؛ لم يكتمل تسجيل الدخول.');
          return;
        }
        final credential = PhoneAuthProvider.credential(
          verificationId: id,
          smsCode: code,
        );
        await resolver.resolveSignIn(
          PhoneMultiFactorGenerator.getAssertion(credential),
        );
        return;
      }

      if (mounted) {
        setState(() => _message =
            'حسابك يتطلب عاملاً ثانياً غير مدعوم في هذه النسخة. لا يمكن تجاوز التحقق؛ تواصل مع مالك المنصة لاستعادة وسيلة MFA المعتمدة.');
      }
    } on FirebaseAuthException catch (error) {
      if (mounted) setState(() => _message = _friendlyError(error));
    } on TimeoutException {
      if (mounted) setState(() => _message = 'انتهت مهلة إرسال رمز الهاتف. حاول مجدداً.');
    } catch (_) {
      if (mounted) setState(() => _message = 'تعذر إكمال التحقق بخطوتين. لم يتم تجاوز حماية الحساب.');
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate() || _busy) return;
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
            _message = 'تم إنشاء الحساب وإرسال رسالة التحقق، لكن تعذر حفظ إقرار الخصوصية الآن. أكّد بريدك أولاً؛ ستظهر لك خطوة إقرار الخصوصية قبل دخول المنصة.';
          });
          return;
        }
        // Do not sign out after registration. The AuthGate keeps this session
        // on the verification screen and reloads it when the user returns.
        if (mounted) setState(() {
          _register = false;
          _message = 'تم إنشاء الحساب وحفظ إقرار الخصوصية. افتح رسالة التحقق ثم ارجع إلى X-MOOD PLATFORM واضغط «لقد تحققت، تحديث الحالة».';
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
            if (mounted) setState(() => _message = 'تم تسجيل الدخول، لكن البريد لم يظهر مؤكداً بعد. افتح رسالة التحقق ثم اضغط «لقد تحققت، تحديث الحالة».');
          }
        } on FirebaseAuthMultiFactorException catch (error) {
          await _resolveMultiFactorSignIn(error);
        }
      }
    } on FirebaseAuthException catch (e) {
      if (mounted) setState(() => _message = _friendlyError(e));
    } catch (_) {
      if (mounted) setState(() => _message = 'تعذر إكمال العملية. تحقق من الاتصال وحاول مجدداً.');
    } finally {
      if (mounted) setState(() => _busy = false);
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
      if (mounted) setState(() => _message = 'تعذر بدء جلسة الضيف. تحقق من الاتصال وإعدادات المصادقة.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _friendlyError(FirebaseAuthException e) {
    switch (e.code) {
      case 'email-already-in-use': return 'هذا البريد مرتبط بحساب موجود.';
      case 'invalid-email': return 'صيغة البريد الإلكتروني غير صحيحة.';
      case 'weak-password': return 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.';
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential': return 'بيانات الدخول غير صحيحة.';
      case 'too-many-requests': return 'محاولات كثيرة. انتظر قليلاً ثم حاول.';
      case 'network-request-failed': return 'تعذر الاتصال. تحقق من الإنترنت.';
      case 'operation-not-allowed':
        return 'طريقة الدخول هذه غير مفعّلة في إعدادات Firebase لهذا المشروع. أبلغ فريق التطوير برمز: operation-not-allowed.';
      case 'app-not-authorized':
      case 'unauthorized-domain':
        return 'إعدادات اعتماد التطبيق أو النطاق غير مكتملة في Firebase. أبلغ فريق التطوير برمز: ' + e.code + '.';
      case 'account-exists-with-different-credential':
        return 'هذا البريد مرتبط بطريقة دخول أخرى. استخدم طريقة الدخول الأصلية أو استعادة الحساب.';
      default: return 'تعذر إكمال العملية (' + e.code + ').';
    }
  }

  Future<void> _resetPassword() async {
    final email = _email.text.trim();
    if (!email.contains('@')) {
      setState(() => _message = 'اكتب بريدك الإلكتروني أولاً.');
      return;
    }
    setState(() { _busy = true; _message = null; });
    try {
      await _auth.sendPasswordResetEmail(email);
      if (mounted) setState(() => _message = 'إذا كان البريد مسجلاً، فستصلك رسالة لإعادة تعيين كلمة المرور.');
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
        title: const Text('إشعار خصوصية X-MOOD PLATFORM'),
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

  Widget _buildHeroIntro() {
    final featureItems = <(IconData, String)>[
      (Icons.shield_outlined, _tr(ar: 'أمان وخصوصية', en: 'Safety and privacy', es: 'Seguridad y privacidad', fr: 'Sécurité et confidentialité')),
      (Icons.bolt_outlined, _tr(ar: 'تواصل فوري وآمن', en: 'Instant, secure communication', es: 'Comunicación instantánea y segura', fr: 'Communication instantanée et sécurisée')),
      (Icons.groups_2_outlined, _tr(ar: 'مجتمع عالمي', en: 'Global community', es: 'Comunidad global', fr: 'Communauté mondiale')),
      (Icons.account_balance_wallet_outlined, _tr(ar: 'اقتصاد رقمي', en: 'Digital economy', es: 'Economía digital', fr: 'Économie numérique')),
      (Icons.all_inclusive, _tr(ar: 'تجربة استثنائية', en: 'A distinctive experience', es: 'Una experiencia excepcional', fr: 'Une expérience distinctive')),
    ];
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(12, 20, 12, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const PlatformBrandLockup(lightForeground: true),
          const SizedBox(height: 14),
          Text(
            _tr(ar: 'عالمك للتعارف والتواصل الاجتماعي وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية', en: 'Your world for meeting people and social connection, and your gateway to advertising, the economy and digital technology.', es: 'Tu mundo para conocer personas y conectar socialmente, y tu puerta a la publicidad, la economía y la tecnología digital.', fr: 'Votre univers de rencontres et de liens sociaux, et votre passerelle vers la publicité, l’économie et les technologies numériques.'),
            textAlign: TextAlign.start,
            style: TextStyle(
              color: Colors.white,
              fontSize: 19,
              height: 1.65,
              fontWeight: FontWeight.w500,
              shadows: [Shadow(color: Color(0x99000000), blurRadius: 12)],
            ),
          ),
          const SizedBox(height: 24),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: featureItems.map((item) {
              return Container(
                padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xA80B1B30),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0x665BCBFF)),
                  boxShadow: const [
                    BoxShadow(color: Color(0x33004EFF), blurRadius: 14),
                  ],
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(item.$1, color: const Color(0xFF75D9FF), size: 19),
                    const SizedBox(width: 8),
                    Text(
                      item.$2,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildLoginCard() {
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 480),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Container(
          decoration: BoxDecoration(
            color: const Color(0xE6101F35),
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: const Color(0x8876D9FF)),
            boxShadow: const [
              BoxShadow(
                color: Color(0x88000000),
                blurRadius: 34,
                offset: Offset(0, 18),
              ),
              BoxShadow(color: Color(0x33005EFF), blurRadius: 22),
            ],
          ),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    _register ? _tr(ar: 'إنشاء حساب جديد', en: 'Create a new account', es: 'Crear una cuenta nueva', fr: 'Créer un nouveau compte') : _tr(ar: 'تسجيل الدخول إلى حسابك', en: 'Sign in to your account', es: 'Inicia sesión en tu cuenta', fr: 'Connectez-vous à votre compte'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 22),
                  TextFormField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.email],
                    style: const TextStyle(color: Colors.white),
                    decoration: InputDecoration(
                      labelText: _tr(ar: 'البريد الإلكتروني', en: 'Email address', es: 'Correo electrónico', fr: 'Adresse e-mail'),
                      labelStyle: TextStyle(color: Colors.white70),
                      border: OutlineInputBorder(),
                      enabledBorder: OutlineInputBorder(
                        borderSide: BorderSide(color: Colors.white38),
                      ),
                      prefixIcon: Icon(Icons.mail_outline, color: Colors.white70),
                    ),
                    validator: (value) {
                      final email = value?.trim() ?? '';
                      return email.contains('@') &&
                              !email.startsWith('@') &&
                              !email.endsWith('@')
                          ? null
                          : _tr(ar: 'أدخل بريداً إلكترونياً صحيحاً', en: 'Enter a valid email address', es: 'Introduce una dirección de correo válida', fr: 'Saisissez une adresse e-mail valide');
                    },
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _password,
                    obscureText: _obscure,
                    autofillHints: _register
                        ? const [AutofillHints.newPassword]
                        : const [AutofillHints.password],
                    style: const TextStyle(color: Colors.white),
                    decoration: InputDecoration(
                      labelText: _tr(ar: 'كلمة المرور', en: 'Password', es: 'Contraseña', fr: 'Mot de passe'),
                      labelStyle: const TextStyle(color: Colors.white70),
                      border: const OutlineInputBorder(),
                      enabledBorder: const OutlineInputBorder(
                        borderSide: BorderSide(color: Colors.white38),
                      ),
                      prefixIcon: const Icon(Icons.lock_outline, color: Colors.white70),
                      suffixIcon: IconButton(
                        onPressed: () => setState(() => _obscure = !_obscure),
                        icon: Icon(
                          _obscure ? Icons.visibility : Icons.visibility_off,
                          color: Colors.white70,
                        ),
                      ),
                    ),
                    validator: (value) {
                      final password = value ?? '';
                      if (_register && password.length < 8) {
                        return _tr(ar: 'استخدم 8 أحرف على الأقل', en: 'Use at least 8 characters', es: 'Usa al menos 8 caracteres', fr: 'Utilisez au moins 8 caractères');
                      }
                      return password.isEmpty ? _tr(ar: 'أدخل كلمة المرور', en: 'Enter your password', es: 'Introduce tu contraseña', fr: 'Saisissez votre mot de passe') : null;
                    },
                  ),
                  if (!_register && kIsWeb) ...[
                    const SizedBox(height: 8),
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      value: _rememberMe,
                      onChanged: _busy
                          ? null
                          : (value) => setState(() => _rememberMe = value == true),
                      controlAffinity: ListTileControlAffinity.leading,
                      activeColor: const Color(0xFF13A9FF),
                      title: const Text(
                        'تذكرني على هذا المتصفح',
                        style: TextStyle(color: Colors.white70),
                      ),
                    ),
                  ],
                  if (!_register && !kIsWeb)
                    const Padding(
                      padding: EdgeInsets.only(top: 10),
                      child: Text(
                        'تُحفظ جلسة الدخول على Android وiOS تلقائياً وفق سلوك النظام.',
                        style: TextStyle(color: Colors.white60, fontSize: 12),
                        textAlign: TextAlign.start,
                      ),
                    ),
                  if (!_register)
                    Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: TextButton(
                        onPressed: _busy ? null : _resetPassword,
                        child: Text(_tr(ar: 'نسيت كلمة المرور؟', en: 'Forgot password?', es: '¿Olvidaste tu contraseña?', fr: 'Mot de passe oublié ?')), 
                      ),
                    ),
                  if (_message != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _message!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Color(0xFFFFD6A5)),
                    ),
                  ],
                  const SizedBox(height: 18),
                  FilledButton(
                    onPressed: _busy ? null : _submit,
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFF126CDE),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                    ),
                    child: _busy
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(_register ? _tr(ar: 'إنشاء الحساب', en: 'Create account', es: 'Crear cuenta', fr: 'Créer un compte') : _tr(ar: 'تسجيل الدخول', en: 'Sign in', es: 'Iniciar sesión', fr: 'Se connecter')), 
                  ),
                  const SizedBox(height: 6),
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() {
                              _register = !_register;
                              _message = null;
                            }),
                    child: Text(
                      _register
                          ? _tr(ar: 'لديك حساب؟ تسجيل الدخول', en: 'Already have an account? Sign in', es: '¿Ya tienes una cuenta? Inicia sesión', fr: 'Vous avez déjà un compte ? Connectez-vous')
                          : _tr(ar: 'إنشاء حساب جديد', en: 'Create a new account', es: 'Crear una cuenta nueva', fr: 'Créer un nouveau compte'),
                    ),
                  ),
                  if (!_register)
                    OutlinedButton.icon(
                      onPressed: _busy ? null : _continueAsGuest,
                      icon: const Icon(Icons.person_outline),
                      label: Text(_tr(ar: 'الدخول كضيف', en: 'Continue as guest', es: 'Entrar como invitado', fr: 'Continuer en tant qu’invité')), 
                    ),
                  const SizedBox(height: 10),
                  TextButton(
                    onPressed: _showPrivacyNotice,
                    child: Text(_tr(ar: 'الخصوصية', en: 'Privacy', es: 'Privacidad', fr: 'Confidentialité')), 
                  ),
                  if (kIsWeb) ...[
                    const Divider(color: Colors.white24, height: 24),
                    const MawddaAppDownloads(),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // System appearance always retains the approved night scene.
    final heroAsset = AppThemeService.currentMode.value == ThemeMode.light
        ? 'assets/landing_cinematic_hero.webp'
        : 'assets/file_000000006c9c8210a6de5d8d15df75c3.png';
    return Scaffold(
      backgroundColor: const Color(0xFF071A2B),
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(
            heroAsset,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) =>
                const ColoredBox(color: Color(0xFF071A2B)),
          ),
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Color(0xD9071020),
                  Color(0xA90B1427),
                  Color(0xE6071020),
                ],
              ),
            ),
          ),
          SafeArea(
            child: Column(
              children: [
                Align(
                  alignment: AlignmentDirectional.topStart,
                  child: Padding(
                    padding: const EdgeInsetsDirectional.only(
                      top: 8,
                      start: 16,
                    ),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: const Color(0xB3122034),
                        borderRadius: BorderRadius.circular(28),
                        border: Border.all(color: Colors.white24),
                      ),
                      child: const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 8),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            LanguageSwitcherButton(),
                            SizedBox(width: 6),
                            ThemeSwitcherButton(),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final wide = constraints.maxWidth >= 980;
                      final hero = _buildHeroIntro();
                      final login = _buildLoginCard();
                      return SingleChildScrollView(
                        padding: EdgeInsets.symmetric(
                          horizontal: wide ? 36 : 16,
                          vertical: 20,
                        ),
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: constraints.maxHeight - 40,
                          ),
                          child: wide
                              ? Row(
                                  crossAxisAlignment: CrossAxisAlignment.center,
                                  children: [
                                    Expanded(flex: 6, child: hero),
                                    const SizedBox(width: 28),
                                    Expanded(
                                      flex: 4,
                                      child: Align(
                                        alignment: AlignmentDirectional.centerEnd,
                                        child: login,
                                      ),
                                    ),
                                  ],
                                )
                              : Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    hero,
                                    login,
                                  ],
                                ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
