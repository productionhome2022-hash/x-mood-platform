import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/services/app_language_service.dart';
import 'package:x_mood_app/widgets/platform_brand_tagline.dart';

void main() {
  setUp(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  tearDown(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  testWidgets('renders the approved descriptor in Arabic by default', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: PlatformBrandTagline())),
    );

    expect(
      find.text('عالمك للتعارف والتواصل الاجتماعي، وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية'),
      findsOneWidget,
    );
  });

  testWidgets('updates the descriptor immediately for all supported manual locales', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: PlatformBrandTagline())),
    );

    const translations = <String, String>{
      'en': 'Your World for Dating and Social Networking, and Your Gateway for Advertising, the Economy, and Digital Technology',
      'es': 'Tu mundo para conocer gente y la comunicación social, y tu puerta de entrada a la publicidad, la economía y la tecnología digital.',
      'fr': 'Votre univers de rencontres et de réseau social, et votre passerelle vers la publicité, l’économie et la technologie numérique.',
    };

    for (final entry in translations.entries) {
      AppLanguageService.currentLocale.value = Locale(entry.key);
      await tester.pump();
      expect(find.text(entry.value), findsOneWidget);
    }
  });
}
