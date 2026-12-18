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
        return 'Your World for Dating and Social Networking, and Your Gateway for Advertising, the Economy, and Digital Technology';
      case 'es':
        return 'Tu mundo para conocer gente y la comunicación social, y tu puerta de entrada a la publicidad, la economía y la tecnología digital.';
      case 'fr':
        return 'Votre univers de rencontres et de réseau social, et votre passerelle vers la publicité, l’économie et la technologie numérique.';
      case 'ar':
      default:
        return 'عالمك للتعارف والتواصل الاجتماعي، وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية';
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
