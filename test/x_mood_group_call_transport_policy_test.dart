import 'package:flutter_test/flutter_test.dart';
import 'package:x_mood_platform/screens/x_mood_call_screen.dart';

void main() {
  group('platform-owned group call transport policy', () {
    test('room calls require the platform SFU transport', () {
      expect(x_moodGroupCallsRequireSfu('room'), isTrue);
    });

    test('eligible one-to-one calls do not require group SFU routing', () {
      expect(x_moodGroupCallsRequireSfu('direct'), isFalse);
      expect(x_moodGroupCallsRequireSfu('private'), isFalse);
    });
  });
}
