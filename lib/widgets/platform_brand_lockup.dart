import 'package:flutter/material.dart';

import '../services/app_language_service.dart';

/// Canonical lockup: the approved complete artwork is always accompanied by
/// the exact official platform name. A failed asset load is surfaced explicitly;
/// it never substitutes an unrelated symbol for the approved artwork.
class PlatformBrandLockup extends StatelessWidget {
  const PlatformBrandLockup({
    super.key,
    this.compact = false,
    this.lightForeground = false,
    this.alignment = MainAxisAlignment.start,
    this.prominent = false,
  });

  final bool compact;
  final bool lightForeground;
  final MainAxisAlignment alignment;
  final bool prominent;

  @override
  Widget build(BuildContext context) {
    final foreground =
        lightForeground ? Colors.white : Theme.of(context).colorScheme.onSurface;
    return LayoutBuilder(
      builder: (context, constraints) {
        final availableWidth =
            constraints.hasBoundedWidth ? constraints.maxWidth : 480.0;
        final narrow = !compact && availableWidth < 440;
        final logoWidth = compact ? 48.0 : (prominent ? (narrow ? availableWidth * .34 : 190.0) : (narrow ? availableWidth * .30 : 156.0));
        final logoHeight = compact ? 34.0 : (prominent ? (narrow ? logoWidth * .62 : 112.0) : (narrow ? logoWidth * .62 : 96.0));
        final gap = compact ? 8.0 : (narrow ? 8.0 : 12.0);
        final nameSize = compact ? 14.0 : (prominent ? (narrow ? 20.0 : 38.0) : (narrow ? 16.0 : 25.0));
        return Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: alignment,
          children: [
            Image.asset(
              'assets/Xmodule platform logo web.webp',
              width: logoWidth,
              height: logoHeight,
              fit: BoxFit.contain,
              semanticLabel: 'X-MOOD PLATFORM',
              errorBuilder: (context, error, stackTrace) => SizedBox(
                width: logoWidth,
                height: logoHeight,
                child: Center(
                  child: Text(
                    AppLanguageService.tr(
                      ar: 'تعذر تحميل الشعار المعتمد',
                      en: 'The approved logo could not be loaded',
                      es: 'No se pudo cargar el logotipo aprobado',
                      fr: 'Le logo approuvé n’a pas pu être chargé',
                    ),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: foreground,
                      fontSize: compact ? 8 : 11,
                    ),
                  ),
                ),
              ),
            ),
            SizedBox(width: gap),
            Flexible(
              child: Text(
                'X-MOOD PLATFORM',
                maxLines: compact ? 2 : 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: foreground,
                  fontSize: nameSize,
                  height: 1.1,
                  letterSpacing: compact ? 0 : (narrow ? .1 : .6),
                  fontWeight: FontWeight.w800,
                  shadows: lightForeground
                      ? const [Shadow(color: Color(0x9900C8FF), blurRadius: 14)]
                      : null,
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
