import 'dart:async';
import 'dart:js_interop';

@JS('window.xMoodRequestInstall')
external JSPromise<JSString> _requestInstall();
@JS('window.xMoodOpenPwa')
external void _openPwa();
@JS('window.xMoodHasInstallPrompt')
external JSBoolean _hasInstallPrompt();
@JS('window.xMoodIsInstalled')
external JSPromise<JSBoolean> _isInstalled();
@JS('window.addEventListener')
external void _addWindowEventListener(JSString type, JSFunction listener);

final StreamController<void> _installStateChanges = StreamController<void>.broadcast();
bool _installStateListenerReady = false;

void _onInstallStateChanged(JSAny? _) {
  _installStateChanges.add(null);
}

final JSFunction _installStateListener = _onInstallStateChanged.toJS;

void _ensureInstallStateListener() {
  if (_installStateListenerReady) return;
  _installStateListenerReady = true;
  _addWindowEventListener('x-mood-install-state-change'.toJS, _installStateListener);
}

bool get installPromptAvailable {
  _ensureInstallStateListener();
  return _hasInstallPrompt().toDart;
}

Stream<void> get installStateChanges {
  _ensureInstallStateListener();
  return _installStateChanges.stream;
}

Future<bool> isInstalled() async {
  _ensureInstallStateListener();
  final result = await _isInstalled().toDart;
  return result.toDart;
}

Future<String> requestInstall() async {
  final result = await _requestInstall().toDart;
  return result.toDart;
}

Future<void> openPwa() async {
  _openPwa();
}
