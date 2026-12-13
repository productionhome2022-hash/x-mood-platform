import 'language_switcher_button.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../policies/android_download_policy.dart';
import '../services/app_language_service.dart';
import '../services/web_install_prompt.dart' as web_install;

/// Public pre-authentication distribution options.
///
/// Android stays disabled until a verified signed release URL is supplied.
/// iOS is intentionally a notice only for the experimental launch.
/// Desktop and mobile web installation is handled by the PWA browser prompt;
/// this widget provides a clear, accessible route to browser-specific guidance.
class MawddaAppDownloads extends StatelessWidget {
  const MawddaAppDownloads({super.key});

  static const androidUrl = String.fromEnvironment('x_mood_ANDROID_DOWNLOAD_URL');
  static const androidAllowedHosts =
      String.fromEnvironment('x_mood_ANDROID_DOWNLOAD_ALLOWED_HOSTS');
  static const webAppUrl = String.fromEnvironment('x_mood_WEB_APP_URL');

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  bool get _androidReady {
    final officialWebsite = _webFallbackUri;
    final apkUri = Uri.tryParse(androidUrl.trim());
    return officialWebsite != null &&
        apkUri != null &&
        apkUri.host.toLowerCase() == officialWebsite.host.toLowerCase() &&
        isApprovedAndroidDownloadUrl(androidUrl, androidAllowedHosts);
  }

  Future<void> _openAndroid(BuildContext context) async {
    final uri = Uri.tryParse(androidUrl.trim());
    if (!_androidReady || uri == null) {
      _message(context, _tr(ar: 'رابط تنزيل Android غير متاح أو أن نطاقه غير معتمد؛ لن نعرض نسخة تجريبية أو غير موقّعة للتنزيل العام.', en: 'The Android download URL is unavailable or its host is not approved. An experimental or unsigned build will not be offered for public download.', es: 'El enlace de descarga de Android no está disponible o su dominio no está aprobado. No se ofrecerá una versión experimental o sin firmar para descarga pública.', fr: 'Le lien de téléchargement Android est indisponible ou son domaine n’est pas approuvé. Aucune version expérimentale ou non signée ne sera proposée au téléchargement public.'));
      return;
    }
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened && context.mounted) {
        _message(context, _tr(ar: 'تعذر فتح رابط التنزيل. حاول من المتصفح.', en: 'Could not open the download link. Try using your browser.', es: 'No se pudo abrir el enlace de descarga. Inténtalo desde el navegador.', fr: 'Impossible d’ouvrir le lien de téléchargement. Réessayez depuis votre navigateur.'));
      }
    } catch (_) {
      if (context.mounted) _message(context, _tr(ar: 'تعذر فتح رابط التنزيل. تحقق من اتصالك.', en: 'Could not open the download link. Check your connection.', es: 'No se pudo abrir el enlace de descarga. Comprueba tu conexión.', fr: 'Impossible d’ouvrir le lien de téléchargement. Vérifiez votre connexion.'));
    }
  }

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

  Future<void> _showIosNotice(BuildContext context) async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        icon: const Icon(Icons.phone_iphone, size: 34),
        title: Text(_tr(ar: 'تطبيق X-MOOD PLATFORM لنظام iOS', en: 'X-MOOD PLATFORM for iOS', es: 'X-MOOD PLATFORM para iOS', fr: 'X-MOOD PLATFORM pour iOS')), 
        content: Text(
          _tr(ar: 'تطبيق iOS الأصلي قريباً سيكون جاهزاً للتنزيل وتجربة المستخدمين. يمكنك استخدام نسخة PWA أو تثبيت المنصة وفق المتصفح على جهازك.', en: 'The native iOS app will be available soon for download and user testing. In the meantime, use the PWA or install the platform through your device browser.', es: 'La aplicación nativa de iOS estará disponible pronto para descarga y pruebas. Mientras tanto, usa la PWA o instala la plataforma desde el navegador de tu dispositivo.', fr: 'L’application iOS native sera bientôt disponible au téléchargement et aux tests. En attendant, utilisez la PWA ou installez la plateforme depuis le navigateur de votre appareil.') ,
          textAlign: TextAlign.center,
        ),
        actions: [
          FilledButton.icon(
            onPressed: () => _openPwa(dialogContext),
            icon: const Icon(Icons.open_in_browser),
            label: Text(_tr(ar: 'المتابعة إلى نسخة الويب', en: 'Continue to the web app', es: 'Continuar a la versión web', fr: 'Continuer vers la version Web')),
          ),
        ],
      ),
    );
  }

  Future<void> _requestDeviceInstall(BuildContext context) async {
    final result = await web_install.requestInstall();
    if (!context.mounted) return;
    final message = result == 'accepted' || result == 'dismissed' || result == 'already-installed'
        ? _installResultMessage(result)
        : _installGuidanceMessage(result);
    _message(context, message);
  }

  @override
  Widget build(BuildContext context) {
    final androidReady = _androidReady;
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
              onPressed: androidReady ? () => _openAndroid(context) : null,
              icon: const Icon(Icons.android),
              label: Text(androidReady
                  ? _tr(ar: 'تنزيل تطبيق Android (APK)', en: 'Download Android app (APK)', es: 'Descargar aplicación Android (APK)', fr: 'Télécharger l’application Android (APK)')
                  : _tr(ar: 'Android APK — جارٍ تجهيز الإصدار الموقّع', en: 'Android APK — verified release being prepared', es: 'Android APK — preparando la versión firmada', fr: 'APK Android — préparation de la version signée')), 
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => _showIosNotice(context),
              icon: const Icon(Icons.phone_iphone),
              label: Text(_tr(ar: 'iPhone / iPad — معلومات التوفر', en: 'iPhone / iPad — availability', es: 'iPhone / iPad — disponibilidad', fr: 'iPhone / iPad — disponibilité')), 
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
              _tr(ar: 'تظهر نافذة التثبيت تلقائياً عند فتح المنصة. وعند اختيار متابعة التثبيت يفتح المتصفح نافذته الأصلية إذا كانت مدعومة، وإلا تظهر إرشادات جهازك. لن نعرض رابط APK قبل التحقق من توقيعه بمفتاح X-MOOD PLATFORM الأصلي.', en: 'An install panel appears automatically when you open the platform. Choosing Continue opens the browser native install prompt when supported; otherwise, device-specific guidance appears. An APK link will not be shown until its signature is verified against the original X-MOOD PLATFORM signing key.', es: 'Al abrir la plataforma aparece automáticamente un panel de instalación. Al elegir Continuar, se abre el aviso nativo del navegador si es compatible; de lo contrario, se muestran instrucciones para tu dispositivo. No se mostrará un enlace APK hasta verificar la firma con la clave original de X-MOOD PLATFORM.', fr: 'Un panneau d’installation apparaît automatiquement à l’ouverture de la plateforme. En choisissant Continuer, la fenêtre native du navigateur s’ouvre si elle est prise en charge ; sinon, des instructions adaptées à votre appareil s’affichent. Aucun lien APK ne sera affiché avant la vérification de sa signature avec la clé originale de X-MOOD PLATFORM.'),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white60, fontSize: 11, height: 1.5),
            ),
          ],
        ),
      ),
    );
  }
}
