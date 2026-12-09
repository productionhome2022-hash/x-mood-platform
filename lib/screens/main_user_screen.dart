import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../services/auth_service.dart';
import '../services/app_language_service.dart';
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
        final body = message.notification?.body ?? 'لديك تحديث جديد.';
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
        const SnackBar(content: Text('تعذر إنهاء جلسة الدخول. تحقق من الاتصال ثم أعد المحاولة.')),
      );
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  void _navigateToTab(int index) {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;
    if (index == 0) {
      setState(() => _selectedNavigationIndex = 0);
      return;
    }
    final Widget destination;
    switch (index) {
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
    setState(() => _selectedNavigationIndex = index);
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => destination),
    ).then((_) {
      if (mounted) setState(() => _selectedNavigationIndex = 0);
    });
  }

  void _openDrawerPage(Widget page) {
    Navigator.of(context).pop();
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => page),
    );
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
                children: const [
                  Text(
                    'X-MOOD PLATFORM',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  SizedBox(height: 16),
                  Text('أكمل ملف العضوية أولاً للوصول إلى أقسام المنصة.'),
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
                  title: const Text('القصص'),
                  onTap: () => _openDrawerPage(StoriesScreen(currentUserId: user.uid)),
                ),
                ListTile(
                  leading: const Icon(Icons.storefront_outlined),
                  title: const Text('المتجر'),
                  onTap: () => _openDrawerPage(ShopScreen(userId: user.uid)),
                ),
                ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined),
                  title: const Text('المحفظة'),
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
                  title: const Text('الإعلانات المميزة'),
                  onTap: () => _openDrawerPage(const FeaturedAdsScreen()),
                ),
                ListTile(
                  leading: const Icon(Icons.notifications_outlined),
                  title: const Text('الإشعارات'),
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
            selectedIndex: profileComplete ? _selectedNavigationIndex : 0,
            onDestinationSelected: (index) {
              if (!profileComplete && index != 0) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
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
          const ThemeSwitcherButton(compact: true),
          IconButton(
            tooltip: 'الإشعارات',
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => const NotificationCenterScreen(),
            )),
            icon: const Icon(Icons.notifications_outlined),
          ),
          IconButton(
            tooltip: 'مركز الأمان والخصوصية',
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => const SafetyCenterScreen(),
            )),
            icon: const Icon(Icons.shield_outlined),
          ),
          IconButton(
            tooltip: 'تسجيل الخروج',
            onPressed: _signingOut ? null : _signOut,
            icon: _signingOut
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.logout),
          ),
        ],
      ),
      floatingActionButton: FutureBuilder<bool>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.data != true) return const SizedBox.shrink();
          return FloatingActionButton.extended(
            tooltip: _mainText(ar: 'الإعلانات التجارية المميزة', en: 'Featured commercial ads', es: 'Anuncios comerciales destacados', fr: 'Publicités commerciales à la une'),
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => const FeaturedAdsScreen(),
              ),
            ),
            icon: const Icon(Icons.stars_rounded),
            label: const Text('إعلانات مميزة'),
          );
        },
      ),
      body: FutureBuilder<bool>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return _MessagePanel(
              message: 'تعذر تحميل ملف العضوية. تحقق من الاتصال ثم أعد المحاولة.',
              actionLabel: _mainText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer'),
              onAction: _refreshProfile,
            );
          }
          if (snapshot.data == true) {
            return _CompletedProfilePanel(userId: widget.userId);
          }
          return _MemberProfileForm(onCompleted: _refreshProfile);
        },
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
          const SnackBar(content: Text('اكتمل ملفك وأُضيفت مكافأة التحقق الأولي من البريد: 500 BetaCoins. يتجدد الاستحقاق بعد 90 يوماً من كل تحقق ناجح.')),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('تم العثور على عضويتك المكتملة.')),
        );
      }
      widget.onCompleted();
    } on FirebaseFunctionsException catch (e) {
      if (mounted) {
        setState(() => _error = e.message ?? 'تعذر إكمال التسجيل. حاول مرة أخرى.');
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'تعذر إكمال التسجيل. راجع البيانات وحاول مجدداً.');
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
                const Icon(Icons.favorite, size: 58, color: Color(0xFFE8A0B5)),
                const SizedBox(height: 12),
                const Text('أهلاً بك في X-MOOD PLATFORM', textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Text(_mainText(ar: 'أكمل بيانات عضويتك للانتقال إلى المنصة. اسم المستخدم فريد ولا يمكن مشاركته مع عضو آخر.', en: 'Complete your membership details to continue. Your username is unique and cannot be shared with another member.', es: 'Completa tus datos de membresía para continuar. Tu nombre de usuario es único y no se puede compartir con otro miembro.', fr: 'Complétez vos informations d’adhésion pour continuer. Votre nom d’utilisateur est unique et ne peut pas être partagé avec un autre membre.'),
                  textAlign: TextAlign.center),
                const SizedBox(height: 20),
                _field(_mainText(ar: 'الاسم الكامل', en: 'Full name', es: 'Nombre completo', fr: 'Nom complet'), _fullName),
                _field('اسم المستخدم (إنجليزي وأرقام و _)', _username,
                  validator: (value) {
                    final v = value?.trim() ?? '';
                    if (v.length < 3 || v.length > 20) return _mainText(ar: 'اسم المستخدم من 3 إلى 20 حرفاً', en: 'Username must be 3 to 20 characters', es: 'El nombre de usuario debe tener entre 3 y 20 caracteres', fr: 'Le nom d’utilisateur doit comporter de 3 à 20 caractères');
                    if (!RegExp(r'^[A-Za-z0-9_]+$').hasMatch(v)) return 'استخدم الإنجليزية والأرقام والشرطة السفلية فقط';
                    return null;
                  }),
                _field('العمر', _age, keyboardType: TextInputType.number,
                  validator: (value) {
                    final age = int.tryParse(value ?? '');
                    if (age == null || age < 16 || age > 120) return _mainText(ar: 'يجب أن يكون العمر 16 عاماً على الأقل', en: 'Age must be at least 16', es: 'La edad debe ser de al menos 16 años', fr: 'L’âge doit être d’au moins 16 ans');
                    if (age < 18 && _selectedGoals.contains('marriage')) return 'أزل هدف الزواج؛ فهو متاح من 18 عاماً.';
                    return null;
                  }),
                _field('المهنة', _profession),
                _field('الدولة', _country),
                _field('المحافظة / المنطقة', _region),
                DropdownButtonFormField<String>(
                  initialValue: _gender,
                  decoration: const InputDecoration(labelText: 'الجنس', border: OutlineInputBorder()),
                  items: const [
                    DropdownMenuItem(value: 'male', child: Text('ذكر')),
                    DropdownMenuItem(value: 'female', child: Text('أنثى')),
                  ],
                  onChanged: (value) => setState(() => _gender = value),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _maritalStatus,
                  decoration: const InputDecoration(labelText: 'الحالة الاجتماعية', border: OutlineInputBorder()),
                  items: const [
                    DropdownMenuItem(value: 'single', child: Text('أعزب / عزباء')),
                    DropdownMenuItem(value: 'married', child: Text('متزوج / متزوجة')),
                    DropdownMenuItem(value: 'divorced', child: Text('مطلق / مطلقة')),
                    DropdownMenuItem(value: 'widowed', child: Text('أرمل / أرملة')),
                  ],
                  onChanged: (value) => setState(() => _maritalStatus = value),
                ),
                const SizedBox(height: 12),
                _field('نبذة عنك (حتى 500 حرف)', _bio, maxLines: 4,
                  validator: (value) => (value?.length ?? 0) > 500 ? 'الحد الأقصى 500 حرف' : null),
                _field('الاهتمامات (افصل بينها بفواصل)', _interests,
                  validator: (value) => _splitList(value ?? '').isEmpty
                      ? 'اختر اهتماماً واحداً على الأقل.'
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
                          setState(() => _error = 'التعارف العاطفي متاح للأعضاء بعمر 16 عاماً فأكثر.');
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
                          setState(() => _error = 'نية الزواج متاحة للأعضاء بعمر 18 عاماً فأكثر.');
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
                const Text('الصداقة والتواصل الاجتماعي والتعارف العاطفي متاحة من 16 عاماً، أما نية الزواج فمن 18 عاماً.', textAlign: TextAlign.center, style: TextStyle(fontSize: 12)),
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
                      : const Text('إكمال العضوية'),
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

class _CompletedProfilePanel extends StatelessWidget {
  const _CompletedProfilePanel({required this.userId});
  final String userId;

  @override
  Widget build(BuildContext context) {
    final user = FirebaseAuth.instance.currentUser;
    return SingleChildScrollView(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.favorite, size: 72, color: Color(0xFFE8A0B5)),
              const SizedBox(height: 16),
              Text(_mainText(ar: 'اكتملت عضويتك في X-MOOD PLATFORM', en: 'Your X-MOOD PLATFORM membership is complete', es: 'Tu membresía de X-MOOD PLATFORM está completa', fr: 'Votre adhésion à X-MOOD PLATFORM est terminée'),
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold)),
              const SizedBox(height: 12),
              Text(user?.email ?? '', textAlign: TextAlign.center),
              const SizedBox(height: 20),
              if (user != null)
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    OutlinedButton.icon(
                      icon: const Icon(Icons.person_outline),
                      label: const Text('ملفي الشخصي'),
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
                      label: const Text('الرسائل'),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => ConversationsScreen(currentUserId: user.uid),
                        ),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.auto_awesome_motion_outlined),
                      label: const Text('القصص'),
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
                      label: const Text('مركز المكافآت'),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const RewardCenterScreen()),
                      ),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.account_balance_wallet_outlined),
                      label: const Text('المحفظة'),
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
                          label: const Text('لوحة Super Owner'),
                          onPressed: () => Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const SuperAdminScreen()),
                          ),
                        );
                      },
                    ),

                    OutlinedButton.icon(
                      icon: const Icon(Icons.storefront_outlined),
                      label: const Text('المتجر'),
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ShopScreen(userId: user.uid),
                        ),
                      ),
                    ),
                  ],
                ),
              const SizedBox(height: 16),
              const Text('تم إنشاء ملفك من خلال الخادم الموثوق. ستُفتح بقية أقسام المنصة بعد اكتمال مراحلها الأمنية والتشغيلية.',
                textAlign: TextAlign.center),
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
