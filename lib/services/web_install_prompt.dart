import 'web_install_prompt_stub.dart'
    if (dart.library.html) 'web_install_prompt_web.dart' as implementation;

Future<String> requestInstall() => implementation.requestInstall();
Future<void> openPwa() => implementation.openPwa();
