import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../services/app_language_service.dart';
import 'language_switcher_button.dart';
import 'platform_brand_lockup.dart';
import 'theme_switcher_button.dart';

/// Route identity is independent from the localized display label. None of
/// these values grants access: the member and role gates stay at the caller.
enum MemberSection {
  home, notifications, chats, stores, ads, members, profile, publicRooms,
  rentedRooms, mediaWorkspace, apps, stories, wallet, contracts, technicalSupport,
  customerService, gaming, liveAudio, digitalTechnology, watchAds, featuredAds,
  rewards, advertisingRequest, safety, language,
}

class MemberDestination {
  const MemberDestination(this.section, this.ar, this.en, this.es, this.fr, this.icon, this.color, {this.shortAr, this.shortEn, this.shortEs, this.shortFr});
  final MemberSection section;
  final String ar, en, es, fr;
  final String? shortAr, shortEn, shortEs, shortFr;
  final IconData icon;
  final Color color;
  String get label => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);
  String get compactLabel => AppLanguageService.tr(ar: shortAr ?? ar, en: shortEn ?? en, es: shortEs ?? es, fr: shortFr ?? fr);
}

const memberDestinations = <MemberDestination>[
  MemberDestination(MemberSection.home, 'الرئيسية', 'Home', 'Inicio', 'Accueil', Icons.home_outlined, Color(0xFF52BEFF)),
  MemberDestination(MemberSection.notifications, 'الإشعارات', 'Notifications', 'Notificaciones', 'Notifications', Icons.notifications_outlined, Color(0xFFFFB866)),
  MemberDestination(MemberSection.chats, 'المحادثات الخاصة', 'Private chats', 'Chats privados', 'Discussions privées', Icons.chat_bubble_outline, Color(0xFF48D9E5), shortAr: 'المحادثات', shortEn: 'Chats', shortEs: 'Chats', shortFr: 'Discussions'),
  MemberDestination(MemberSection.stores, 'المتاجر والاقتصاد الرقمي', 'Stores and economy', 'Tiendas y economía', 'Boutiques et économie', Icons.storefront_outlined, Color(0xFFFFC56D), shortAr: 'المتاجر', shortEn: 'Stores', shortEs: 'Tiendas', shortFr: 'Boutiques'),
  MemberDestination(MemberSection.ads, 'الإعلانات', 'Ads', 'Anuncios', 'Publicités', Icons.campaign_outlined, Color(0xFFFFA06F)),
  MemberDestination(MemberSection.members, 'الأعضاء', 'Members', 'Miembros', 'Membres', Icons.people_outline, Color(0xFF82BAED)),
  MemberDestination(MemberSection.profile, 'الملف الشخصي', 'My profile', 'Mi perfil', 'Mon profil', Icons.person_outline, Color(0xFFCA83F1), shortAr: 'ملفي'),
  MemberDestination(MemberSection.publicRooms, 'الغرف العامة', 'Public rooms', 'Salas públicas', 'Salons publics', Icons.meeting_room_outlined, Color(0xFF5CDBB5)),
  MemberDestination(MemberSection.rentedRooms, 'الغرف الخاصة المستأجرة', 'Rented private rooms', 'Salas privadas alquiladas', 'Salons privés loués', Icons.lock_outline, Color(0xFFCC91EF), shortAr: 'الغرف المستأجرة', shortEn: 'Rented rooms', shortEs: 'Salas alquiladas', shortFr: 'Salons loués'),
  MemberDestination(MemberSection.mediaWorkspace, 'Media Workspace', 'Media Workspace', 'Media Workspace', 'Media Workspace', Icons.video_library_outlined, Color(0xFF8A99FF)),
  MemberDestination(MemberSection.apps, 'مركز التطبيقات', 'App Center', 'Centro de aplicaciones', 'Centre d’applications', Icons.apps_outlined, Color(0xFF61C2FD)),
  MemberDestination(MemberSection.stories, 'القصص', 'Stories', 'Historias', 'Stories', Icons.add_circle_outline, Color(0xFFF080D0)),
  MemberDestination(MemberSection.wallet, 'المحفظة', 'Wallet', 'Cartera', 'Portefeuille', Icons.account_balance_wallet_outlined, Color(0xFFFFB66C)),
  MemberDestination(MemberSection.contracts, 'مركز العقود', 'Contracts', 'Contratos', 'Contrats', Icons.description_outlined, Color(0xFF92C2F3)),
  MemberDestination(MemberSection.technicalSupport, 'الدعم التقني', 'Technical support', 'Soporte técnico', 'Assistance technique', Icons.build_outlined, Color(0xFF63D5E4)),
  MemberDestination(MemberSection.customerService, 'خدمة العملاء', 'Customer service', 'Atención al cliente', 'Service client', Icons.support_agent, Color(0xFF76D7AB)),
  MemberDestination(MemberSection.gaming, 'X-MOOD Gaming Center', 'X-MOOD Gaming Center', 'X-MOOD Gaming Center', 'X-MOOD Gaming Center', Icons.sports_esports_outlined, Color(0xFFE18DEB)),
  MemberDestination(MemberSection.liveAudio, 'غرف البث الصوتي المباشر', 'Live audio rooms', 'Salas de audio en directo', 'Salons audio en direct', Icons.mic_none, Color(0xFFAB98FF)),
  MemberDestination(MemberSection.digitalTechnology, 'التكنولوجيا والخدمات الرقمية', 'Digital technology services', 'Servicios tecnológicos digitales', 'Services technologiques numériques', Icons.computer_outlined, Color(0xFF74BBFD)),
  MemberDestination(MemberSection.watchAds, 'مشاهدة الإعلانات', 'Watch Ads', 'Ver anuncios', 'Regarder les publicités', Icons.play_circle_outline, Color(0xFFFFA274)),
  MemberDestination(MemberSection.featuredAds, 'مشاهدة الإعلانات المميزة', 'Featured commercial ads', 'Anuncios comerciales destacados', 'Publicités commerciales à la une', Icons.stars_outlined, Color(0xFFFFA86F), shortAr: 'إعلانات مميزة', shortEn: 'Featured ads', shortEs: 'Destacados', shortFr: 'À la une'),
  MemberDestination(MemberSection.rewards, 'مركز المكافآت', 'Rewards center', 'Centro de recompensas', 'Centre des récompenses', Icons.card_giftcard_outlined, Color(0xFFFFC56D)),
  MemberDestination(MemberSection.advertisingRequest, 'طلب إعلان مباشر', 'Direct advertising request', 'Solicitud de publicidad directa', 'Demande de publicité directe', Icons.post_add_outlined, Color(0xFFF19BC0)),
  MemberDestination(MemberSection.safety, 'مركز الأمان والخصوصية', 'Safety and privacy center', 'Centro de seguridad y privacidad', 'Centre de sécurité et de confidentialité', Icons.shield_outlined, Color(0xFF75DABB), shortAr: 'الأمان', shortEn: 'Safety', shortEs: 'Seguridad', shortFr: 'Sécurité'),
  MemberDestination(MemberSection.language, 'اللغة', 'Language', 'Idioma', 'Langue', Icons.language, Color(0xFF81C2FA)),
];

MemberDestination destinationFor(MemberSection section) => memberDestinations.firstWhere((entry) => entry.section == section);

// The first visible groups are the exact four approved mobile UI references.
// Remaining group-order choices are a proposed implementation map; the
// constitutional primary sections remain reachable in the complete side list.
const mobileTopFixed = [MemberSection.notifications, MemberSection.chats];
const mobileBottomFixed = [MemberSection.ads, MemberSection.stores];
const mobileTopGroups = [
  [MemberSection.apps, MemberSection.profile, MemberSection.stories],
  [MemberSection.members, MemberSection.safety, MemberSection.language],
  [MemberSection.technicalSupport, MemberSection.watchAds, MemberSection.rewards],
];
const mobileBottomGroups = [
  [MemberSection.gaming, MemberSection.rentedRooms, MemberSection.publicRooms],
  [MemberSection.mediaWorkspace, MemberSection.wallet, MemberSection.contracts],
  [MemberSection.customerService, MemberSection.liveAudio, MemberSection.digitalTechnology],
];
const mobileSide = [
  MemberSection.home, MemberSection.members, MemberSection.profile,
  MemberSection.publicRooms, MemberSection.rentedRooms, MemberSection.mediaWorkspace,
  MemberSection.apps, MemberSection.stories, MemberSection.wallet, MemberSection.contracts,
  MemberSection.technicalSupport, MemberSection.customerService, MemberSection.gaming,
  MemberSection.liveAudio, MemberSection.digitalTechnology, MemberSection.watchAds,
  MemberSection.featuredAds, MemberSection.rewards, MemberSection.advertisingRequest,
  MemberSection.safety, MemberSection.language,
];
// Physical desktop order follows the original approved wide reference; the
// service toggle stands between Home and Community.
const desktopTop = [
  MemberSection.home, MemberSection.members, MemberSection.stores, MemberSection.ads,
  MemberSection.profile, MemberSection.chats, MemberSection.notifications,
];
const desktopBottom = [
  MemberSection.publicRooms, MemberSection.rentedRooms, MemberSection.mediaWorkspace,
  MemberSection.apps, MemberSection.stories, MemberSection.wallet, MemberSection.gaming,
];
const desktopSide = [
  MemberSection.contracts, MemberSection.technicalSupport, MemberSection.customerService,
  MemberSection.liveAudio, MemberSection.digitalTechnology, MemberSection.watchAds,
  MemberSection.featuredAds, MemberSection.rewards, MemberSection.advertisingRequest,
  MemberSection.safety,
];

// Both member layouts use persistent bottom navigation. A status notice
// can reserve the larger strip without altering either layout.
const double memberNavigationNoticeClearance = 69;

const _chrome = Color(0xFF0B1020);
const _panelDark = Color(0xFF172237);
const _border = Color(0xFF5BA9BE);

String _navText(String ar, String en, String es, String fr) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Layout-only shell. The caller supplies the gate-protected stage and callbacks.
class MemberNavigationShell extends StatefulWidget {
  const MemberNavigationShell({
    super.key,
    required this.selected,
    required this.stage,
    required this.onSelect,
    required this.onSignOut,
    required this.onFeaturedAds,
    required this.signingOut,
    required this.hideFeaturedAds,
    this.isHomeScene = false,
  });
  final MemberSection selected;
  final Widget stage;
  final ValueChanged<MemberSection> onSelect;
  final VoidCallback onSignOut;
  final VoidCallback onFeaturedAds;
  final bool signingOut;
  final bool hideFeaturedAds;
  final bool isHomeScene;

  @override
  State<MemberNavigationShell> createState() => _MemberNavigationShellState();
}

class _MemberNavigationShellState extends State<MemberNavigationShell> {
  bool _servicesOpen = false;
  void _select(MemberSection section) {
    if (_servicesOpen) setState(() => _servicesOpen = false);
    widget.onSelect(section);
  }

  @override
  void didUpdateWidget(covariant MemberNavigationShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.selected != widget.selected) _servicesOpen = false;
  }

  void _toggleServices() => setState(() => _servicesOpen = !_servicesOpen);

  @override
  Widget build(BuildContext context) => SafeArea(
    child: LayoutBuilder(builder: (context, constraints) {
      final rtl = AppLanguageService.isRtl();
      final light = Theme.of(context).brightness == Brightness.light;
      // A wide landscape tablet/desktop can use its reference composition.
      // Portrait and narrow windows keep the mobile-specific layout.
      final wide = constraints.maxWidth >= 980 &&
          constraints.maxHeight > 0 &&
          constraints.maxWidth / constraints.maxHeight >= 1.15;
      final stage = _stage(context, wide, rtl, light, constraints.maxWidth);
      return Column(children: [
        _header(wide, light),
        if (!wide) MemberCarouselStrip(
          key: const PageStorageKey('member-top-carousel'),
          stripId: 'top',
          fixed: mobileTopFixed,
          groups: mobileTopGroups,
          selected: widget.selected,
          onSelect: _select,
          light: light,
        ),
        Expanded(key: const ValueKey('member-stage-layout'), child: stage),
        if (wide)
          _desktopBottom(light)
        else
          MemberCarouselStrip(
            key: const PageStorageKey('member-bottom-carousel'),
            stripId: 'bottom',
            fixed: mobileBottomFixed,
            groups: mobileBottomGroups,
            selected: widget.selected,
            onSelect: _select,
            light: light,
          ),
      ]);
    }),
  );

  Widget _header(bool wide, bool light) => Material(
    color: _chrome,
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
      child: SizedBox(
        height: wide ? 60 : 54,
        child: Row(
          textDirection: TextDirection.ltr,
          children: [
            if (wide) SizedBox(
              width: 184,
              child: const PlatformBrandLockup(compact: true, lightForeground: true),
            ) else const Expanded(child: PlatformBrandLockup(compact: true, lightForeground: true)),
            if (wide) Expanded(
              child: Row(
                textDirection: TextDirection.ltr,
                children: [
                  Expanded(child: _button('desktop-top', MemberSection.home, light)),
                  Expanded(child: _serviceToggle(light, compact: true)),
                  for (final section in desktopTop.skip(1))
                    Expanded(child: _button('desktop-top', section, light)),
                ],
              ),
            ),
            if (wide)
              const IconTheme(
                data: IconThemeData(color: Colors.white),
                child: LanguageSwitcherButton(),
              ),
            IconButton(
              key: const ValueKey('member-sign-out'),
              color: const Color(0xFF8AB8E9),
              tooltip: _navText('تسجيل الخروج','Sign out','Cerrar sesión','Se déconnecter'),
              onPressed: widget.signingOut ? null : widget.onSignOut,
              icon: widget.signingOut
                  ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.logout),
            ),
            const SizedBox(
              width: 44,
              height: 44,
              child: Center(child: IconTheme(
                data: IconThemeData(color: Color(0xFFB8DCF8)),
                child: ThemeSwitcherButton(compact: true),
              )),
            ),
          ],
        ),
      ),
    ),
  );

  Widget _desktopBottom(bool light) => Material(
    color: _chrome,
    child: SizedBox(
      height: 62,
      child: Row(
        children: [
          for (final section in desktopBottom)
            Expanded(child: _button('desktop-bottom', section, light)),
        ],
      ),
    ),
  );

  Widget _button(String area, MemberSection section, bool light) => MemberDestinationButton(
    key: ValueKey('nav-$area-${section.name}'),
    destination: destinationFor(section),
    selected: widget.selected == section,
    light: light,
    onTap: () => _select(section),
  );

  Widget _serviceToggle(bool light, {bool compact = false}) {
    final label = _navText('الخدمات','Services','Servicios','Services');
    if (!compact) {
      return IconButton(
        key: const ValueKey('member-services-toggle'),
        color: const Color(0xFF89CDE8),
        tooltip: label,
        onPressed: _toggleServices,
        icon: Icon(_servicesOpen ? Icons.close : Icons.menu),
      );
    }
    return MemberDestinationButton(
      key: const ValueKey('member-services-toggle'),
      destination: const MemberDestination(MemberSection.home,'الخدمات','Services','Servicios','Services',Icons.apps_outlined,Color(0xFF85D8EE)),
      selected: _servicesOpen,
      light: light,
      onTap: _toggleServices,
    );
  }

  Widget _stage(BuildContext context, bool wide, bool rtl, bool light, double width) {
    final stage = Stack(
      fit: StackFit.expand,
      children: [
        Padding(
          // The quick-access control cannot sit over an existing screen's
          // own bottom actions. Home is a neutral/scene-only stage.
          padding: EdgeInsets.only(bottom: !widget.hideFeaturedAds && !widget.isHomeScene ? 52 : 0),
          child: widget.stage,
        ),
        if (!widget.hideFeaturedAds)
          Positioned(
            left: rtl ? 4 : null,
            right: rtl ? null : 4,
            bottom: 6,
            child: Tooltip(
              message: destinationFor(MemberSection.featuredAds).label,
              child: Material(
                color: (light ? const Color(0xFFEAF4FA) : _panelDark).withValues(alpha: .88),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: _border)),
                child: IconButton(
                  key: const ValueKey('member-featured-ads'),
                  color: light ? const Color(0xFFAA562E) : const Color(0xFFFFB383),
                  onPressed: widget.onFeaturedAds,
                  tooltip: destinationFor(MemberSection.featuredAds).label,
                  icon: const Icon(Icons.campaign_outlined),
                ),
              ),
            ),
          ),
      ],
    );
    final panelWidth = wide
        ? math.min(390.0, math.max(260.0, width * .30))
        : math.min(155.0, math.max(105.0, width * .32));
    final entries = wide ? desktopSide : mobileSide;
    final side = _servicesOpen
        ? SizedBox(
            key: const ValueKey('member-services-panel'),
            width: panelWidth,
            child: Material(
              color: _chrome,
              child: Column(children: [
                Row(children: [
                  Expanded(child: Text(_navText('الخدمات','Services','Servicios','Services'),
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
                    textAlign: TextAlign.center)),
                  IconButton(
                    key: const ValueKey('member-services-close'),
                    color: const Color(0xFF89CDE8),
                    tooltip: _navText('إخفاء الخدمات','Hide services','Ocultar servicios','Masquer les services'),
                    onPressed: _toggleServices,
                    icon: const Icon(Icons.close),
                  ),
                ]),
                Expanded(child: wide
                  ? GridView.builder(
                      key: const ValueKey('member-services-grid'),
                      padding: const EdgeInsets.all(4),
                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 3, mainAxisExtent: 82,
                      ),
                      itemCount: entries.length,
                      itemBuilder: (_, index) => _button('side', entries[index], light),
                    )
                  : ListView.builder(
                      key: const ValueKey('member-services-list'),
                      padding: const EdgeInsets.all(3),
                      itemCount: entries.length,
                      itemBuilder: (_, index) => SizedBox(
                        height: 76,
                        child: _button('side', entries[index], light),
                      ),
                    )),
              ]),
            ),
          )
        : wide
          ? const SizedBox.shrink()
          : SizedBox(width: 48, child: Material(
              color: _chrome,
              child: Align(alignment: Alignment.topCenter, child: _serviceToggle(light)),
            ));
    // Place the physical right/left column without mirroring the brand.
    return Row(
      textDirection: TextDirection.ltr,
      children: rtl
          ? [Expanded(key: const ValueKey('member-stage-slot'), child: stage), side]
          : [side, Expanded(key: const ValueKey('member-stage-slot'), child: stage)],
    );
  }
}

class MemberCarouselStrip extends StatefulWidget {
  const MemberCarouselStrip({
    super.key,
    required this.stripId,
    required this.fixed,
    required this.groups,
    required this.selected,
    required this.onSelect,
    required this.light,
  });
  final String stripId;
  final List<MemberSection> fixed;
  final List<List<MemberSection>> groups;
  final MemberSection selected;
  final ValueChanged<MemberSection> onSelect;
  final bool light;

  @override
  State<MemberCarouselStrip> createState() => _MemberCarouselStripState();
}

class _MemberCarouselStripState extends State<MemberCarouselStrip> {
  final _pages = PageController();
  int _current = 0;
  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  Widget _button(MemberSection section, String area) => MemberDestinationButton(
    key: ValueKey('nav-${widget.stripId}-$area-${section.name}'),
    destination: destinationFor(section),
    selected: widget.selected == section,
    light: widget.light,
    onTap: () => widget.onSelect(section),
  );

  @override
  Widget build(BuildContext context) => Material(
    color: _chrome,
    child: SizedBox(
      height: memberNavigationNoticeClearance,
      child: LayoutBuilder(builder: (context, constraints) {
        final fixedWidth = math.min(76.0, math.max(45.0, (constraints.maxWidth - 168) / 2));
        return Row(children: [
          for (final section in widget.fixed)
            SizedBox(width: fixedWidth, child: _button(section, 'fixed')),
          const VerticalDivider(width: 2, color: _border),
          Expanded(child: Column(children: [
            Expanded(
              child: PageView.builder(
                key: PageStorageKey('member-${widget.stripId}-pages'),
                controller: _pages,
                allowImplicitScrolling: true,
                onPageChanged: (page) => setState(() => _current = page),
                itemCount: widget.groups.length,
                itemBuilder: (_, page) => Row(children: [
                  for (final section in widget.groups[page])
                    Expanded(child: _button(section, 'rotating')),
                ]),
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var index = 0; index < widget.groups.length; index++)
                  ExcludeSemantics(
                    child: Container(
                      margin: const EdgeInsets.fromLTRB(2, 1, 2, 3),
                      width: index == _current ? 14 : 6,
                      height: 4,
                      decoration: BoxDecoration(color: index == _current ? const Color(0xFF67D8E9) : const Color(0xFF55627D),
                        borderRadius: BorderRadius.circular(4)),
                    ),
                  ),
              ],
            ),
          ])),
        ]);
      }),
    ),
  );
}

class MemberDestinationButton extends StatelessWidget {
  const MemberDestinationButton({
    super.key,
    required this.destination,
    required this.selected,
    required this.light,
    required this.onTap,
  });
  final MemberDestination destination;
  final bool selected, light;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final foreground = light ? const Color(0xFF10243B) : Colors.white;
    final iconColor = light ? Color.alphaBlend(const Color(0x990A294B), destination.color) : destination.color;
    return Padding(
      padding: const EdgeInsets.all(2),
      child: Semantics(
        label: destination.label,
        selected: selected,
        button: true,
        // Child semantics are excluded to avoid duplicate announcements;
        // expose the same authorized callback to assistive technology.
        onTap: onTap,
        excludeSemantics: true,
        child: Tooltip(
          message: destination.label,
          child: Material(
            color: light ? const Color(0xFFE5F0F6) : const Color(0xFF1B2940),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(color: selected ? iconColor : _border.withValues(alpha: .65), width: selected ? 2 : 1),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: onTap,
              child: LayoutBuilder(builder: (_, constraints) {
                final label = destination.compactLabel;
                final protected = label == 'Media Workspace' || label == 'X-MOOD Gaming Center';
                final showLabel = !protected || (constraints.maxWidth >= 88 && constraints.maxHeight >= 64);
                return Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(destination.icon, size: constraints.maxWidth < 58 ? 19 : 23, color: iconColor),
                    if (showLabel) const SizedBox(height: 2),
                    if (showLabel) Flexible(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 2),
                        child: Text(
                          label,
                          textAlign: TextAlign.center,
                          style: TextStyle(color: foreground, fontSize: constraints.maxWidth < 70 ? 9 : 11, height: 1.08, fontWeight: selected ? FontWeight.w700 : FontWeight.w500),
                          // Protected product names may wrap but cannot be truncated.
                          maxLines: protected ? 3 : 2,
                          overflow: protected ? TextOverflow.visible : TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                  ],
                );
              }),
            ),
          ),
        ),
      ),
    );
  }
}
