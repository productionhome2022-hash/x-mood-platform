import 'package:flutter/material.dart';
import '../services/app_language_service.dart';

class LanguageSwitcherButton extends StatelessWidget {
  const LanguageSwitcherButton({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Locale>(
      valueListenable: AppLanguageService.currentLocale,
      builder: (context, locale, _) {
        return PopupMenuButton<String>(
          initialValue: locale.languageCode,
          tooltip: AppLanguageService.tr(
            ar: 'تغيير اللغة',
            en: 'Change Language',
            es: 'Cambiar idioma',
            fr: 'Changer la langue',
          ),
          onSelected: AppLanguageService.setLanguage,
          itemBuilder: (context) => AppLanguageService.supportedLocales
              .map(
                (l) => PopupMenuItem<String>(
                  value: l.languageCode,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(AppLanguageService.labelFor(l.languageCode)),
                      if (l.languageCode == locale.languageCode)
                        const Icon(Icons.check, size: 18),
                    ],
                  ),
                ),
              )
              .toList(),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: const Color(0xFF123C88),
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFF70C8FF), width: 1),
              boxShadow: const [BoxShadow(color: Color(0x667A45FF), blurRadius: 10)],
            ),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.language, color: Colors.white, size: 20),
              const SizedBox(width: 7),
              Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(
                  AppLanguageService.tr(ar: 'تغيير اللغة', en: 'Change Language', es: 'Cambiar idioma', fr: 'Changer de langue'),
                  style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700),
                ),
                Text(
                  AppLanguageService.labelFor(locale.languageCode),
                  style: const TextStyle(color: Color(0xFFDCEBFF), fontSize: 10, fontWeight: FontWeight.w900),
                ),
              ]),
              const SizedBox(width: 4),
              const Icon(Icons.keyboard_arrow_down, color: Colors.white, size: 17),
            ]),
          ),
        );
      },
    );
  }
}
