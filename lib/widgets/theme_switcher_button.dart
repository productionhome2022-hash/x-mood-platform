import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import '../services/app_theme_service.dart';

class ThemeSwitcherButton extends StatelessWidget {
  const ThemeSwitcherButton({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) =>
      ValueListenableBuilder<ThemeMode>(
        valueListenable: AppThemeService.currentMode,
        builder: (context, mode, _) => PopupMenuButton<ThemeMode>(
          tooltip: AppLanguageService.tr(
            ar: 'تغيير المظهر',
            en: 'Change appearance',
            es: 'Cambiar apariencia',
            fr: 'Changer l’apparence',
          ),
          initialValue: mode,
          onSelected: AppThemeService.setMode,
          itemBuilder: (context) => [
            for (final option in ThemeMode.values)
              PopupMenuItem<ThemeMode>(
                value: option,
                child: Row(
                  children: [
                    Icon(
                      option == ThemeMode.light
                          ? Icons.light_mode_outlined
                          : option == ThemeMode.dark
                              ? Icons.dark_mode_outlined
                              : Icons.brightness_auto_outlined,
                      size: 18,
                    ),
                    const SizedBox(width: 10),
                    Text(AppLanguageService.tr(
                      ar: AppThemeService.label(option),
                      en: option == ThemeMode.light ? 'Light' : option == ThemeMode.dark ? 'Dark' : 'System',
                      es: option == ThemeMode.light ? 'Claro' : option == ThemeMode.dark ? 'Oscuro' : 'Sistema',
                      fr: option == ThemeMode.light ? 'Clair' : option == ThemeMode.dark ? 'Sombre' : 'Système',
                    )),
                    if (option == mode) ...[
                      const Spacer(),
                      const Icon(Icons.check, size: 18),
                    ],
                  ],
                ),
              ),
          ],
          child: compact
              ? Icon(
                  mode == ThemeMode.light
                      ? Icons.light_mode_outlined
                      : mode == ThemeMode.dark
                          ? Icons.dark_mode_outlined
                          : Icons.brightness_auto_outlined,
                )
              : Chip(
                  avatar: const Icon(Icons.palette_outlined, size: 18),
                  label: Text(AppThemeService.label(mode)),
                ),
        ),
      );
}
