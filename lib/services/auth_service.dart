import 'package:firebase_auth/firebase_firebaseAuth.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'push_notification_service.dart';

class AuthService {
  AuthService({FirebaseAuth? auth}) : _auth = auth;
  final FirebaseAuth? _auth;
  FirebaseAuth get _firebaseAuth => _auth ?? FirebaseAuth.instance;

  User? get currentUser => _firebaseAuth.currentUser;
  Stream<User?> get authStateChanges => _firebaseAuth.userChanges();

  Future<UserCredential> signInWithEmail({required String email, required String password}) =>
      _firebaseAuth.signInWithEmailAndPassword(email: email.trim(), password: password);

  Future<UserCredential> signUpWithEmail({required String email, required String password}) =>
      _firebaseAuth.createUserWithEmailAndPassword(email: email.trim(), password: password);

  Future<UserCredential> signInAsGuest() => _firebaseAuth.signInAnonymously();

  Future<UserCredential> linkGuestWithEmail({required String email, required String password}) async {
    final user = _firebaseAuth.currentUser;
    if (user == null || !user.isAnonymous) {
      throw FirebaseAuthException(code: 'not-a-guest', message: 'لا توجد جلسة ضيف قابلة للترقية.');
    }
    final credential = EmailAuthProvider.credential(email: email.trim(), password: password);
    return user.linkWithCredential(credential);
  }

  Future<void> sendEmailVerification() async {
    final user = _firebaseAuth.currentUser;
    if (user == null) {
      throw FirebaseAuthException(code: 'no-current-user', message: 'لا يوجد حساب مسجل حالياً.');
    }
    if (!user.emailVerified) await user.sendEmailVerification();
  }

  Future<void> reloadCurrentUser() async {
    await _firebaseAuth.currentUser?.reload();
  }
  Future<void> sendPasswordResetEmail(String email) =>
      _firebaseAuth.sendPasswordResetEmail(email: email.trim());
  Future<void> endGuestSession() async {
    final user = _firebaseAuth.currentUser;
    if (user == null || !user.isAnonymous) {
      throw FirebaseAuthException(
        code: 'not-a-guest',
        message: 'لا توجد جلسة ضيف نشطة لإنهائها.',
      );
    }
    // Preserve the anonymous UID so ending and reopening the app cannot reset
    // the server-side 24-hour guest cooldown by creating a fresh anonymous UID.
    await FirebaseFunctions.instance.httpsCallable('endGuestSession').call();
  }

  Future<void> signOut() async {
    // Deactivate this device's server-side FCM token before invalidating auth.
    await PushNotificationService().unregister();
    await _firebaseAuth.signOut();
  }
}
