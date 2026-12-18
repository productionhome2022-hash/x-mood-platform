import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../services/auth_service.dart';
import '../services/app_language_service.dart';
import '../services/app_theme_service.dart';
import '../services/push_notification_service.dart';
import 'profile_screen.dart';
import 'discovery_screen.dart';
import 'shop_screen.dart';
import 'wallet_screen.dart';
import 'rooms_screen.dart';
import 'super_admin_screen.dart';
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
  int _selectedNavigationIndex = 0;
  Widget? _activeServicePage;
  final PushNotificationService _pushNotifications = PushNotificationService();

  @override
  void initState() {
    super.initState();
    _profileFuture = _hasCompletedProfile();
    _initializePushNotifications();
  }

  Future<void> _initializePushNotifications() async {
    await _pushNotifications.initialize(
      onForegroundMessage: (message) {
        if (!mounted) return;
        if (message.data['type'] == 'incoming_call') {
          _openIncomingCallTarget(message.data);
          return;
        }
        final title = message.notification?.title ?? _mainText(ar: 'إشعار جديد من X-MOOD PLATFORM', en: 'New notification from X-MOOD PLATFORM', es: 'Nueva notificación de X-MOOD PLATFORM', fr: 'Nouvelle notification de X-MOOD PLATFORM');
        final body = message.notification?.body ?? _mainText(ar: 'لديك تحديث جديد.', en: 'You have a new update.', es: 'Tienes una nueva actualización.', fr: 'Vous avez une nouvelle mise à jour.');
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$title — $body')));
      },
      onOpenedMessage: (message) {
        if (!mounted) return;
        if (message.data['type'] == 'incoming_call') {
          _openIncomingCallTarget(message.data);
          return;
        }
        Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => const NotificationCenterScreen(),
        ));
      },
    );
  }


  void _openIncomingCallTarget(Map<String, dynamic> data) {
    final targetId = data['targetId'];
    final scope = data['scope'];
    if (targetId is! String || targetId.isEmpty) return;
    if (scope == 'direct') {
      Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => DirectChatScreen(
          chatId: targetId,
          peerName: _mainText(ar: 'مكالمة واردة', en: 'Incoming call', es: 'Llamada entrante', fr: 'Appel entrant'),
          currentUserId: widget.userId,
        ),
      ));
    } else if (scope == 'room') {
      Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => ChatRoomScreen(
          chatId: targetId,
          currentUserId: widget.userId,
        ),
      ));
    }
  }

  Future<void> _signOut() async {
    if (_signingOut) return;
    setState(() => _signingOut = true);
    try {
      // Push-token cleanup is best-effort: a network failure must never keep
      // an authenticated member or owner signed in.
      try {
        await _pushNotifications.unregister();
      } catch (_) {
        // Firebase Auth sign-out remains mandatory even when token cleanup fails.
      }
      await AuthService().signOut();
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

  void _navigateToTab(int index) {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;
    final Widget? destination;
    switch (index) {
      case 0:
        destination = null;
        break;
      case 1:
        destination = DiscoveryScreen(currentUserId: user.uid);
        break;
      case 2:
        destination = ConversationsScreen(currentUserId: user.uid);
        break;
      case 3:
        destination = RoomsScreen(userId: user.uid);
        break;
      default:
        return;
    }
    setState(() {
      _selectedNavigationIndex = index;
      _activeServicePage = destination;
    });
  }

  void _showInCentralStage(Widget page) {
    setState(() {
      _activeServicePage = page;
      _selectedNavigationIndex = 0;
    });
  }

  void _openDrawerPage(Widget page) {
    Navigator.of(context).pop();
    _showInCentralStage(page);
  }

  Widget _buildSideNavigation() {
    final user = FirebaseAuth.instance.currentUser;
    return Drawer(
      child: SafeArea(
        child: FutureBuilder<bool>(
          future: _profileFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.data != true || user == null) {
              return ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  const Padding(
                    padding: EdgeInsetsDirectional.only(bottom: 16),
                    child: PlatformBrandLockup(),
                  ),
                  SizedBox(height: 16),
                  Text(_mainText(ar: 'أكمل ملف العضوية أولاً للوصول إلى أقسام المنصة.', en: 'Complete your member profile first to access platform sections.', es: 'Completa primero tu perfil de miembro para acceder a las secciones de la plataforma.', fr: 'Complétez d’abord votre profil de membre pour accéder aux sections de la plateforme.')),
                ],
              );
            }
            return ListView(
              padding: EdgeInsets.zero,
              children: [
                const DrawerHeader(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [Color(0xFF102B49), Color(0xFF3A1E4D)],
                    ),
                  ),
                  child: Align(
                    alignment: AlignmentDirectional.bottomStart,
                    child: PlatformBrandLockup(compact: true, lightForeground: true),
                  ),
                ),
                ListTile(
                  leading: const Icon(Icons.person_outline),
                  title: Text(_mainText(ar: 'ملفي الشخصي', en: 'My profile', es: 'Mi perfil', fr: 'Mon profil')),
                  onTap: () => _openDrawerPage(ProfileScreen(
                    profileUserId: user.uid,
                    currentUserId: user.uid,
                  )),
                ),
                ListTile(
                  leading: const Icon(Icons.auto_awesome_motion_outlined),
                  title: Text(_mainText(ar: 'القصص', en: 'Stories', es: 'Historias', fr: 'Stories')),
                  onTap: () => _openDrawerPage(StoriesScreen(currentUserId: user.uid)),
                ),
                ListTile(
                  leading: const Icon(Icons.storefront_outlined),
                  title: Text(_mainText(ar: 'المتجر', en: 'Shop', es: 'Tienda', fr: 'Boutique')),
                  onTap: () => _openDrawerPage(ShopScreen(userId: user.uid)),
                ),
                ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined),
                  title: Text(_mainText(ar: 'المحفظة', en: 'Wallet', es: 'Cartera', fr: 'Portefeuille')),
                  onTap: () => _openDrawerPage(WalletScreen(userId: user.uid)),
                ),
                ListTile(
                  leading: const Icon(Icons.card_giftcard_outlined),
                  title: Text(_mainText(ar: 'مركز المكافآت', en: 'Rewards center', es: 'Centro de recompensas', fr: 'Centre des récompenses')),
                  onTap: () => _openDrawerPage(const RewardCenterScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.campaign_outlined),
                  title: const Text('Watch Ads'),
                  onTap: () => _openDrawerPage(const AdViewingScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.campaign_outlined),
                  title: const Text('Ads'),
                  subtitle: Text(_mainText(ar: 'طلب إعلان مباشر', en: 'Direct advertising request', es: 'Solicitud de publicidad directa', fr: 'Demande de publicité directe')),
                  onTap: () => _openDrawerPage(
                    const AdvertisingIntakeScreen(kind: 'direct_advertiser'),
                  ),
                ),
                ListTile(
                  leading: const Icon(Icons.description_outlined),
                  title: const Text('Contracts'),
                  subtitle: Text(_mainText(ar: 'عقودي واتفاقياتي', en: 'My contracts and agreements', es: 'Mis contratos y acuerdos', fr: 'Mes contrats et accords')),
                  onTap: () => _openDrawerPage(const MyContractsScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.video_library_outlined),
                  title: const Text('Media Workspace'),
                  onTap: () => _openDrawerPage(const MediaWorkspaceScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.stars_outlined),
                  title: Text(_mainText(ar: 'الإعلانات المميزة', en: 'Featured ads', es: 'Anuncios destacados', fr: 'Publicités à la une')),
                  onTap: () => _openDrawerPage(const FeaturedAdsScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.notifications_outlined),
                  title: Text(_mainText(ar: 'الإشعارات', en: 'Notifications', es: 'Notificaciones', fr: 'Notifications')),
                  onTap: () => _openDrawerPage(const NotificationCenterScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.shield_outlined),
                  title: Text(_mainText(ar: 'مركز الأمان والخصوصية', en: 'Safety and privacy center', es: 'Centro de seguridad y privacidad', fr: 'Centre de sécurité et de confidentialité')),
                  onTap: () => _openDrawerPage(const SafetyCenterScreen()),
                ),
                FutureBuilder<IdTokenResult>(
                  future: user.getIdTokenResult(),
                  builder: (context, tokenSnapshot) {
                    if (tokenSnapshot.data?.claims?['platformOwner'] != true) {
                      return const SizedBox.shrink();
                    }
                    return ListTile(
                      leading: const Icon(Icons.admin_panel_settings_outlined),
                      title: Text(_mainText(ar: 'لوحة Super Owner', en: 'Super Owner dashboard', es: 'Panel de Super Owner', fr: 'Tableau de bord Super Owner')),
                      onTap: () => _openDrawerPage(const SuperAdminScreen()),
                    );
                  },
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_pushNotifications.dispose());
    super.dispose();
  }

  Future<bool> _hasCompletedProfile() async {
    final uid = widget.userId.trim();
    if (uid.isEmpty) return false;
    try {
      final snapshot =
          await FirebaseFirestore.instance.collection('users').doc(uid).get();
      if (!snapshot.exists) return false;
      return snapshot.data()?['profileCompleted'] == true;
    } catch (_) {
      return false;
    }
  }

  void _refreshProfile() {
    setState(() => _profileFuture = _hasCompletedProfile());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      drawer: _buildSideNavigation(),
      bottomNavigationBar: FutureBuilder<bool>(
        future: _profileFuture,
        builder: (context, snapshot) {
          final profileComplete = snapshot.data == true;
          return NavigationBar(
            labelBehavior: MediaQuery.sizeOf(context).width < 420
                ? NavigationDestinationLabelBehavior.onlyShowSelected
                : NavigationDestinationLabelBehavior.alwaysShow,
            selectedIndex: profileComplete ? _selectedNavigationIndex : 0,
            onDestinationSelected: (index) {
              if (!profileComplete && index != 0) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(_mainText(ar: 'أكمل ملف العضوية أولاً لفتح هذا القسم.', en: 'Complete your member profile first to access platform sections.', es: 'Completa primero tu perfil de miembro para acceder a las secciones de la plataforma.', fr: 'Complétez d’abord votre profil de membre pour accéder aux sections de la plateforme.')),
                  ),
                );
                return;
              }
              _navigateToTab(index);
            },
            destinations: [
              NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: _mainText(ar: 'الرئيسية', en: 'Home', es: 'Inicio', fr: 'Accueil')),
              NavigationDestination(icon: Icon(Icons.explore_outlined), selectedIcon: Icon(Icons.explore), label: _mainText(ar: 'اكتشف', en: 'Discover', es: 'Descubrir', fr: 'Découvrir')),
              NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat), label: _mainText(ar: 'المحادثات', en: 'Chats', es: 'Chats', fr: 'Discussions')),
              NavigationDestination(icon: Icon(Icons.meeting_room_outlined), selectedIcon: Icon(Icons.meeting_room), label: _mainText(ar: 'الغرف', en: 'Rooms', es: 'Salas', fr: 'Salons')),
            ],
          );
        },
      ),
      appBar: AppBar(
        leading: Builder(
          builder: (context) => IconButton(
            tooltip: _mainText(ar: 'القائمة الجانبية', en: 'Navigation menu', es: 'Menú de navegación', fr: 'Menu de navigation'),
            icon: const Icon(Icons.menu),
            onPressed: () => Scaffold.of(context).openDrawer(),
          ),
        ),
        title: const PlatformBrandLockup(compact: true),
        actions: [
          if (MediaQuery.sizeOf(context).width > 720) ...[
            const ThemeSwitcherButton(compact: true),
            const LanguageSwitcherButton(),
            IconButton(
              tooltip: _mainText(ar: 'الإشعارات', en: 'Notifications', es: 'Notificaciones', fr: 'Notifications'),
              onPressed: () => _showInCentralStage(const NotificationCenterScreen()),
              icon: const Icon(Icons.notifications_outlined),
            ),
            IconButton(
              tooltip: _mainText(ar: 'مركز الأمان والخصوصية', en: 'Safety and privacy center', es: 'Centro de seguridad y privacidad', fr: 'Centre de sécurité et de confidentialité'),
              onPressed: () => _showInCentralStage(const SafetyCenterScreen()),
              icon: const Icon(Icons.shield_outlined),
            ),
            IconButton(
              tooltip: _mainText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter'),
              onPressed: _signingOut ? null : _signOut,
              icon: _signingOut
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.logout),
            ),
          ] else
            PopupMenuButton<String>(
              tooltip: _mainText(ar: 'الإعدادات والإجراءات', en: 'Settings and actions', es: 'Ajustes y acciones', fr: 'Paramètres et actions'),
              onSelected: (value) {
                if (value.startsWith('language:')) {
                  unawaited(AppLanguageService.setLanguage(value.substring('language:'.length)));
                  return;
                }
                switch (value) {
                  case 'theme:light':
                    unawaited(AppThemeService.setMode(ThemeMode.light));
                    break;
                  case 'theme:dark':
                    unawaited(AppThemeService.setMode(ThemeMode.dark));
                    break;
                  case 'theme:system':
                    unawaited(AppThemeService.setMode(ThemeMode.system));
                    break;
                  case 'notifications':
                    _showInCentralStage(const NotificationCenterScreen());
                    break;
                  case 'safety':
                    _showInCentralStage(const SafetyCenterScreen());
                    break;
                  case 'sign-out':
                    if (!_signingOut) unawaited(_signOut());
                    break;
                }
              },
              itemBuilder: (context) => <PopupMenuEntry<String>>[
                PopupMenuItem(value: 'language:ar', child: Text('العربية')),
                PopupMenuItem(value: 'language:en', child: Text('English')),
                PopupMenuItem(value: 'language:es', child: Text('Español')),
                PopupMenuItem(value: 'language:fr', child: Text('Français')),
                const PopupMenuDivider(),
                PopupMenuItem(value: 'theme:light', child: Text(_mainText(ar: 'المظهر الفاتح', en: 'Light appearance', es: 'Apariencia clara', fr: 'Apparence claire'))),
                PopupMenuItem(value: 'theme:dark', child: Text(_mainText(ar: 'المظهر الداكن', en: 'Dark appearance', es: 'Apariencia oscura', fr: 'Apparence sombre'))),
                PopupMenuItem(value: 'theme:system', child: Text(_mainText(ar: 'النظام (داكن دائماً)', en: 'System (always dark)', es: 'Sistema (siempre oscuro)', fr: 'Système (toujours sombre)'))),
                const PopupMenuDivider(),
                PopupMenuItem(value: 'notifications', child: Text(_mainText(ar: 'الإشعارات', en: 'Notifications', es: 'Notificaciones', fr: 'Notifications'))),
                PopupMenuItem(value: 'safety', child: Text(_mainText(ar: 'مركز الأمان والخصوصية', en: 'Safety and privacy center', es: 'Centro de seguridad y privacidad', fr: 'Centre de sécurité et de confidentialité'))),
                PopupMenuItem(
                  value: 'sign-out',
                  enabled: !_signingOut,
                  child: Text(_mainText(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter')),
                ),
              ],
              child: const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: Icon(Icons.more_vert),
              ),
            ),
        ],
      ),
      floatingActionButton: FutureBuilder<bool>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.data != true) return const SizedBox.shrink();
          return FloatingActionButton.extended(
            tooltip: _mainText(ar: 'الإعلانات التجارية المميزة', en: 'Featured commercial ads', es: 'Anuncios comerciales destacados', fr: 'Publicités commerciales à la une'),
            onPressed: () => _showInCentralStage(const FeaturedAdsScreen()),
            icon: const Icon(Icons.stars_rounded),
            label: Text(_mainText(ar: 'إعلانات مميزة', en: 'Featured ads', es: 'Anuncios destacados', fr: 'Publicités à la une')),
          );
        },
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(
            AppThemeService.currentMode.value == ThemeMode.light
                ? 'assets/landing_cinematic_hero.webp'
                : 'assets/file_000000006c9c8210a6de5d8d15df75c3.png',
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
                  Color(0xB8071020),
                  Color(0x9910182B),
                  Color(0xD9071020),
                ],
              ),
            ),
          ),
          SafeArea(child: FutureBuilder<bool>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return _MessagePanel(
              message: _mainText(ar: 'تعذر تحميل ملف العضوية. تحقق من الاتصال ثم أعد المحاولة.', en: 'Could not load your member profile. Check your connection and try again.', es: 'No se pudo cargar tu perfil de miembro. Comprueba la conexión e inténtalo de nuevo.', fr: 'Impossible de charger votre profil de membre. Vérifiez votre connexion et réessayez.'),
              actionLabel: _mainText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer'),
              onAction: _refreshProfile,
            );
          }
          if (snapshot.data == true) {
            return _activeServicePage ?? _HomeDashboardPanel(userId: widget.userId);
          }
          return _MemberProfileForm(onCompleted: _refreshProfile);
        },
      )),
        ],
      ),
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
                  onPressed: _busy ? null : _submit,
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

class _HomeDashboardPanel extends StatelessWidget {
  const _HomeDashboardPanel({required this.userId});
  final String userId;

  @override
  Widget build(BuildContext context) {
    final user = FirebaseAuth.instance.currentUser;
    return SingleChildScrollView(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 920),
            child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: AspectRatio(
                  aspectRatio: 16 / 9,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Image.asset(
                        AppThemeService.currentMode.value == ThemeMode.light
                            ? 'assets/landing_cinematic_hero.webp'
                            : 'assets/file_000000006c9c8210a6de5d8d15df75c3.png',
                        fit: BoxFit.cover,
                        errorBuilder: (context, error, stackTrace) =>
                            const ColoredBox(color: Color(0xFF071A2B)),
                      ),
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x11000000), Color(0xCC061522)],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(20),
                        child: Align(
                          alignment: AlignmentDirectional.bottomStart,
                          child: PlatformBrandLockup(
                            compact: MediaQuery.sizeOf(context).width < 600,
                            lightForeground: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Text(
                _mainText(
                  ar: 'عالمك للتعارف والتواصل الاجتماعي وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية',
                  en: 'Your world for social discovery and connection, and your gateway to advertising, the economy, and digital technology.',
                  es: 'Tu mundo para conocer y conectar socialmente, y tu puerta de entrada a la publicidad, la economía y la tecnología digital.',
                  fr: 'Votre univers de rencontres et de liens sociaux, et votre porte d’entrée vers la publicité, l’économie et la technologie numérique.',
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(user?.email ?? '', textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 20),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: Text(
                  _mainText(ar: 'الوصول السريع إلى خدمات المنصة', en: 'Quick access to platform services', es: 'Acceso rápido a los servicios de la plataforma', fr: 'Accès rapide aux services de la plateforme'),
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              const SizedBox(height: 12),
              if (user != null)
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    OutlinedButton.icon(
                      icon: const Icon(Icons.person_outline),
                      label: Text(_mainText(ar: 'ملفي الشخصي', en: 'My profile', es: 'Mi perfil', fr: 'Mon profil')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ProfileScreen(
                            profileUserId: user.uid,
                            currentUserId: user.uid,
                          ),
                        ),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.chat_bubble_outline),
                      label: Text(_mainText(ar: 'الرسائل', en: 'Messages', es: 'Mensajes', fr: 'Messages')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => ConversationsScreen(currentUserId: user.uid),
                        ),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.auto_awesome_motion_outlined),
                      label: Text(_mainText(ar: 'القصص', en: 'Stories', es: 'Historias', fr: 'Stories')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => StoriesScreen(currentUserId: user.uid),
                        ),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.explore_outlined),
                      label: Text(_mainText(ar: 'اكتشف الأعضاء', en: 'Discover members', es: 'Descubrir miembros', fr: 'Découvrir les membres')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => DiscoveryScreen(currentUserId: user.uid),
                        ),
                      ),
                    ),
                    SizedBox(
                      width: double.infinity,
                      child: Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              icon: const Icon(Icons.campaign_outlined),
                              label: Text(_mainText(ar: 'مشاهدة الإعلانات', en: 'Watch ads', es: 'Ver anuncios', fr: 'Regarder les publicités')),
                              onPressed: () => Navigator.of(context).push(
                                MaterialPageRoute<void>(
                                  builder: (_) => const AdViewingScreen(),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              icon: const Icon(Icons.video_library_outlined),
                              label: const Text('Media Workspace'),
                              onPressed: () => Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => const MediaWorkspaceScreen(),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.card_giftcard_outlined),
                      label: Text(_mainText(ar: 'مركز المكافآت', en: 'Rewards center', es: 'Centro de recompensas', fr: 'Centre des récompenses')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const RewardCenterScreen()),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.account_balance_wallet_outlined),
                      label: Text(_mainText(ar: 'المحفظة', en: 'Wallet', es: 'Cartera', fr: 'Portefeuille')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => WalletScreen(userId: user.uid),
                        ),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.meeting_room_outlined),
                      label: Text(_mainText(ar: 'الغرف والمجتمعات', en: 'Rooms and communities', es: 'Salas y comunidades', fr: 'Salons et communautés')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => RoomsScreen(userId: userId),
                        ),
                      ),
                    ),
                    FutureBuilder<IdTokenResult>(
                      future: user.getIdTokenResult(),
                      builder: (context, tokenSnapshot) {
                        if (tokenSnapshot.data?.claims?['platformOwner'] != true) {
                          return const SizedBox.shrink();
                        }
                        return OutlinedButton.icon(
                          icon: const Icon(Icons.admin_panel_settings_outlined),
                          label: Text(_mainText(ar: 'لوحة Super Owner', en: 'Super Owner dashboard', es: 'Panel de Super Owner', fr: 'Tableau de bord Super Owner')),
                          onPressed: () => Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const SuperAdminScreen()),
                          ),
                        );
                      },
                    ),

                    OutlinedButton.icon(
                      icon: const Icon(Icons.storefront_outlined),
                      label: Text(_mainText(ar: 'المتجر', en: 'Shop', es: 'Tienda', fr: 'Boutique')),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ShopScreen(userId: user.uid),
                        ),
                      ),
                    ),
                  ],
                ),

              ],
            ),
          ),
        ),
      ),
    );
  }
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
