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
                : Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                    decoration: BoxDecoration(
                      color: mode == ThemeMode.light ? const Color(0xFFFFF8E8) : const Color(0xFF172A42),
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: mode == ThemeMode.light ? const Color(0xFFE7C46A) : const Color(0xFF526B94)),
                      boxShadow: const [BoxShadow(color: Color(0x2276D9FF), blurRadius: 8)],
                    ),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Icon(
                        mode == ThemeMode.light ? Icons.light_mode_rounded : mode == ThemeMode.dark ? Icons.dark_mode_rounded : Icons.brightness_auto_outlined,
                        color: mode == ThemeMode.light ? const Color(0xFFE5A900) : Colors.white, size: 19),
                      const SizedBox(width: 7),
                      Text(
                        AppLanguageService.tr(
                          ar: 'الوضع',
                          en: mode == ThemeMode.light ? 'Light Mode' : mode == ThemeMode.dark ? 'Dark Mode' : 'System',
                          es: mode == ThemeMode.light ? 'Modo claro' : mode == ThemeMode.dark ? 'Modo oscuro' : 'Sistema',
                          fr: mode == ThemeMode.light ? 'Mode clair' : mode == ThemeMode.dark ? 'Mode sombre' : 'Système',
                        ),
                        style: TextStyle(color: mode == ThemeMode.light ? const Color(0xFF624A12) : Colors.white, fontSize: 11, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(width: 4),
                      Icon(Icons.keyboard_arrow_down, color: mode == ThemeMode.light ? const Color(0xFF624A12) : Colors.white, size: 17),
                    ]),
                  ),
          ),
        ),
      );
}
