import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';

void main() {
  const locales = <Locale>[
    Locale('ar'),
    Locale('en'),
    Locale('fr'),
    Locale('es'),
  ];

  setUp(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  tearDown(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  test('the language service resolves the login copy for all four approved locales', () {
    const expected = <String, String>{
      'ar': 'البريد الإلكتروني',
      'en': 'Email address',
      'fr': 'Adresse e-mail',
      'es': 'Correo electrónico',
    };

    for (final locale in locales) {
      AppLanguageService.currentLocale.value = locale;
      expect(
        AppLanguageService.tr(
          ar: 'البريد الإلكتروني',
          en: 'Email address',
          fr: 'Adresse e-mail',
          es: 'Correo electrónico',
        ),
        expected[locale.languageCode],
      );
    }
  });

  test('directionality is RTL only for Arabic and LTR for the other approved locales', () {
    expect(AppLanguageService.isRtl(const Locale('ar')), isTrue);
    for (final locale in locales.where((item) => item.languageCode != 'ar')) {
      expect(AppLanguageService.isRtl(locale), isFalse);
    }
  });

  test('manual language selection remains the active locale for translated copy', () {
    AppLanguageService.currentLocale.value = const Locale('fr');
    expect(
      AppLanguageService.tr(
        ar: 'تسجيل الدخول',
        en: 'Sign in',
        fr: 'Se connecter',
        es: 'Iniciar sesión',
      ),
      'Se connecter',
    );
  });
}
