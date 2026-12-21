import 'dart:async' show unawaited;
import 'dart:ui' show PlatformDispatcher;
import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'firebase_options.dart' as production_firebase;
import 'screens/auth_gate.dart';
import 'services/app_language_service.dart';
import 'services/app_theme_service.dart';
import 'widgets/platform_brand_lockup.dart';


final ValueNotifier<String?> _runtimeErrorNotice = ValueNotifier<String?>(null);

String _safeRuntimeErrorMessage(Object error) {
  final firstLine = error.toString().split('\n').first.trim();
  final redacted = firstLine.replaceAll(
    RegExp(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', caseSensitive: false),
    '[email]',
  );
  return redacted.length > 180 ? '${redacted.substring(0, 180)}…' : redacted;
}

String _platformSystemFontFamily() {
  if (kIsWeb) return 'system-ui';
  switch (defaultTargetPlatform) {
    case TargetPlatform.android:
    case TargetPlatform.fuchsia:
    case TargetPlatform.linux:
      return 'sans-serif';
    case TargetPlatform.iOS:
      return 'CupertinoSystemText';
    case TargetPlatform.macOS:
      return '.AppleSystemUIFont';
    case TargetPlatform.windows:
      return 'Segoe UI';
  }
}

void _recordRuntimeError(Object error, StackTrace stackTrace) {
  final message = _safeRuntimeErrorMessage(error);
  _runtimeErrorNotice.value = message;
  debugPrint('X-MOOD PLATFORM runtime error: $message');
  debugPrintStack(stackTrace: stackTrace);
}

String _safeRuntimeStack(StackTrace? stackTrace) {
  if (stackTrace == null) return 'STACK_TRACE_UNAVAILABLE';
  final raw = stackTrace.toString();
  final frames = raw
      .split('\n')
      .map((line) => line.trim())
      .where((line) => line.isNotEmpty)
      .where((line) =>
          line.contains('package:x_mood_app/') ||
          line.contains('package:x_mood_platform/') ||
          line.contains('main.dart.js') ||
          line.contains('dart-sdk/lib/_internal/js_dev_runtime') ||
          line.contains('dart:'))
      .take(14)
      .toList(growable: false);
  // pubspec.yaml names this package x_mood_app. Keep browser/Dart frames
  // when source maps do not expose package paths; never hide a real stack.
  final visibleFrames = frames.isNotEmpty
      ? frames
      : raw.split('\n').map((line) => line.trim()).where((line) => line.isNotEmpty).take(14).toList(growable: false);
  return visibleFrames.isEmpty ? 'STACK_TRACE_EMPTY' : visibleFrames.join('\n');
}

void _installRuntimeDiagnostics() {
  FlutterError.onError = (details) {
    FlutterError.dumpErrorToConsole(details);
    _recordRuntimeError(details.exception, details.stack ?? StackTrace.current);
  };
  PlatformDispatcher.instance.onError = (error, stackTrace) {
    _recordRuntimeError(error, stackTrace);
    return false;
  };
  ErrorWidget.builder = (details) => ColoredBox(
    color: const Color(0xFF351D27),
    child: Center(
      child: DefaultTextStyle(
        style: const TextStyle(color: Colors.white, fontSize: 13),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, color: Color(0xFFFFB4AB), size: 28),
              const SizedBox(height: 8),
              const Text('X-MOOD PLATFORM — UI_RENDER_ERROR',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(_safeRuntimeErrorMessage(details.exception),
                  textAlign: TextAlign.center, maxLines: 5, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 8),
              SelectableText(
                _safeRuntimeStack(details.stack),
                textAlign: TextAlign.left,
                maxLines: 8,
                style: const TextStyle(
                  color: Color(0xFFFFD8D2),
                  fontSize: 10,
                  height: 1.25,
                  fontFamily: 'monospace',
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

FirebaseOptions _firebaseOptionsForBuild() {
  // The application always uses the authentic Production Firebase registration.
  // Billable operations are isolated in their own service adapters.
  const environment = String.fromEnvironment(
    'x_mood_FIREBASE_ENV',
    defaultValue: 'production',
  );
  if (environment != 'production') {
    throw UnsupportedError(
      'X-MOOD PLATFORM application builds must use the approved Production Firebase identity.',
    );
  }
  final options = production_firebase.DefaultFirebaseOptions.currentPlatform;
  if (!options.apiKey.startsWith('AIza')) {
    throw StateError(
      'A valid platform-specific Production Firebase API key must be injected at build time.',
    );
  }
  return options;
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  _installRuntimeDiagnostics();
  runApp(const x_moodPlatformApp());
  unawaited(_initializeLocalPreferences());
}

Future<void> _initializeLocalPreferences() async {
  try {
    await Future.wait<void>([
      AppLanguageService.initialize(WidgetsBinding.instance.platformDispatcher.locale),
      AppThemeService.initialize(),
    ]);
  } catch (error, stackTrace) {
    debugPrint('X-MOOD PLATFORM local preference initialization failed: $error');
    debugPrintStack(stackTrace: stackTrace);
  }
}

class x_moodPlatformApp extends StatelessWidget {
  const x_moodPlatformApp({super.key});

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Locale>(
        valueListenable: AppLanguageService.currentLocale,
        builder: (context, locale, _) => ValueListenableBuilder<ThemeMode>(
          valueListenable: AppThemeService.currentMode,
          builder: (context, themeMode, _) => MaterialApp(
          title: 'X-MOOD PLATFORM',
          debugShowCheckedModeBanner: false,
          locale: locale,
          supportedLocales: AppLanguageService.supportedLocales,
          builder: (context, child) => Directionality(
            textDirection: AppLanguageService.isRtl(locale)
                ? TextDirection.rtl
                : TextDirection.ltr,
            child: Stack(
              fit: StackFit.expand,
              children: [
                child ?? const SizedBox.shrink(),
                ValueListenableBuilder<String?>(
                  valueListenable: _runtimeErrorNotice,
                  builder: (context, message, _) => message == null
                      ? const SizedBox.shrink()
                      : Positioned(
                          top: 4,
                          left: 8,
                          right: 8,
                          child: SafeArea(
                            bottom: false,
                            child: IgnorePointer(
                              child: Material(
                                color: const Color(0xFF351D27),
                                borderRadius: BorderRadius.circular(10),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                  child: Text(
                                    'UI_RENDER_ERROR: $message',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(color: Colors.white, fontSize: 11),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                ),
              ],
            ),
          ),
          theme: ThemeData(
            fontFamily: _platformSystemFontFamily(),
            fontFamilyFallback: const [
              'Noto Sans Arabic',
              'Noto Naskh Arabic',
              'Tahoma',
              'Arial',
            ],
            colorScheme: ColorScheme.fromSeed(
              seedColor: const Color(0xFF168CFF),
              brightness: Brightness.light,
            ).copyWith(
              secondary: const Color(0xFF8B5CF6),
              tertiary: const Color(0xFFEC4899),
              surface: const Color(0xFFF7FAFF),
            ),
            scaffoldBackgroundColor: const Color(0xFFF4F7FB),
            appBarTheme: const AppBarTheme(
              backgroundColor: Color(0xE6F7FAFF),
              surfaceTintColor: Colors.transparent,
              elevation: 0,
              centerTitle: false,
            ),
            cardTheme: CardThemeData(
              color: const Color(0xD9FFFFFF),
              surfaceTintColor: Colors.transparent,
              elevation: 8,
              shadowColor: const Color(0x33168CFF),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
                side: const BorderSide(color: Color(0x3356B4E9)),
              ),
            ),
            useMaterial3: true,
          ),
          darkTheme: ThemeData(
            fontFamily: _platformSystemFontFamily(),
            fontFamilyFallback: const [
              'Noto Sans Arabic',
              'Noto Naskh Arabic',
              'Tahoma',
              'Arial',
            ],
            colorScheme: ColorScheme.fromSeed(
              seedColor: const Color(0xFF168CFF),
              brightness: Brightness.dark,
            ).copyWith(
              secondary: const Color(0xFFB18CFF),
              tertiary: const Color(0xFFFF55C8),
              surface: const Color(0xFF10132E),
            ),
            scaffoldBackgroundColor: const Color(0xFF05051F),
            appBarTheme: const AppBarTheme(
              backgroundColor: Color(0xE60B0B2A),
              surfaceTintColor: Colors.transparent,
              elevation: 0,
              centerTitle: false,
            ),
            cardTheme: CardThemeData(
              color: const Color(0xD9161638),
              surfaceTintColor: Colors.transparent,
              elevation: 10,
              shadowColor: const Color(0x668B5CF6),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
                side: const BorderSide(color: Color(0x558B5CF6)),
              ),
            ),
            useMaterial3: true,
          ),
          themeMode: AppThemeService.effectiveMode,
          home: const _FirebaseBootstrapScreen(),
          ),
        ),
      );
}

class _FirebaseBootstrapScreen extends StatefulWidget {
  const _FirebaseBootstrapScreen();

  @override
  State<_FirebaseBootstrapScreen> createState() =>
      _FirebaseBootstrapScreenState();
}

class _FirebaseBootstrapScreenState extends State<_FirebaseBootstrapScreen> {
  Object? _initializationError;
  bool _initializing = true;

  @override
  void initState() {
    super.initState();
    _initializeFirebase();
  }

  Future<void> _initializeFirebase() async {
    if (mounted) {
      setState(() {
        _initializing = true;
        _initializationError = null;
      });
    }

    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp(
          options: _firebaseOptionsForBuild(),
        );
      }

      try {
        if (kIsWeb) {
          const siteKey = String.fromEnvironment(
            'x_mood_APP_CHECK_WEB_SITE_KEY',
            defaultValue: '',
          );
          if (siteKey.isEmpty) {
            throw StateError(
              'x_mood_APP_CHECK_WEB_SITE_KEY is required for Web App Check.',
            );
          }
          await FirebaseAppCheck.instance.activate(
            webProvider: ReCaptchaEnterpriseProvider(siteKey),
          );
        } else {
          await FirebaseAppCheck.instance.activate(
            androidProvider: kReleaseMode
                ? AndroidProvider.playIntegrity
                : AndroidProvider.debug,
            appleProvider: kReleaseMode
                ? AppleProvider.appAttestWithDeviceCheckFallback
                : AppleProvider.debug,
          );
        }
      } catch (appCheckError) {
        // App Check provider activation is distinct from Firebase initialization.
        // Enforced backend services still require a valid App Check token.
        debugPrint(
          'X-MOOD App Check activation did not complete; '
          'Firebase bootstrap remains available (${appCheckError.runtimeType}).',
        );
      }
      if (!mounted) return;
      setState(() => _initializing = false);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _initializationError = error;
        _initializing = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_initializing) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const PlatformBrandLockup(),
              const SizedBox(height: 20),
              const CircularProgressIndicator(),
              const SizedBox(height: 16),
              Text(AppLanguageService.tr(ar: 'جارٍ تهيئة خدمات X-MOOD PLATFORM بأمان...', en: 'Securely initializing X-MOOD PLATFORM services...', es: 'Inicializando de forma segura los servicios de X-MOOD PLATFORM...', fr: 'Initialisation sécurisée des services X-MOOD PLATFORM...')),
            ],
          ),
        ),
      );
    }

    if (_initializationError != null) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const PlatformBrandLockup(),
                  const SizedBox(height: 20),
                  const Icon(Icons.cloud_off_outlined, size: 56),
                  const SizedBox(height: 16),
                  Text(
                    AppLanguageService.tr(ar: 'تعذر الاتصال بخدمات المنصة وتهيئتها. لم يتم فتح تسجيل الدخول حتى لا تتعطل العمليات أو تُعرض بيانات غير موثوقة.', en: 'The platform services could not be reached or initialized. Sign-in remains unavailable to prevent interrupted operations or untrusted data from being shown.', es: 'No se pudo conectar ni inicializar los servicios de la plataforma. El inicio de sesión permanece deshabilitado para evitar operaciones interrumpidas o datos no fiables.', fr: 'Impossible de joindre ou d’initialiser les services de la plateforme. La connexion reste indisponible afin d’éviter toute interruption des opérations ou l’affichage de données non fiables.'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    AppLanguageService.tr(ar: 'تحقق من إعداد Firebase واتصال الإنترنت، ثم أعد المحاولة. لا تشارك مفاتيح خاصة أو كلمات مرور.', en: 'Check the Firebase configuration and your internet connection, then try again. Do not share private keys or passwords.', es: 'Comprueba la configuración de Firebase y tu conexión a Internet y vuelve a intentarlo. No compartas claves privadas ni contraseñas.', fr: 'Vérifiez la configuration Firebase et votre connexion Internet, puis réessayez. Ne partagez ni clés privées ni mots de passe.'),
                    textAlign: TextAlign.center,
                  ),
                  if (_initializationError != null) ...[
                    const SizedBox(height: 10),
                    SelectableText(
                      'Firebase initialization diagnostic: ${_safeRuntimeErrorMessage(_initializationError!)}',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                  const SizedBox(height: 20),
                  FilledButton.icon(
                    onPressed: _initializeFirebase,
                    icon: const Icon(Icons.refresh),
                    label: Text(AppLanguageService.tr(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return AuthGate();
  }
}
