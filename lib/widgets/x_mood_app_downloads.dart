import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/app_language_service.dart';
import '../services/web_install_prompt.dart' as web_install;

class MawddaAppDownloads extends StatefulWidget {
  const MawddaAppDownloads({super.key});
  static const webAppUrl = String.fromEnvironment('x_mood_WEB_APP_URL');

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
    final configured = MawddaAppDownloads.webAppUrl.trim();
    final candidate = configured.isNotEmpty ? Uri.tryParse(configured) : (kIsWeb ? Uri.tryParse(Uri.base.origin) : null);
    if (candidate == null || candidate.scheme.toLowerCase() != 'https' || candidate.host.isEmpty ||
        candidate.userInfo.isNotEmpty || (candidate.hasPort && candidate.port != 443)) return null;
    return candidate.replace(path: '/', query: null, fragment: null);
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
    final installed = await web_install.isInstalled();
    final available = web_install.installPromptAvailable;
    if (!mounted) return;
    setState(() {
      _alreadyInstalled = installed;
      _installPromptAvailable = available && !installed;
      _checkingInstallState = false;
    });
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
    final result = await web_install.requestInstall();
    if (!context.mounted) return;
    if (result == 'accepted' || result == 'dismissed' || result == 'already-installed') {
      _message(context, _installResultMessage(result));
      await _refreshInstallState();
      return;
    }
    _message(context, _installGuidanceMessage(result));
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
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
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
    final nativeStyle = OutlinedButton.styleFrom(
      foregroundColor: const Color(0xFF65798D),
      disabledForegroundColor: const Color(0xFF65798D),
      side: const BorderSide(color: Color(0xFFBDCEDD)),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
    );
    return Card(
      elevation: 0,
      color: const Color(0xFFF3F8FD),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: Color(0xFFB8D5EF))),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Icon(Icons.devices, color: Color(0xFF126CDE)),
            const SizedBox(width: 8),
            Flexible(child: Text(_tr(ar: 'اختر طريقة استخدام X-MOOD PLATFORM', en: 'Choose how to use X-MOOD PLATFORM', es: 'Elige cómo usar X-MOOD PLATFORM', fr: 'Choisissez comment utiliser X-MOOD PLATFORM'), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF18344F), fontWeight: FontWeight.w800))),
          ]),
          const SizedBox(height: 12),
          Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8, children: [
            OutlinedButton.icon(onPressed: null, style: nativeStyle, icon: const Icon(Icons.android), label: Text(_tr(ar: 'Android APK — مجمّد حتى اعتماد مرحلة Android', en: 'Android APK — frozen pending the Android phase', es: 'APK Android — suspendido hasta la fase de Android', fr: 'APK Android — suspendu jusqu’à la phase Android'))),
            OutlinedButton.icon(onPressed: null, style: nativeStyle, icon: const Icon(Icons.phone_iphone), label: Text(_tr(ar: 'iOS — مجمّد حتى اعتماد مرحلة iOS', en: 'iOS — frozen pending the iOS phase', es: 'iOS — suspendido hasta la fase de iOS', fr: 'iOS — suspendu jusqu’à la phase iOS'))),
            FilledButton.icon(
              onPressed: () => _openPwa(context),
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF126CDE), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12)),
              icon: const Icon(Icons.language),
              label: Text(_tr(ar: 'PWA — استخدام نسخة الويب', en: 'PWA — use the web app', es: 'PWA — usar la aplicación web', fr: 'PWA — utiliser l’application Web')),
            ),
          ]),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _alreadyInstalled ? null : () => _requestDeviceInstall(context),
            style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF126CDE), disabledForegroundColor: const Color(0xFF237A45),
              side: BorderSide(color: _alreadyInstalled ? const Color(0xFF9CCFAE) : const Color(0xFF126CDE)),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 13)),
            icon: Icon(_alreadyInstalled ? Icons.check_circle : Icons.install_mobile),
            label: Text(_alreadyInstalled ? _tr(ar: 'مثبت بالفعل', en: 'Already installed', es: 'Ya instalada', fr: 'Déjà installée')
              : _tr(ar: 'تثبيت المنصة على جهازي', en: 'Install the platform on my device', es: 'Instalar la plataforma en mi dispositivo', fr: 'Installer la plateforme sur mon appareil')),
          ),
          const SizedBox(height: 10),
          _installStateNotice(),
          const SizedBox(height: 10),
          Text(_tr(
            ar: 'خيار PWA يفتح نسخة الويب الرسمية. زر التثبيت المستقل يستدعي نافذة المتصفح الأصلية عند توفرها؛ وإذا كانت المنصة مثبتة بالفعل فلن يحيلك إلى قائمة المتصفح. خيارات Android وiOS ظاهرة للتوضيح وتبقى مجمّدة حتى مرحلتيهما المعتمدتين.',
            en: 'The PWA option opens the official web app. The separate install button invokes the browser-native prompt when available; if already installed, it will not send you to the browser menu. Android and iOS remain visible for status and stay frozen until their approved phases.',
            es: 'La opción PWA abre la aplicación web oficial. El botón independiente invoca la instalación nativa cuando está disponible; si ya está instalada, no te enviará al menú del navegador. Android e iOS permanecen suspendidos hasta sus fases aprobadas.',
            fr: 'L’option PWA ouvre l’application Web officielle. Le bouton d’installation indépendant appelle la demande native lorsqu’elle est disponible ; si elle est déjà installée, il ne vous renverra pas au menu du navigateur. Android et iOS restent suspendus jusqu’à leurs phases approuvées.',
          ), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF526B82), fontSize: 11, height: 1.45)),
        ]),
      ),
    );
  }
}
