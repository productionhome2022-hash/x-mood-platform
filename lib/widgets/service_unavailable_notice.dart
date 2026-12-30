import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../services/app_language_service.dart';

/// The exact constitutional notice (4.15.17). This is only for a service
/// that is known to be unavailable, not for authorization/network failures.
String serviceUnavailableMessage() => AppLanguageService.tr(
  ar: 'قريباً، سيتم تفعيل الخدمة',
  en: 'This service will be available soon.',
  es: 'Este servicio estará disponible pronto.',
  fr: 'Ce service sera bientôt disponible.',
);

/// A floating, small status message. Inside the member shell its margin
/// reserves the existing bottom navigation strip plus the safe area, so it
/// cannot cover the persistent navigation entries.
void showServiceStatusNotice(BuildContext context, String message, {
  double bottomNavigationHeight = 0,
}) {
  final media = MediaQuery.of(context);
  final side = math.max(12.0, (media.size.width - 420) / 2);
  final bottom = 8.0 + bottomNavigationHeight + media.padding.bottom;
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(
    content: Text(message),
    behavior: SnackBarBehavior.floating,
    margin: EdgeInsets.fromLTRB(side, 0, side, bottom),
    duration: const Duration(seconds: 3),
  ));
}
