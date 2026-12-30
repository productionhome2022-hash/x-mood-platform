import '../widgets/language_switcher_button.dart';
import '../services/app_language_service.dart';
import 'biometric_verification_screen.dart';
import 'dart:async';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import 'package:image_picker/image_picker.dart';
import '../services/coin_system_service.dart';
import '../services/member_media_upload_service.dart';
import '../services/auth_service.dart';
import 'direct_chat_screen.dart';
import 'stories_screen.dart';
import 'profile_gallery_screen.dart';
import 'safety_center_screen.dart';
import 'super_admin_screen.dart';
import '../services/super_admin_security_service.dart';
import '../widgets/premium_profile_effects.dart';

String _profileText({required String ar, required String en, required String es, required String fr}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class ProfileScreen extends StatefulWidget {
  final String profileUserId;
  final String currentUserId;

  const ProfileScreen({
    Key? key,
    required this.profileUserId,
    required this.currentUserId,
  }) : super(key: key);

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final CoinSystemService _coinService = CoinSystemService();
  final ImagePicker _imagePicker = ImagePicker();
  final MemberMediaUploadService _memberMedia = MemberMediaUploadService();
  bool _changingProfileMedia = false;
  bool _targetBlockedByMe = false;
  bool _loadingTargetBlock = false;
  bool _checkingEmailRenewal = false;
  bool _isTransferringCoins = false;
  bool _isGiftingStoreItem = false;
  String? _pendingTransferKey;
  String? _pendingTransferRequestId;
  late Future<Map<String, dynamic>> _profileFuture;
  late Future<bool> _sovereignAdmission;
  final SuperAdminSecurityService _ownerSecurity = SuperAdminSecurityService();
  late final String _profileViewerUid;
  late final StreamSubscription<User?> _profileAuthSubscription;
  bool _profileSessionInvalidated = false;

  bool get _profileSessionCurrent => !_profileSessionInvalidated &&
      _profileViewerUid.isNotEmpty &&
      widget.currentUserId == _profileViewerUid &&
      FirebaseAuth.instance.currentUser?.uid == _profileViewerUid;

  void _invalidateProfileSession() {
    if (!mounted || _profileSessionInvalidated) return;
    setState(() => _profileSessionInvalidated = true);
  }

  @override
  void initState() {
    super.initState();
    _profileViewerUid = widget.currentUserId;
    _profileSessionInvalidated = FirebaseAuth.instance.currentUser?.uid != _profileViewerUid;
    _profileAuthSubscription = FirebaseAuth.instance.authStateChanges().listen(
      (user) {
        if (user?.uid != _profileViewerUid) _invalidateProfileSession();
      },
      onError: (Object _) => _invalidateProfileSession(),
    );
    _profileFuture = _loadProfile();
    _sovereignAdmission = _checkOwnSovereignAdmission();
    if (_profileSessionCurrent && widget.profileUserId != widget.currentUserId) {
      _loadTargetBlockState();
    }
  }

  @override
  void didUpdateWidget(covariant ProfileScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.currentUserId != widget.currentUserId) {
      _profileSessionInvalidated = true;
      return;
    }
    if (_profileSessionCurrent && oldWidget.profileUserId != widget.profileUserId) {
      _profileFuture = _loadProfile();
      _sovereignAdmission = _checkOwnSovereignAdmission();
    }
  }

  /// The personal profile is the only sovereign entry location. Token metadata
  /// avoids an unnecessary probe for ordinary members; it never grants access.
  Future<bool> _checkOwnSovereignAdmission() async {
    final uid = widget.currentUserId;
    if (!_profileSessionCurrent || widget.profileUserId != uid) return false;
    final account = FirebaseAuth.instance.currentUser;
    if (account == null || account.uid != uid) return false;
    try {
      final token = await account.getIdTokenResult();
      if (token.claims?['platformOwner'] != true ||
          token.claims?['platformOwnerUid'] != uid) return false;
      final admitted = await _ownerSecurity.hasCanonicalOwnerAdmission();
      return admitted && mounted && _profileSessionCurrent && widget.currentUserId == uid &&
          widget.profileUserId == uid && FirebaseAuth.instance.currentUser?.uid == uid;
    } catch (_) {
      return false;
    }
  }

  Future<void> _openSovereignControl() async {
    // Recheck on selection; the destination checks again and every operation
    // remains server-authorized independently of this navigation hint.
    if (!await _checkOwnSovereignAdmission() || !mounted) {
      if (mounted) setState(() => _sovereignAdmission = Future.value(false));
      return;
    }
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const SuperAdminScreen()),
    );
    if (mounted) setState(() => _sovereignAdmission = _checkOwnSovereignAdmission());
  }

  Future<void> _loadTargetBlockState() async {
    if (_loadingTargetBlock) return;
    setState(() => _loadingTargetBlock = true);
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getMyBlockedUsers')
          .call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final blocked = (data['blockedUids'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toSet();
      if (mounted) setState(() => _targetBlockedByMe = blocked.contains(widget.profileUserId));
    } catch (_) {
      // The server still enforces block state for every message operation.
    } finally {
      if (mounted) setState(() => _loadingTargetBlock = false);
    }
  }

  Future<void> _toggleTargetBlock() async {
    if (_loadingTargetBlock) return;
    final nextBlocked = !_targetBlockedByMe;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(nextBlocked ? _profileText(ar: 'حظر هذا العضو؟', en: 'Block this member?', es: '¿Bloquear a este miembro?', fr: 'Bloquer ce membre ?') : _profileText(ar: 'إلغاء حظر هذا العضو؟', en: 'Unblock this member?', es: '¿Desbloquear a este miembro?', fr: 'Débloquer ce membre ?')),
        content: Text(nextBlocked
            ? _profileText(ar: 'لن تتمكن أنت وهذا العضو من تبادل الرسائل الخاصة. لا يتلقى العضو إشعاراً بالحظر.', en: 'You and this member will not be able to exchange private messages. The member will not be notified of the block.', es: 'Tú y este miembro no podréis intercambiar mensajes privados. El miembro no recibirá una notificación del bloqueo.', fr: 'Vous et ce membre ne pourrez plus échanger de messages privés. Le membre ne sera pas averti du blocage.')
            : _profileText(ar: 'سيُسمح بتبادل الرسائل مجدداً إذا لم يوجد حظر متبادل أو قيد آخر.', en: 'Messaging will be allowed again unless a reciprocal block or another restriction applies.', es: 'Se permitirá volver a enviar mensajes salvo que exista un bloqueo mutuo u otra restricción.', fr: 'Les messages seront de nouveau autorisés, sauf en cas de blocage réciproque ou d’une autre restriction.')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: Text(nextBlocked ? _profileText(ar: 'تأكيد الحظر', en: 'Confirm block', es: 'Confirmar bloqueo', fr: 'Confirmer le blocage') : _profileText(ar: 'إلغاء الحظر', en: 'Unblock', es: 'Desbloquear', fr: 'Débloquer')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _loadingTargetBlock = true);
    try {
      await FirebaseFunctions.instance.httpsCallable('setMemberBlock').call({
        'targetUid': widget.profileUserId,
        'blocked': nextBlocked,
      });
      if (!mounted) return;
      setState(() => _targetBlockedByMe = nextBlocked);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(nextBlocked ? _profileText(ar: 'تم حظر العضو.', en: 'Member blocked.', es: 'Miembro bloqueado.', fr: 'Membre bloqué.') : _profileText(ar: 'تم إلغاء الحظر.', en: 'Member unblocked.', es: 'Miembro desbloqueado.', fr: 'Membre débloqué.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث قائمة الحظر.', en: 'Could not update the block list.', es: 'No se pudo actualizar la lista de bloqueos.', fr: 'Impossible de mettre à jour la liste des blocages.'))),
      );
    } finally {
      if (mounted) setState(() => _loadingTargetBlock = false);
    }
  }

  Future<void> _openSafetyCenter({String? targetUid}) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => SafetyCenterScreen(initialTargetUid: targetUid),
      ),
    );
  }

  Future<void> _openBiometricVerification() async {
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const BiometricVerificationScreen()),
    );
    if (mounted) setState(() => _profileFuture = _loadProfile());
  }
  Future<void> _renewEmailVerification() async {
    if (_checkingEmailRenewal) return;
    setState(() => _checkingEmailRenewal = true);
    try {
      await FirebaseFunctions.instance
          .httpsCallable('startEmailVerificationRenewal')
          .call();
      var user = FirebaseAuth.instance.currentUser;
      if (user == null) throw StateError('AUTH_USER_UNAVAILABLE');
      await user.reload();
      user = FirebaseAuth.instance.currentUser;
      if (user == null) throw StateError('AUTH_USER_UNAVAILABLE');

      if (user.emailVerified) {
        final response = await FirebaseFunctions.instance
            .httpsCallable('completeEmailVerificationRenewal')
            .call();
        if (!mounted) return;
        final data = Map<String, dynamic>.from(response.data as Map);
        final balance = (data['newBalance'] as num?)?.toInt();
        setState(() => _profileFuture = _loadProfile());
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _profileText(ar: 'تم تجديد التحقق من البريد وإضافة 500 BetaCoins إلى محفظتك${balance == null ? '' : '؛ رصيدك الجديد $balance'}.', en: 'Email verification was renewed and 500 BetaCoins were added to your wallet${balance == null ? '' : '; your new balance is $balance'}.', es: 'Se renovó la verificación del correo y se añadieron 500 BetaCoins a tu cartera${balance == null ? '' : '; tu nuevo saldo es $balance'}.', fr: 'La vérification de l’e-mail a été renouvelée et 500 BetaCoins ont été ajoutés à votre portefeuille${balance == null ? '' : '; votre nouveau solde est de $balance'}.')
            ),
            duration: const Duration(seconds: 6),
          ),
        );
      } else {
        await user.sendEmailVerification();
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(_profileText(ar: 'أرسلنا رابط تحقق جديد إلى بريدك. افتحه وأكمل التحقق قبل انتهاء المهلة لاستلام مكافأة 500 BetaCoins إذا استحققتها. إذا عُلّقت العضوية، يلزم اعتراض معتمد من Super Owner قبل إتاحة التجديد.', en: 'We sent a new verification link to your email. Open it and complete verification before the grace deadline to receive 500 BetaCoins if eligible. If member access is suspended, renewal requires an appeal approved by the Super Owner.', es: 'Hemos enviado un nuevo enlace de verificación a tu correo. Ábrelo y completa la verificación antes de que termine el plazo para recibir 500 BetaCoins si cumples los requisitos. Si se suspende el acceso, la renovación requiere una apelación aprobada por el Super Owner.', fr: 'Nous avons envoyé un nouveau lien de vérification à votre adresse e-mail. Ouvrez-le et terminez la vérification avant l’échéance pour recevoir 500 BetaCoins si vous y avez droit. Si l’accès est suspendu, le renouvellement nécessite un recours approuvé par le Super Owner.')),
            duration: Duration(seconds: 8),
          ),
        );
      }
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      final details = error.details;
      final appealRequired = error.code == 'permission-denied' &&
          details is Map && details['reason'] == 'EMAIL_RENEWAL_REQUIRES_APPROVED_APPEAL';
      final message = appealRequired
          ? _profileText(ar: 'انتهت مهلة البريد وعُلّقت صلاحيات العضوية. تواصل مع الدعم لتقديم اعتراض؛ يلزم اعتماد Super Owner الصريح قبل إتاحة التجديد، ولا تعود الصلاحيات تلقائياً بمجرد التحقق.', en: 'The email grace period ended and member access is suspended. Contact support to submit an appeal. The Super Owner must explicitly approve it before renewal is permitted; verification alone does not restore access.', es: 'El plazo de gracia del correo terminó y el acceso de miembro está suspendido. Contacta con soporte para presentar una apelación. El Super Owner debe aprobarla expresamente antes de permitir la renovación; la verificación por sí sola no restablece el acceso.', fr: 'Le délai de grâce de l’e-mail a expiré et l’accès membre est suspendu. Contactez le support pour déposer un recours. Le Super Owner doit l’approuver expressément avant d’autoriser le renouvellement ; la vérification seule ne rétablit pas l’accès.')
          : _profileText(ar: 'تعذر بدء أو إكمال دورة التحقق من البريد.', en: 'Could not start or complete the email verification cycle.', es: 'No se pudo iniciar ni completar el ciclo de verificación del correo.', fr: 'Impossible de démarrer ou de terminer le cycle de vérification de l’e-mail.');
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(message)),
      );
    } on FirebaseAuthException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر إرسال رسالة التحقق. حاول لاحقاً.', en: 'Could not send the verification email. Try again later.', es: 'No se pudo enviar el correo de verificación. Inténtalo más tarde.', fr: 'Impossible d’envoyer l’e-mail de vérification. Réessayez plus tard.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر إكمال دورة البريد؛ لم تُمنح المكافأة.', en: 'The email verification cycle could not be completed; no reward was granted.', es: 'No se pudo completar la verificación del correo; no se concedió ninguna recompensa.', fr: 'Le cycle de vérification de l’e-mail n’a pas pu être terminé ; aucune récompense n’a été accordée.'))),
      );
    } finally {
      if (mounted) setState(() => _checkingEmailRenewal = false);
    }
  }


  Future<void> _editCustomTitle(String currentTitle) async {
    final controller = TextEditingController(text: currentTitle);
    final title = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_profileText(ar: 'تخصيص لقبي', en: 'Customize my title', es: 'Personalizar mi título', fr: 'Personnaliser mon titre')),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLength: 40,
          decoration: InputDecoration(
            labelText: _profileText(ar: 'اللقب الذي سيظهر في ملفك', en: 'Title displayed on your profile', es: 'Título que se mostrará en tu perfil', fr: 'Titre affiché sur votre profil'),
            helperText: _profileText(ar: 'من حرفين إلى 40 حرفاً', en: 'Between 2 and 40 characters', es: 'Entre 2 y 40 caracteres', fr: 'Entre 2 et 40 caractères'),
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
          ),
          FilledButton(
            onPressed: () {
              final value = controller.text.trim();
              if (value.length >= 2 && value.length <= 40) {
                Navigator.pop(dialogContext, value);
              }
            },
            child: Text(_profileText(ar: 'حفظ اللقب', en: 'Save title', es: 'Guardar título', fr: 'Enregistrer le titre')),
          ),
        ],
      ),
    );
    controller.dispose();
    if (title == null || !mounted) return;

    try {
      await FirebaseFunctions.instance
          .httpsCallable('setMemberCustomTitle')
          .call(<String, dynamic>{'title': title});
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم تحديث لقبك المميز.', en: 'Your custom title was updated.', es: 'Tu título personalizado se ha actualizado.', fr: 'Votre titre personnalisé a été mis à jour.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث اللقب.', en: 'Could not update the title.', es: 'No se pudo actualizar el título.', fr: 'Impossible de mettre à jour le titre.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر حفظ اللقب؛ لم يتم تأكيد التغيير.', en: 'The title could not be saved; the change was not confirmed.', es: 'No se pudo guardar el título; el cambio no fue confirmado.', fr: 'Le titre n’a pas pu être enregistré ; la modification n’a pas été confirmée.'))),
      );
    }
  }


  Future<void> _editVisitorGreeting(String currentGreeting) async {
    final controller = TextEditingController(text: currentGreeting);
    final greeting = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_profileText(ar: 'رسالة ترحيب الزوار', en: 'Visitor greeting', es: 'Mensaje de bienvenida para visitantes', fr: 'Message de bienvenue des visiteurs')),
        content: TextField(
          controller: controller,
          minLines: 2,
          maxLines: 4,
          maxLength: 160,
          decoration: InputDecoration(
            labelText: _profileText(ar: 'رسالة قصيرة تظهر لزوار ملفك', en: 'A short message shown to visitors of your profile', es: 'Un mensaje breve que se muestra a quienes visitan tu perfil', fr: 'Un court message affiché aux visiteurs de votre profil'),
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler'))),
          FilledButton(
            onPressed: () {
              final value = controller.text.trim();
              if (value.length >= 3) Navigator.pop(dialogContext, value);
            },
            child: Text(_profileText(ar: 'حفظ', en: 'Save', es: 'Guardar', fr: 'Enregistrer')),
          ),
        ],
      ),
    );
    controller.dispose();
    if (greeting == null || !mounted) return;
    try {
      await FirebaseFunctions.instance.httpsCallable('setMemberProfileVisitorGreeting').call({
        'greeting': greeting,
      });
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم تحديث رسالة ترحيب الزوار.', en: 'Visitor greeting updated.', es: 'Se actualizó el mensaje de bienvenida.', fr: 'Le message de bienvenue a été mis à jour.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر حفظ رسالة الترحيب.', en: 'Could not save the greeting.', es: 'No se pudo guardar el mensaje de bienvenida.', fr: 'Impossible d’enregistrer le message de bienvenue.'))),
      );
    }
  }

  Future<void> _choosePinnedSection(String currentSection) async {
    final section = await showDialog<String>(
      context: context,
      builder: (dialogContext) => SimpleDialog(
        title: Text(_profileText(ar: 'اختر القسم المثبت', en: 'Choose pinned section', es: 'Elegir sección fijada', fr: 'Choisir la section épinglée')),
        children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
          SimpleDialogOption(
            onPressed: () => Navigator.pop(dialogContext, 'bio'),
            child: Text(_profileText(ar: 'نبذة عني', en: 'About me', es: 'Sobre mí', fr: 'À propos de moi')),
          ),
          SimpleDialogOption(
            onPressed: () => Navigator.pop(dialogContext, 'interests'),
            child: Text(_profileText(ar: 'اهتماماتي', en: 'My interests', es: 'Mis intereses', fr: 'Mes centres d’intérêt')),
          ),
          SimpleDialogOption(
            onPressed: () => Navigator.pop(dialogContext, 'gallery'),
            child: Text(_profileText(ar: 'معرض الصور', en: 'Photo gallery', es: 'Galería de fotos', fr: 'Galerie photos')),
          ),
        ],
      ),
    );
    if (section == null || section == currentSection || !mounted) return;
    try {
      await FirebaseFunctions.instance.httpsCallable('setMemberPinnedProfileSection').call({
        'section': section,
      });
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم تحديث القسم المثبت في ملفك.', en: 'Your pinned profile section was updated.', es: 'Se actualizó la sección fijada de tu perfil.', fr: 'La section épinglée de votre profil a été mise à jour.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تثبيت القسم.', en: 'Could not pin the section.', es: 'No se pudo fijar la sección.', fr: 'Impossible d’épingler la section.'))),
      );
    }
  }


  Future<void> _setGhostMode(bool enabled) async {
    try {
      final result = await FirebaseFunctions.instance.httpsCallable('setMemberGhostMode').call({
        'enabled': enabled,
      });
      if (!mounted) return;
      final data = Map<String, dynamic>.from(result.data as Map);
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(data['enabled'] == true
            ? _profileText(ar: 'تم تفعيل وضع التخفي حتى انتهاء استحقاقه.', en: 'Ghost mode is active until the entitlement expires.', es: 'El modo invisible está activo hasta que caduque el beneficio.', fr: 'Le mode furtif est actif jusqu’à l’expiration de votre avantage.')
            : _profileText(ar: 'تم إيقاف وضع التخفي.', en: 'Ghost mode is now off.', es: 'El modo invisible está desactivado.', fr: 'Le mode furtif est désactivé.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث وضع التخفي.', en: 'Could not update ghost mode.', es: 'No se pudo actualizar el modo invisible.', fr: 'Impossible de mettre à jour le mode furtif.'))),
      );
    }
  }

  Future<void> _changeProfileVisibility(String visibility) async {
    try {
      final callable = FirebaseFunctions.instance.httpsCallable('setMemberProfileVisibility');
      await callable.call(<String, dynamic>{'visibility': visibility});
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(visibility == 'public'
            ? _profileText(ar: 'أصبح ملفك متاحاً للأعضاء وفق المعلومات العامة المعتمدة.', en: 'Your profile is now available to members with approved public information only.', es: 'Tu perfil ya está disponible para los miembros únicamente con la información pública autorizada.', fr: 'Votre profil est désormais accessible aux membres avec les seules informations publiques autorisées.')
            : _profileText(ar: 'تم جعل ملفك خاصاً.', en: 'Your profile is now private.', es: 'Tu perfil ahora es privado.', fr: 'Votre profil est maintenant privé.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث إعداد الخصوصية.', en: 'Could not update the privacy setting.', es: 'No se pudo actualizar la configuración de privacidad.', fr: 'Impossible de mettre à jour le paramètre de confidentialité.'))),
      );
    }
  }


  Future<void> _setSocialLinkHidden(String provider, bool hidden) async {
    try {
      await FirebaseFunctions.instance.httpsCallable(
        'setMemberProfileSocialLinkVisibility',
      ).call(<String, dynamic>{'provider': provider, 'hidden': hidden});
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(hidden ? _profileText(ar: 'تم إخفاء الرابط من ملفك.', en: 'The link is hidden on your profile.', es: 'El enlace está oculto en tu perfil.', fr: 'Le lien est masqué sur votre profil.') : _profileText(ar: 'تم إظهار الرابط في ملفك.', en: 'The link is visible on your profile.', es: 'El enlace está visible en tu perfil.', fr: 'Le lien est visible sur votre profil.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث خصوصية الرابط.', en: 'Could not update link visibility.', es: 'No se pudo actualizar la visibilidad del enlace.', fr: 'Impossible de mettre à jour la visibilité du lien.'))),
      );
    }
  }

  Future<void> _manageSocialLinks(Map<String, dynamic> profile) async {
    final existing = Map<String, dynamic>.from(
      profile['socialLinks'] as Map? ?? const <String, dynamic>{},
    );
    final controllers = <String, TextEditingController>{
      'instagram': TextEditingController(text: existing['instagram'] as String? ?? ''),
      'x': TextEditingController(text: existing['x'] as String? ?? ''),
      'facebook': TextEditingController(text: existing['facebook'] as String? ?? ''),
      'whatsapp': TextEditingController(text: existing['whatsapp'] as String? ?? ''),
    };
    final values = await showDialog<Map<String, String>>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_profileText(ar: 'روابط التواصل في ملفي', en: 'Social links on my profile', es: 'Enlaces sociales en mi perfil', fr: 'Liens sociaux sur mon profil')),
        content: SizedBox(
          width: 460,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _profileText(ar: 'تُقبل الروابط الرسمية الآمنة فقط. يتطلب نشر الروابط توثيقاً بيومترياً نشطاً، ويمكنك حذفها في أي وقت.', en: 'Only official, secure links are accepted. Publishing links requires active biometric verification; you can remove them at any time.', es: 'Solo se aceptan enlaces oficiales y seguros. Para publicarlos se requiere verificación biométrica activa; puedes eliminarlos cuando quieras.', fr: 'Seuls les liens officiels et sécurisés sont acceptés. Leur publication nécessite une vérification biométrique active ; vous pouvez les supprimer à tout moment.'),
                ),
                const SizedBox(height: 12),
                for (final entry in controllers.entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: TextField(
                      controller: entry.value,
                      maxLength: 500,
                      keyboardType: TextInputType.url,
                      decoration: InputDecoration(
                        labelText: entry.key == 'x'
                            ? 'X / Twitter'
                            : entry.key[0].toUpperCase() + entry.key.substring(1),
                        hintText: 'https://...',
                        border: const OutlineInputBorder(),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(
              dialogContext,
              {
                for (final entry in controllers.entries)
                  if (entry.value.text.trim().isNotEmpty)
                    entry.key: entry.value.text.trim(),
              },
            ),
            child: Text(_profileText(ar: 'حفظ الروابط', en: 'Save links', es: 'Guardar enlaces', fr: 'Enregistrer les liens')),
          ),
        ],
      ),
    );
    for (final controller in controllers.values) {
      controller.dispose();
    }
    if (values == null || !mounted) return;

    try {
      final callable = FirebaseFunctions.instance.httpsCallable('setMemberProfileSocialLinks');
      await callable.call(<String, dynamic>{'links': values});
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم تحديث روابط التواصل بأمان.', en: 'Social links were updated securely.', es: 'Los enlaces sociales se actualizaron de forma segura.', fr: 'Les liens sociaux ont été mis à jour en toute sécurité.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تحديث روابط التواصل.', en: 'Could not update social links.', es: 'No se pudieron actualizar los enlaces sociales.', fr: 'Impossible de mettre à jour les liens sociaux.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'حدث خطأ غير متوقع أثناء حفظ الروابط.', en: 'An unexpected error occurred while saving the links.', es: 'Se produjo un error inesperado al guardar los enlaces.', fr: 'Une erreur inattendue s’est produite lors de l’enregistrement des liens.'))),
      );
    }
  }

  Future<void> _editProfile(Map<String, dynamic> profile) async {
    final fullName = TextEditingController(text: profile['displayName'] as String? ?? '');
    final profession = TextEditingController(text: profile['profession'] as String? ?? '');
    final country = TextEditingController(text: profile['country'] as String? ?? '');
    final region = TextEditingController(text: profile['region'] as String? ?? '');
    final bio = TextEditingController(text: profile['bio'] as String? ?? '');
    final interests = TextEditingController(
      text: (profile['interests'] as List<dynamic>? ?? const []).join(', '),
    );
    final goals = TextEditingController(
      text: (profile['goals'] as List<dynamic>? ?? const []).join(', '),
    );
    const genders = ['male', 'female'];
    const maritalStatuses = ['single', 'married', 'divorced', 'widowed'];
    var selectedGender = genders.contains(profile['gender'])
        ? profile['gender'] as String
        : 'male';
    var selectedMaritalStatus = maritalStatuses.contains(profile['maritalStatus'])
        ? profile['maritalStatus'] as String
        : 'single';
    final formKey = GlobalKey<FormState>();
    final values = await showDialog<Map<String, String>>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: Text(_profileText(ar: 'تعديل الملف الشخصي', en: 'Edit profile', es: 'Editar perfil', fr: 'Modifier le profil')),
          content: SizedBox(
            width: 440,
            child: Form(
              key: formKey,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _editField(fullName, _profileText(ar: 'الاسم الكامل', en: 'Full name', es: 'Nombre completo', fr: 'Nom complet'), maxLength: 80),
                    _editField(profession, _profileText(ar: 'المهنة', en: 'Profession', es: 'Profesión', fr: 'Profession'), maxLength: 80),
                    _editField(country, _profileText(ar: 'الدولة', en: 'Country', es: 'País', fr: 'Pays'), maxLength: 80),
                    _editField(region, _profileText(ar: 'المنطقة / المدينة', en: 'Region / city', es: 'Región / ciudad', fr: 'Région / ville'), maxLength: 80),
                    DropdownButtonFormField<String>(
                      initialValue: selectedGender,
                      decoration: InputDecoration(
                        labelText: _profileText(ar: 'الجنس', en: 'Gender', es: 'Género', fr: 'Genre'),
                        border: OutlineInputBorder(),
                      ),
                      items: [
                        DropdownMenuItem(value: 'male', child: Text(_profileText(ar: 'ذكر', en: 'Male', es: 'Hombre', fr: 'Homme'))),
                        DropdownMenuItem(value: 'female', child: Text(_profileText(ar: 'أنثى', en: 'Female', es: 'Mujer', fr: 'Femme'))),
                      ],
                      onChanged: (value) {
                        if (value != null) {
                          setDialogState(() => selectedGender = value);
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: selectedMaritalStatus,
                      decoration: InputDecoration(
                        labelText: _profileText(ar: 'الحالة الاجتماعية', en: 'Marital status', es: 'Estado civil', fr: 'État civil'),
                        border: OutlineInputBorder(),
                      ),
                      items: [
                        DropdownMenuItem(value: 'single', child: Text(_profileText(ar: 'أعزب / عزباء', en: 'Single', es: 'Soltero / soltera', fr: 'Célibataire'))),
                        DropdownMenuItem(value: 'married', child: Text(_profileText(ar: 'متزوج / متزوجة', en: 'Married', es: 'Casado / casada', fr: 'Marié / mariée'))),
                        DropdownMenuItem(value: 'divorced', child: Text(_profileText(ar: 'مطلق / مطلقة', en: 'Divorced', es: 'Divorciado / divorciada', fr: 'Divorcé / divorcée'))),
                        DropdownMenuItem(value: 'widowed', child: Text(_profileText(ar: 'أرمل / أرملة', en: 'Widowed', es: 'Viudo / viuda', fr: 'Veuf / veuve'))),
                      ],
                      onChanged: (value) {
                        if (value != null) {
                          setDialogState(() => selectedMaritalStatus = value);
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    _editField(bio, _profileText(ar: 'نبذة عنك', en: 'About you', es: 'Sobre ti', fr: 'À propos de vous'), maxLength: 500, maxLines: 4, bioField: true),
                    _editField(interests, _profileText(ar: 'الاهتمامات (اختياري، افصل بينها بفاصلة)', en: 'Interests (optional, separate with commas)', es: 'Intereses (opcional, separados por comas)', fr: 'Centres d’intérêt (facultatif, séparés par des virgules)'), maxLength: 800, required: false),
                    _editField(goals, _profileText(ar: 'الأهداف (اختياري): friendship, social_connection, romantic_dating, marriage', en: 'Goals (optional): friendship, social connection, dating, marriage', es: 'Objetivos (opcional): amistad, conexión social, citas, matrimonio', fr: 'Objectifs (facultatif) : amitié, lien social, rencontres, mariage'), maxLength: 400, required: false),
                  ],
                ),
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
            ),
            FilledButton(
              onPressed: () {
                if (formKey.currentState!.validate()) {
                  Navigator.pop(dialogContext, {
                    'fullName': fullName.text.trim(),
                    'profession': profession.text.trim(),
                    'country': country.text.trim(),
                    'region': region.text.trim(),
                    'gender': selectedGender,
                    'maritalStatus': selectedMaritalStatus,
                    'bio': bio.text.trim(),
                    'interests': interests.text,
                    'goals': goals.text,
                  });
                }
              },
              child: Text(_profileText(ar: 'حفظ التعديلات', en: 'Save changes', es: 'Guardar cambios', fr: 'Enregistrer les modifications')),
            ),
          ],
        ),
      ),
    );
    fullName.dispose();
    profession.dispose();
    country.dispose();
    region.dispose();
    bio.dispose();
    interests.dispose();
    goals.dispose();
    if (values == null || !mounted) return;

    List<String> splitList(String value) => value
        .split(',')
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList(growable: false);
    final updatedProfile = <String, dynamic>{
      'fullName': values['fullName'],
      'profession': values['profession'],
      'country': values['country'],
      'region': values['region'],
      'gender': values['gender'],
      'maritalStatus': values['maritalStatus'],
      'bio': values['bio'],
      'interests': splitList(values['interests']!),
      'goals': splitList(values['goals']!),
    };

    try {
      await FirebaseFunctions.instance.httpsCallable('updateMemberProfile').call({
        'profile': updatedProfile,
      });
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم حفظ تعديلات الملف الشخصي بنجاح.', en: 'Profile changes saved successfully.', es: 'Los cambios del perfil se guardaron correctamente.', fr: 'Les modifications du profil ont été enregistrées.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر حفظ تعديلات الملف الشخصي.', en: 'Could not save profile changes.', es: 'No se pudieron guardar los cambios del perfil.', fr: 'Impossible d’enregistrer les modifications du profil.'))),
      );
    }
  }

  Widget _editField(
    TextEditingController controller,
    String label, {
    int maxLength = 120,
    int maxLines = 1,
    bool required = true,
    bool bioField = false,
  }) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: TextFormField(
      controller: controller,
      maxLength: maxLength,
      maxLines: maxLines,
      decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
      validator: (value) {
        final text = value?.trim() ?? '';
        if (text.isEmpty && !required) return null;
        if (bioField) return text.length <= 500 ? null : _profileText(ar: 'الحد الأقصى 500 حرف.', en: 'Maximum 500 characters.', es: 'Máximo 500 caracteres.', fr: '500 caractères maximum.');
        if (text.isEmpty) return _profileText(ar: 'هذا الحقل مطلوب.', en: 'This field is required.', es: 'Este campo es obligatorio.', fr: 'Ce champ est obligatoire.');
        return null;
      },
    ),
  );

  Future<void> _changeProfileMedia(String slot) async {
    if (_changingProfileMedia || widget.currentUserId != widget.profileUserId) return;
    final file = await _imagePicker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 88,
      maxWidth: 1800,
      maxHeight: 1800,
    );
    if (file == null || !mounted) return;
    setState(() => _changingProfileMedia = true);
    try {
      final mediaId = await _memberMedia.uploadImage(
        file: file,
        purpose: 'avatar_cover',
      );
      await _memberMedia.selectProfileImage(mediaId: mediaId, slot: slot);
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(slot == 'avatar'
            ? _profileText(ar: 'تم اعتماد الصورة الشخصية الجديدة بعد اجتياز الفحص.', en: 'The new profile photo was approved after review.', es: 'La nueva foto de perfil se aprobó tras la revisión.', fr: 'La nouvelle photo de profil a été approuvée après vérification.')
            : _profileText(ar: 'تم اعتماد صورة الغلاف الجديدة بعد اجتياز الفحص.', en: 'The new cover photo was approved after review.', es: 'La nueva imagen de portada se aprobó tras la revisión.', fr: 'La nouvelle image de couverture a été approuvée après vérification.'))),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'لم يتم تغيير الصورة.', en: 'The image was not changed.', es: 'No se cambió la imagen.', fr: 'L’image n’a pas été modifiée.'))),
      );
    } finally {
      if (mounted) setState(() => _changingProfileMedia = false);
    }
  }

  Future<void> _useDefaultProfileMedia(String slot) async {
    if (_changingProfileMedia) return;
    setState(() => _changingProfileMedia = true);
    try {
      await FirebaseFunctions.instance.httpsCallable('resetMemberProfileMedia')
          .call({'slot': slot});
      if (!mounted) return;
      setState(() => _profileFuture = _loadProfile());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تمت إعادة الصورة إلى تصميم X-MOOD PLATFORM الافتراضي.', en: 'The image was reset to the default X-MOOD PLATFORM design.', es: 'La imagen se restableció al diseño predeterminado de X-MOOD PLATFORM.', fr: 'L’image a été réinitialisée au design par défaut de X-MOOD PLATFORM.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر إعادة الصورة الافتراضية.', en: 'Could not restore the default image.', es: 'No se pudo restaurar la imagen predeterminada.', fr: 'Impossible de restaurer l’image par défaut.'))),
      );
    } finally {
      if (mounted) setState(() => _changingProfileMedia = false);
    }
  }

  Future<Map<String, dynamic>> _loadProfile() async {
    if (!_profileSessionCurrent) return <String, dynamic>{};
    final targetUid = widget.profileUserId;
    final callable = FirebaseFunctions.instance.httpsCallable('getMemberProfile');
    final response = await callable.call(<String, dynamic>{
      'userId': targetUid,
    });
    if (!_profileSessionCurrent || widget.profileUserId != targetUid) {
      return <String, dynamic>{};
    }
    final profile = Map<String, dynamic>.from(response.data as Map);
    for (final slot in const ['avatar', 'cover']) {
      try {
        profile['${slot}Url'] = await _memberMedia.getSafeProfileImageUrl(
          userId: targetUid,
          slot: slot,
        );
      } catch (_) {
        profile['${slot}Url'] = null;
      }
      if (!_profileSessionCurrent || widget.profileUserId != targetUid) {
        return <String, dynamic>{};
      }
    }
    return profile;
  }

  @override
  void dispose() {
    unawaited(_profileAuthSubscription.cancel());
    _memberMedia.close();
    super.dispose();
  }

  Future<void> _showGiftCoinsDialog() async {
    if (_isTransferringCoins) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
            leading: const Icon(Icons.inventory_2_outlined),
            title: Text(_profileText(ar: 'اختر باقة لإهدائها إلى هذا العضو', en: 'Choose a package to gift to this member', es: 'Elige un paquete para regalar a este miembro', fr: 'Choisissez un pack à offrir à ce membre')),
            subtitle: Text(_profileText(ar: 'اختر باقة يحددها المالك، ثم تُستكمل عملية الشراء والتحقق', en: 'Choose an owner-defined package; purchase and verification follow.', es: 'Elige un paquete definido por el propietario; después se completan la compra y la verificación.', fr: 'Choisissez un pack défini par le propriétaire ; l’achat et la vérification suivent.')),
            onTap: () => Navigator.pop(sheetContext, 'package'),
          ),
          ListTile(
            leading: const Icon(Icons.account_balance_wallet_outlined),
            title: Text(_profileText(ar: 'إهداء مبلغ من رصيدك', en: 'Gift an amount from your balance', es: 'Regalar una cantidad de tu saldo', fr: 'Offrir un montant de votre solde')),
            subtitle: Text(_profileText(ar: 'يُخصم من رصيدك الحالي ويصل للمستلم بعد العمولة المعتمدة', en: 'The amount is deducted from your balance and reaches the recipient after the approved commission.', es: 'El importe se descuenta de tu saldo y llega al destinatario después de la comisión aprobada.', fr: 'Le montant est débité de votre solde et parvient au destinataire après la commission approuvée.')),
            onTap: () => Navigator.pop(sheetContext, 'balance'),
          ),
        ]),
      ),
    );
    if (!mounted || choice == null) return;
    if (choice == 'balance') {
      final amountController = TextEditingController();
      final amount = await showDialog<int>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_profileText(ar: 'إهداء من رصيد BetaCoins', en: 'Gift from BetaCoins balance', es: 'Regalar desde el saldo de BetaCoins', fr: 'Offrir depuis le solde BetaCoins')),
          content: TextField(
            controller: amountController,
            autofocus: true,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(
              labelText: _profileText(ar: 'المبلغ الإجمالي الذي سيُخصم من رصيدك', en: 'Total amount to be deducted from your balance', es: 'Importe total que se descontará de tu saldo', fr: 'Montant total à déduire de votre solde'),
              border: OutlineInputBorder(),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext),
              child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler'))),
            ElevatedButton(
              onPressed: () {
                final value = int.tryParse(amountController.text.trim());
                if (value != null && value > 0) Navigator.pop(dialogContext, value);
              },
              child: Text(_profileText(ar: 'متابعة', en: 'Continue', es: 'Continuar', fr: 'Continuer')),
            ),
          ],
        ),
      );
      amountController.dispose();
      if (amount == null || !mounted) return;
      await _quoteAndConfirmCoinTransfer(amount);
      return;
    }
    if (choice == 'package') await _showGiftCoinPackageDialog();
  }

  Future<void> _showGiftCoinPackageDialog() async {
    if (_isTransferringCoins) return;
    setState(() => _isTransferringCoins = true);
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getAvailableCoinPackages').call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final packages = (data['packages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .where((item) => item['active'] == true &&
              item['packageId'] is String && item['coins'] is num &&
              item['priceMinor'] is num)
          .toList(growable: false);
      if (!mounted) return;
      if (packages.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_profileText(ar: 'لا توجد باقات BetaCoins متاحة حالياً.', en: 'No BetaCoins packages are currently available.', es: 'No hay paquetes de BetaCoins disponibles en este momento.', fr: 'Aucun pack BetaCoins n’est disponible pour le moment.'))),
        );
        return;
      }
      final selected = await showModalBottomSheet<Map<String, dynamic>>(
        context: context,
        isScrollControlled: true,
        builder: (sheetContext) => SafeArea(
          child: SizedBox(
            height: MediaQuery.of(sheetContext).size.height * 0.65,
            child: ListView(
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(_profileText(ar: 'اختر باقة لإهدائها إلى هذا العضو', en: 'Gift a BetaCoins package', es: 'Regalar un paquete de BetaCoins', fr: 'Offrir un pack de BetaCoins'),
                    style: Theme.of(sheetContext).textTheme.titleLarge),
                ),
                ...packages.map((item) => ListTile(
                  leading: const Icon(Icons.card_giftcard_outlined),
                  title: Text(item['name'] as String? ?? _profileText(ar: 'باقة BetaCoins', en: 'BetaCoins package', es: 'Paquete de BetaCoins', fr: 'Pack BetaCoins')),
                  subtitle: Text(
                    '${item['coins']} BetaCoins • '
                    '${((item['priceMinor'] as num).toDouble() / 100).toStringAsFixed(2)} ${item['currency'] ?? 'EUR'}',
                  ),
                  trailing: const Icon(Icons.chevron_left),
                  onTap: () => Navigator.pop(sheetContext, item),
                )),
              ],
            ),
          ),
        ),
      );
      if (selected == null || !mounted) return;
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_profileText(ar: 'تأكيد طلب إهداء الباقة', en: 'Confirm package gift request', es: 'Confirmar solicitud de regalo del paquete', fr: 'Confirmer la demande de cadeau du pack')),
          content: Text(
            _profileText(ar: 'سيتم تسجيل طلب شراء باقة ${selected['name']} بقيمة ${((selected['priceMinor'] as num).toDouble() / 100).toStringAsFixed(2)} ${selected['currency'] ?? 'EUR'}، وستصل BetaCoins إلى صاحب هذا الملف فقط بعد تحقق المالك من الدفع واعتماد الطلب.', en: 'This will create a package purchase request for ${selected['name']} at ${((selected['priceMinor'] as num).toDouble() / 100).toStringAsFixed(2)} ${selected['currency'] ?? 'EUR'}. BetaCoins will reach this profile owner only after the Super Owner verifies payment and approves the request.', es: 'Se creará una solicitud de compra del paquete ${selected['name']} por ${((selected['priceMinor'] as num).toDouble() / 100).toStringAsFixed(2)} ${selected['currency'] ?? 'EUR'}. Los BetaCoins llegarán al titular del perfil solo después de que Super Owner verifique el pago y apruebe la solicitud.', fr: 'Une demande d’achat du pack ${selected['name']} de ${((selected['priceMinor'] as num).toDouble() / 100).toStringAsFixed(2)} ${selected['currency'] ?? 'EUR'} sera créée. Les BetaCoins ne seront crédités au titulaire du profil qu’après vérification du paiement et approbation par le Super Owner.'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler'))),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true),
              child: Text(_profileText(ar: 'متابعة طلب الهدية', en: 'Continue gift request', es: 'Continuar solicitud de regalo', fr: 'Continuer la demande de cadeau'))),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      final requestId = const Uuid().v4().replaceAll('-', '_');
      await FirebaseFunctions.instance.httpsCallable('createCoinPurchaseRequest').call({
        'kind': 'package',
        'packageId': selected['packageId'],
        'giftRecipientUid': widget.profileUserId,
        'requestId': requestId,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم تسجيل طلب إهداء الباقة. ستصل BetaCoins إلى المستلم بعد تحقق المالك من الدفع واعتماد الطلب.', en: 'The package gift request was recorded. No BetaCoins were issued; they will be credited only after payment verification and approval.', es: 'Se registró la solicitud de regalo del paquete. No se emitieron BetaCoins; se acreditarán solo tras verificar el pago y aprobarlo.', fr: 'La demande de cadeau du pack a été enregistrée. Aucun BetaCoins n’a été émis ; ils seront crédités uniquement après vérification et approbation du paiement.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تسجيل طلب إهداء الباقة.', en: 'Could not record the package gift request.', es: 'No se pudo registrar la solicitud de regalo del paquete.', fr: 'Impossible d’enregistrer la demande de cadeau du pack.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تسجيل طلب الهدية. لم يتم إصدار أي BetaCoins.', en: 'Could not record the gift request. No BetaCoins were issued.', es: 'No se pudo registrar la solicitud de regalo. No se emitieron BetaCoins.', fr: 'Impossible d’enregistrer la demande de cadeau. Aucun BetaCoins n’a été émis.'))),
      );
    } finally {
      if (mounted) setState(() => _isTransferringCoins = false);
    }
  }

  Future<void> _showGiftStoreItemDialog(String recipientName) async {
    if (_isGiftingStoreItem || widget.profileUserId == widget.currentUserId) return;
    setState(() => _isGiftingStoreItem = true);
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getStoreCatalog')
          .call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final items = (data['items'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .where((item) =>
              item['purchaseEnabled'] == true &&
              item['fulfillmentReady'] == true &&
              item['itemId'] is String &&
              (item['priceCoins'] as num?) != null &&
              (item['priceCoins'] as num).toInt() > 0)
          .toList(growable: false);
      if (!mounted) return;
      if (items.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_profileText(ar: 'لا توجد حالياً ميزات جاهزة للإهداء من المتجر.', en: 'No store features are currently ready to be gifted.', es: 'No hay funciones de la tienda disponibles para regalar en este momento.', fr: 'Aucune fonctionnalité de la boutique n’est actuellement disponible en cadeau.'))),
        );
        return;
      }
      final selected = await showModalBottomSheet<Map<String, dynamic>>(
        context: context,
        isScrollControlled: true,
        builder: (sheetContext) => SafeArea(
          child: SizedBox(
            height: MediaQuery.of(sheetContext).size.height * 0.72,
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    _profileText(ar: 'اختر ميزة لإهدائها', en: 'Choose a feature to gift', es: 'Elegir una función para regalar', fr: 'Choisir une fonctionnalité à offrir'),
                    style: Theme.of(sheetContext).textTheme.titleLarge,
                  ),
                ),
                Expanded(
                  child: ListView.separated(
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final item = items[index];
                      final name = item['name'] as String? ?? _profileText(ar: 'ميزة من متجر X-MOOD PLATFORM', en: 'X-MOOD PLATFORM store feature', es: 'Función de la tienda X-MOOD PLATFORM', fr: 'Fonctionnalité de la boutique X-MOOD PLATFORM');
                      final price = (item['priceCoins'] as num).toInt();
                      final duration = (item['durationDays'] as num?)?.toInt();
                      return ListTile(
                        leading: const CircleAvatar(child: Icon(Icons.card_giftcard_outlined)),
                        title: Text(name),
                        subtitle: Text(
                          '$price BetaCoins'
                          '${duration == null ? ' • ${_profileText(ar: 'ميزة دائمة', en: 'Permanent feature', es: 'Función permanente', fr: 'Fonctionnalité permanente')}' : ' • $duration ${_profileText(ar: 'يوماً', en: 'days', es: 'días', fr: 'jours')}'}',
                        ),
                        trailing: const Icon(Icons.chevron_left),
                        onTap: () => Navigator.pop(sheetContext, item),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      if (selected == null || !mounted) return;
      final itemId = selected['itemId'] as String;
      final name = selected['name'] as String? ?? _profileText(ar: 'ميزة من متجر X-MOOD PLATFORM', en: 'X-MOOD PLATFORM store feature', es: 'Función de la tienda X-MOOD PLATFORM', fr: 'Fonctionnalité de la boutique X-MOOD PLATFORM');
      final price = (selected['priceCoins'] as num).toInt();
      final duration = (selected['durationDays'] as num?)?.toInt();
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_profileText(ar: 'تأكيد إهداء الميزة', en: 'Confirm feature gift', es: 'Confirmar regalo de función', fr: 'Confirmer le cadeau de fonctionnalité')),
          content: Text(
            _profileText(ar: 'ستُهدي "$name" إلى $recipientName مقابل $price BetaCoins. ${duration == null ? 'هذه ميزة دائمة.' : 'مدة الاستحقاق $duration يوماً.'} سيتم التحقق من أهلية المستلم وخصم المبلغ ومنح الميزة خادمياً.', en: 'You are gifting "$name" to $recipientName for $price BetaCoins. ${duration == null ? 'Permanent feature.' : 'Entitlement duration: $duration days.'} Recipient eligibility, deduction and feature granting will be verified and processed server-side.', es: 'Regalas "$name" a $recipientName por $price BetaCoins. ${duration == null ? 'Función permanente.' : 'Duración del beneficio: $duration días.'} La elegibilidad del destinatario, el descuento y la concesión se verificarán y procesarán en el servidor.', fr: 'Vous offrez « $name » à $recipientName pour $price BetaCoins. ${duration == null ? 'Fonctionnalité permanente.' : 'Durée de l’avantage : $duration jours.'} L’éligibilité du destinataire, le débit et l’attribution seront vérifiés et traités côté serveur.'),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
            ),
            FilledButton.icon(
              onPressed: () => Navigator.pop(dialogContext, true),
              icon: const Icon(Icons.card_giftcard_outlined),
              label: Text(_profileText(ar: 'تأكيد الإهداء', en: 'Confirm gift', es: 'Confirmar regalo', fr: 'Confirmer le cadeau')),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      final requestId = const Uuid().v4();
      final giftResponse = await FirebaseFunctions.instance
          .httpsCallable('giftStoreEntitlement')
          .call({
        'recipientUid': widget.profileUserId,
        'itemId': itemId,
        'requestId': requestId,
        'expectedPriceCoins': price,
      });
      final receipt = Map<String, dynamic>.from(giftResponse.data as Map);
      if (receipt['recipientUid'] != widget.profileUserId ||
          receipt['itemId'] != itemId ||
          receipt['giftId'] is! String) {
        throw StateError('STORE_GIFT_RECEIPT_MISMATCH');
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تم إهداء "$name" إلى صاحب هذا الملف بنجاح.', en: '"$name" was successfully gifted to this profile owner.', es: '"$name" se regaló correctamente al titular de este perfil.', fr: '« $name » a bien été offert au titulaire de ce profil.'))),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر إتمام إهداء الميزة.', en: 'Could not complete the feature gift.', es: 'No se pudo completar el regalo de la función.', fr: 'Impossible de terminer le cadeau de la fonctionnalité.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تأكيد الإهداء. لم نعرض نجاحاً غير مؤكد.', en: 'Could not confirm the gift. No unverified success was displayed.', es: 'No se pudo confirmar el regalo. No se mostró un éxito sin verificar.', fr: 'Impossible de confirmer le cadeau. Aucun succès non vérifié n’a été affiché.'))),
      );
    } finally {
      if (mounted) setState(() => _isGiftingStoreItem = false);
    }
  }

  Future<void> _quoteAndConfirmCoinTransfer(int amount) async {
    setState(() => _isTransferringCoins = true);
    try {
      final quote = await _coinService.getTransferQuote(amount);
      if (!mounted) return;
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_profileText(ar: 'مراجعة التحويل والعمولة', en: 'Review transfer and commission', es: 'Revisar transferencia y comisión', fr: 'Vérifier le transfert et la commission')),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _summaryRow(_profileText(ar: 'المبلغ الذي سيُخصم منك', en: 'Amount to be deducted', es: 'Importe que se descontará', fr: 'Montant à débiter'), _profileText(ar: '${quote.grossAmount} BetaCoins', en: '${quote.grossAmount} BetaCoins', es: '${quote.grossAmount} BetaCoins', fr: '${quote.grossAmount} BetaCoins')),
              _summaryRow(
                _profileText(ar: 'عمولة المنصة (${quote.commissionPercent.toStringAsFixed(2)}%)', en: 'Platform commission (${quote.commissionPercent.toStringAsFixed(2)}%)', es: 'Comisión de la plataforma (${quote.commissionPercent.toStringAsFixed(2)}%)', fr: 'Commission de la plateforme (${quote.commissionPercent.toStringAsFixed(2)}%)'),
                _profileText(ar: '${quote.commissionAmount} BetaCoins', en: '${quote.commissionAmount} BetaCoins', es: '${quote.commissionAmount} BetaCoins', fr: '${quote.commissionAmount} BetaCoins'),
              ),
              const Divider(),
              _summaryRow(_profileText(ar: 'الصافي الذي سيصل للعضو', en: 'Net amount the member will receive', es: 'Importe neto que recibirá el miembro', fr: 'Montant net que le membre recevra'), _profileText(ar: '${quote.netAmount} BetaCoins', en: '${quote.netAmount} BetaCoins', es: '${quote.netAmount} BetaCoins', fr: '${quote.netAmount} BetaCoins')),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: Text(_profileText(ar: 'تأكيد التحويل', en: 'Confirm transfer', es: 'Confirmar transferencia', fr: 'Confirmer le transfert')),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;

      final transferKey = '${widget.profileUserId}:$amount';
      if (_pendingTransferKey != transferKey || _pendingTransferRequestId == null) {
        _pendingTransferKey = transferKey;
        _pendingTransferRequestId = const Uuid().v4();
      }
      final receipt = await _coinService.transferCoins(
        recipientUid: widget.profileUserId,
        amount: amount,
        requestId: _pendingTransferRequestId!,
        expectedCommissionBps: quote.commissionBps,
      );
      _pendingTransferKey = null;
      _pendingTransferRequestId = null;
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            _profileText(ar: 'تم التحويل: وصل ${receipt.netAmount} BetaCoins، وعمولة المنصة ${receipt.commissionAmount} BetaCoins. رقم العملية: ${receipt.transferId}', en: 'Transfer complete: ${receipt.netAmount} BetaCoins received by the member; platform commission ${receipt.commissionAmount} BetaCoins. Transaction ID: ${receipt.transferId}', es: 'Transferencia completada: el miembro recibió ${receipt.netAmount} BetaCoins; comisión de la plataforma ${receipt.commissionAmount} BetaCoins. ID de transacción: ${receipt.transferId}', fr: 'Transfert terminé : le membre a reçu ${receipt.netAmount} BetaCoins ; commission de la plateforme ${receipt.commissionAmount} BetaCoins. Identifiant de transaction : ${receipt.transferId}'),
          ),
        ),
      );
    } on FirebaseFunctionsException catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر إتمام التحويل. حاول مرة أخرى.', en: 'Could not complete the transfer. Try again.', es: 'No se pudo completar la transferencia. Inténtalo de nuevo.', fr: 'Vérifiez votre connexion et réessayez.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'حدث خطأ أثناء التحويل. لم نعرض نجاحاً غير مؤكد.', en: 'An error occurred during the transfer. No unverified success was displayed.', es: 'Se produjo un error durante la transferencia. No se mostró un éxito sin verificar.', fr: 'Une erreur est survenue pendant le transfert. Aucun succès non vérifié n’a été affiché.'))),
      );
    } finally {
      if (mounted) setState(() => _isTransferringCoins = false);
    }
  }

  Widget _summaryRow(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(child: Text(label)),
            const SizedBox(width: 12),
            Text(value, style: const TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
      );

  Future<void> _signOut() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_profileText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter')),
        content: Text(_profileText(ar: 'هل تريد إنهاء جلسة الدخول والخروج من X-MOOD PLATFORM؟', en: 'Do you want to sign out of X-MOOD PLATFORM?', es: '¿Quieres cerrar sesión en X-MOOD PLATFORM?', fr: 'Voulez-vous vous déconnecter de X-MOOD PLATFORM ?')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(_profileText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
          ),
          FilledButton.icon(
            onPressed: () => Navigator.pop(dialogContext, true),
            icon: const Icon(Icons.logout),
            label: Text(_profileText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await AuthService().signOut();
      // AuthGate listens to FirebaseAuth.authStateChanges and returns to LoginScreen.
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profileText(ar: 'تعذر تسجيل الخروج. تحقق من الاتصال ثم حاول مجدداً.', en: 'Could not sign out. Check your connection and try again.', es: 'No se pudo cerrar la sesión. Comprueba la conexión e inténtalo de nuevo.', fr: 'Impossible de se déconnecter. Vérifiez votre connexion et réessayez.'))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_profileSessionCurrent) {
      // Do not display cached private profile data or actions across identities.
      return Scaffold(
        appBar: AppBar(title: const Text('X-MOOD PLATFORM')),
        body: Center(child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            _profileText(
              ar: 'انتهت جلسة عرض الملف. افتح الملف مجدداً بعد تسجيل الدخول.',
              en: 'This profile session has ended. Reopen the profile after signing in.',
              es: 'La sesión del perfil ha terminado. Vuelve a abrirlo después de iniciar sesión.',
              fr: 'La session du profil est terminée. Rouvrez le profil après connexion.',
            ),
            textAlign: TextAlign.center,
          ),
        )),
      );
    }
    final isMyProfile = widget.currentUserId == widget.profileUserId;
    return Scaffold(
      appBar: AppBar(
        title: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: AlignmentDirectional.centerStart,
          child: Text(_profileText(ar: 'الملف الشخصي | X-MOOD PLATFORM', en: 'Profile | X-MOOD PLATFORM', es: 'Perfil | X-MOOD PLATFORM', fr: 'Profil | X-MOOD PLATFORM')),
        ),
        backgroundColor: Colors.black87,
        actions: [
          if (isMyProfile)
            IconButton(
              tooltip: _profileText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter'),
              onPressed: _signOut,
              icon: const Icon(Icons.logout),
            ),
        ],
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || !snapshot.hasData) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.lock_outline, size: 48),
                    const SizedBox(height: 12),
                    Text(
                      _profileText(ar: 'تعذر عرض الملف. قد يكون خاصاً أو غير متاح حالياً.', en: 'Could not display this profile.', es: 'No se pudo mostrar este perfil.', fr: 'Impossible d’afficher ce profil.'),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: () => setState(() {
                        _profileFuture = _loadProfile();
                        _sovereignAdmission = _checkOwnSovereignAdmission();
                      }),
                      child: Text(_profileText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                    ),
                  ],
                ),
              ),
            );
          }

          final data = snapshot.data!;
          final name = (data['displayName'] as String?) ?? _profileText(ar: 'عضو X-MOOD PLATFORM', en: 'X-MOOD PLATFORM member', es: 'Miembro de X-MOOD PLATFORM', fr: 'Membre de X-MOOD PLATFORM');
          final vipActive = data['vipActive'] == true;
          final activeTitle = (data['activeTitle'] as String?)?.trim() ?? '';
          final activeFeatures = (data['activeFeatures'] as List<dynamic>? ?? const [])
              .whereType<Map>()
              .map((item) => Map<String, dynamic>.from(item))
              .toList(growable: false);
          final activeItemIds = activeFeatures
              .map((feature) => feature['itemId'] as String? ?? '')
              .toSet();
          final hasAvatarFrame = activeItemIds.contains('avatar_frame_30d');
          final hasColoredUsername = activeItemIds.contains('username_color_30d');
          final hasAnimatedUsername = activeItemIds.contains('username_animated_30d');
          final hasProfileTheme = activeItemIds.contains('profile_theme_30d');
          final hasProfileLayout = activeItemIds.contains('profile_layout_30d');
          final hasProfilePin = activeItemIds.contains('profile_pin_30d');
          final hasVisitorGreeting = activeItemIds.contains('visitor_greeting_30d');
          final hasProfileAnalytics = activeItemIds.contains('profile_analytics_30d');
          final pinnedSection = hasProfilePin ? (data['pinnedProfileSection'] as String? ?? 'interests') : '';
          final visitorGreeting = (data['visitorGreeting'] as String?) ?? '';
          final analytics = Map<String, dynamic>.from(
            data['profileAnalytics'] as Map? ?? const <String, dynamic>{},
          );
          final discoveryBoostActive = data['discoveryBoostActive'] == true;
          final ghostModeActive = data['ghostModeActive'] == true;
          final username = (data['username'] as String?) ?? '';
          final bio = (data['bio'] as String?) ?? '';
          final profession = (data['profession'] as String?) ?? '';
          final country = (data['country'] as String?) ?? '';
          final region = (data['region'] as String?) ?? '';
          final interests = (data['interests'] as List<dynamic>? ?? const []);
          final profileVisibility = (data['profileVisibility'] as String?) ?? 'private';
          final socialLinks = Map<String, dynamic>.from(
            data['socialLinks'] as Map? ?? const <String, dynamic>{},
          );
          final canManageSocialLinks = data['canManageSocialLinks'] == true;
          final hiddenSocialLinks = (data['hiddenSocialLinks'] as List<dynamic>? ?? const [])
              .whereType<String>()
              .toSet();

          return Container(
            color: hasProfileTheme ? const Color(0xFFF3EAF8) : null,
            child: SafeArea(
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 960),
                  child: ListView(
            key: ValueKey('member-profile-' + widget.profileUserId),
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              Stack(
                children: [
                  Container(
                    height: MediaQuery.sizeOf(context).width >= 900
                        ? 230 : 170,
                    width: double.infinity,
                    color: Colors.blueGrey.shade900,
                    child: data['coverUrl'] is String
                        ? Image.network(
                            data['coverUrl'] as String,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => const Center(
                              child: Icon(Icons.favorite, color: Colors.white, size: 52),
                            ),
                          )
                        : const Center(
                            child: Icon(Icons.favorite, color: Colors.white, size: 52),
                          ),
                  ),
                  if (isMyProfile)
                    PositionedDirectional(
                      end: 12,
                      bottom: 12,
                      child: FilledButton.tonalIcon(
                        onPressed: _changingProfileMedia ? null : () => _changeProfileMedia('cover'),
                        icon: const Icon(Icons.photo_camera_outlined),
                        label: Text(_profileText(ar: 'تغيير الغلاف', en: 'Change cover', es: 'Cambiar portada', fr: 'Changer la couverture')),
                      ),
                    ),
                ],
              ),
              Transform.translate(
                offset: const Offset(0, -42),
                child: hasAvatarFrame
                    ? AnimatedPremiumAvatarFrame(child: CircleAvatar(
                  radius: 50,
                  backgroundColor: Colors.deepPurple,
                  backgroundImage: data['avatarUrl'] is String
                      ? NetworkImage(data['avatarUrl'] as String)
                      : null,
                  child: data['avatarUrl'] is String
                      ? null
                      : const Icon(
                          Icons.favorite_rounded,
                          size: 42,
                          color: Colors.white,
                        ),
                ))
                    : CircleAvatar(
                  radius: 50,
                  backgroundColor: Colors.deepPurple,
                  backgroundImage: data['avatarUrl'] is String
                      ? NetworkImage(data['avatarUrl'] as String)
                      : null,
                  child: data['avatarUrl'] is String
                      ? null
                      : const Icon(
                          Icons.favorite_rounded,
                          size: 42,
                          color: Colors.white,
                        ),
                ),
              ),
              if (isMyProfile)
                Transform.translate(
                  offset: const Offset(0, -34),
                  child: Wrap(
                    alignment: WrapAlignment.center,
                    spacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _changingProfileMedia ? null : () => _changeProfileMedia('avatar'),
                        icon: const Icon(Icons.account_circle_outlined),
                        label: Text(_profileText(ar: 'تغيير الصورة الشخصية', en: 'Change profile photo', es: 'Cambiar foto de perfil', fr: 'Changer la photo de profil')),
                      ),
                      TextButton.icon(
                        onPressed: _changingProfileMedia ? null : () => _useDefaultProfileMedia('avatar'),
                        icon: const Icon(Icons.restore),
                        label: Text(_profileText(ar: 'الافتراضية', en: 'Default photo', es: 'Foto predeterminada', fr: 'Photo par défaut')),
                      ),
                      TextButton.icon(
                        onPressed: _changingProfileMedia ? null : () => _useDefaultProfileMedia('cover'),
                        icon: const Icon(Icons.restore),
                        label: Text(_profileText(ar: 'غلاف افتراضي', en: 'Default cover', es: 'Portada predeterminada', fr: 'Couverture par défaut')),
                      ),
                    ],
                  ),
                ),
              Transform.translate(
                offset: const Offset(0, -30),
                child: Container(
                  margin: const EdgeInsets.symmetric(horizontal: 12),
                  padding: hasProfileLayout ? const EdgeInsets.all(14) : EdgeInsets.zero,
                  decoration: hasProfileLayout
                      ? BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.92),
                          borderRadius: BorderRadius.circular(22),
                          border: Border.all(color: const Color(0xFFD7B8E8)),
                          boxShadow: const [
                            BoxShadow(color: Color(0x18000000), blurRadius: 14, offset: Offset(0, 4)),
                          ],
                        )
                      : null,
                  child: Column(
                  children: [
                    if (hasAnimatedUsername)
                      AnimatedPremiumUsername(
                        text: name,
                        colored: hasColoredUsername,
                        animated: true,
                      )
                    else
                      Text(
                        name,
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                          color: hasColoredUsername ? const Color(0xFF8B4AC8) : null,
                        ),
                      ),
                    if (discoveryBoostActive)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Chip(
                          avatar: const Icon(Icons.trending_up, size: 16),
                          label: Text(_profileText(ar: 'ظهور معزز', en: 'Boosted visibility', es: 'Visibilidad mejorada', fr: 'Visibilité renforcée')),
                          visualDensity: VisualDensity.compact,
                        ),
                      ),
                    if (vipActive)
                      const Padding(
                        padding: EdgeInsets.only(top: 6),
                        child: Chip(
                          avatar: Icon(Icons.workspace_premium, size: 18),
                          label: Text('VIP'),
                        ),
                      ),
                    if (activeTitle.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          activeTitle,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                    if (isMyProfile && activeItemIds.contains('title_custom'))
                      TextButton.icon(
                        onPressed: () => _editCustomTitle(activeTitle),
                        icon: const Icon(Icons.edit_outlined, size: 16),
                        label: Text(_profileText(ar: 'تخصيص اللقب', en: 'Customize title', es: 'Personalizar título', fr: 'Personnaliser le titre')),
                      ),
                    if (activeFeatures.any((feature) =>
                        feature['category'] != 'vip' && feature['category'] != 'title'))
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Wrap(
                          alignment: WrapAlignment.center,
                          spacing: 6,
                          runSpacing: 4,
                          children: activeFeatures
                              .where((feature) =>
                                  feature['category'] != 'vip' &&
                                  feature['category'] != 'title')
                              .map((feature) {
                            final category = feature['category'] as String? ?? '';
                            final label = switch (category) {
                              'badge' => feature['itemName'] as String? ?? _profileText(ar: 'وسام', en: 'Badge', es: 'Insignia', fr: 'Badge'),
                              'frame' => _profileText(ar: 'إطار مميز', en: 'Premium frame', es: 'Marco prémium', fr: 'Cadre premium'),
                              'username_style' => _profileText(ar: 'نمط اسم', en: 'Username style', es: 'Estilo de nombre de usuario', fr: 'Style du nom d’utilisateur'),
                              'analytics' => _profileText(ar: 'تحليلات', en: 'Analytics', es: 'Analítica', fr: 'Analyses'),
                              'profile_layout' => _profileText(ar: 'ملف احترافي', en: 'Professional profile layout', es: 'Diseño de perfil profesional', fr: 'Mise en page de profil professionnel'),
                              'boost' => _profileText(ar: 'ظهور معزز', en: 'Profile boost', es: 'Impulso de perfil', fr: 'Mise en avant du profil'),
                              'theme' => _profileText(ar: 'ثيم مميز', en: 'Premium theme', es: 'Tema prémium', fr: 'Thème premium'),
                              'greeting' => _profileText(ar: 'ترحيب الزوار', en: 'Visitor greeting', es: 'Saludo para visitantes', fr: 'Message d’accueil des visiteurs'),
                              'privacy' => _profileText(ar: 'ميزة خصوصية', en: 'Privacy feature', es: 'Función de privacidad', fr: 'Fonctionnalité de confidentialité'),
                              _ => feature['itemName'] as String? ?? _profileText(ar: 'ميزة مميزة', en: 'Premium feature', es: 'Función prémium', fr: 'Fonctionnalité premium'),
                            };
                            return Chip(
                              avatar: const Icon(Icons.stars_outlined, size: 16),
                              label: Text(label),
                              visualDensity: VisualDensity.compact,
                            );
                          }).toList(growable: false),
                        ),
                      ),
                    if (username.isNotEmpty) Text('@$username'),
                    if (data['biometricVerificationBadgeActive'] == true)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Chip(
                          avatar: const Icon(Icons.verified, size: 18),
                          label: Text(_profileText(ar: 'موثّق بيومترياً', en: 'Biometrically verified', es: 'Verificado biométricamente', fr: 'Vérifié biométriquement')),
                          visualDensity: VisualDensity.compact,
                        ),
                      ),
                    if (data['coinBalanceLocked'] == true)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Chip(
                          avatar: const Icon(Icons.lock_outline, size: 18),
                          label: Text(_profileText(ar: 'رصيد BetaCoins مخفي', en: 'BetaCoins balance hidden', es: 'Saldo de BetaCoins oculto', fr: 'Solde BetaCoins masqué')),
                          visualDensity: VisualDensity.compact,
                        ),
                      )
                    else if (data['coins'] is num)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Chip(
                          avatar: const Icon(Icons.monetization_on_outlined, size: 18),
                          label: Text(_profileText(ar: 'الرصيد: ${(data['coins'] as num).toInt()} BetaCoins', en: 'Balance: ${(data['coins'] as num).toInt()} BetaCoins', es: 'Saldo: ${(data['coins'] as num).toInt()} BetaCoins', fr: 'Solde : ${(data['coins'] as num).toInt()} BetaCoins')),
                          visualDensity: VisualDensity.compact,
                        ),
                      ),

                    if (pinnedSection == 'bio' && bio.isNotEmpty)
                      Card(
                        margin: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            children: [
                              Text(_profileText(ar: 'نبذة مثبتة', en: 'Pinned biography', es: 'Biografía fijada', fr: 'Biographie épinglée'), style: const TextStyle(fontWeight: FontWeight.bold)),
                              const SizedBox(height: 6),
                              Text(bio, textAlign: TextAlign.center),
                            ],
                          ),
                        ),
                      ),
                    if (pinnedSection != 'bio' && bio.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
                        child: Text(bio, textAlign: TextAlign.center),
                      ),
                    if (profession.isNotEmpty || region.isNotEmpty || country.isNotEmpty)
                      Text([profession, region, country].where((value) => value.isNotEmpty).join(' • ')),
                    if (pinnedSection == 'interests' && interests.isNotEmpty)
                      Card(
                        margin: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            children: [
                              Text(_profileText(ar: 'اهتمامات مثبتة', en: 'Pinned interests', es: 'Intereses fijados', fr: 'Centres d’intérêt épinglés'), style: const TextStyle(fontWeight: FontWeight.bold)),
                              const SizedBox(height: 6),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                alignment: WrapAlignment.center,
                                children: interests.map((item) => Chip(label: Text('$item'))).toList(),
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (pinnedSection != 'interests' && interests.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.all(16),
                        child: Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          alignment: WrapAlignment.center,
                          children: interests.map((item) => Chip(label: Text('$item'))).toList(),
                        ),
                      ),
                  ],
                  ),
                ),
              ),
              if (pinnedSection == 'gallery')
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                  child: Card(
                    child: ListTile(
                      leading: const Icon(Icons.push_pin_outlined),
                      title: Text(_profileText(ar: 'معرض الصور المثبت', en: 'Pinned photo gallery', es: 'Galería de fotos fijada', fr: 'Galerie photos épinglée')),
                      trailing: const Icon(Icons.arrow_forward_ios, size: 16),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ProfileGalleryScreen(
                            profileUserId: widget.profileUserId,
                            currentUserId: widget.currentUserId,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              if (!isMyProfile && visitorGreeting.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Row(
                        children: [
                          const Icon(Icons.waving_hand_outlined),
                          const SizedBox(width: 10),
                          Expanded(child: Text(visitorGreeting)),
                        ],
                      ),
                    ),
                  ),
                ),
              if (isMyProfile && hasVisitorGreeting)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.waving_hand_outlined),
                    label: Text(_profileText(ar: 'تعديل رسالة ترحيب الزوار', en: 'Edit visitor greeting', es: 'Editar saludo para visitantes', fr: 'Modifier le message d’accueil des visiteurs')),
                    onPressed: () => _editVisitorGreeting(visitorGreeting),
                  ),
                ),
              if (isMyProfile && hasProfilePin)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.push_pin_outlined),
                    label: Text(_profileText(ar: 'اختيار القسم المثبت', en: 'Choose pinned section', es: 'Elegir sección fijada', fr: 'Choisir la section épinglée')),
                    onPressed: () => _choosePinnedSection(pinnedSection),
                  ),
                ),
              if (isMyProfile && hasProfileAnalytics)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                  child: Card(
                    child: ListTile(
                      leading: const Icon(Icons.analytics_outlined),
                      title: Text(_profileText(ar: 'زيارات ملفك خلال آخر 7 أيام', en: 'Profile visits in the last 7 days', es: 'Visitas al perfil en los últimos 7 días', fr: 'Visites du profil au cours des 7 derniers jours')),
                      trailing: Text(
                        '${(analytics['last7DaysViews'] as num?)?.toInt() ?? 0}',
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                      ),
                    ),
                  ),
                ),
              if (isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.edit_outlined),
                    label: Text(_profileText(ar: 'تعديل بيانات الملف الشخصي', en: 'Edit profile', es: 'Editar perfil', fr: 'Modifier le profil')),
                    onPressed: () => _editProfile(data),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.photo_library_outlined),
                  label: Text(_profileText(ar: 'معرض الصور', en: 'Photo gallery', es: 'Galería de fotos', fr: 'Galerie de photos')),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => ProfileGalleryScreen(
                        profileUserId: widget.profileUserId,
                        currentUserId: widget.currentUserId,
                      ),
                    ),
                  ),
                ),
              ),
              if (socialLinks.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _profileText(ar: 'روابط التواصل', en: 'Social links', es: 'Enlaces sociales', fr: 'Liens sociaux'),
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                          ),
                          const SizedBox(height: 8),
                          for (final entry in socialLinks.entries)
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 4),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: SelectableText(
                                      '${entry.key}: ${entry.value}'
                                      '${isMyProfile && hiddenSocialLinks.contains(entry.key) ? ' (${_profileText(ar: 'مخفي عن الأعضاء', en: 'hidden from members', es: 'oculto para los miembros', fr: 'masqué aux membres')})' : ''}',
                                    ),
                                  ),
                                  if (isMyProfile)
                                    IconButton(
                                      tooltip: hiddenSocialLinks.contains(entry.key)
                                          ? _profileText(ar: 'إظهار الرابط للأعضاء', en: 'Show link to members', es: 'Mostrar enlace a los miembros', fr: 'Afficher le lien aux membres')
                                          : _profileText(ar: 'إخفاء الرابط عن الأعضاء', en: 'Hide link from members', es: 'Ocultar enlace a los miembros', fr: 'Masquer le lien aux membres'),
                                      onPressed: () => _setSocialLinkHidden(
                                        entry.key,
                                        !hiddenSocialLinks.contains(entry.key),
                                      ),
                                      icon: Icon(hiddenSocialLinks.contains(entry.key)
                                          ? Icons.visibility_off_outlined
                                          : Icons.visibility_outlined),
                                    ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              if (isMyProfile)
                FutureBuilder<bool>(
                  future: _sovereignAdmission,
                  builder: (context, admission) {
                    if (admission.data != true) return const SizedBox.shrink();
                    return Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                      child: OutlinedButton.icon(
                        icon: const Icon(Icons.admin_panel_settings_outlined),
                        label: Text(_profileText(ar: 'لوحة القيادة والتحكم والسيطرة', en: 'Sovereign command and control', es: 'Mando y control soberano', fr: 'Commandement et contrôle souverains')),
                        onPressed: _openSovereignControl,
                      ),
                    );
                  },
                ),
              if (isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.shield_outlined),
                    label: Text(_profileText(ar: 'مركز السلامة والبلاغات', en: 'Safety and reports center', es: 'Centro de seguridad e informes', fr: 'Centre de sécurité et de signalement')),
                    onPressed: () => _openSafetyCenter(),
                  ),
                ),
              if (isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.link),
                    label: Text(_profileText(ar: 'إدارة روابط التواصل', en: 'Manage social links', es: 'Administrar enlaces sociales', fr: 'Gérer les liens sociaux')),
                    onPressed: () => _manageSocialLinks(data),
                  ),
                ),
              if (isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    onPressed: _checkingEmailRenewal ? null : _renewEmailVerification,
                    icon: _checkingEmailRenewal
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.mark_email_read_outlined),
                    label: Text(_profileText(
                      ar: 'التحقق من البريد وتجديده — 500 BetaCoins أول مرة وكل 90 يوماً',
                      en: 'Email verification and renewal — 500 BetaCoins on first verification and every 90 days',
                      es: 'Verificación y renovación del correo — 500 BetaCoins en la primera verificación y cada 90 días',
                      fr: 'Vérification et renouvellement de l’e-mail — 500 BetaCoins à la première vérification puis tous les 90 jours',
                    )),
                  ),
                ),
              if (isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                  child: OutlinedButton.icon(
                    onPressed: _openBiometricVerification,
                    icon: const Icon(Icons.verified_user_outlined),
                    label: Text(_profileText(
                      ar: 'التوثيق البيومتري — 1,500 BetaCoins عند قبول Super Owner وكل تجديد مقبول بعد 30 يوماً',
                      en: 'Biometric verification — 1,500 BetaCoins on each Super Owner approval, including renewals after 30 days',
                      es: 'Verificación biométrica — 1,500 BetaCoins con cada aprobación de Super Owner, incluidas las renovaciones tras 30 días',
                      fr: 'Vérification biométrique — 1 500 BetaCoins à chaque approbation du Super Owner, y compris les renouvellements après 30 jours',
                    )),
                  ),
                ),
              if (isMyProfile && !canManageSocialLinks)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: Text(
                    _profileText(ar: 'إضافة روابط جديدة تتطلب توثيقاً بيومترياً نشطاً. يمكنك حذف الروابط الحالية في أي وقت.', en: 'Adding new social links requires active biometric verification. You can remove existing links at any time.', es: 'Añadir nuevos enlaces sociales requiere verificación biométrica activa. Puedes eliminar los enlaces existentes en cualquier momento.', fr: 'L’ajout de nouveaux liens sociaux nécessite une vérification biométrique active. Vous pouvez supprimer les liens existants à tout moment.'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.grey),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.auto_awesome),
                  label: Text(_profileText(ar: 'مشاهدة قصص X-MOOD PLATFORM', en: 'View X-MOOD PLATFORM stories', es: 'Ver historias de X-MOOD PLATFORM', fr: 'Voir les stories de X-MOOD PLATFORM')),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => StoriesScreen(currentUserId: widget.currentUserId),
                    ),
                  ),
                ),
              ),
              if (isMyProfile && activeItemIds.contains('ghost_mode_7d'))
                SwitchListTile(
                  title: Text(_profileText(ar: 'وضع التخفي', en: 'Ghost mode', es: 'Modo invisible', fr: 'Mode furtif')),
                  subtitle: Text(_profileText(ar: 'يخفي ملفك من نتائج الاكتشاف أثناء سريان الاستحقاق.', en: 'Hides your profile from discovery results while the entitlement is active.', es: 'Oculta tu perfil de los resultados de descubrimiento mientras la prestación esté activa.', fr: 'Masque votre profil des résultats de découverte tant que l’avantage est actif.')),
                  value: ghostModeActive,
                  onChanged: _setGhostMode,
                  secondary: const Icon(Icons.visibility_off_outlined),
                ),
              if (isMyProfile)
                SwitchListTile(
                  title: Text(_profileText(ar: 'إتاحة ملفي للأعضاء', en: 'Make my profile available to members', es: 'Hacer que mi perfil esté disponible para los miembros', fr: 'Rendre mon profil accessible aux membres')),
                  subtitle: Text(profileVisibility == 'public'
                      ? _profileText(ar: 'ملفك ظاهر للأعضاء الآخرين بالمعلومات العامة فقط.', en: 'Your profile is visible to other members with public information only.', es: 'Tu perfil es visible para otros miembros solo con información pública.', fr: 'Votre profil est visible aux autres membres avec les seules informations publiques.')
                      : _profileText(ar: 'ملفك خاص ولا يظهر للأعضاء الآخرين.', en: 'Your profile is private and hidden from other members.', es: 'Tu perfil es privado y no aparece a otros miembros.', fr: 'Votre profil est privé et invisible aux autres membres.')),
                  value: profileVisibility == 'public',
                  onChanged: (visible) => _changeProfileVisibility(visible ? 'public' : 'private'),
                  secondary: const Icon(Icons.privacy_tip_outlined),
                ),
              if (!isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: ElevatedButton.icon(
                    icon: const Icon(Icons.monetization_on),
                    label: Text(_isTransferringCoins ? _profileText(ar: 'جارٍ التحويل...', en: 'Transferring...', es: 'Transfiriendo...', fr: 'Transfert en cours...') : _profileText(ar: 'إهداء BetaCoins', en: 'Gift BetaCoins', es: 'Regalar BetaCoins', fr: 'Offrir des BetaCoins')),
                    onPressed: _isTransferringCoins ? null : _showGiftCoinsDialog,
                  ),
                ),
              if (!isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    icon: _isGiftingStoreItem
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.card_giftcard_outlined),
                    label: Text(_isGiftingStoreItem ? _profileText(ar: 'جارٍ تحميل المتجر...', en: 'Loading store...', es: 'Cargando la tienda...', fr: 'Chargement de la boutique...') : _profileText(ar: 'إهداء ميزة من المتجر', en: 'Gift a store feature', es: 'Regalar una función de la tienda', fr: 'Offrir une fonctionnalité de la boutique')),
                    onPressed: _isGiftingStoreItem ? null : () => _showGiftStoreItemDialog(name),
                  ),
                ),
              if (!isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.flag_outlined),
                    label: Text(_profileText(ar: 'الإبلاغ عن هذا العضو', en: 'Report this member', es: 'Denunciar a este miembro', fr: 'Signaler ce membre')),
                    onPressed: () => _openSafetyCenter(targetUid: widget.profileUserId),
                  ),
                ),
              if (!isMyProfile)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                  child: OutlinedButton.icon(
                    onPressed: _loadingTargetBlock ? null : _toggleTargetBlock,
                    icon: _loadingTargetBlock
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : Icon(_targetBlockedByMe ? Icons.check_circle_outline : Icons.block_outlined),
                    label: Text(_targetBlockedByMe ? _profileText(ar: 'إلغاء حظر العضو', en: 'Unblock member', es: 'Desbloquear miembro', fr: 'Débloquer le membre') : _profileText(ar: 'حظر العضو', en: 'Block member', es: 'Bloquear miembro', fr: 'Bloquer le membre')),
                  ),
                ),
              if (!isMyProfile && !_targetBlockedByMe)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 6),
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.chat_bubble_outline),
                    label: Text(_profileText(ar: 'مراسلة العضو', en: 'Message member', es: 'Enviar mensaje al miembro', fr: 'Envoyer un message au membre')),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        settings: const RouteSettings(name: DirectChatScreen.stageRouteName),
                        builder: (_) => DirectChatScreen(
                          peerUid: widget.profileUserId,
                          peerName: name,
                          currentUserId: widget.currentUserId,
                        ),
                      ),
                    ),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  _profileText(ar: 'تُعرض هنا المعلومات التي سمح العضو بمشاركتها فقط. معرض الصور والمزايا المدفوعة سيُعاد تفعليهما بعد اكتمال خدمات الوسائط والتحقق من صلاحياتها.', en: 'Only information the member has chosen to share is shown here.', es: 'Aquí solo se muestra la información que el miembro ha elegido compartir.', fr: 'Seules les informations que le membre a choisi de partager sont affichées ici.'),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.grey),
                ),
              ),
            ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
