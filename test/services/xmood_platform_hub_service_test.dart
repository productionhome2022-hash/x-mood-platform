import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../lib/services/app_language_service.dart';
import '../../lib/services/xmood_platform_hub_service.dart';

void main() {
  setUp(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  tearDown(() {
    AppLanguageService.currentLocale.value = const Locale('ar');
  });

  test('ad player titles preserve the exact official platform name in every locale', () {
    for (final language in const <String>['ar', 'en', 'es', 'fr']) {
      AppLanguageService.currentLocale.value = Locale(language);

      for (final kind in AdStreamKind.values) {
        final title = XMoodPlatformHubService.adStreamTitle(kind);
        expect(title, contains('X-MOOD Platform'), reason: '$language / $kind');
        expect(title, isNot(contains('X-Mood')), reason: '$language / $kind');
        expect(title, isNot(contains('X-MOOD PLATFORM')), reason: '$language / $kind');
      }
    }
  });
}
