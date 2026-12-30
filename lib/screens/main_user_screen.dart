import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../widgets/member_navigation_shell.dart';
import '../widgets/service_unavailable_notice.dart';
import '../widgets/support_desk_unavailable_entry.dart';
import '../widgets/x_mood_app_downloads.dart';

import '../services/auth_service.dart';
import '../services/app_language_service.dart';
import '../services/push_notification_service.dart';
import '../services/incoming_call_route_guard.dart';
import 'profile_screen.dart';
import 'discovery_screen.dart';
import 'shop_screen.dart';
import 'wallet_screen.dart';
import 'rooms_screen.dart';
import 'safety_center_screen.dart';
import 'notification_center_screen.dart';
import 'conversations_screen.dart';
import 'stories_screen.dart';
import 'reward_center_screen.dart';
import 'media_workspace_screen.dart';
import 'featured_ads_screen.dart';
import 'ad_viewing_screen.dart';
import 'direct_chat_screen.dart';
import 'chat_room_screen.dart';
import 'advertising_intake_screen.dart';
import 'my_contracts_screen.dart';
import '../widgets/platform_brand_lockup.dart';
import '../widgets/member_totp_status_card.dart';
import '../widgets/theme_switcher_button.dart';

String _mainText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class MainUserScreen extends StatefulWidget {
  final String userId;
  const MainUserScreen({super.key, required this.userId});

  @override
  State<MainUserScreen> createState() => _MainUserScreenState();
}

class _MainUserScreenState extends State<MainUserScreen> {
  late Future<bool> _profileFuture;
  bool _signingOut = false;
  MemberSection _selectedSection = MemberSection.home;
  final Set<MemberSection> _visitedSections = {MemberSection.home};
  final Map<MemberSection, GlobalKey<NavigatorState>> _stageNavigators = {};
  final Map<MemberSection, _MemberStageObserver> _stageObservers = {};
  final Map<MemberSection, String?> _stageTopNames = {};
  int _incomingNavigationEpoch=0;
  late final StreamSubscription<User?> _memberAuthSubscription;
  bool _memberSessionInvalidated = false;
  bool _profileAllowed = false;
  bool _restoredSection = false;
  Map<String, dynamic>? _pendingOpenedMessage;
  final PushNotificationService _pushNotifications = PushNotificationService();
  final IncomingCallRouteGuard _incomingRoute=IncomingCallRouteGuard();

  @override
  void initState() {
    super.initState();
    _memberSessionInvalidated = FirebaseAuth.instance.currentUser?.uid != widget.userId || FirebaseAuth.instance.currentUser?.isAnonymous != false;
    _memberAuthSubscription = FirebaseAuth.instance.authStateChanges().listen(
      (user) {
        if (user?.uid != widget.userId || user?.isAnonymous != false) _invalidateMemberSession();
      },
      onError: (Object _) => _invalidateMemberSession(),
    );
    _profileFuture = _hasCompletedProfile();
    _initializePushNotifications();
  }

  Future<void> _initializePushNotifications() async {
    await _pushNotifications.initialize(
      onForegroundMessage: (message) {
        if (!mounted || !_memberCanNavigate) return;
        if (message.data['type'] == 'incoming_call') {
          unawaited(_openIncomingCallTarget(message.data));
          return;
        }
        final title = message.notification?.title ?? _mainText(ar: 'إشعار جديد من X-MOOD PLATFORM', en: 'New notification from X-MOOD PLATFORM', es: 'Nueva notificación de X-MOOD PLATFORM', fr: 'Nouvelle notification de X-MOOD PLATFORM');
        final body = message.notification?.body ?? _mainText(ar: 'لديك تحديث جديد.', en: 'You have a new update.', es: 'Tienes una nueva actualización.', fr: 'Vous avez une nouvelle mise à jour.');
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$title — $body')));
      },
      onOpenedMessage: (message) {
        if (!mounted || _memberSessionInvalidated ||
            FirebaseAuth.instance.currentUser?.uid != widget.userId || FirebaseAuth.instance.currentUser?.isAnonymous != false) return;
        if (!_memberCanNavigate) {
          // A notification tap can start the app before the server gate has
          // resolved. Queue only in memory and never open a protected screen
          // unless this same authenticated member subsequently passes it.
          _pendingOpenedMessage = Map<String, dynamic>.from(message.data);
          return;
        }
        _handleOpenedMessage(message.data);
      },
    );
  }


  void _handleOpenedMessage(Map<String, dynamic> data) {
    if (!_memberCanNavigate) return;
    if (data['type'] == 'incoming_call') {
      unawaited(_openIncomingCallTarget(data));
    } else {
      _selectSection(MemberSection.notifications);
    }
  }

  Future<void> _openIncomingCallTarget(Map<String, dynamic> data) async {
    if (!_memberCanNavigate) return;
    final selected=_selectedSection;
    final stage=_stageNavigators[selected]?.currentState;
    final top=_stageTopNames[selected];
    final epoch=_incomingNavigationEpoch;
    final memberUid=widget.userId;
    bool routeCurrent()=>_memberCanNavigate&&widget.userId==memberUid&&_incomingNavigationEpoch==epoch&&_selectedSection==selected&&
        stage!=null&&stage.mounted&&_stageNavigators[selected]?.currentState==stage&&
        _stageTopNames[selected]==top;
    if(!routeCurrent())return;
    await _incomingRoute.open(data,memberUid:memberUid,
      sessionCurrent:routeCurrent,
      readProof:(intent)async{
        if(!routeCurrent())return null;
        final result=await FirebaseFunctions.instance.httpsCallable('getActiveCall').call({'navigationIntent':intent});
        return result.data;
      },now:()=>DateTime.now().millisecondsSinceEpoch,
      navigate:(proof){
        if(!routeCurrent())return false;
        final targetId=proof['targetId'] as String;
        // Never defer an already checked proof until a later frame or a new
        // stage. The canonical callable proved only this member and target.
        if(proof['scope']=='direct'){
          stage!.push(MaterialPageRoute<void>(
            settings:const RouteSettings(name: DirectChatScreen.stageRouteName),
            builder:(_)=>DirectChatScreen(chatId:targetId,peerUid:proof['peerUid'] as String,
              peerName:_mainText(ar:'مكالمة واردة',en:'Incoming call',es:'Llamada entrante',fr:'Appel entrant'),
              currentUserId:memberUid),
          ));
        }else if(proof['scope']=='room'&&proof['roomKind']=='private'){
          stage!.push(MaterialPageRoute<void>(
            builder:(_)=>ChatRoomScreen(chatId:targetId,currentUserId:memberUid,isPublicRoom:false),
          ));
        }else{return false;}
        return true;
      });
  }

  Future<void> _signOut() async {
    if (_signingOut) return;
    setState(() => _signingOut = true);
    try {
      // AuthService owns bounded best-effort token cleanup. Do not wait on a
      // second unregistration request before explicit Firebase sign-out.
      await AuthService().signOut();
      unawaited(_forgetSection());
      // AuthGate observes FirebaseAuth state and returns to the entry screen.
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_mainText(ar: 'تعذر إنهاء جلسة الدخول. تحقق من الاتصال ثم أعد المحاولة.', en: 'Could not sign out. Check your connection and try again.', es: 'No se pudo cerrar la sesión. Comprueba la conexión e inténtalo de nuevo.', fr: 'Impossible de se déconnecter. Vérifiez votre connexion et réessayez.'))),
      );
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  String get _routePreferenceKey => 'x_mood_member_root_route_${widget.userId}';
  static const _unavailableSections = {
    MemberSection.technicalSupport, MemberSection.customerService,
    MemberSection.gaming, MemberSection.liveAudio, MemberSection.digitalTechnology,
  };

  bool get _memberCanNavigate => mounted && !_memberSessionInvalidated && !_signingOut &&
      _profileAllowed && FirebaseAuth.instance.currentUser?.uid == widget.userId&&FirebaseAuth.instance.currentUser?.isAnonymous==false;

  void _invalidateMemberSession() {
    if (!mounted || _memberSessionInvalidated) return;
    setState(() {
      _memberSessionInvalidated = true;
      _profileAllowed = false;
      _pendingOpenedMessage = null;
    });
    _incomingRoute.close();
    unawaited(_forgetSection());
  }

  Future<void> _forgetSection() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.remove(_routePreferenceKey);
    } catch (_) {
      // Navigation persistence must never be an authentication dependency.
    }
  }

  Future<void> _rememberSection(MemberSection section) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      if (!_memberCanNavigate || _selectedSection != section) return;
      await preferences.setString(_routePreferenceKey, section.name);
    } catch (_) {}
  }

  Future<void> _restoreSection() async {
    if (_restoredSection) return;
    _restoredSection = true;
    try {
      final preferences = await SharedPreferences.getInstance();
      if (_memberSessionInvalidated || FirebaseAuth.instance.currentUser?.uid != widget.userId) return;
      final root = preferences.getString(_routePreferenceKey);
      for (final section in MemberSection.values) {
        if (section.name == root && !_unavailableSections.contains(section)) {
          _selectedSection = section;
          _visitedSections.add(section);
          break;
        }
      }
    } catch (_) {}
  }

  void _selectSection(MemberSection section) {
    if (!_memberCanNavigate) return;
    if (_unavailableSections.contains(section)) {
      showServiceStatusNotice(context, serviceUnavailableMessage(),
        bottomNavigationHeight: memberNavigationNoticeClearance);
      return;
    }
    _incomingNavigationEpoch++;
    setState(() {
      _selectedSection = section;
      _visitedSections.add(section);
    });
    unawaited(_rememberSection(section));
  }

  GlobalKey<NavigatorState> _stageKey(MemberSection section) =>
      _stageNavigators.putIfAbsent(section, () => GlobalKey<NavigatorState>());
  _MemberStageObserver _stageObserver(MemberSection section) =>
      _stageObservers.putIfAbsent(section, () => _MemberStageObserver((name) {
        if(section==_selectedSection)_incomingNavigationEpoch++;
        // User-initiated transitions must hide the ad control before painting
        // a private chat. Only initial route construction may occur in build.
        void update() {
          if (!mounted || _stageTopNames[section] == name) return;
          setState(() => _stageTopNames[section] = name);
        }
        if (SchedulerBinding.instance.schedulerPhase == SchedulerPhase.persistentCallbacks) {
          WidgetsBinding.instance.addPostFrameCallback((_) => update());
        } else {
          update();
        }
      }));

  void _pushInStage(Route<void> route) {
    if (!_memberCanNavigate) return;
    final destination = _selectedSection;
    final state = _stageNavigators[destination]?.currentState;
    if (state != null) {
      state.push(route);
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_memberCanNavigate && _selectedSection == destination) {
        _stageNavigators[destination]?.currentState?.push(route);
      }
    });
  }

  void _openFeaturedAds() {
    if (!_memberCanNavigate ||
        _stageTopNames[_selectedSection] == DirectChatScreen.stageRouteName) return;
    // Open over the existing stage history, not as a destructive switch to
    // Home. The existing reward/player server checks are unmodified.
    if (_selectedSection == MemberSection.featuredAds ||
        _stageTopNames[_selectedSection] == 'member-featured-ads') return;
    _pushInStage(MaterialPageRoute<void>(
      settings: const RouteSettings(name: 'member-featured-ads'),
      builder: (_) => const FeaturedAdsScreen(),
    ));
  }

  Widget _destination(MemberSection section) {
    // All callable-backed screens retain their existing server-side checks.
    switch (section) {
      case MemberSection.home:
        return const _HomeDashboardPanel();
      case MemberSection.notifications:
        return NotificationCenterScreen(currentUserId:widget.userId);
      case MemberSection.chats:
        return ConversationsScreen(currentUserId:widget.userId,discoveryStageEpoch:()=>_memberCanNavigate&&_selectedSection==MemberSection.chats&&
          _stageTopNames[MemberSection.chats]=='member-inbox-discovery'?_incomingNavigationEpoch:null);
      case MemberSection.stores:
        return ShopScreen(userId: widget.userId);
      case MemberSection.ads:
        return const _MemberAdsHub();
      case MemberSection.members:
        return DiscoveryScreen(currentUserId:widget.userId,stageEpoch:()=>_memberCanNavigate&&_selectedSection==MemberSection.members&&
          _stageTopNames[MemberSection.members]=='member-root-members'?_incomingNavigationEpoch:null);
      case MemberSection.profile:
        return ProfileScreen(profileUserId: widget.userId, currentUserId: widget.userId);
      case MemberSection.publicRooms:
        return RoomsScreen(userId:widget.userId,section:RoomSection.public,stageEpoch:()=>_memberCanNavigate&&_selectedSection==MemberSection.publicRooms&&
          _stageTopNames[MemberSection.publicRooms]=='member-root-publicRooms'?_incomingNavigationEpoch:null);
      case MemberSection.rentedRooms:
        return RoomsScreen(userId:widget.userId,section:RoomSection.rentedPrivate,stageEpoch:()=>_memberCanNavigate&&_selectedSection==MemberSection.rentedRooms&&
          _stageTopNames[MemberSection.rentedRooms]=='member-root-rentedRooms'?_incomingNavigationEpoch:null);
      case MemberSection.mediaWorkspace:
        return const MediaWorkspaceScreen();
      case MemberSection.apps:
        return const _MemberAppCenter();
      case MemberSection.stories:
        return StoriesScreen(currentUserId: widget.userId);
      case MemberSection.wallet:
        return WalletScreen(userId: widget.userId);
      case MemberSection.contracts:
        return const MyContractsScreen();
      case MemberSection.watchAds:
        return const AdViewingScreen();
      case MemberSection.featuredAds:
        return const FeaturedAdsScreen();
      case MemberSection.rewards:
        return const RewardCenterScreen();
      case MemberSection.advertisingRequest:
        return const AdvertisingIntakeScreen(kind: 'direct_advertiser');
      case MemberSection.safety:
        return const SafetyCenterScreen();
      case MemberSection.language:
        return const _MemberLanguageScreen();
      default:
        // Unimplemented sections never expose a fabricated screen or callable.
        return const SizedBox.shrink();
    }
  }

  Widget _buildStage() {
    final sections = _visitedSections.toList(growable: false);
    return IndexedStack(
      key: const ValueKey('member-stage-history'),
      index: sections.indexOf(_selectedSection),
      children: [
        for (final section in sections)
          TickerMode(
            key: ValueKey('member-stage-${section.name}'),
            enabled: section == _selectedSection,
            child: NavigatorPopHandler<Object?>(
              enabled: section == _selectedSection,
              onPopWithResult: (_) => _stageKey(section).currentState?.maybePop(),
              child: Navigator(
                key: _stageKey(section),
                observers: [_stageObserver(section)],
                onGenerateRoute: (_) => MaterialPageRoute<void>(
                  settings: RouteSettings(name: 'member-root-${section.name}'),
                  builder: (_) => _destination(section),
                ),
              ),
            ),
          ),
      ],
    );
  }

  @override
  void didUpdateWidget(covariant MainUserScreen oldWidget){
    super.didUpdateWidget(oldWidget);
    if(oldWidget.userId!=widget.userId)_invalidateMemberSession();
  }

  @override
  void dispose() {
    unawaited(_memberAuthSubscription.cancel());
    _incomingRoute.close();
    unawaited(_pushNotifications.dispose());
    super.dispose();
  }

  Future<bool> _hasCompletedProfile() async {
    final uid = widget.userId.trim();
    if (_memberSessionInvalidated || uid.isEmpty || FirebaseAuth.instance.currentUser?.uid != uid) {
      throw StateError('MEMBER_SESSION_CHANGED');
    }
    // Never use a cached completion flag as the first admission to the shell.
    final snapshot = await FirebaseFirestore.instance.collection('users').doc(uid)
        .get(const GetOptions(source: Source.server));
    if (_memberSessionInvalidated || FirebaseAuth.instance.currentUser?.uid != uid) {
      throw StateError('MEMBER_SESSION_CHANGED');
    }
    final complete = snapshot.exists && snapshot.data()?['profileCompleted'] == true;
    if (complete) await _restoreSection();
    if (_memberSessionInvalidated || FirebaseAuth.instance.currentUser?.uid != uid) {
      throw StateError('MEMBER_SESSION_CHANGED');
    }
    _profileAllowed = complete;
    final pending = _pendingOpenedMessage;
    _pendingOpenedMessage = null;
    if (complete && pending != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_memberCanNavigate) _handleOpenedMessage(pending);
      });
    }
    return complete;
  }

  void _refreshProfile() {
    setState(() {
      _profileAllowed = false;
      _profileFuture = _hasCompletedProfile();
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_memberSessionInvalidated || FirebaseAuth.instance.currentUser?.uid != widget.userId) {
      return const Scaffold(body: Center(child: Text('X-MOOD PLATFORM')));
    }
    return FutureBuilder<bool>(
      future: _profileFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError || snapshot.data != true || !_memberCanNavigate) {
          // No authenticated service buttons before actual eligibility.
          return Scaffold(
            appBar: AppBar(
              title: const PlatformBrandLockup(compact: true),
              actions: [
                const LanguageSwitcherButton(),
                const ThemeSwitcherButton(compact: true),
                IconButton(
                  onPressed: _signingOut ? null : _signOut,
                  icon: const Icon(Icons.logout),
                  tooltip: _mainText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter'),
                ),
              ],
            ),
            body: snapshot.hasError
                ? _MessagePanel(
                    message: _mainText(ar: 'تعذر تحميل ملف العضوية. تحقق من الاتصال ثم أعد المحاولة.', en: 'Could not load your member profile. Check your connection and try again.', es: 'No se pudo cargar tu perfil de miembro. Comprueba la conexión e inténtalo de nuevo.', fr: 'Impossible de charger votre profil de membre. Vérifiez votre connexion et réessayez.'),
                    actionLabel: _mainText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer'),
                    onAction: _refreshProfile,
                  )
                : _MemberProfileForm(onCompleted: _refreshProfile),
          );
        }
        return Scaffold(
          body: MemberNavigationShell(
            selected: _selectedSection,
            stage: _buildStage(),
            onSelect: _selectSection,
            onSignOut: _signOut,
            signingOut: _signingOut,
            onFeaturedAds: _openFeaturedAds,
            hideFeaturedAds: _stageTopNames[_selectedSection] == DirectChatScreen.stageRouteName,
            isHomeScene: _selectedSection == MemberSection.home &&
                (_stageTopNames[_selectedSection] == null ||
                    _stageTopNames[_selectedSection] == 'member-root-home'),
          ),
        );
      },
    );
  }
}

class _MemberProfileForm extends StatefulWidget {
  const _MemberProfileForm({required this.onCompleted});
  final VoidCallback onCompleted;

  @override
  State<_MemberProfileForm> createState() => _MemberProfileFormState();
}

class _MemberProfileFormState extends State<_MemberProfileForm> {
  final _formKey = GlobalKey<FormState>();
  final _fullName = TextEditingController();
  final _username = TextEditingController();
  final _age = TextEditingController();
  final _profession = TextEditingController();
  final _country = TextEditingController();
  final _region = TextEditingController();
  final _bio = TextEditingController();
  final _interests = TextEditingController();
  final Set<String> _selectedGoals = <String>{};
  String? _gender;
  String? _maritalStatus;
  bool _busy = false;
  final bool _registrationAdmissionAvailable = false;
  String? _error;

  @override
  void dispose() {
    _fullName.dispose();
    _username.dispose();
    _age.dispose();
    _profession.dispose();
    _country.dispose();
    _region.dispose();
    _bio.dispose();
    _interests.dispose();
    super.dispose();
  }

  String? _required(String? value) {
    if (value == null || value.trim().isEmpty) return _mainText(ar: 'هذا الحقل مطلوب', en: 'This field is required', es: 'Este campo es obligatorio', fr: 'Ce champ est obligatoire');
    if (value.trim().length < 2) return _mainText(ar: 'أدخل حرفين على الأقل', en: 'Enter at least two characters', es: 'Introduce al menos dos caracteres', fr: 'Saisissez au moins deux caractères');
    return null;
  }

  List<String> _splitList(String value) => value
      .split(',')
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toSet()
      .toList();

  Future<void> _submit() async {
    // The verified registration authority is not available in this release.
    // The disabled control cannot submit personal profile fields.
    if (!_registrationAdmissionAvailable) return;
    if (!_formKey.currentState!.validate()) return;
    if (_gender == null || _maritalStatus == null) {
      setState(() => _error = _mainText(ar: 'يرجى اختيار الجنس والحالة الاجتماعية.', en: 'Select your gender and marital status.', es: 'Selecciona tu género y estado civil.', fr: 'Sélectionnez votre genre et votre état civil.'));
      return;
    }
    if (_splitList(_interests.text).isEmpty) {
      setState(() => _error = _mainText(ar: 'اختر اهتماماً واحداً على الأقل.', en: 'Choose at least one interest.', es: 'Elige al menos un interés.', fr: 'Choisissez au moins un centre d’intérêt.'));
      return;
    }
    if (_selectedGoals.isEmpty) {
      setState(() => _error = _mainText(ar: 'اختر هدفاً واحداً على الأقل.', en: 'Choose at least one membership goal.', es: 'Elige al menos un objetivo de membresía.', fr: 'Choisissez au moins un objectif d’adhésion.'));
      return;
    }
    final age = int.tryParse(_age.text.trim()) ?? 0;
    if (age < 18 && _selectedGoals.contains('marriage')) {
      setState(() => _error = _mainText(ar: 'أزل هدف الزواج؛ فهو متاح للأعضاء بعمر 18 عاماً فأكثر.', en: 'Remove the marriage goal; it is available to members aged 18 and over.', es: 'Quita el objetivo de matrimonio; está disponible para miembros de 18 años o más.', fr: 'Retirez l’objectif de mariage ; il est réservé aux membres âgés de 18 ans et plus.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final callable = FirebaseFunctions.instance.httpsCallable('completeMemberProfile');
      final result = await callable.call({
        'fullName': _fullName.text.trim(),
        'username': _username.text.trim(),
        'age': int.parse(_age.text.trim()),
        'profession': _profession.text.trim(),
        'country': _country.text.trim(),
        'region': _region.text.trim(),
        'gender': _gender,
        'maritalStatus': _maritalStatus,
        'bio': _bio.text.trim(),
        'interests': _splitList(_interests.text),
        'goals': _selectedGoals.toList(),
      });
      if (!mounted) return;
      final data = Map<String, dynamic>.from(result.data as Map);
      if (data['rewardGranted'] == true) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_mainText(ar: 'اكتمل ملفك وأُضيفت مكافأة التحقق الأولي من البريد: 500 BetaCoins. يتجدد الاستحقاق بعد 90 يوماً من كل تحقق ناجح.', en: 'Your profile is complete and the first email-verification reward of 500 BetaCoins was added. Renewal is due every 90 days after successful verification.', es: 'Tu perfil está completo y se añadieron los primeros 500 BetaCoins por verificar el correo. La renovación corresponde cada 90 días tras una verificación correcta.', fr: 'Votre profil est complet et les 500 BetaCoins de la première vérification de l’e-mail ont été ajoutés. Le renouvellement est dû tous les 90 jours après une vérification réussie.'))),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_mainText(ar: 'تم العثور على عضويتك المكتملة.', en: 'Your completed membership was found.', es: 'Se encontró tu membresía completada.', fr: 'Votre adhésion complète a été trouvée.'))),
        );
      }
      widget.onCompleted();
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        setState(() => _error = e.message ?? _mainText(ar: 'تعذر إكمال التسجيل. حاول مرة أخرى.', en: 'Could not complete registration. Try again.', es: 'No se pudo completar el registro. Inténtalo de nuevo.', fr: 'Impossible de terminer l’inscription. Réessayez.'));
      }
    } catch (_) {
      if (mounted) setState(() => _error = _mainText(ar: 'تعذر إكمال التسجيل. راجع البيانات وحاول مجدداً.', en: 'Could not complete registration. Review your details and try again.', es: 'No se pudo completar el registro. Revisa tus datos e inténtalo de nuevo.', fr: 'Impossible de terminer l’inscription. Vérifiez vos informations et réessayez.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(String label, TextEditingController controller, {int maxLines = 1, TextInputType? keyboardType, String? Function(String?)? validator}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        maxLines: maxLines,
        keyboardType: keyboardType,
        validator: validator ?? _required,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
          alignLabelWithHint: maxLines > 1,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                const PlatformBrandLockup(),
                const SizedBox(height: 12),
                Text(_mainText(ar: 'أكمل ملف عضويتك', en: 'Complete your member profile', es: 'Completa tu perfil de miembro', fr: 'Complétez votre profil de membre'), textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Text(_mainText(ar: 'أكمل بيانات عضويتك للانتقال إلى المنصة. اسم المستخدم فريد ولا يمكن مشاركته مع عضو آخر.', en: 'Complete your membership details to continue. Your username is unique and cannot be shared with another member.', es: 'Completa tus datos de membresía para continuar. Tu nombre de usuario es único y no se puede compartir con otro miembro.', fr: 'Complétez vos informations d’adhésion pour continuer. Votre nom d’utilisateur est unique et ne peut pas être partagé avec un autre membre.'),
                  textAlign: TextAlign.center),
                const SizedBox(height: 20),
                const MemberTotpStatusCard(registration: true),
                _field(_mainText(ar: 'الاسم الكامل', en: 'Full name', es: 'Nombre completo', fr: 'Nom complet'), _fullName),
                _field(_mainText(ar: 'اسم المستخدم (إنجليزي وأرقام و _)', en: 'Username (English letters, numbers and _)', es: 'Nombre de usuario (letras inglesas, números y _)', fr: 'Nom d’utilisateur (lettres anglaises, chiffres et _)'), _username,
                  validator: (value) {
                    final v = value?.trim() ?? '';
                    if (v.length < 3 || v.length > 20) return _mainText(ar: 'اسم المستخدم من 3 إلى 20 حرفاً', en: 'Username must be 3 to 20 characters', es: 'El nombre de usuario debe tener entre 3 y 20 caracteres', fr: 'Le nom d’utilisateur doit comporter de 3 à 20 caractères');
                    if (!RegExp(r'^[A-Za-z0-9_]+$').hasMatch(v)) return _mainText(ar: 'استخدم الإنجليزية والأرقام والشرطة السفلية فقط', en: 'Use English letters, numbers and underscores only', es: 'Usa solo letras inglesas, números y guiones bajos', fr: 'Utilisez uniquement des lettres anglaises, des chiffres et des traits de soulignement');
                    return null;
                  }),
                _field(_mainText(ar: 'العمر', en: 'Age', es: 'Edad', fr: 'Âge'), _age, keyboardType: TextInputType.number,
                  validator: (value) {
                    final age = int.tryParse(value ?? '');
                    if (age == null || age < 16 || age > 120) return _mainText(ar: 'يجب أن يكون العمر 16 عاماً على الأقل', en: 'Age must be at least 16', es: 'La edad debe ser de al menos 16 años', fr: 'L’âge doit être d’au moins 16 ans');
                    if (age < 18 && _selectedGoals.contains('marriage')) return _mainText(ar: 'أزل هدف الزواج؛ فهو متاح من 18 عاماً.', en: 'Remove the marriage goal; it is available from age 18.', es: 'Quita el objetivo de matrimonio; está disponible a partir de los 18 años.', fr: 'Retirez l’objectif de mariage ; il est disponible à partir de 18 ans.');
                    return null;
                  }),
                _field(_mainText(ar: 'المهنة', en: 'Profession', es: 'Profesión', fr: 'Profession'), _profession),
                _field(_mainText(ar: 'الدولة', en: 'Country', es: 'País', fr: 'Pays'), _country),
                _field(_mainText(ar: 'المحافظة / المنطقة', en: 'Region / area', es: 'Región / zona', fr: 'Région / zone'), _region),
                DropdownButtonFormField<String>(
                  initialValue: _gender,
                  decoration: InputDecoration(labelText: _mainText(ar: 'الجنس', en: 'Gender', es: 'Género', fr: 'Genre'), border: const OutlineInputBorder()),
                  items: [
                    DropdownMenuItem(value: 'male', child: Text(_mainText(ar: 'ذكر', en: 'Male', es: 'Hombre', fr: 'Homme'))),
                    DropdownMenuItem(value: 'female', child: Text(_mainText(ar: 'أنثى', en: 'Female', es: 'Mujer', fr: 'Femme'))),
                  ],
                  onChanged: (value) => setState(() => _gender = value),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _maritalStatus,
                  decoration: InputDecoration(labelText: _mainText(ar: 'الحالة الاجتماعية', en: 'Marital status', es: 'Estado civil', fr: 'État civil'), border: const OutlineInputBorder()),
                  items: [
                    DropdownMenuItem(value: 'single', child: Text(_mainText(ar: 'أعزب / عزباء', en: 'Single', es: 'Soltero/a', fr: 'Célibataire'))),
                    DropdownMenuItem(value: 'married', child: Text(_mainText(ar: 'متزوج / متزوجة', en: 'Married', es: 'Casado/a', fr: 'Marié(e)'))),
                    DropdownMenuItem(value: 'divorced', child: Text(_mainText(ar: 'مطلق / مطلقة', en: 'Divorced', es: 'Divorciado/a', fr: 'Divorcé(e)'))),
                    DropdownMenuItem(value: 'widowed', child: Text(_mainText(ar: 'أرمل / أرملة', en: 'Widowed', es: 'Viudo/a', fr: 'Veuf / Veuve'))),
                  ],
                  onChanged: (value) => setState(() => _maritalStatus = value),
                ),
                const SizedBox(height: 12),
                _field(_mainText(ar: 'نبذة عنك (حتى 500 حرف)', en: 'About you (up to 500 characters)', es: 'Sobre ti (hasta 500 caracteres)', fr: 'À propos de vous (500 caractères maximum)'), _bio, maxLines: 4,
                  validator: (value) => (value?.length ?? 0) > 500 ? _mainText(ar: 'الحد الأقصى 500 حرف', en: 'Maximum 500 characters', es: 'Máximo 500 caracteres', fr: '500 caractères maximum') : null),
                _field(_mainText(ar: 'الاهتمامات (افصل بينها بفواصل)', en: 'Interests (separate with commas)', es: 'Intereses (separados por comas)', fr: 'Centres d’intérêt (séparés par des virgules)'), _interests,
                  validator: (value) => _splitList(value ?? '').isEmpty
                      ? _mainText(ar: 'اختر اهتماماً واحداً على الأقل.', en: 'Choose at least one interest.', es: 'Elige al menos un interés.', fr: 'Choisissez au moins un centre d’intérêt.')
                      : null),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Text(_mainText(ar: 'أهداف الانضمام', en: 'Membership goals', es: 'Objetivos de membresía', fr: 'Objectifs d’adhésion'), style: const TextStyle(fontWeight: FontWeight.bold)),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    FilterChip(
                      label: Text(_mainText(ar: 'الصداقة', en: 'Friendship', es: 'Amistad', fr: 'Amitié')),
                      selected: _selectedGoals.contains('friendship'),
                      onSelected: (selected) => setState(() {
                        selected ? _selectedGoals.add('friendship') : _selectedGoals.remove('friendship');
                      }),
                    ),
                    FilterChip(
                      label: Text(_mainText(ar: 'التواصل الاجتماعي', en: 'Social connection', es: 'Conexión social', fr: 'Lien social')),
                      selected: _selectedGoals.contains('social_connection'),
                      onSelected: (selected) => setState(() {
                        selected ? _selectedGoals.add('social_connection') : _selectedGoals.remove('social_connection');
                      }),
                    ),
                    FilterChip(
                      label: Text(_mainText(ar: 'التعارف العاطفي (16 عاماً فأكثر)', en: 'Dating (16+)', es: 'Citas (16+)', fr: 'Rencontres (16+)')),
                      selected: _selectedGoals.contains('romantic_dating'),
                      onSelected: (selected) {
                        final age = int.tryParse(_age.text.trim()) ?? 0;
                        if (selected && age < 16) {
                          setState(() => _error = _mainText(ar: 'التعارف العاطفي متاح للأعضاء بعمر 16 عاماً فأكثر.', en: 'Dating is available to members aged 16 and over.', es: 'Las citas están disponibles para miembros de 16 años o más.', fr: 'Les rencontres sont accessibles aux membres âgés de 16 ans et plus.'));
                          return;
                        }
                        setState(() {
                          _error = null;
                          selected ? _selectedGoals.add('romantic_dating') : _selectedGoals.remove('romantic_dating');
                        });
                      },
                    ),
                    FilterChip(
                      label: Text(_mainText(ar: 'نية الزواج (18 عاماً فأكثر)', en: 'Marriage intention (18+)', es: 'Intención de matrimonio (18+)', fr: 'Intention de mariage (18+)')),
                      selected: _selectedGoals.contains('marriage'),
                      onSelected: (selected) {
                        final age = int.tryParse(_age.text.trim()) ?? 0;
                        if (selected && age < 18) {
                          setState(() => _error = _mainText(ar: 'نية الزواج متاحة للأعضاء بعمر 18 عاماً فأكثر.', en: 'Marriage intention is available to members aged 18 and over.', es: 'La intención de matrimonio está disponible para miembros de 18 años o más.', fr: 'L’intention de mariage est accessible aux membres âgés de 18 ans et plus.'));
                          return;
                        }
                        setState(() {
                          _error = null;
                          selected ? _selectedGoals.add('marriage') : _selectedGoals.remove('marriage');
                        });
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(_mainText(ar: 'الصداقة والتواصل الاجتماعي والتعارف العاطفي متاحة من 16 عاماً، أما نية الزواج فمن 18 عاماً.', en: 'Friendship, social connection and dating are available from age 16; marriage intention is available from age 18.', es: 'La amistad, la conexión social y las citas están disponibles desde los 16 años; la intención de matrimonio, desde los 18.', fr: 'L’amitié, les liens sociaux et les rencontres sont accessibles dès 16 ans ; l’intention de mariage, dès 18 ans.'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12)),
                const SizedBox(height: 12),
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error),
                    textAlign: TextAlign.center),
                ],
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _busy || !_registrationAdmissionAvailable ? null : _submit,
                  child: _busy
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : Text(_mainText(ar: 'إكمال العضوية', en: 'Complete membership', es: 'Completar membresía', fr: 'Terminer l’adhésion')),
                ),
                const SizedBox(height: 8),
                Text(_mainText(ar: 'تُمنح 500 BetaCoins فور نجاح التحقق الأول من البريد، ثم 500 BetaCoins عند كل تجديد ناجح بعد 90 يوماً. الصرف خادمي ولكل دورة مرة واحدة فقط.', en: '500 BetaCoins are granted after the first successful email verification, then 500 BetaCoins after each successful renewal every 90 days. Rewards are server-issued once per cycle.', es: 'Se conceden 500 BetaCoins tras la primera verificación correcta del correo y otros 500 BetaCoins tras cada renovación correcta cada 90 días. Las recompensas se emiten en el servidor una vez por ciclo.', fr: '500 BetaCoins sont accordés après la première vérification réussie de l’e-mail, puis 500 BetaCoins après chaque renouvellement réussi tous les 90 jours. Les récompenses sont émises côté serveur une fois par cycle.'),
                  textAlign: TextAlign.center, style: TextStyle(fontSize: 12)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MemberStageObserver extends NavigatorObserver {
  _MemberStageObserver(this.onTopChanged);
  final ValueChanged<String?> onTopChanged;
  @override
  void didChangeTop(Route<dynamic> topRoute, Route<dynamic>? previousTopRoute) {
    super.didChangeTop(topRoute, previousTopRoute);
    onTopChanged(topRoute.settings.name);
  }
}

/// Home cannot use a design reference, the obsolete globe artwork, or a
/// landing-only resolution exception as an accepted production asset.
class _HomeDashboardPanel extends StatelessWidget {
  const _HomeDashboardPanel();

  @override
  Widget build(BuildContext context) => Semantics(
    label: _mainText(ar: 'المشهد الرئيسي بانتظار أصل تشغيلي معتمد', en: 'Home scene awaiting an approved production asset', es: 'Escena de inicio pendiente de un recurso aprobado', fr: 'Scène d’accueil en attente d’un élément approuvé'),
    child: ColoredBox(
      key: const ValueKey('member-home-awaiting-approved-production-scene'),
      color: Theme.of(context).brightness == Brightness.light
          ? const Color(0xFFE4EDF4) : const Color(0xFF101A2D),
      child: const SizedBox.expand(),
    ),
  );
}

class _MemberAdsHub extends StatelessWidget {
  const _MemberAdsHub();
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(destinationFor(MemberSection.ads).label)),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        for (final pair in <(MemberSection, Widget)>[
          (MemberSection.watchAds, const AdViewingScreen()),
          (MemberSection.featuredAds, const FeaturedAdsScreen()),
          (MemberSection.advertisingRequest, const AdvertisingIntakeScreen(kind: 'direct_advertiser')),
          (MemberSection.rewards, const RewardCenterScreen()),
        ])
          Card(child: ListTile(
            leading: Icon(destinationFor(pair.$1).icon),
            title: Text(destinationFor(pair.$1).label),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
              settings: RouteSettings(name: pair.$1 == MemberSection.featuredAds ? 'member-featured-ads' : pair.$1.name),
              builder: (_) => pair.$2,
            )),
          )),
        const SupportDeskUnavailableEntry(desk:UnavailableSupportDesk.ads,
          bottomNavigationHeight:memberNavigationNoticeClearance),
      ],
    ),
  );
}

class _MemberAppCenter extends StatelessWidget {
  const _MemberAppCenter();
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(destinationFor(MemberSection.apps).label)),
    body: Center(child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 720),
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.all(16),
        children: [
          MawddaAppDownloads(isLight: Theme.of(context).brightness == Brightness.light,
            bottomNavigationHeight: memberNavigationNoticeClearance),
          const SizedBox(height: 16),
          Text(_mainText(
            ar: 'خدمات صناعة التطبيقات والمنتجات الرقمية: قريباً.',
            en: 'Application creation and digital product services: coming soon.',
            es: 'Creación de aplicaciones y productos digitales: próximamente.',
            fr: 'Création d’applications et produits numériques : bientôt.',
          ), textAlign: TextAlign.center),
        ],
      ),
    )),
  );
}

class _MemberLanguageScreen extends StatelessWidget {
  const _MemberLanguageScreen();
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(destinationFor(MemberSection.language).label)),
    body: ValueListenableBuilder<Locale>(
      valueListenable: AppLanguageService.currentLocale,
      builder: (context, locale, _) => ListView(
        children: [
          for (final option in AppLanguageService.supportedLocales)
            ListTile(
              title: Text(AppLanguageService.labelFor(option.languageCode)),
              selected: locale.languageCode == option.languageCode,
              trailing: locale.languageCode == option.languageCode ? const Icon(Icons.check) : null,
              onTap: () => AppLanguageService.setLanguage(option.languageCode),
            ),
        ],
      ),
    ),
  );
}

class _MessagePanel extends StatelessWidget {
  const _MessagePanel({required this.message, required this.actionLabel, required this.onAction});
  final String message;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(message, textAlign: TextAlign.center),
        const SizedBox(height: 16),
        FilledButton(onPressed: onAction, child: Text(actionLabel)),
      ]),
    ),
  );
}
