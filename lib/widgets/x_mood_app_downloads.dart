import 'language_switcher_button.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/app_language_service.dart';
import '../services/web_install_prompt.dart' as web_install;

/// Public pre-authentication distribution options.
///
/// Distribution controls remain visible on every supported device.
/// Android/iOS status actions explain their current release restrictions;
/// PWA and device installation use the browser's native installation flow.
class MawddaAppDownloads extends StatelessWidget {
  const MawddaAppDownloads({super.key});

  static const webAppUrl = String.fromEnvironment('x_mood_WEB_APP_URL');

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  Uri? get _webFallbackUri {
    final configured = webAppUrl.trim();
    final candidate = configured.isNotEmpty
        ? Uri.tryParse(configured)
        : (kIsWeb ? Uri.tryParse(Uri.base.origin) : null);
    if (candidate == null ||
        candidate.scheme.toLowerCase() != 'https' ||
        candidate.host.isEmpty ||
        candidate.userInfo.isNotEmpty ||
        (candidate.hasPort && candidate.port != 443)) {
      return null;
    }
    return candidate.replace(path: '/', query: null, fragment: null);
  }

  Future<void> _openPwa(BuildContext context) async {
    if (kIsWeb) {
      final result = await web_install.requestInstall();
      if (!context.mounted) return;
      if (result == 'accepted' || result == 'dismissed' || result == 'already-installed') {
        _message(context, _installResultMessage(result));
        return;
      }
      await web_install.openPwa();
      if (context.mounted) {
        _message(context, _installGuidanceMessage(result));
      }
      return;
    }
    await _openWebFallback(context);
  }

  String _installResultMessage(String result) => switch (result) {
    'accepted' => _tr(ar: 'تم قبول طلب تثبيت PWA من المتصفح.', en: 'The browser accepted the PWA installation request.', es: 'El navegador aceptó la instalación de PWA.', fr: 'Le navigateur a accepté l’installation de la PWA.'),
    'dismissed' => _tr(ar: 'لم يتم التثبيت الآن. يمكنك المحاولة لاحقاً.', en: 'Installation was not completed. You can try again later.', es: 'La instalación no se completó. Puedes intentarlo más tarde.', fr: 'L’installation n’a pas été effectuée. Vous pourrez réessayer plus tard.'),
    _ => _tr(ar: 'المنصة مثبتة بالفعل على هذا الجهاز.', en: 'The platform is already installed on this device.', es: 'La plataforma ya está instalada en este dispositivo.', fr: 'La plateforme est déjà installée sur cet appareil.'),
  };

  String _installGuidanceMessage(String result) => switch (result) {
    'ios-safari' => _tr(ar: 'في Safari على iPhone أو iPad: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».', en: 'In Safari on iPhone or iPad, tap Share, then Add to Home Screen.', es: 'En Safari en iPhone o iPad, pulsa Compartir y luego Añadir a pantalla de inicio.', fr: 'Dans Safari sur iPhone ou iPad, touchez Partager, puis Sur l’écran d’accueil.'),
    'mac-safari' => _tr(ar: 'في Safari على Mac: اختر File ثم Add to Dock.', en: 'In Safari on Mac, choose File, then Add to Dock.', es: 'En Safari en Mac, selecciona Archivo y luego Añadir al Dock.', fr: 'Dans Safari sur Mac, choisissez Fichier, puis Ajouter au Dock.'),
    'android-menu' => _tr(ar: 'افتح قائمة المتصفح واختر تثبيت التطبيق أو الإضافة إلى الشاشة الرئيسية.', en: 'Open the browser menu and choose Install app or Add to Home screen.', es: 'Abre el menú del navegador y elige Instalar aplicación o Añadir a pantalla de inicio.', fr: 'Ouvrez le menu du navigateur et choisissez Installer l’application ou Ajouter à l’écran d’accueil.'),
    _ => _tr(ar: 'استخدم أيقونة التثبيت في شريط العنوان أو قائمة المتصفح.', en: 'Use the install icon in the address bar or browser menu.', es: 'Usa el icono de instalación en la barra de direcciones o el menú del navegador.', fr: 'Utilisez l’icône d’installation dans la barre d’adresse ou le menu du navigateur.'),
  };

  Future<void> _openWebFallback(BuildContext context) async {
    final uri = _webFallbackUri;
    if (kIsWeb) {
      Navigator.of(context).pop();
      return;
    }
    if (uri == null) {
      _message(context, _tr(
        ar: 'رابط نسخة الويب الرسمية غير مضبوط بعد. استخدم موقع X-MOOD PLATFORM الرسمي من المتصفح.',
        en: 'The official web app URL is not configured yet. Open X-MOOD PLATFORM from its official website in your browser.',
        es: 'La URL oficial de la aplicación web aún no está configurada. Abra X-MOOD PLATFORM desde su sitio web oficial en el navegador.',
        fr: 'L’URL officielle de l’application Web n’est pas encore configurée. Ouvrez X-MOOD PLATFORM depuis son site officiel dans votre navigateur.',
      ));
      return;
    }
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (context.mounted) {
        if (opened) {
          Navigator.of(context).pop();
        } else {
          _message(context, _tr(
            ar: 'تعذر فتح نسخة الويب. افتح الموقع الرسمي من المتصفح.',
            en: 'Could not open the web app. Open the official website in your browser.',
            es: 'No se pudo abrir la aplicación web. Abra el sitio oficial en el navegador.',
            fr: 'Impossible d’ouvrir l’application Web. Ouvrez le site officiel dans votre navigateur.',
          ));
        }
      }
    } catch (_) {
      if (context.mounted) _message(context, _tr(
        ar: 'تعذر فتح نسخة الويب. افتح الموقع الرسمي من المتصفح.',
        en: 'Could not open the web app. Open the official website in your browser.',
        es: 'No se pudo abrir la aplicación web. Abra el sitio oficial en el navegador.',
        fr: 'Impossible d’ouvrir l’application Web. Ouvrez le site officiel dans votre navigateur.',
      ));
    }
  }

  void _message(BuildContext context, String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _requestDeviceInstall(BuildContext context) async {
    if (!kIsWeb) {
      await _openWebFallback(context);
      return;
    }
    final result = await web_install.requestInstall();
    if (!context.mounted) return;
    final message = result == 'accepted' || result == 'dismissed' || result == 'already-installed'
        ? _installResultMessage(result)
        : _installGuidanceMessage(result);
    _message(context, message);
  }

  void _showDistributionStatus(
    BuildContext context, {
    required String ar,
    required String en,
    required String es,
    required String fr,
  }) {
    showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_tr(
          ar: 'توزيع X-MOOD PLATFORM',
          en: 'X-MOOD PLATFORM distribution',
          es: 'Distribución de X-MOOD PLATFORM',
          fr: 'Distribution de X-MOOD PLATFORM',
        )),
        content: Text(_tr(ar: ar, en: en, es: es, fr: fr)),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: Text(_tr(ar: 'إغلاق', en: 'Close', es: 'Cerrar', fr: 'Fermer')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      color: const Color(0xFF211629),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const LanguageSwitcherButton(),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.devices, color: Color(0xFFE8A0B5)),
                SizedBox(width: 8),
                Flexible(
                  child: Text(
                    _tr(ar: 'استخدم X-MOOD PLATFORM على جميع أجهزتك', en: 'Use X-MOOD PLATFORM on all your devices', es: 'Usa X-MOOD PLATFORM en todos tus dispositivos', fr: 'Utilisez X-MOOD PLATFORM sur tous vos appareils'),
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () => _showDistributionStatus(
                context,
                ar: 'لم يُضبط رابط APK رسمي موثّق وموقّع بعد. لن يبدأ تنزيل ملف غير موثوق.',
                en: 'A verified, signed official APK URL is not configured yet. An unverified package will not be downloaded.',
                es: 'Aún no se ha configurado una URL oficial verificada y firmada para el APK. No se descargará un paquete no verificado.',
                fr: 'Aucune URL officielle vérifiée et signée pour l’APK n’est encore configurée. Aucun paquet non vérifié ne sera téléchargé.',
              ),
              icon: const Icon(Icons.android),
              label: Text(_tr(
                ar: 'Android APK — مجمّد حتى اعتماد مرحلة Android',
                en: 'Android APK — frozen pending the Android phase',
                es: 'Android APK — suspendido hasta la fase de Android',
                fr: 'APK Android — suspendu jusqu’à la phase Android',
              )),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => _showDistributionStatus(
                context,
                ar: 'تطوير iOS الأصلي مجمّد وفق المادة 70 إلى حين توفير هوية توقيع Apple واعتماد Super Owner.',
                en: 'Native iOS development is frozen under Article 70 until the Apple signing identity is supplied and approved by the Super Owner.',
                es: 'El desarrollo nativo de iOS está congelado conforme al artículo 70 hasta que se proporcione la identidad de firma de Apple y el Super Owner la apruebe.',
                fr: 'Le développement iOS natif est gelé conformément à l’article 70 jusqu’à la fourniture de l’identité de signature Apple et à son approbation par le Super Owner.',
              ),
              icon: const Icon(Icons.phone_iphone),
              label: Text(_tr(
                ar: 'iOS — مجمّد حتى اعتماد مرحلة iOS',
                en: 'iOS — frozen pending the iOS phase',
                es: 'iOS — suspendido hasta la fase de iOS',
                fr: 'iOS — suspendu jusqu’à la phase iOS',
              )),
            ),
            OutlinedButton.icon(
              onPressed: () => _openPwa(context),
              icon: const Icon(Icons.language),
              label: Text(_tr(ar: 'PWA — استخدام نسخة الويب', en: 'PWA — use the web app', es: 'PWA — usar la aplicación web', fr: 'PWA — utiliser l’application web')), 
            ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: () => _requestDeviceInstall(context),
              icon: const Icon(Icons.install_desktop),
              label: Text(_tr(ar: 'تثبيت المنصة على جهازي', en: 'Install the platform on my device', es: 'Instalar X-MOOD PLATFORM en este dispositivo', fr: 'Installer la plateforme sur mon appareil')), 
            ),
            const SizedBox(height: 8),
            const SizedBox(height: 10),
            Text(
              _tr(ar: 'تظهر نافذة تثبيت PWA تلقائياً بصورة مختصرة وغير حاجبة عند توفرها. ويمكنك أيضاً بدء التثبيت من زر «تثبيت المنصة على جهازي». توضح أزرار Android وiOS حالة التوزيع الحالية ولا تبدأ تنزيلات غير معتمدة.', en: 'A compact, non-blocking PWA install prompt appears automatically when available. You can also start installation using the dedicated Install the platform on my device button. Android and iOS buttons explain the current distribution state and never start an unverified download.', es: 'El aviso compacto de instalación de PWA aparece automáticamente cuando está disponible. También puedes iniciar la instalación con el botón dedicado. Los botones de Android e iOS explican el estado actual y no inician descargas no verificadas.', fr: 'L’invite compacte d’installation de la PWA apparaît automatiquement lorsqu’elle est disponible. Vous pouvez également démarrer l’installation avec le bouton dédié. Les boutons Android et iOS expliquent l’état actuel et ne lancent aucun téléchargement non vérifié.'),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white60, fontSize: 11, height: 1.5),
            ),
          ],
        ),
      ),
    );
  }
}
