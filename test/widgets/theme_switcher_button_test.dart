import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/app_theme_service.dart';
import 'package:x_mood_app/widgets/theme_switcher_button.dart';

void main() {
  setUp(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
    AppThemeService.currentMode.value = ThemeMode.system;
  });

  tearDown(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
    AppThemeService.currentMode.value = ThemeMode.system;
  });

  testWidgets('theme selector labels System as always dark in all supported languages',
      (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: ThemeSwitcherButton()),
      ),
    );

    const labels = <String, String>{
      'ar': 'النظام (داكن دائماً)',
      'en': 'System (always dark)',
      'es': 'Sistema (siempre oscuro)',
      'fr': 'Système (toujours sombre)',
    };

    for (final entry in labels.entries) {
      AppLanguageService.currentLocale.value = Locale(entry.key);
      await tester.pump();
      expect(find.text(entry.value), findsOneWidget);
    }
  });

  testWidgets('theme selector menu uses the same localized System label',
      (tester) async {
    AppLanguageService.currentLocale.value = const Locale('en');
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: ThemeSwitcherButton()),
      ),
    );

    await tester.tap(find.byType(PopupMenuButton<ThemeMode>));
    await tester.pumpAndSettle();
    expect(find.text('System (always dark)'), findsNWidgets(2));
  });
}
