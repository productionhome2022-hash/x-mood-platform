import 'language_switcher_button.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../policies/android_download_policy.dart';
import '../services/app_language_service.dart';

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

  bool get _androidReady =>
      isApprovedAndroidDownloadUrl(androidUrl, androidAllowedHosts);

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
          _tr(ar: 'تطبيق iOS الأصلي غير متاح للتنزيل حالياً. يمكنك استخدام X-MOOD PLATFORM من نسخة الويب وإضافتها إلى الشاشة الرئيسية من Safari عبر زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».', en: 'The native iOS app is not currently available for download. You can use X-MOOD PLATFORM on the web and add it to your Home Screen in Safari using Share, then “Add to Home Screen”.', es: 'La aplicación nativa para iOS no está disponible para descargar por ahora. Puedes usar X-MOOD PLATFORM en la web y añadirla a la pantalla de inicio desde Safari mediante Compartir y luego «Añadir a pantalla de inicio».', fr: 'L’application iOS native n’est pas disponible au téléchargement pour le moment. Vous pouvez utiliser X-MOOD PLATFORM sur le Web et l’ajouter à l’écran d’accueil dans Safari via Partager, puis « Sur l’écran d’accueil ».') ,
          textAlign: TextAlign.center,
        ),
        actions: [
          FilledButton.icon(
            onPressed: () => _openWebFallback(dialogContext),
            icon: const Icon(Icons.open_in_browser),
            label: Text(_tr(ar: 'المتابعة إلى نسخة الويب', en: 'Continue to the web app', es: 'Continuar a la versión web', fr: 'Continuer vers la version Web')),
          ),
        ],
      ),
    );
  }

  Future<void> _showWebInstallHelp(BuildContext context) async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        icon: const Icon(Icons.install_desktop, size: 34),
        title: Text(_tr(ar: 'ثبّت X-MOOD PLATFORM كتطبيق مستقل', en: 'Install X-MOOD PLATFORM as an app', es: 'Instalar X-MOOD PLATFORM como aplicación', fr: 'Installer X-MOOD PLATFORM comme application')), 
        content: Text(
          _tr(ar: 'إذا ظهر شريط التثبيت أعلى الصفحة، اضغط «تثبيت تطبيق X-MOOD PLATFORM» ثم وافق في نافذة المتصفح. وإذا لم يظهر، افتح قائمة المتصفح (⋮ أو …) وابحث عن «Install app» أو «تثبيت X-MOOD PLATFORM». في Safari على macOS استخدم File ثم Add to Dock. على iPhone وiPad افتح قائمة المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية». قد تختلف الخيارات حسب المتصفح وإصدار نظام التشغيل. بعض المتصفحات تضيف اختصاراً فقط ولا توفر تطبيق PWA مستقلاً.', en: 'If an install banner appears at the top of the page, select “Install X-MOOD PLATFORM” and confirm in the browser dialog. If it does not appear, open the browser menu (⋮ or …) and look for “Install app”. In Safari on macOS, use File, then Add to Dock. On iPhone and iPad, open Safari’s Share menu and select “Add to Home Screen”. Options vary by browser and operating-system version. Some browsers add only a shortcut rather than a standalone PWA.', es: 'Si aparece un aviso de instalación en la parte superior, selecciona «Instalar X-MOOD PLATFORM» y confirma en el navegador. Si no aparece, abre el menú del navegador (⋮ o …) y busca «Install app». En Safari para macOS, usa Archivo y luego Añadir al Dock. En iPhone y iPad, abre Compartir en Safari y selecciona «Añadir a pantalla de inicio». Las opciones varían según el navegador y el sistema operativo. Algunos navegadores solo crean un acceso directo, no una PWA independiente.', fr: 'Si une bannière d’installation apparaît en haut de la page, sélectionnez « Installer X-MOOD PLATFORM », puis confirmez dans le navigateur. Sinon, ouvrez le menu du navigateur (⋮ ou …) et recherchez « Install app ». Dans Safari sur macOS, choisissez Fichier, puis Ajouter au Dock. Sur iPhone et iPad, ouvrez le menu Partager de Safari et sélectionnez « Sur l’écran d’accueil ». Les options varient selon le navigateur et la version du système. Certains navigateurs créent uniquement un raccourci et non une PWA autonome.'),
          textAlign: TextAlign.center,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: Text(_tr(ar: 'حسناً', en: 'OK', es: 'Aceptar', fr: 'OK')), 
          ),
        ],
      ),
    );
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
                  : _tr(ar: 'Android APK — بانتظار اعتماد النسخة الموقّعة', en: 'Android APK — awaiting signed release approval', es: 'Android APK — pendiente de aprobación de la versión firmada', fr: 'APK Android — en attente de l’approbation de la version signée')), 
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => _showIosNotice(context),
              icon: const Icon(Icons.phone_iphone),
              label: Text(_tr(ar: 'iPhone / iPad — معلومات التوفر', en: 'iPhone / iPad — availability', es: 'iPhone / iPad — disponibilidad', fr: 'iPhone / iPad — disponibilité')), 
            ),
            OutlinedButton.icon(
              onPressed: () => _showWebInstallHelp(context),
              icon: const Icon(Icons.language),
              label: Text(_tr(ar: 'PWA — استخدام نسخة الويب', en: 'PWA — use the web app', es: 'PWA — usar la aplicación web', fr: 'PWA — utiliser l’application web')), 
            ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: () => _showWebInstallHelp(context),
              icon: const Icon(Icons.install_desktop),
              label: Text(_tr(ar: 'تثبيت المنصة على جهازي', en: 'Install the platform on my device', es: 'Instalar la plataforma en mi dispositivo', fr: 'Installer la plateforme sur mon appareil')), 
            ),
            const SizedBox(height: 8),
            const SizedBox(height: 10),
            Text(
              _tr(ar: 'تظهر نافذة تثبيت المتصفح تلقائياً عندما يسمح المتصفح بذلك. إذا لم تكن مدعومة، ستجد إرشادات التثبيت المناسبة أعلاه. لن نعرض رابط APK قبل التحقق من توقيعه بمفتاح X-MOOD PLATFORM الأصلي.', en: 'The browser install prompt appears automatically when supported. If it is unavailable, use the installation guidance above. An APK link will not be shown until its signature is verified against the original X-MOOD PLATFORM signing key.', es: 'El aviso de instalación del navegador aparece automáticamente cuando es compatible. Si no está disponible, utiliza las instrucciones anteriores. No se mostrará un enlace APK hasta verificar su firma con la clave original de X-MOOD PLATFORM.', fr: 'La demande d’installation du navigateur apparaît automatiquement lorsqu’elle est prise en charge. Sinon, suivez les instructions ci-dessus. Aucun lien APK ne sera affiché avant la vérification de sa signature avec la clé de signature originale de X-MOOD PLATFORM.'),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white60, fontSize: 11, height: 1.5),
            ),
          ],
        ),
      ),
    );
  }
}
