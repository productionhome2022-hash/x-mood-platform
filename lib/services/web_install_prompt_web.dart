import 'dart:js_interop';

@JS('window.XMoodInstall')
external JSObject? get _installApiObject;

@JS()
extension type _InstallApi(JSObject _) implements JSObject {
  external JSPromise<JSString> requestInstall();
  external void openPwa();
}

Future<String> requestInstall() async {
  final apiObject = _installApiObject;
  if (apiObject == null) return 'desktop-menu';
  final result = await _InstallApi(apiObject).requestInstall().toDart;
  return result.toDart;
}

Future<void> openPwa() async {
  final apiObject = _installApiObject;
  if (apiObject != null) {
    _InstallApi(apiObject).openPwa();
  }
}
