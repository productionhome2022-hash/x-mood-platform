import 'package:flutter/material.dart';

import '../services/app_language_service.dart';
import '../services/app_theme_service.dart';

class ThemeSwitcherButton extends StatelessWidget {
  const ThemeSwitcherButton({super.key, this.compact = false});

  final bool compact;

  String _label(ThemeMode mode) => AppLanguageService.tr(
        ar: mode == ThemeMode.light
            ? 'فاتح'
            : mode == ThemeMode.dark
                ? 'داكن'
                : 'النظام (داكن دائماً)',
        en: mode == ThemeMode.light
            ? 'Light'
            : mode == ThemeMode.dark
                ? 'Dark'
                : 'System (always dark)',
        es: mode == ThemeMode.light
            ? 'Claro'
            : mode == ThemeMode.dark
                ? 'Oscuro'
                : 'Sistema (siempre oscuro)',
        fr: mode == ThemeMode.light
            ? 'Clair'
            : mode == ThemeMode.dark
                ? 'Sombre'
                : 'Système (toujours sombre)',
      );

  @override
  Widget build(BuildContext context) =>
      ValueListenableBuilder<Locale>(
        valueListenable: AppLanguageService.currentLocale,
        builder: (context, locale, _) => ValueListenableBuilder<ThemeMode>(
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
                      Expanded(
                        child: Text(
                          _label(option),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (option == mode) const Icon(Icons.check, size: 18),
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
                    avatar: Icon(
                      mode == ThemeMode.light
                          ? Icons.light_mode_outlined
                          : mode == ThemeMode.dark
                              ? Icons.dark_mode_outlined
                              : Icons.brightness_auto_outlined,
                      size: 18,
                    ),
                    label: Text(_label(mode)),
                  ),
          ),
        ),
      );
}
