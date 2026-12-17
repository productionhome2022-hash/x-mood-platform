import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_app/screens/x_mood_call_screen.dart';

void main() {
  group('x_moodGroupCallsRequireSfu', () {
    test('requires the platform SFU for rented-room group calls', () {
      expect(x_moodGroupCallsRequireSfu('room'), isTrue);
    });

    test('keeps eligible direct calls on the direct-call transport path', () {
      expect(x_moodGroupCallsRequireSfu('direct'), isFalse);
    });

    test('does not silently classify unknown scopes as group calls', () {
      expect(x_moodGroupCallsRequireSfu('unknown'), isFalse);
    });
  });
}
