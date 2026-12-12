import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:x_mood_app/services/app_theme_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    AppThemeService.currentMode.value = ThemeMode.system;
  });
  test('System preference always resolves to the approved dark theme', () async {
    await AppThemeService.setMode(ThemeMode.system);
    expect(AppThemeService.currentMode.value, ThemeMode.system);
    expect(AppThemeService.effectiveMode, ThemeMode.dark);
  });
  test('persisted System preference restores the dark effective theme', () async {
    SharedPreferences.setMockInitialValues({'x_mood_theme_mode': 'system'});
    await AppThemeService.initialize();
    expect(AppThemeService.currentMode.value, ThemeMode.system);
    expect(AppThemeService.effectiveMode, ThemeMode.dark);
  });
  test('explicit Light and Dark selections remain unchanged', () async {
    await AppThemeService.setMode(ThemeMode.light);
    expect(AppThemeService.effectiveMode, ThemeMode.light);
    await AppThemeService.setMode(ThemeMode.dark);
    expect(AppThemeService.effectiveMode, ThemeMode.dark);
  });
}


  test('System appearance label states that the approved theme is always dark', () {
    expect(AppThemeService.label(ThemeMode.system), 'النظام (داكن دائماً)');
  });
