import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import '../services/store_purchase_intent.dart';

String _text(String ar, String en, String es, String fr) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Existing store recovery presentation. The callback never mints a fresh
/// order: ShopScreen must recheck the account and reuse the saved confirmation.
class StorePurchaseRecoveryNotice extends StatelessWidget {
  const StorePurchaseRecoveryNotice({
    super.key,
    required this.ready,
    required this.busy,
    required this.pending,
    required this.onReload,
    required this.onRetry,
  });
  final bool ready;
  final bool busy;
  final StorePurchaseIntent? pending;
  final VoidCallback onReload;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (!ready) {
      return Padding(
        padding: const EdgeInsets.all(8),
        child: OutlinedButton.icon(
          key: const ValueKey('store-purchase-journal-reload'),
          onPressed: busy ? null : onReload,
          icon: const Icon(Icons.refresh),
          label: Text(_text('تحقق من حالة طلبات الشراء السابقة', 'Check previous purchase requests', 'Verificar solicitudes de compra anteriores', 'Vérifier les demandes d’achat précédentes')),
        ),
      );
    }
    final intent = pending;
    if (intent == null) return const SizedBox.shrink();
    final name = intent.name;
    final price = intent.priceCoins;
    return Card(
      margin: const EdgeInsets.all(8),
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(_text('طلب شراء يحتاج التحقق: $name، $price BetaCoins', 'Purchase awaiting verification: $name, $price BetaCoins', 'Compra pendiente de verificación: $name, $price BetaCoins', 'Achat à vérifier : $name, $price BetaCoins'), maxLines: 3, overflow: TextOverflow.ellipsis),
            OutlinedButton(
              key: const ValueKey('store-purchase-retry-original'),
              onPressed: busy ? null : onRetry,
              child: Text(_text('متابعة الطلب نفسه', 'Retry the same request', 'Reintentar la misma solicitud', 'Réessayer la même demande')),
            ),
          ],
        ),
      ),
    );
  }
}
