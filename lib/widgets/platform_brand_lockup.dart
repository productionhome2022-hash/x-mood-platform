import 'package:flutter/material.dart';

import '../services/app_language_service.dart';

/// The original approved artwork and its source-derived horizontal wordmark
/// are a single brand lockup. Direction is physical LTR even in an RTL UI.
class PlatformBrandLockup extends StatelessWidget {
  const PlatformBrandLockup({
    super.key,
    this.compact = false,
    this.lightForeground = false,
    this.alignment = MainAxisAlignment.start,
    this.prominent = false,
  });

  static const officialName = 'X-MOOD PLATFORM';
  static const logoAsset = 'assets/X-MOOD-PLATFORM-official-transparent.png';
  static const wordmarkAsset =
      'assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png';
  static const logoKey = ValueKey('platform-brand-logo');
  static const wordmarkKey = ValueKey('platform-brand-wordmark');

  final bool compact;
  final bool lightForeground;
  final MainAxisAlignment alignment;
  final bool prominent;

  Alignment get _physicalAlignment {
    switch (alignment) {
      case MainAxisAlignment.start:
        return Alignment.centerLeft;
      case MainAxisAlignment.end:
        return Alignment.centerRight;
      default:
        return Alignment.center;
    }
  }

  @override
  Widget build(BuildContext context) {
    final foreground =
        lightForeground ? Colors.white : Theme.of(context).colorScheme.onSurface;
    final logoWidth = compact ? 50.0 : (prominent ? 174.0 : 130.0);
    final logoHeight = logoWidth * 1024 / 1536;
    final wordmarkWidth = compact ? 218.0 : (prominent ? 440.0 : 340.0);
    final wordmarkHeight = wordmarkWidth * 227 / 2057;
    final gap = compact ? 5.0 : 12.0;

    // Scale the complete lockup as one unit to honor the actual width and
    // height offered by AppBar, drawer, landing and other callers. No wrap,
    // clipping, ellipsis, horizontal scrolling or separate child shrinking.
    return Semantics(
      label: officialName,
      image: true,
      excludeSemantics: true,
      child: Align(
        alignment: _physicalAlignment,
        widthFactor: 1,
        heightFactor: 1,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: _physicalAlignment,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            textDirection: TextDirection.ltr,
            children: [
              Image.asset(
                logoAsset,
                key: logoKey,
                width: logoWidth,
                height: logoHeight,
                fit: BoxFit.contain,
                excludeFromSemantics: true,
                errorBuilder: (context, error, stackTrace) => SizedBox(
                  width: logoWidth,
                  height: logoHeight,
                  child: Center(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        AppLanguageService.tr(
                          ar: 'تعذر تحميل الشعار المعتمد',
                          en: 'The approved logo could not be loaded',
                          es: 'No se pudo cargar el logotipo aprobado',
                          fr: 'Le logo approuvé n’a pas pu être chargé',
                        ),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: foreground, fontSize: 11),
                      ),
                    ),
                  ),
                ),
              ),
              SizedBox(width: gap),
              Image.asset(
                wordmarkAsset,
                key: wordmarkKey,
                width: wordmarkWidth,
                height: wordmarkHeight,
                fit: BoxFit.contain,
                excludeFromSemantics: true,
                errorBuilder: (context, error, stackTrace) => SizedBox(
                  width: wordmarkWidth,
                  height: wordmarkHeight,
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      officialName,
                      softWrap: false,
                      style: TextStyle(color: foreground, fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
