import 'package:flutter/material.dart';

import '../services/auth_service.dart';
import '../services/app_language_service.dart';
import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';

/// The verified pre-MFA owner admission and provider-capability flow are not
/// available in this release. No local claim, account email, password, code,
/// authenticator URI or factor list can authorize enrollment. Keep this entry
/// closed instead of generating an unbound secret or invoking a provider.
class OwnerMfaEnrollmentScreen extends StatelessWidget {
  const OwnerMfaEnrollmentScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(automaticallyImplyLeading: false, title: const Text('Super Owner')),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560),
        child: ListView(
          padding: const EdgeInsets.all(24),
          shrinkWrap: true,
          children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
            const PlatformBrandLockup(compact: true),
            const Icon(Icons.lock_outline, size: 64),
            const SizedBox(height: 16),
            Text(AppLanguageService.tr(
              ar: 'تأمين حساب المالك غير متاح حتى اكتمال التحقق الخادمي واعتماد مزود المصادقة. لم يتم إنشاء سر أو إرسال رمز أو فتح لوحة التحكم.',
              en: 'Owner enrollment is unavailable until server identity verification and authentication-provider approval are complete. No secret or code was generated and the dashboard remains locked.',
              es: 'La inscripción del propietario no está disponible hasta completar la verificación del servidor y aprobar el proveedor de autenticación. No se ha generado ningún secreto ni código y el panel permanece bloqueado.',
              fr: 'L’enrôlement du propriétaire reste indisponible jusqu’à la vérification serveur et l’approbation du fournisseur d’authentification. Aucun secret ni code n’a été généré et le tableau de bord reste verrouillé.',
            ), textAlign: TextAlign.center),
            const SizedBox(height: 24),
            TextButton(onPressed: () => AuthService().signOut(), child: Text(AppLanguageService.tr(ar: 'تسجيل الخروج', en: 'Sign out', es: 'Cerrar sesión', fr: 'Se déconnecter'))),
          ],
        ),
      ),
    ),
  );
}
