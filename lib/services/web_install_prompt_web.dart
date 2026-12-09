import 'dart:html' as html;
import 'dart:js_util' as js_util;

Future<String> requestInstall() async {
  final api = js_util.getProperty<Object?>(html.window, 'XMoodInstall');
  if (api == null) {
    return 'Installation controls are not ready. Use your browser menu to install the app.';
  }
  final result = js_util.callMethod<Object?>(api, 'requestInstall', const []);
  if (result == null) return 'Use your browser menu to install the app.';
  return await js_util.promiseToFuture<String>(result);
}

Future<void> openPwa() async {
  final api = js_util.getProperty<Object?>(html.window, 'XMoodInstall');
  if (api != null) {
    js_util.callMethod<void>(api, 'openPwa', const []);
    return;
  }
  html.window.location.assign('${html.window.location.origin}/');
}
