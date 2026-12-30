import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/app_language_service.dart';
import '../services/web_install_prompt.dart' as web_install;

class MawddaAppDownloads extends StatefulWidget {
  const MawddaAppDownloads({super.key, this.isLight = true, this.launchExternal});
  final bool isLight;
  // Injectable only at the UI boundary; the official URL is validated first.
  final Future<bool> Function(Uri)? launchExternal;
  static const officialWebAppUrl = 'https://x-mood-platform.web.app/';
  static const webAppUrl = String.fromEnvironment(
    'x_mood_WEB_APP_URL',
    defaultValue: officialWebAppUrl,
  );

  @override
  State<MawddaAppDownloads> createState() => _MawddaAppDownloadsState();
}

class _MawddaAppDownloadsState extends State<MawddaAppDownloads> {
  StreamSubscription<void>? _installStateSubscription;
  bool _installPromptAvailable = false;
  bool _alreadyInstalled = false;
  bool _checkingInstallState = false;

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  Uri? get _webFallbackUri {
    final candidate = Uri.tryParse(MawddaAppDownloads.webAppUrl.trim());
    final official = Uri.parse(MawddaAppDownloads.officialWebAppUrl);
    if (candidate == null || candidate.scheme.toLowerCase() != 'https' ||
        candidate.host != official.host || candidate.userInfo.isNotEmpty ||
        (candidate.hasPort && candidate.port != 443)) return null;
    return official;
  }

  @override
  void initState() {
    super.initState();
    if (kIsWeb) {
      _installStateSubscription = web_install.installStateChanges.listen((_) => unawaited(_refreshInstallState()));
      unawaited(_refreshInstallState());
    }
  }

  @override
  void dispose() {
    _installStateSubscription?.cancel();
    super.dispose();
  }

  Future<void> _refreshInstallState() async {
    if (!kIsWeb) return;
    if (mounted) setState(() => _checkingInstallState = true);
    try {
      final installed = await web_install.isInstalled();
      final available = web_install.installPromptAvailable;
      if (!mounted) return;
      setState(() {
        _alreadyInstalled = installed;
        _installPromptAvailable = available && !installed;
        _checkingInstallState = false;
      });
    } catch (error) {
      debugPrint('X-MOOD PLATFORM PWA install-state check failed: ${error.runtimeType}');
      if (!mounted) return;
      setState(() {
        _alreadyInstalled = false;
        _installPromptAvailable = false;
        _checkingInstallState = false;
      });
    }
  }

  Future<void> _openPwa(BuildContext context) async {
    if (kIsWeb) {
      await web_install.openPwa();
      return;
    }
    await _openWebFallback(context);
  }

  Future<void> _requestDeviceInstall(BuildContext context) async {
    if (!kIsWeb) {
      await _openWebFallback(context);
      return;
    }
    try {
      final result = await web_install.requestInstall();
      if (!context.mounted) return;
      if (result == 'accepted' || result == 'dismissed' || result == 'already-installed') {
        _message(context, _installResultMessage(result));
        await _refreshInstallState();
        return;
      }
      _message(context, _installGuidanceMessage(result));
    } catch (error) {
      debugPrint('X-MOOD PLATFORM PWA install request failed: ${error.runtimeType}');
      if (!context.mounted) return;
      _message(context, _tr(
        ar: 'تعذر بدء طلب التثبيت في هذا المتصفح. يمكنك متابعة استخدام نسخة الويب.',
        en: 'The browser could not start the install request. You can continue using the web app.',
        es: 'El navegador no pudo iniciar la instalación. Puedes seguir usando la aplicación web.',
        fr: 'Le navigateur n’a pas pu démarrer l’installation. Vous pouvez continuer à utiliser l’application Web.',
      ));
      await _refreshInstallState();
    }
  }

  String _installResultMessage(String result) => switch (result) {
    'accepted' => _tr(ar: 'قبل المتصفح طلب تثبيت PWA.', en: 'The browser accepted the PWA installation request.', es: 'El navegador aceptó la instalación de PWA.', fr: 'Le navigateur a accepté l’installation de la PWA.'),
    'dismissed' => _tr(ar: 'لم يتم التثبيت الآن. يمكنك المحاولة لاحقاً.', en: 'Installation was not completed. You can try again later.', es: 'La instalación no se completó. Puedes intentarlo más tarde.', fr: 'L’installation n’a pas été effectuée. Vous pourrez réessayer plus tard.'),
    _ => _tr(ar: 'المنصة مثبتة بالفعل. افتح أيقونة X-MOOD PLATFORM من الشاشة الرئيسية أو قائمة التطبيقات.', en: 'The platform is already installed. Open the X-MOOD PLATFORM icon from your home screen or app launcher.', es: 'La plataforma ya está instalada. Abre el icono de X-MOOD PLATFORM desde la pantalla de inicio o el lanzador de aplicaciones.', fr: 'La plateforme est déjà installée. Ouvrez l’icône X-MOOD PLATFORM depuis l’écran d’accueil ou le lanceur d’applications.'),
  };

  String _installGuidanceMessage(String result) => switch (result) {
    'ios-safari' => _tr(ar: 'في Safari على iPhone أو iPad: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».', en: 'In Safari on iPhone or iPad, tap Share, then Add to Home Screen.', es: 'En Safari en iPhone o iPad, pulsa Compartir y luego Añadir a pantalla de inicio.', fr: 'Dans Safari sur iPhone ou iPad, touchez Partager, puis Sur l’écran d’accueil.'),
    'ios-browser-share' => _tr(ar: 'في هذا المتصفح: افتح قائمة المشاركة واختر «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، افتح الموقع في Safari وأعد المحاولة.', en: 'In this browser, open Share and choose Add to Home Screen. If unavailable, open the site in Safari and try again.', es: 'En este navegador, abre Compartir y elige Añadir a pantalla de inicio. Si no aparece, abre el sitio en Safari e inténtalo de nuevo.', fr: 'Dans ce navigateur, ouvrez Partager et choisissez Sur l’écran d’accueil. Si absent, ouvrez le site dans Safari et réessayez.'),
    'mac-safari' => _tr(ar: 'في Safari على Mac: اختر File ثم Add to Dock.', en: 'In Safari on Mac, choose File, then Add to Dock.', es: 'En Safari en Mac, selecciona Archivo y luego Añadir al Dock.', fr: 'Dans Safari sur Mac, choisissez Fichier, puis Ajouter au Dock.'),
    'android-menu' => _tr(ar: 'لا تتوفر نافذة التثبيت المباشر حالياً في هذا المتصفح. إذا لم تكن المنصة مثبتة بالفعل، استخدم خيار تثبيت التطبيق الذي يوفره المتصفح.', en: 'The native install prompt is not available in this browser session. If the app is not already installed, use the browser-provided Install app option.', es: 'La ventana de instalación nativa no está disponible en esta sesión. Si la aplicación aún no está instalada, usa la opción Instalar aplicación del navegador.', fr: 'La fenêtre d’installation native n’est pas disponible dans cette session. Si l’application n’est pas déjà installée, utilisez l’option Installer l’application du navigateur.'),
    _ => _tr(ar: 'استخدم أيقونة التثبيت التي يوفرها المتصفح، أو تابع استخدام نسخة الويب دون تثبيت.', en: 'Use the install control provided by your browser, or continue using the web app without installing.', es: 'Usa el control de instalación del navegador o continúa usando la aplicación web sin instalarla.', fr: 'Utilisez la commande d’installation du navigateur ou continuez à utiliser l’application Web sans l’installer.'),
  };

  Future<void> _openWebFallback(BuildContext context) async {
    final uri = _webFallbackUri;
    if (uri == null) {
      _message(context, _tr(ar: 'رابط نسخة الويب الرسمية غير مضبوط بعد. استخدم موقع X-MOOD PLATFORM الرسمي من المتصفح.', en: 'The official web app URL is not configured yet. Open X-MOOD PLATFORM from its official website in your browser.', es: 'La URL oficial de la aplicación web aún no está configurada. Abra X-MOOD PLATFORM desde su sitio web oficial en el navegador.', fr: 'L’URL officielle de l’application Web n’est pas encore configurée. Ouvrez X-MOOD PLATFORM depuis son site officiel dans votre navigateur.'));
      return;
    }
    try {
      final opened = await (widget.launchExternal?.call(uri) ??
          launchUrl(uri, mode: LaunchMode.externalApplication));
      if (context.mounted && !opened) _message(context, _tr(ar: 'تعذر فتح نسخة الويب. افتح الموقع الرسمي من المتصفح.', en: 'Could not open the web app. Open the official website in your browser.', es: 'No se pudo abrir la aplicación web. Abra el sitio oficial en el navegador.', fr: 'Impossible d’ouvrir l’application Web. Ouvrez le site officiel dans votre navigateur.'));
    } catch (_) {
      if (context.mounted) _message(context, _tr(ar: 'تعذر فتح نسخة الويب. افتح الموقع الرسمي من المتصفح.', en: 'Could not open the web app. Open the official website in your browser.', es: 'No se pudo abrir la aplicación web. Abra el sitio oficial en el navegador.', fr: 'Impossible d’ouvrir l’application Web. Ouvrez le site officiel dans votre navigateur.'));
    }
  }

  void _message(BuildContext context, String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Widget _installStateNotice() {
    if (_alreadyInstalled) {
      return Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: const Color(0xFFE7F5EC), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFF9CCFAE))),
        child: Row(children: [
          const Icon(Icons.check_circle_outline, color: Color(0xFF237A45)),
          const SizedBox(width: 8),
          Expanded(child: Text(_tr(
            ar: 'X-MOOD PLATFORM مثبتة بالفعل على هذا الجهاز. افتح أيقونتها من الشاشة الرئيسية أو قائمة التطبيقات.',
            en: 'X-MOOD PLATFORM is already installed on this device. Open its icon from your home screen or app launcher.',
            es: 'X-MOOD PLATFORM ya está instalada en este dispositivo. Abre su icono desde la pantalla de inicio o el lanzador.',
            fr: 'X-MOOD PLATFORM est déjà installée sur cet appareil. Ouvrez son icône depuis l’écran d’accueil ou le lanceur.',
          ), style: const TextStyle(color: Color(0xFF24553A), fontSize: 12, height: 1.4))),
        ]),
      );
    }
    if (_installPromptAvailable) {
      return Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: const Color(0xFFEAF4FF), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFF9CC7EF))),
        child: Row(children: [
          const Icon(Icons.install_mobile, color: Color(0xFF126CDE)),
          const SizedBox(width: 8),
          Expanded(child: Text(_tr(
            ar: 'التثبيت المباشر متاح لهذا المتصفح. استخدم زر التثبيت أدناه لفتح نافذة النظام الأصلية.',
            en: 'Direct installation is available in this browser. Use the install button below to open the native system prompt.',
            es: 'La instalación directa está disponible en este navegador. Usa el botón de abajo para abrir el aviso nativo.',
            fr: 'L’installation directe est disponible dans ce navigateur. Utilisez le bouton ci-dessous pour ouvrir la demande native.',
          ), style: const TextStyle(color: Color(0xFF1F4E7A), fontSize: 12, height: 1.4))),
        ]),
      );
    }
    if (_checkingInstallState) {
      return Text(_tr(ar: 'جارٍ التحقق من حالة التثبيت...', en: 'Checking installation status...', es: 'Comprobando el estado de instalación...', fr: 'Vérification de l’état d’installation...'),
        textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF526B82), fontSize: 11));
    }
    return const SizedBox.shrink();
  }

  @override
  Widget build(BuildContext context) {
    final foreground = widget.isLight ? const Color(0xFF173B63) : Colors.white;
    final panel = widget.isLight ? const Color(0xDDF7FBFF) : const Color(0xDD14233B);
    final border = widget.isLight ? const Color(0xFFB7D5EF) : const Color(0xFF536B91);
    final nativeStyle = OutlinedButton.styleFrom(
      foregroundColor: foreground,
      disabledForegroundColor: widget.isLight ? const Color(0xFF65798D) : const Color(0xFFB7C7DA),
      side: BorderSide(color: border),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
    );
    return Container(
      decoration: BoxDecoration(color: panel, borderRadius: BorderRadius.circular(18), border: Border.all(color: border)),
      padding: const EdgeInsets.all(10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Icon(Icons.download_rounded, color: Color(0xFFE3A900), size: 20),
            const SizedBox(width: 7),
            Flexible(
              child: Text(
                _tr(ar: 'تطبيقات المنصة', en: 'Platform Applications', es: 'Aplicaciones de la plataforma', fr: 'Applications de la plateforme'),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: TextStyle(color: foreground, fontSize: 13, fontWeight: FontWeight.w900),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          Wrap(alignment: WrapAlignment.spaceEvenly, spacing: 6, runSpacing: 6, children: [
            Tooltip(
              message: _tr(ar: 'Android APK — غير متاح للتنزيل حتى يتوفر ملف Release موقع ومتحقق منه؛ يستمر التطوير والاختبار بالتوازي.', en: 'Android APK — unavailable until a signed, verified Release artifact is available; development and testing continue in parallel.', es: 'APK Android — no disponible hasta que exista un artefacto Release firmado y verificado; el desarrollo y las pruebas continúan en paralelo.', fr: 'APK Android — indisponible jusqu’à la disponibilité d’un artefact Release signé et vérifié ; le développement et les tests se poursuivent en parallèle.'),
              child: OutlinedButton.icon(
                onPressed: null, style: nativeStyle,
                icon: const Icon(Icons.android, color: Color(0xFF2EAA57), size: 18),
                label: const Text('Android', style: TextStyle(fontWeight: FontWeight.w800)),
              ),
            ),
            Tooltip(
              message: _tr(ar: 'iOS — التوزيع غير جاهز بعد؛ يستمر التطوير والاختبار بالتوازي.', en: 'iOS — distribution is not ready yet; development and testing continue in parallel.', es: 'iOS — la distribución aún no está lista; el desarrollo y las pruebas continúan en paralelo.', fr: 'iOS — la distribution n’est pas encore prête ; le développement et les tests se poursuivent en parallèle.'),
              child: OutlinedButton.icon(
                onPressed: null, style: nativeStyle,
                icon: const Icon(Icons.apple, size: 18),
                label: const Text('iOS', style: TextStyle(fontWeight: FontWeight.w800)),
              ),
            ),
            Tooltip(
              message: _tr(
                ar: 'PWA — استخدام نسخة الويب',
                en: 'PWA — use the web app',
                es: 'PWA — usar la aplicación web',
                fr: 'PWA — utiliser l’application Web',
              ),
              child: FilledButton.icon(
                onPressed: () => _openPwa(context),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF126CDE), foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
              ),
              icon: const Icon(Icons.language, size: 18),
                label: const Text('PWA', style: TextStyle(fontWeight: FontWeight.w900)),
              ),
            ),
          ]),
          const SizedBox(height: 7),
          OutlinedButton.icon(
            onPressed: _alreadyInstalled ? null : () => _requestDeviceInstall(context),
            style: OutlinedButton.styleFrom(
              foregroundColor: const Color(0xFF126CDE),
              disabledForegroundColor: const Color(0xFF237A45),
              side: BorderSide(color: _alreadyInstalled ? const Color(0xFF9CCFAE) : const Color(0xFF126CDE)),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
            ),
            icon: Icon(_alreadyInstalled ? Icons.check_circle : Icons.install_mobile, size: 18),
            label: Text(
              _alreadyInstalled
                  ? _tr(ar: 'مثبت بالفعل', en: 'Already installed', es: 'Ya instalada', fr: 'Déjà installée')
                  : _tr(ar: 'تثبيت المنصة على جهازي', en: 'Install the platform on my device', es: 'Instalar la plataforma en mi dispositivo', fr: 'Installer la plateforme sur mon appareil'),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(height: 6),
          _installStateNotice(),
        ],
      ),
    );
  }

}
