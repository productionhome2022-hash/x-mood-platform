import '../widgets/language_switcher_button.dart';
import '../services/app_language_service.dart';
import 'dart:async';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../services/store_purchase_intent.dart';
import 'package:flutter/material.dart';
import 'coin_purchase_screen.dart';
import 'member_gift_history_screen.dart';
import 'gift_coins_screen.dart';

String _walletText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Read-only wallet history. All balance changes are performed by trusted
/// Cloud Functions; this screen only reads the member-scoped immutable ledger.
class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key, required this.userId});

  final String userId;
  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  late final String _memberUid;
  late final StreamSubscription<User?> _authSubscription;
  Stream<DocumentSnapshot<Map<String,dynamic>>>? _balance;
  Stream<QuerySnapshot<Map<String,dynamic>>>? _ledger;
  bool _sessionInvalidated = false;
  bool get _sessionCurrent => mounted && !_sessionInvalidated &&
      widget.userId == _memberUid && FirebaseAuth.instance.currentUser?.uid == _memberUid;

  @override
  void initState() {
    super.initState();
    _memberUid = widget.userId;
    _sessionInvalidated = FirebaseAuth.instance.currentUser?.uid != _memberUid;
    _authSubscription = FirebaseAuth.instance.authStateChanges().listen(
      (user) {
        if (user?.uid != _memberUid && mounted) {
          setState(() => _sessionInvalidated = true);
        }
      },
      onError: (Object _) {
        if (mounted) setState(() => _sessionInvalidated = true);
      },
    );
    if (_sessionCurrent) {
      final ownRecord = FirebaseFirestore.instance.collection('users').doc(_memberUid);
      _balance = ownRecord.snapshots(includeMetadataChanges: true);
      _ledger = ownRecord.collection('walletLedger')
          .orderBy('createdAt', descending: true)
          .snapshots(includeMetadataChanges: true);
    }
  }

  @override
  void didUpdateWidget(covariant WalletScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.userId != _memberUid) _sessionInvalidated = true;
  }

  @override
  void dispose() {
    unawaited(_authSubscription.cancel());
    super.dispose();
  }

  void _open(Widget page) {
    if (_sessionCurrent) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
    }
  }

  String _dateLabel(dynamic value) {
    if (value is! Timestamp) return _walletText(ar: 'وقت العملية غير متاح', en: 'Transaction time unavailable', es: 'Hora de la operación no disponible', fr: 'Heure de transaction indisponible');
    final date = value.toDate().toLocal();
    String two(int part) => part.toString().padLeft(2, '0');
    return '${date.year}-${two(date.month)}-${two(date.day)} ${two(date.hour)}:${two(date.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    if (!_sessionCurrent) return Scaffold(body: Center(child: Text(
      _walletText(ar: 'انتهت جلسة المحفظة. أعد فتحها بعد تسجيل الدخول.', en: 'The wallet session has ended. Reopen it after signing in.', es: 'La sesión de la cartera ha terminado. Vuelve a abrirla después de iniciar sesión.', fr: 'La session du portefeuille est terminée. Rouvrez-le après connexion.'),
      textAlign: TextAlign.center,
    )));

    return Scaffold(
      appBar: AppBar(title: Text(_walletText(ar: 'محفظتي وسجل العمليات', en: 'My wallet and transaction history', es: 'Mi cartera e historial de transacciones', fr: 'Mon portefeuille et historique des transactions')), actions: [
        IconButton(
          tooltip: _walletText(ar: 'إهداء BetaCoins', en: 'Gift BetaCoins', es: 'Regalar BetaCoins', fr: 'Offrir des BetaCoins'),
          icon: const Icon(Icons.card_giftcard),
          onPressed: () => _open(const GiftCoinsScreen()),
        ),
        IconButton(
          tooltip: _walletText(ar: 'سجل الهدايا المستلمة', en: 'Received gifts history', es: 'Historial de regalos recibidos', fr: 'Historique des cadeaux reçus'),
          icon: const Icon(Icons.card_giftcard_outlined),
          onPressed: () => _open(const MemberGiftHistoryScreen()),
        ),
        IconButton(tooltip: _walletText(ar: 'طلب شراء BetaCoins', en: 'Request BetaCoins purchase', es: 'Solicitar compra de BetaCoins', fr: 'Demander l’achat de BetaCoins'), icon: const Icon(Icons.add_card),
          onPressed: () => _open(const CoinPurchaseScreen())),
      ]),
      body: Column(
        children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
          StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
            stream: _balance,
            builder: (context, balanceSnapshot) {
              if (!_sessionCurrent) return const SizedBox.shrink();
              final record = balanceSnapshot.data;
              final confirmed = !balanceSnapshot.hasError && record != null &&
                  !record.metadata.isFromCache && !record.metadata.hasPendingWrites;
              final coins = confirmed
                  ? StorePurchaseIntent.exactInteger(record?.data()?['coins'], min: 0) : null;
              return Card(
                margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined, size: 32),
                  title: Text(_walletText(ar: 'رصيدك الحالي', en: 'Current balance', es: 'Saldo actual', fr: 'Solde actuel')),
                  subtitle: Text(coins == null ? _walletText(ar: 'الرصيد غير متاح حالياً', en: 'Balance currently unavailable', es: 'Saldo no disponible actualmente', fr: 'Solde actuellement indisponible') : '$coins BetaCoins'),
                  trailing: const Icon(Icons.monetization_on_outlined),
                ),
              );
            },
          ),
          Expanded(
            child: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
              stream: _ledger,
              builder: (context, snapshot) {
          if (!_sessionCurrent) return const SizedBox.shrink();
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  _walletText(ar: 'تعذر تحميل سجل المحفظة. تحقق من اتصالك ثم أعد المحاولة.', en: 'Could not load wallet history.', es: 'No se pudo cargar el historial de la cartera.', fr: 'Impossible de charger l’historique du portefeuille.'),
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          final confirmed = snapshot.data;
          if (confirmed == null || confirmed.metadata.isFromCache ||
              confirmed.metadata.hasPendingWrites) {
            return Center(child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text(_walletText(ar: 'بانتظار التحقق من سجل المحفظة عبر الخادم.', en: 'Waiting for verified wallet history from the server.', es: 'Esperando el historial de la cartera verificado por el servidor.', fr: 'En attente de l’historique du portefeuille vérifié par le serveur.'), textAlign: TextAlign.center),
            ));
          }
          final documents = confirmed.docs;
          if (documents.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.account_balance_wallet_outlined, size: 52),
                    SizedBox(height: 12),
                    Text(_walletText(ar: 'لا توجد عمليات مسجلة في محفظتك حتى الآن.', en: 'No transactions have been recorded in your wallet yet.', es: 'Todavía no hay transacciones registradas en tu cartera.', fr: 'Aucune transaction n’a encore été enregistrée dans votre portefeuille.')),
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
              final amount = StorePurchaseIntent.exactInteger(data['amount'], min: -9007199254740991);
              if (amount == null || amount == 0 ||
                  (data['direction'] != 'debit' && data['direction'] != 'credit') ||
                  (sent && amount > 0) || (!sent && amount < 0)) {
                return Card(child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Text(_walletText(ar: 'تعذر التحقق من قيمة قيد المحفظة.', en: 'Wallet entry amount could not be verified.', es: 'No se pudo verificar el importe del asiento.', fr: 'Impossible de vérifier le montant de l’écriture.')),
                ));
              }
              final fee = StorePurchaseIntent.exactInteger(data['commissionAmount'], min: 0);
              final net = StorePurchaseIntent.exactInteger(data['recipientNetAmount'], min: 0);
              final relatedUid = sent
                  ? data['recipientUid'] as String?
                  : data['senderUid'] as String?;
              final title = type == 'coin_transfer_sent'
                  ? _walletText(ar: 'إهداء BetaCoins صادر', en: 'BetaCoins sent', es: 'BetaCoins enviados', fr: 'BetaCoins envoyés')
                  : type == 'coin_transfer_received'
                      ? _walletText(ar: 'إهداء BetaCoins وارد', en: 'BetaCoins received', es: 'BetaCoins recibidos', fr: 'BetaCoins reçus')
                      : type == 'store_purchase'
                          ? _walletText(ar: 'شراء من متجر X-MOOD PLATFORM', en: 'Purchase from X-MOOD PLATFORM store', es: 'Compra en la tienda X-MOOD PLATFORM', fr: 'Achat dans la boutique X-MOOD PLATFORM')
                          : _walletText(ar: 'نشاط المحفظة', en: 'Wallet activity', es: 'Actividad de la cartera', fr: 'Activité du portefeuille');
              // Ledger amounts are signed by the trusted backend: debits are
              // negative and credits are positive, including store purchases.
              final amountLabel = '${amount > 0 ? '+' : ''}$amount BetaCoins';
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
                      if (fee != null) Text('${_walletText(ar: 'عمولة المنصة:', en: 'Platform commission:', es: 'Comisión de la plataforma:', fr: 'Commission de la plateforme :')} $fee BetaCoins'),
                      if (net != null) Text('${_walletText(ar: 'الصافي الذي وصل للمستلم:', en: 'Net amount received:', es: 'Importe neto recibido:', fr: 'Montant net reçu :')} $net BetaCoins'),
                      if (relatedUid != null)
                        SelectableText(
                          sent ? '${_walletText(ar: 'معرف المستلم:', en: 'Recipient ID:', es: 'ID del destinatario:', fr: 'ID du destinataire :')} $relatedUid' : '${_walletText(ar: 'معرف المرسل:', en: 'Sender ID:', es: 'ID del remitente:', fr: 'ID de l’expéditeur :')} $relatedUid',
                        ),
                      if (data['itemName'] is String)
                        Text('${_walletText(ar: 'العنصر:', en: 'Item:', es: 'Artículo:', fr: 'Article :')} ${data['itemName']}'),
                      if (data['purchaseId'] is String)
                        SelectableText(
                          '${_walletText(ar: 'معرف الشراء:', en: 'Purchase ID:', es: 'ID de compra:', fr: 'ID d’achat :')} ${data['purchaseId']}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      if (data['transferId'] is String)
                        SelectableText(
                          '${_walletText(ar: 'معرف التحويل:', en: 'Transfer ID:', es: 'ID de transferencia:', fr: 'ID de transfert :')} ${data['transferId']}',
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
