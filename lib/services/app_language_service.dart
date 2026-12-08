import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppLanguageService {
  AppLanguageService._();

  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
    Locale('es'),
    Locale('fr'),
  ];

  static const _preferenceKey = 'x_mood_language';
  static final ValueNotifier<Locale> currentLocale = ValueNotifier<Locale>(
    const Locale('ar'),
  );
  static bool _hasManualSelection = false;

  static String get languageCode => currentLocale.value.languageCode;

  static bool isRtl([Locale? locale]) {
    final code = (locale ?? currentLocale.value).languageCode.toLowerCase();
    return code == 'ar';
  }

  static Future<void> initialize(Locale deviceLocale) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final saved = preferences.getString(_preferenceKey)?.toLowerCase();
      final savedLocale = supportedLocales.where((l) => l.languageCode == saved);
      if (savedLocale.isNotEmpty) {
        _hasManualSelection = true;
        currentLocale.value = savedLocale.first;
        return;
      }
    } catch (_) {
      // Device locale remains a safe fallback when local storage is unavailable.
    }
    final code = deviceLocale.languageCode.toLowerCase();
    final supported = supportedLocales.where((l) => l.languageCode == code);
    currentLocale.value = supported.isEmpty ? const Locale('ar') : supported.first;
  }

  static Future<void> setLanguage(String code) async {
    final normalized = code.toLowerCase();
    final matched = supportedLocales.firstWhere(
      (l) => l.languageCode == normalized,
      orElse: () => const Locale('ar'),
    );
    _hasManualSelection = true;
    currentLocale.value = matched;
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setString(_preferenceKey, matched.languageCode);
    } catch (_) {
      // The current session still honors the user's manual choice.
    }
  }

  static String labelFor(String code) {
    switch (code.toLowerCase()) {
      case 'en':
        return 'English';
      case 'es':
        return 'Español';
      case 'fr':
        return 'Français';
      case 'ar':
      default:
        return 'العربية';
    }
  }

  static String tr({
    required String ar,
    required String en,
    required String es,
    required String fr,
  }) {
    switch (currentLocale.value.languageCode.toLowerCase()) {
      case 'en':
        return en;
      case 'es':
        return es;
      case 'fr':
        return fr;
      case 'ar':
      default:
        return ar;
    }
  }
}
