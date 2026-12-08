import 'package:flutter/material.dart';
import '../services/app_theme_service.dart';

class ThemeSwitcherButton extends StatelessWidget {
  const ThemeSwitcherButton({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) =>
      ValueListenableBuilder<ThemeMode>(
        valueListenable: AppThemeService.currentMode,
        builder: (context, mode, _) => PopupMenuButton<ThemeMode>(
          tooltip: 'تغيير المظهر',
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
                    Text(AppThemeService.label(option)),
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
