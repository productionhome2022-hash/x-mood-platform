import 'package:flutter/material.dart';

import '../services/app_language_service.dart';

/// The approved platform descriptor, localized independently of the fixed
/// X-MOOD PLATFORM name and logo artwork.
class PlatformBrandTagline extends StatelessWidget {
  const PlatformBrandTagline({
    super.key,
    this.textAlign = TextAlign.start,
    this.style,
  });

  final TextAlign textAlign;
  final TextStyle? style;

  static String _copyFor(String languageCode) {
    switch (languageCode.toLowerCase()) {
      case 'en':
        return 'Your world for meeting people and social connection, and your gateway to advertising, the economy and digital technology.';
      case 'es':
        return 'Tu mundo para conocer personas y conectar socialmente, y tu puerta a la publicidad, la economía y la tecnología digital.';
      case 'fr':
        return 'Votre univers de rencontres et de liens sociaux, et votre passerelle vers la publicité, l’économie et les technologies numériques.';
      case 'ar':
      default:
        return 'عالمك للتعارف والتواصل الاجتماعي وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية';
    }
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Locale>(
        valueListenable: AppLanguageService.currentLocale,
        builder: (context, locale, _) => Text(
          _copyFor(locale.languageCode),
          textAlign: textAlign,
          style: style,
        ),
      );
}
