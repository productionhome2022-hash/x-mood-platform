import '../widgets/language_switcher_button.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';

import '../services/app_language_service.dart';
import 'coin_purchase_screen.dart';
import 'member_gift_history_screen.dart';
import 'gift_coins_screen.dart';

String _walletText({required String ar, required String en, required String es, required String fr}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Read-only wallet history. All balance changes are performed by trusted
/// Cloud Functions; this screen only reads the member-scoped immutable ledger.
class WalletScreen extends StatelessWidget {
  const WalletScreen({super.key, required this.userId});

  final String userId;

  String _dateLabel(dynamic value) {
    if (value is! Timestamp) return _walletText(ar: 'وقت العملية غير متاح', en: 'Transaction time unavailable', es: 'Hora de la operación no disponible', fr: 'Heure de transaction indisponible');
    final date = value.toDate().toLocal();
    String two(int part) => part.toString().padLeft(2, '0');
    return '${date.year}-${two(date.month)}-${two(date.day)} ${two(date.hour)}:${two(date.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final ledger = FirebaseFirestore.instance
        .collection('users')
        .doc(userId)
        .collection('walletLedger')
        .orderBy('createdAt', descending: true);

    return Scaffold(
      appBar: AppBar(title: Text(_walletText(ar: 'محفظتي وسجل العمليات', en: 'My wallet and transaction history', es: 'Mi cartera e historial de operaciones', fr: 'Mon portefeuille et l’historique des transactions')), actions: [
        IconButton(
          tooltip: _walletText(ar: 'إهداء BetaCoins', en: 'Gift BetaCoins', es: 'Regalar BetaCoins', fr: 'Offrir des BetaCoins'),
          icon: const Icon(Icons.card_giftcard),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => const GiftCoinsScreen(),
          )),
        ),
        IconButton(
          tooltip: _walletText(ar: 'سجل الهدايا المستلمة', en: 'Received gifts history', es: 'Historial de regalos recibidos', fr: 'Historique des cadeaux reçus'),
          icon: const Icon(Icons.card_giftcard_outlined),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => const MemberGiftHistoryScreen(),
          )),
        ),
        IconButton(tooltip: _walletText(ar: 'طلب شراء BetaCoins', en: 'Request BetaCoins purchase', es: 'Solicitar compra de BetaCoins', fr: 'Demander l’achat de BetaCoins'), icon: const Icon(Icons.add_card),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => const CoinPurchaseScreen(),
          ))),
      ]),
      body: Column(
        children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
          StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
            stream: FirebaseFirestore.instance.collection('users').doc(userId).snapshots(),
            builder: (context, balanceSnapshot) {
              final balance = balanceSnapshot.data?.data()?['coins'];
              final coins = balance is num ? balance.toInt() : null;
              return Card(
                margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined, size: 32),
                  title: Text(_walletText(ar: 'رصيدك الحالي', en: 'Current balance', es: 'Saldo actual', fr: 'Solde actuel')),
                  subtitle: Text(coins == null ? _walletText(ar: 'الرصيد غير متاح حالياً', en: 'Balance currently unavailable', es: 'Saldo no disponible actualmente', fr: 'Solde actuellement indisponible') : '$coins ${_walletText(ar: 'بيتاكوينز', en: 'BetaCoins', es: 'BetaCoins', fr: 'BetaCoins')}'),
                  trailing: const Icon(Icons.monetization_on_outlined),
                ),
              );
            },
          ),
          Expanded(
            child: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
              stream: ledger.snapshots(),
              builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  _walletText(ar: 'تعذر تحميل سجل المحفظة. تحقق من اتصالك ثم أعد المحاولة.', en: 'Could not load wallet history. Check your connection and try again.', es: 'No se pudo cargar el historial de la cartera. Comprueba tu conexión e inténtalo de nuevo.', fr: 'Impossible de charger l’historique du portefeuille. Vérifiez votre connexion et réessayez.'),
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          final documents = snapshot.data?.docs ?? const [];
          if (documents.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.account_balance_wallet_outlined, size: 52),
                    SizedBox(height: 12),
                    Text(_walletText(ar: 'لا توجد عمليات مسجلة في محفظتك حتى الآن.', en: 'No transactions have been recorded in your wallet yet.', es: 'Todavía no hay operaciones registradas en tu cartera.', fr: 'Aucune transaction n’a encore été enregistrée dans votre portefeuille.')),
                  ],
                ),
              ),
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: documents.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final data = documents[index].data();
              final type = data['type'] as String? ?? 'wallet_activity';
              final sent = data['direction'] == 'debit';
              final amount = (data['amount'] as num?)?.toInt() ?? 0;
              final fee = (data['commissionAmount'] as num?)?.toInt();
              final net = (data['recipientNetAmount'] as num?)?.toInt();
              final relatedUid = sent
                  ? data['recipientUid'] as String?
                  : data['senderUid'] as String?;
              final title = type == 'coin_transfer_sent'
                  ? _walletText(ar: 'إهداء BetaCoins صادر', en: 'BetaCoins sent', es: 'BetaCoins enviados', fr: 'BetaCoins envoyés')
                  : type == 'coin_transfer_received'
                      ? _walletText(ar: 'إهداء BetaCoins وارد', en: 'BetaCoins received', es: 'BetaCoins recibidos', fr: 'BetaCoins reçus')
                      : type == 'store_purchase'
                          ? _walletText(ar: 'شراء من متجر X-MOOD PLATFORM', en: 'Purchase from X-MOOD PLATFORM store', es: 'Compra en la tienda X-MOOD PLATFORM', fr: 'Achat dans la boutique X-MOOD PLATFORM')
                          : _walletText(ar: 'نشاط المحفظة', en: 'Wallet activity', es: 'Actividad de cartera', fr: 'Activité du portefeuille');
              // Ledger amounts are signed by the trusted backend: debits are
              // negative and credits are positive, including store purchases.
              final amountLabel = '${amount > 0 ? '+' : ''}$amount ${_walletText(ar: 'بيتاكوينز', en: 'BetaCoins', es: 'BetaCoins', fr: 'BetaCoins')}';
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            sent ? Icons.call_made : Icons.call_received,
                            color: sent ? Colors.deepOrange : Colors.green,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              title,
                              style: const TextStyle(fontWeight: FontWeight.bold),
                            ),
                          ),
                          Text(
                            amountLabel,
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: sent ? Colors.deepOrange : Colors.green,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (fee != null) Text(_walletText(ar: 'عمولة المنصة: $fee بيتاكوينز', en: 'Platform commission: $fee BetaCoins', es: 'Comisión de la plataforma: $fee BetaCoins', fr: 'Commission de la plateforme : $fee BetaCoins')),
                      if (net != null) Text(_walletText(ar: 'الصافي الذي وصل للمستلم: $net بيتاكوينز', en: 'Net amount received: $net BetaCoins', es: 'Importe neto recibido: $net BetaCoins', fr: 'Montant net reçu : $net BetaCoins')),
                      if (relatedUid != null)
                        SelectableText(
                          sent ? _walletText(ar: 'معرف المستلم: $relatedUid', en: 'Recipient ID: $relatedUid', es: 'ID del destinatario: $relatedUid', fr: 'ID du destinataire : $relatedUid') : _walletText(ar: 'معرف المرسل: $relatedUid', en: 'Sender ID: $relatedUid', es: 'ID del remitente: $relatedUid', fr: 'ID de l’expéditeur : $relatedUid'),
                        ),
                      if (data['itemName'] is String)
                        Text(_walletText(ar: 'العنصر: ${data['itemName']}', en: 'Item: ${data['itemName']}', es: 'Artículo: ${data['itemName']}', fr: 'Article : ${data['itemName']}')),
                      if (data['purchaseId'] is String)
                        SelectableText(
                          _walletText(ar: 'معرف الشراء: ${data['purchaseId']}', en: 'Purchase ID: ${data['purchaseId']}', es: 'ID de compra: ${data['purchaseId']}', fr: 'ID d’achat : ${data['purchaseId']}'),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      if (data['transferId'] is String)
                        SelectableText(
                          _walletText(ar: 'معرف التحويل: ${data['transferId']}', en: 'Transfer ID: ${data['transferId']}', es: 'ID de transferencia: ${data['transferId']}', fr: 'ID de transfert : ${data['transferId']}'),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      const SizedBox(height: 4),
                      Text(
                        _dateLabel(data['createdAt']),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              );
            },
          );
              },
            ),
          ),
        ],
      ),
    );
  }
}
