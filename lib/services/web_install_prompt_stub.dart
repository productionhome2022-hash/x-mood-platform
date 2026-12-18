import 'dart:async';

Future<String> requestInstall() async => 'desktop-menu';
Future<void> openPwa() async {}
bool get installPromptAvailable => false;
Stream<void> get installStateChanges => const Stream<void>.empty();
Future<bool> isInstalled() async => false;
