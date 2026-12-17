import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/services/guest_localization.dart';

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

  test('every guest-entry and guest-chat message is localized for all four languages', () {
    for (final locale in locales) {
      AppLanguageService.currentLocale.value = locale;
      for (final key in GuestLocalization.keys) {
        final copy = GuestLocalization.text(key);
        expect(copy.trim(), isNotEmpty, reason: key);
        if (locale.languageCode != 'ar') {
          expect(copy, isNot(matches(RegExp(r'[\u0600-\u06FF]'))), reason: '$key must not fall back to Arabic');
        }
      }
    }
  });

  test('dynamic guest-session and room values are interpolated in the selected language', () {
    AppLanguageService.currentLocale.value = const Locale('en');
    expect(GuestLocalization.text('remainingTime', first: 2, second: 3), 'Time remaining: 2 min 3 sec');
    expect(GuestLocalization.text('memberCount', first: 4, second: 20), 'Members: 4 / 20 • Text & audio');
    expect(GuestLocalization.text('welcome', first: 'Alex'), 'Welcome, Alex');
  });

  test('unsupported language state safely falls back to Arabic copy', () {
    AppLanguageService.currentLocale.value = const Locale('de');
    expect(GuestLocalization.text('guestPortalTitle'), 'بوابة زائر X-MOOD PLATFORM');
  });
}
