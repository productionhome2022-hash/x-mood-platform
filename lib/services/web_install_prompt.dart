import 'web_install_prompt_stub.dart'
    if (dart.library.html) 'web_install_prompt_web.dart' as implementation;

Future<String> requestInstall() => implementation.requestInstall();
Future<void> openPwa() => implementation.openPwa();
bool get installPromptAvailable => implementation.installPromptAvailable;
Stream<void> get installStateChanges => implementation.installStateChanges;
Future<bool> isInstalled() => implementation.isInstalled();
