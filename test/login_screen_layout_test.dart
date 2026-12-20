import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/screens/login_screen.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/app_theme_service.dart';
import 'package:x_mood_app/widgets/language_switcher_button.dart';
import 'package:x_mood_app/widgets/platform_brand_lockup.dart';
import 'package:x_mood_app/widgets/theme_switcher_button.dart';
import 'package:x_mood_app/widgets/x_mood_app_downloads.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('pre-auth landing renders public controls, login fields, in-card distribution and five static marketing benefits', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);
    expect(find.byIcon(Icons.logout), findsOneWidget);
    expect(find.text('Public & Private Rooms'), findsOneWidget);
    expect(find.text('Media Workspace'), findsOneWidget);
    expect(find.text('Private Stores & Economy'), findsOneWidget);
    expect(find.text('Ads'), findsOneWidget);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(find.ancestor(of: find.byType(MawddaAppDownloads), matching: find.byType(Form)), findsOneWidget);
    expect(find.text('High Security & Privacy'), findsOneWidget);
    expect(find.text('Instant & Secure Communication'), findsOneWidget);
    expect(find.text('A Diverse Global Community'), findsOneWidget);
    expect(find.text('A Fully Integrated Digital Economy'), findsOneWidget);
    expect(find.text('Unique Features & Exceptional Experience'), findsOneWidget);
    expect(find.text('Terms — pending approval'), findsOneWidget);
    expect(find.text('Support — pending activation'), findsOneWidget);
  });

  testWidgets('Arabic desktop landing keeps the cinematic scene left and account panel right', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    final account = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(hero.center.dx, lessThan(account.center.dx));
  });

  testWidgets('LTR desktop landing places the account panel left and keeps the scene right', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    final account = tester.getRect(find.text('Log In to Your Account'));
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    expect(account.center.dx, lessThan(hero.center.dx));
  });

  testWidgets('desktop pre-auth navigation keeps Media Workspace immediately beside Ads', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(home: const LoginScreen()));
    await tester.pumpAndSettle();
    final media = tester.getCenter(find.text('Media Workspace'));
    final ads = tester.getCenter(find.text('Ads'));
    final stores = tester.getCenter(find.text('Private Stores & Economy'));
    expect(ads.dx, greaterThan(media.dx));
    expect(stores.dx, greaterThan(ads.dx));
  });

  testWidgets('language selector opens and applies the selected locale', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(
      ValueListenableBuilder<Locale>(
        valueListenable: AppLanguageService.currentLocale,
        builder: (context, locale, _) => MaterialApp(
          locale: locale,
          home: const LoginScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byType(LanguageSwitcherButton));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(LanguageSwitcherButton));
    await tester.pumpAndSettle();
    expect(find.text('English'), findsOneWidget);
    await tester.tap(find.text('English'));
    await tester.pumpAndSettle();
    expect(AppLanguageService.languageCode, 'en');
    expect(find.text('Log In to Your Account'), findsOneWidget);
  });

  testWidgets('theme selector opens and applies light mode', (tester) async {
    final previousMode = AppThemeService.currentMode.value;
    final previousLocale = AppLanguageService.currentLocale.value;
    AppThemeService.currentMode.value = ThemeMode.dark;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppThemeService.currentMode.value = previousMode;
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(ThemeSwitcherButton));
    await tester.pumpAndSettle();
    expect(find.text('فاتح'), findsOneWidget);
    await tester.tap(find.text('فاتح'));
    await tester.pumpAndSettle();
    expect(AppThemeService.currentMode.value, ThemeMode.light);
  });

  testWidgets('handheld portrait keeps the cinematic source image proportional and the full login flow visible', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(681, 1536);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final heroImage = tester.widget<Image>(
      find.byKey(const ValueKey('landing-cinematic-background')),
    );
    expect(heroImage.fit, BoxFit.fitWidth);
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول الآمن'), findsOneWidget);
    expect(find.text('إنشاء حساب جديد'), findsOneWidget);
    expect(find.text('الدخول كضيف'), findsOneWidget);
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(find.byIcon(Icons.meeting_room_outlined), findsOneWidget);
  });

  testWidgets('Android desktop-site viewport uses the handheld landing composition', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(980, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final card = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    expect(card.top, greaterThan(hero.top));
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byIcon(Icons.meeting_room_outlined), findsOneWidget);
  });

  testWidgets('iOS desktop-site viewport keeps login card within the screen width', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1024, 1366);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.iOS),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final card = tester.getRect(find.text('Log In to Your Account'));
    expect(card.left, greaterThanOrEqualTo(0));
    expect(card.right, lessThanOrEqualTo(1024));
    expect(find.byType(TextFormField), findsNWidgets(2));
  });


  testWidgets('Android portrait landing keeps login fields and actions inside viewport', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(393, 852);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final card = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(card.left, greaterThanOrEqualTo(0));
    expect(card.right, lessThanOrEqualTo(393));
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول كضيف'), findsOneWidget);
  });

  testWidgets('Android landscape landing uses a balanced two-column composition when width permits', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(852, 393);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final card = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(card.left, greaterThanOrEqualTo(0));
    expect(card.right, lessThanOrEqualTo(852));
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.byType(LanguageSwitcherButton), findsOneWidget);
    expect(find.byType(ThemeSwitcherButton), findsOneWidget);
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    expect(hero.center.dx, lessThan(card.center.dx));
  });

  testWidgets('Android landscape desktop-site viewport restores the two-column cinematic layout', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1536, 681);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    final account = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(hero.center.dx, lessThan(account.center.dx));
    expect(find.byType(TextFormField), findsNWidgets(2));
  });

  testWidgets('Android portrait desktop-site viewport keeps the full landing flow stacked', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(681, 1536);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    final account = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(account.top, greaterThan(hero.top));
    expect(account.left, greaterThanOrEqualTo(0));
    expect(account.right, lessThanOrEqualTo(681));
    expect(find.byType(TextFormField), findsNWidgets(2));
  });

  testWidgets('iOS landscape desktop-site viewport keeps English account panel on the left', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('en');
    tester.view.physicalSize = const Size(1366, 768);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.iOS),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final account = tester.getRect(find.text('Log In to Your Account'));
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    expect(account.center.dx, lessThan(hero.center.dx));
    expect(find.byType(TextFormField), findsNWidgets(2));
  });

  testWidgets('Infinix X6852 Chrome portrait keeps the full login flow reachable at device pixel ratio 3', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(720, 1624);
    tester.view.devicePixelRatio = 3;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول الآمن'), findsOneWidget);
    expect(find.text('إنشاء حساب جديد'), findsOneWidget);
    expect(find.text('الدخول كضيف'), findsOneWidget);
    expect(find.byType(MawddaAppDownloads), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Infinix X6852 Chrome landscape keeps login controls reachable', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1624, 720);
    tester.view.devicePixelRatio = 3;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول كضيف'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Infinix X6852 Chrome Desktop Site portrait keeps the landing flow stacked without overflow', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(980, 2200);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    final hero = tester.getRect(find.byType(PlatformBrandLockup));
    final account = tester.getRect(find.text('تسجيل الدخول إلى حسابك'));
    expect(account.top, greaterThan(hero.top));
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(tester.takeException(), isNull);
  });

  testWidgets('Infinix X6852 installed PWA portrait keeps login controls reachable', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(720, 1624);
    tester.view.devicePixelRatio = 3;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول كضيف'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Infinix X6852 installed PWA landscape keeps login controls reachable', (tester) async {
    final previousLocale = AppLanguageService.currentLocale.value;
    AppLanguageService.currentLocale.value = const Locale('ar');
    tester.view.physicalSize = const Size(1624, 720);
    tester.view.devicePixelRatio = 3;
    addTearDown(() {
      AppLanguageService.currentLocale.value = previousLocale;
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(platform: TargetPlatform.android),
      home: const LoginScreen(),
    ));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('الدخول كضيف'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

}
