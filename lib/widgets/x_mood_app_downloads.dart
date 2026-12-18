import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/app_language_service.dart';
import '../services/web_install_prompt.dart' as web_install;

/// Public pre-authentication distribution options.
/// Web/PWA is the active Phase 1 route. Android and iOS remain visible but disabled.
class MawddaAppDownloads extends StatelessWidget {
  const MawddaAppDownloads({super.key});

  static const webAppUrl = String.fromEnvironment('x_mood_WEB_APP_URL');

  String _tr({required String ar, required String en, required String es, required String fr}) =>
      AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

  Uri? get _webFallbackUri {
    final configured = webAppUrl.trim();
    final candidate = configured.isNotEmpty ? Uri.tryParse(configured) : (kIsWeb ? Uri.tryParse(Uri.base.origin) : null);
    if (candidate == null || candidate.scheme.toLowerCase() != 'https' || candidate.host.isEmpty || candidate.userInfo.isNotEmpty || (candidate.hasPort && candidate.port != 443)) {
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
      if (context.mounted) _message(context, _installGuidanceMessage(result));
      return;
    }
    await _openWebFallback(context);
  }

  String _installResultMessage(String result) => switch (result) {
    'accepted' => _tr(ar: 'قبل المتصفح طلب تثبيت PWA.', en: 'The browser accepted the PWA installation request.', es: 'El navegador aceptó la instalación de PWA.', fr: 'Le navigateur a accepté l’installation de la PWA.'),
    'dismissed' => _tr(ar: 'لم يتم التثبيت الآن. يمكنك المحاولة لاحقاً.', en: 'Installation was not completed. You can try again later.', es: 'La instalación no se completó. Puedes intentarlo más tarde.', fr: 'L’installation n’a pas été effectuée. Vous pourrez réessayer plus tard.'),
    _ => _tr(ar: 'المنصة مثبتة بالفعل على هذا الجهاز.', en: 'The platform is already installed on this device.', es: 'La plataforma ya está instalada en este dispositivo.', fr: 'La plateforme est déjà installée sur cet appareil.'),
  };

  String _installGuidanceMessage(String result) => switch (result) {
    'ios-safari' => _tr(ar: 'في Safari على iPhone أو iPad: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».', en: 'In Safari on iPhone or iPad, tap Share, then Add to Home Screen.', es: 'En Safari en iPhone o iPad, pulsa Compartir y luego Añadir a pantalla de inicio.', fr: 'Dans Safari sur iPhone ou iPad, touchez Partager, puis Sur l’écran d’accueil.'),
    'ios-browser-share' => _tr(ar: 'في هذا المتصفح: افتح قائمة المشاركة واختر «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، افتح الموقع في Safari وأعد المحاولة.', en: 'In this browser, open Share and choose Add to Home Screen. If unavailable, open the site in Safari and try again.', es: 'En este navegador, abre Compartir y elige Añadir a pantalla de inicio. Si no aparece, abre el sitio en Safari e inténtalo de nuevo.', fr: 'Dans ce navigateur, ouvrez Partager et choisissez Sur l’écran d’accueil. Si absent, ouvrez le site dans Safari et réessayez.'),
    'mac-safari' => _tr(ar: 'في Safari على Mac: اختر File ثم Add to Dock.', en: 'In Safari on Mac, choose File, then Add to Dock.', es: 'En Safari en Mac, selecciona Archivo y luego Añadir al Dock.', fr: 'Dans Safari sur Mac, choisissez Fichier, puis Ajouter au Dock.'),
    'android-menu' => _tr(ar: 'افتح قائمة المتصفح واختر تثبيت التطبيق أو الإضافة إلى الشاشة الرئيسية.', en: 'Open the browser menu and choose Install app or Add to Home screen.', es: 'Abre el menú del navegador y elige Instalar aplicación o Añadir a pantalla de inicio.', fr: 'Ouvrez le menu du navigateur et choisissez Installer l’application ou Ajouter à l’écran d’accueil.'),
    _ => _tr(ar: 'استخدم أيقونة التثبيت في شريط العنوان أو قائمة المتصفح.', en: 'Use the install icon in the address bar or browser menu.', es: 'Usa el icono de instalación en la barra de direcciones o el menú del navegador.', fr: 'Utilisez l’icône d’installation dans la barre d’adresse ou le menu du navigateur.'),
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
            OutlinedButton.icon(onPressed: null, style: nativeStyle, icon: const Icon(Icons.android), label: Text(_tr(ar: 'Android APK — مجمّد', en: 'Android APK — frozen', es: 'Android APK — suspendido', fr: 'APK Android — suspendu'))),
            OutlinedButton.icon(onPressed: null, style: nativeStyle, icon: const Icon(Icons.phone_iphone), label: Text(_tr(ar: 'iOS — مجمّد', en: 'iOS — frozen', es: 'iOS — suspendido', fr: 'iOS — suspendu'))),
            FilledButton.icon(
              onPressed: () => _openPwa(context),
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF126CDE), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12)),
              icon: const Icon(Icons.language),
              label: Text(_tr(ar: 'PWA — استخدام وتثبيت نسخة الويب', en: 'PWA — use and install the web app', es: 'PWA — usar e instalar la aplicación web', fr: 'PWA — utiliser et installer l’application Web')),
            ),
          ]),
          const SizedBox(height: 10),
          Text(_tr(
            ar: 'Web/PWA هو مسار التوزيع النشط في المرحلة الأولى. خيارات Android وiOS ظاهرة للتوضيح فقط وتبقى مجمّدة حتى مرحلتيهما المعتمدتين. يبدأ التثبيت من زر PWA ولا تظهر نافذة عائمة تحجب الصفحة.',
            en: 'Web/PWA is the active Phase 1 distribution route. Android and iOS remain visible for status only and stay frozen until their approved phases. Installation starts from the PWA button; no floating prompt covers the page.',
            es: 'Web/PWA es la vía activa de distribución en la Fase 1. Android e iOS solo muestran el estado y permanecen suspendidos hasta sus fases aprobadas. La instalación comienza desde el botón PWA; no aparece ningún aviso flotante que cubra la página.',
            fr: 'Web/PWA est la voie de distribution active de la phase 1. Android et iOS restent visibles à titre informatif et sont suspendus jusqu’à leurs phases approuvées. L’installation démarre avec le bouton PWA ; aucune fenêtre flottante ne recouvre la page.',
          ), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF526B82), fontSize: 11, height: 1.45)),
        ]),
      ),
    );
  }
}
