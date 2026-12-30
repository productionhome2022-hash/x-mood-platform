const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const gate = fs.readFileSync('lib/screens/auth_gate.dart', 'utf8');
const service = fs.readFileSync('lib/services/auth_service.dart', 'utf8');
test('canonical privacy status rechecks UID and actor before and after the provider read', () => {
  assert.match(gate, /user\.uid == widget\.userId/);
  assert.match(gate, /widget\.actorType == 'guest' \? user\.isAnonymous/);
  assert.match(gate, /if \(!_sessionMatches\(\)\) throw StateError\('PRIVACY_SESSION_CHANGED'\)/);
  assert.match(gate, /if \(!mounted \|\| !_sessionMatches\(\)\) \{\s*throw StateError\('PRIVACY_SESSION_CHANGED'\)/);
  assert.match(gate, /final verified = await _loadStatus\(\)/);
  assert.match(gate, /if \(!verified\) throw StateError\('PRIVACY_READBACK_NOT_VERIFIED'\)/);
  assert.doesNotMatch(gate, /_status = Future<bool>\.value\(true\)/);
});
test('owner gate and account activation fail closed for absent or changed authority', () => {
  assert.match(gate, /current\.uid != widget\.userId/);
  assert.match(gate, /snapshot\.data == true && _sessionMatches\(\)/);
  assert.match(service, /Canonical membership admission is not available/);
  assert.match(service, /Canonical guest admission is not available/);
  assert.doesNotMatch(service, /createUserWithEmailAndPassword|signInAnonymously/);
});
test('push cleanup failure cannot prevent sign-out of the current identity', () => {
  assert.match(service,/try \{\s*await PushNotificationService\(\)\.unregister\(\)\.timeout\(const Duration\(seconds: 3\)\);\s*\} catch \(_\)/);
  assert.match(service,/if \(_firebaseAuth\.currentUser\?\.uid == uid\) \{\s*await _firebaseAuth\.signOut\(\)/);
});
