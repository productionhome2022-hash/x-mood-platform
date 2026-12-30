import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/screens/login_screen.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/app_theme_service.dart';
import 'package:x_mood_app/widgets/language_switcher_button.dart';
import 'package:x_mood_app/widgets/platform_brand_lockup.dart';
import 'package:x_mood_app/widgets/platform_brand_tagline.dart';
import 'package:x_mood_app/widgets/theme_switcher_button.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  Future<void> boot(WidgetTester tester, Size size, TargetPlatform platform,
      {String locale = 'en', ThemeMode mode = ThemeMode.dark,
      double pixelRatio = 1, FakeViewPadding padding = const FakeViewPadding()}) async {
    final oldLocale = AppLanguageService.currentLocale.value;
    final oldMode = AppThemeService.currentMode.value;
    AppLanguageService.currentLocale.value = Locale(locale);
    AppThemeService.currentMode.value = mode;
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = pixelRatio;
    tester.view.padding = padding;
    addTearDown(() {
      AppLanguageService.currentLocale.value = oldLocale;
      AppThemeService.currentMode.value = oldMode;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
      tester.view.resetPadding();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: platform),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  }

  testWidgets('wide landing uses the approved dark header, one identity statement and no protected navigation', (tester) async {
    await boot(tester, const Size(1440, 900), TargetPlatform.linux);
    expect(find.byKey(const ValueKey('landing-dark-header')), findsOneWidget);
    expect(find.byType(PlatformBrandLockup), findsOneWidget);
    expect(find.byType(PlatformBrandTagline), findsOneWidget);
    expect(find.byType(LanguageSwitcherButton), findsOneWidget);
    expect(find.byType(ThemeSwitcherButton), findsOneWidget);
    expect(find.byIcon(Icons.logout), findsOneWidget);
    expect(find.text('Public & Private Rooms'), findsNothing);
    expect(find.text('Media Workspace'), findsNothing);
    expect(find.text('Ads'), findsNothing);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(find.text('High Security & Privacy'), findsOneWidget);
    expect(find.text('A Fully Integrated Digital Economy'), findsOneWidget);
    expect(find.text('Unique Features & Exceptional Experience'), findsOneWidget);
    final header = tester.getRect(find.byKey(const ValueKey('landing-dark-header')));
    final logo = tester.getRect(find.byType(PlatformBrandLockup));
    expect(logo.left, lessThan(header.center.dx));
    expect(header.contains(logo.center), isTrue);
    expect(header.contains(tester.getCenter(find.byType(PlatformBrandTagline))), isTrue);
  });

  for (final l in ['ar', 'en', 'es', 'fr']) {
    for (final mode in [ThemeMode.light, ThemeMode.dark]) {
      testWidgets('desktop $l ${mode.name} keeps logo left and account panel full height', (tester) async {
        await boot(tester, const Size(1440, 900), TargetPlatform.linux, locale: l, mode: mode);
        final hero = tester.getRect(find.byKey(const ValueKey('landing-cinematic-background')));
        final panel = tester.getRect(find.byKey(const ValueKey('landing-full-height-account-panel')));
        expect(panel.top, hero.top);
        expect(panel.bottom, hero.bottom);
        expect((l == 'ar') ? panel.center.dx > hero.center.dx : panel.center.dx < hero.center.dx, isTrue);
        final image = tester.widget<Image>(find.byKey(const ValueKey('landing-cinematic-background')));
        final path = (image.image as AssetImage).assetName;
        expect(path, contains(mode == ThemeMode.light ? 'desktop-day-1672x941' : 'desktop-night-1672x941'));
        expect(tester.getCenter(find.byType(PlatformBrandLockup)).dx, lessThan(350));
        final header = tester.widget<Container>(find.byKey(const ValueKey('landing-dark-header')));
        expect(header.color, const Color(0xFF0A0E20));
      });
    }
  }

  for (final profile in <(Size, TargetPlatform, double)>[
    (const Size(393, 852), TargetPlatform.android, 1),
    (const Size(720, 1624), TargetPlatform.android, 3),
    (const Size(1624, 720), TargetPlatform.android, 3),
    (const Size(980, 2200), TargetPlatform.android, 1),
    (const Size(852, 393), TargetPlatform.android, 1),
    (const Size(980, 1800), TargetPlatform.android, 1),
    (const Size(1024, 1366), TargetPlatform.iOS, 1),
    (const Size(1366, 768), TargetPlatform.iOS, 1),
  ]) {
    testWidgets('handheld ${profile.$1} ${profile.$2.name} has no scene or password form', (tester) async {
      await boot(tester, profile.$1, profile.$2, locale: 'ar', pixelRatio: profile.$3,
          padding: const FakeViewPadding(top: 18));
      expect(find.byKey(const ValueKey('landing-cinematic-background')), findsNothing);
      expect(find.byType(TextFormField), findsNothing);
      expect(find.byType(PlatformBrandLockup), findsOneWidget);
      expect(find.byType(LanguageSwitcherButton), findsOneWidget);
      expect(find.text('Google Sign-In'), findsOneWidget);
      expect(find.text('Email Secure Link'), findsOneWidget);
      expect(find.text('الدخول كضيف'), findsOneWidget);
      expect(find.byType(MawddaAppDownloads), findsOneWidget);
      final header = tester.getRect(find.byKey(const ValueKey('landing-dark-header')));
      final logo = tester.getRect(find.byType(PlatformBrandLockup));
      expect(header.top, greaterThan(0));
      expect(logo.left, greaterThanOrEqualTo(0));
      expect(logo.center.dx, lessThan(header.center.dx));
      expect(tester.getCenter(find.byType(LanguageSwitcherButton)).dx,
          closeTo(profile.$1.width / profile.$3 / 2, 2));
    });
  }

  testWidgets('language selector changes the displayed locale and repositions the desktop account panel', (tester) async {
    await boot(tester, const Size(1440, 900), TargetPlatform.linux, locale: 'ar');
    final panel = find.byKey(const ValueKey('landing-full-height-account-panel'));
    final scene = find.byKey(const ValueKey('landing-cinematic-background'));
    expect(tester.getCenter(panel).dx, greaterThan(tester.getCenter(scene).dx));
    await tester.tap(find.byType(LanguageSwitcherButton));
    await tester.pumpAndSettle();
    await tester.tap(find.text('English'));
    await tester.pumpAndSettle();
    expect(AppLanguageService.languageCode, 'en');
    expect(find.text('Log In to Your Account'), findsOneWidget);
    expect(tester.getCenter(panel).dx, lessThan(tester.getCenter(scene).dx));
  });

  testWidgets('theme selector changes the approved scene while both chrome bars remain dark', (tester) async {
    await boot(tester, const Size(1440, 900), TargetPlatform.linux, locale: 'ar');
    await tester.tap(find.byType(ThemeSwitcherButton));
    await tester.pumpAndSettle();
    await tester.tap(find.text('فاتح'));
    await tester.pumpAndSettle();
    expect(AppThemeService.currentMode.value, ThemeMode.light);
    final image = tester.widget<Image>(find.byKey(const ValueKey('landing-cinematic-background')));
    expect((image.image as AssetImage).assetName, contains('desktop-day-1672x941'));
    expect(tester.widget<Container>(find.byKey(const ValueKey('landing-dark-header'))).color, const Color(0xFF0A0E20));
  });

  testWidgets('unavailable Google and guest entries show only a small truthful notice, no provider access', (tester) async {
    await boot(tester, const Size(393, 852), TargetPlatform.android);
    for (final action in ['Google Sign-In', 'Email Secure Link', 'Continue as Guest']) {
      await tester.ensureVisible(find.text(action));
      await tester.tap(find.text(action));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.text('This service will be available soon.'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpAndSettle(const Duration(seconds: 5));
    }
  });

  testWidgets('new desktop membership is not opened before canonical admission', (tester) async {
    await boot(tester, const Size(1280, 900), TargetPlatform.linux);
    await tester.ensureVisible(find.text('Create a New Account'));
    await tester.tap(find.text('Create a New Account'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('This service will be available soon.'), findsOneWidget);
    expect(find.text('Log In to Your Account'), findsOneWidget);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(tester.takeException(), isNull);
  });
}
