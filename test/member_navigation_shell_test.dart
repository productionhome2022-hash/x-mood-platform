import 'dart:ui' show SemanticsAction;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/member_navigation_shell.dart';
import 'package:x_mood_app/widgets/service_unavailable_notice.dart';

class _Harness extends StatefulWidget {
  const _Harness({required this.rtl, this.privateChat = false, this.unavailable = const {}});
  final bool rtl;
  final bool privateChat;
  final Set<MemberSection> unavailable;

  @override
  State<_Harness> createState() => _HarnessState();
}
class _HarnessState extends State<_Harness> {
  MemberSection selected = MemberSection.home;
  @override
  Widget build(BuildContext context) => MaterialApp(
    home: Directionality(
      textDirection: widget.rtl ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        body: Builder(builder: (context) => MemberNavigationShell(
          selected: selected,
          stage: Center(child: Text('active ${selected.name}')),
          onSelect: (section) {
            if (widget.unavailable.contains(section)) {
              showServiceStatusNotice(context, serviceUnavailableMessage(),
                bottomNavigationHeight: memberNavigationNoticeClearance);
              return;
            }
            setState(() => selected = section);
          },
          onSignOut: () {},
          onFeaturedAds: () {},
          signingOut: false,
          hideFeaturedAds: widget.privateChat,
        )),
      ),
    ),
  );
}
void main() {
  test('catalog and distinct navigation groups are complete', () {
    expect(mobileTopFixed, [MemberSection.notifications, MemberSection.chats]);
    expect(mobileBottomFixed, [MemberSection.ads, MemberSection.stores]);
    final rotating = [...mobileTopGroups,...mobileBottomGroups].expand((g)=>g).toList();
    expect([...mobileTopGroups,...mobileBottomGroups].every((g)=>g.length==3), isTrue);
    expect(rotating.toSet().length, rotating.length);
    expect(rotating.toSet().intersection({...mobileTopFixed,...mobileBottomFixed}), isEmpty);
    expect(mobileTopGroups.first, [MemberSection.apps, MemberSection.profile, MemberSection.stories]);
    expect(mobileBottomGroups.first, [MemberSection.gaming, MemberSection.rentedRooms, MemberSection.publicRooms]);
    final fixed = {...mobileTopFixed,...mobileBottomFixed};
    expect(fixed.intersection(mobileSide.toSet()), isEmpty);
    expect({...fixed,...mobileSide}, MemberSection.values.toSet());
    expect(desktopTop.toSet().intersection(desktopBottom.toSet()), isEmpty);
    expect(desktopSide.toSet().intersection({...desktopTop,...desktopBottom}), isEmpty);
    expect({...desktopTop,...desktopBottom,...desktopSide,MemberSection.language}, MemberSection.values.toSet());
  });

  for (final rtl in [true,false]) {
    testWidgets('phone fixed destinations persist and services close after selection: $rtl', (tester) async {
      final original = AppLanguageService.currentLocale.value;
      AppLanguageService.currentLocale.value = Locale(rtl ? 'ar' : 'en');
      tester.view.physicalSize = const Size(360, 812);
      tester.view.devicePixelRatio = 1;
      addTearDown(() {
        AppLanguageService.currentLocale.value = original;
        tester.view.resetPhysicalSize(); tester.view.resetDevicePixelRatio();
      });
      await tester.pumpWidget(_Harness(rtl: rtl));
      await tester.pumpAndSettle();
      final fixedKeys = [
        'nav-top-fixed-notifications', 'nav-top-fixed-chats',
        'nav-bottom-fixed-ads', 'nav-bottom-fixed-stores',
      ];
      for (final key in fixedKeys) expect(find.byKey(ValueKey(key)), findsOneWidget);
      expect(find.text('active home'), findsOneWidget);
      final group = find.byKey(const PageStorageKey('member-top-pages'));
      await tester.drag(group, Offset(rtl ? 260 : -260, 0));
      await tester.pumpAndSettle();
      expect(find.text('active home'), findsOneWidget);
      for (final key in fixedKeys) expect(find.byKey(ValueKey(key)), findsOneWidget);
      final toggle = find.byKey(const ValueKey('member-services-toggle'));
      final toggleCenter = tester.getCenter(toggle);
      expect(rtl ? toggleCenter.dx > 180 : toggleCenter.dx < 180, isTrue);
      await tester.tap(toggle);
      await tester.pumpAndSettle();
      final list = find.byKey(const ValueKey('member-services-list'));
      expect(list, findsOneWidget);
      final rect = tester.getRect(list);
      expect(rtl ? rect.center.dx > 180 : rect.center.dx < 180, isTrue);
      final member = find.byKey(const ValueKey('nav-side-members'));
      await tester.tap(member);
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('member-services-panel')), findsNothing);
      expect(find.text('active members'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('desktop service grid has three columns and fixed routes are distinct', (tester) async {
    final original = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1440,900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = original;
      tester.view.resetPhysicalSize(); tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const _Harness(rtl: true));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('nav-desktop-top-home')), findsOneWidget);
    expect(find.byKey(const ValueKey('nav-desktop-bottom-gaming')), findsOneWidget);
    expect(find.byKey(const ValueKey('nav-top-fixed-notifications')), findsNothing);
    await tester.tap(find.byKey(const ValueKey('member-services-toggle')));
    await tester.pumpAndSettle();
    final grid = tester.widget<GridView>(find.byKey(const ValueKey('member-services-grid')));
    expect((grid.gridDelegate as SliverGridDelegateWithFixedCrossAxisCount).crossAxisCount, 3);
    await tester.tap(find.byKey(const ValueKey('nav-side-contracts')));
    await tester.pumpAndSettle();
    expect(find.text('active contracts'), findsOneWidget);
    expect(find.byKey(const ValueKey('member-services-panel')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('unavailable service status leaves stage and persistent bars usable', (tester) async {
    final original = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    final semantics = tester.ensureSemantics();
    addTearDown(() {AppLanguageService.currentLocale.value = original;
      tester.view.resetPhysicalSize(); tester.view.resetDevicePixelRatio();});
    try {
      tester.view.physicalSize = const Size(360, 812);
      tester.view.devicePixelRatio = 1;
      await tester.pumpWidget(const _Harness(rtl: true, unavailable: {MemberSection.gaming}));
      await tester.pumpAndSettle();
      final gaming = find.byKey(const ValueKey('nav-bottom-rotating-gaming'));
      final notification = find.byKey(const ValueKey('nav-top-fixed-notifications'));
      final ads = find.byKey(const ValueKey('nav-bottom-fixed-ads'));
      final accessibleNotification = find.descendant(of: notification,
        matching: find.byWidgetPredicate((widget) => widget is Semantics && widget.properties.button == true));
      expect(accessibleNotification, findsOneWidget);
      expect(tester.getSemantics(accessibleNotification).getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
      await tester.tap(gaming);
      await tester.pumpAndSettle();
      expect(find.text('active home'), findsOneWidget);
      final message = find.text('قريباً، سيتم تفعيل الخدمة');
      expect(message, findsOneWidget);
      expect(tester.getRect(message).bottom, lessThan(tester.getRect(ads).top));
      // The existing bottom tab remains tappable while the notice is visible.
      await tester.tap(ads);
      await tester.pumpAndSettle();
      expect(find.text('active ads'), findsOneWidget);
      expect(tester.takeException(), isNull);
    } finally {
      semantics.dispose();
    }
  });

  testWidgets('private chat has no featured-ad overlay', (tester) async {
    tester.view.physicalSize = const Size(390,844);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize(); tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const _Harness(rtl: true, privateChat: true));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('member-featured-ads')), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
