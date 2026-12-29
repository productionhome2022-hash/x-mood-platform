import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../services/app_language_service.dart';

/// The verified server-owned enrollment ceremony is not available in this
/// release. Status is diagnostic only; there is no local enrollment fallback.
class MemberTotpStatusCard extends StatefulWidget {
  const MemberTotpStatusCard({super.key, this.registration = false});
  final bool registration;

  @override
  State<MemberTotpStatusCard> createState() => _MemberTotpStatusCardState();
}

class _MemberTotpStatusCardState extends State<MemberTotpStatusCard> {
  late Future<void> _status;

  @override
  void initState() {
    super.initState();
    _status = _loadStatus();
  }

  Future<void> _loadStatus() async {
    try {
      await FirebaseFunctions.instance.httpsCallable('getMemberTotpStatus').call();
    } catch (_) {
      // A transport failure must not open enrollment or create membership.
    }
  }

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: FutureBuilder<void>(
        future: _status,
        builder: (context, snapshot) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(AppLanguageService.tr(ar: 'المصادقة متعددة العوامل (TOTP)', en: 'Multi-factor authentication (TOTP)', es: 'Autenticación multifactor (TOTP)', fr: 'Authentification multifacteur (TOTP)'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            if (snapshot.connectionState == ConnectionState.waiting) const LinearProgressIndicator(),
            Text(AppLanguageService.tr(
              ar: 'إعداد العامل المستقل غير متاح حتى اكتمال التحقق الخادمي واعتماد المزود. لا يُنشأ سر أو رمز، ولا يُمنح إذن دخول.',
              en: 'Independent factor enrollment is unavailable until server verification and provider acceptance are complete. No secret, code or access grant is generated.',
              es: 'La inscripción del factor independiente no está disponible hasta completar la verificación del servidor y aprobar el proveedor. No se genera ningún secreto, código ni permiso.',
              fr: 'L’enrôlement d’un facteur indépendant est indisponible jusqu’à la vérification serveur et l’acceptation du fournisseur. Aucun secret, code ou droit d’accès n’est créé.',
            )),
            if (widget.registration) Text(AppLanguageService.tr(ar: 'استكمال العضوية الجديدة معلق حتى التحقق من الجهاز والهوية.', en: 'New membership completion awaits trusted-device and identity verification.', es: 'La nueva membresía queda pendiente de verificar el dispositivo y la identidad.', fr: 'La nouvelle adhésion attend la vérification de l’appareil et de l’identité.')),
            const SizedBox(height: 8),
            OutlinedButton(onPressed: null, child: Text(AppLanguageService.tr(ar: 'إعداد TOTP — غير متاح', en: 'Set up TOTP — unavailable', es: 'Configurar TOTP — no disponible', fr: 'Configurer TOTP — indisponible'))),
          ],
        ),
      ),
    ),
  );
}
