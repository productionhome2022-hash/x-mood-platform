import 'dart:js_interop';

@JS('window.xMoodRequestInstall')
external JSPromise<JSString> _requestInstall();

@JS('window.xMoodOpenPwa')
external void _openPwa();

Future<String> requestInstall() async {
  final result = await _requestInstall().toDart;
  return result.toDart;
}

Future<void> openPwa() async {
  _openPwa();
}
