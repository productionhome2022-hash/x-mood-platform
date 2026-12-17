import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppThemeService {
  AppThemeService._();

  static const _preferenceKey = 'x_mood_theme_mode';
  static final ValueNotifier<ThemeMode> currentMode =
      ValueNotifier<ThemeMode>(ThemeMode.system);

  /// Article 81: System appearance is always the approved night scene.
  /// Keep the user's System selection, but resolve it to the dark ThemeData.
  static ThemeMode get effectiveMode =>
      currentMode.value == ThemeMode.system ? ThemeMode.dark : currentMode.value;

  static Future<void> initialize() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      switch (preferences.getString(_preferenceKey)) {
        case 'light':
          currentMode.value = ThemeMode.light;
          break;
        case 'dark':
          currentMode.value = ThemeMode.dark;
          break;
        default:
          currentMode.value = ThemeMode.system;
      }
    } catch (_) {
      currentMode.value = ThemeMode.system;
    }
  }

  static Future<void> setMode(ThemeMode mode) async {
    currentMode.value = mode;
    final value = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    };
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setString(_preferenceKey, value);
    } catch (_) {
      // Keep the in-memory selection for this session if storage is unavailable.
    }
  }

  static String label(ThemeMode mode) => switch (mode) {
    ThemeMode.light => 'فاتح',
    ThemeMode.dark => 'داكن',
    ThemeMode.system => 'النظام (داكن دائماً)',
  };
}
