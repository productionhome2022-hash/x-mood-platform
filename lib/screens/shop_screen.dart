import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';
import '../services/app_language_service.dart';
import 'dart:async';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/store_purchase_intent.dart';
import '../widgets/store_purchase_recovery_notice.dart';
import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import 'member_entitlement_history_screen.dart';


String _shopText({
  required String ar,
  required String en,
  required String es,
  required String fr,
}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key, required this.userId});
  final String userId;

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  late Future<List<Map<String, dynamic>>> _catalogFuture;
  String? _purchasingItemId;
  String _selectedStore = 'all';
  late final String _memberUid;
  late final StreamSubscription<User?> _authSubscription;
  bool _sessionInvalidated = false;
  bool _pendingReady = false;
  bool _loadingPending = false;
  StorePurchaseIntent? _pendingPurchase;
  bool get _sessionCurrent => mounted && !_sessionInvalidated &&
      widget.userId == _memberUid &&
      FirebaseAuth.instance.currentUser?.uid == _memberUid;
  bool get _mayPurchase => _sessionCurrent && _pendingReady &&
      _pendingPurchase == null && _purchasingItemId == null;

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
    _catalogFuture = _sessionCurrent
        ? _loadCatalog() : Future.value(const <Map<String, dynamic>>[]);
    if (_sessionCurrent) unawaited(_restorePendingPurchase());
  }

  @override
  void didUpdateWidget(covariant ShopScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.userId != _memberUid) _sessionInvalidated = true;
  }

  @override
  void dispose() {
    unawaited(_authSubscription.cancel());
    super.dispose();
  }

  Future<void> _restorePendingPurchase() async {
    if (!_sessionCurrent || _loadingPending) return;
    setState(() { _pendingReady = false; _loadingPending = true; });
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.reload();
      if (!_sessionCurrent) return;
      final raw = preferences.getString(StorePurchaseIntent.keyFor(_memberUid));
      final pending = raw == null ? null : StorePurchaseIntent.decode(raw, _memberUid);
      setState(() {
        _pendingPurchase = pending;
        _pendingReady = true;
      });
    } catch (_) {
      // A damaged or inaccessible pending journal is not an empty journal.
      if (_sessionCurrent) setState(() => _pendingReady = false);
    } finally {
      if (mounted) setState(() => _loadingPending = false);
    }
  }

  Future<List<Map<String, dynamic>>> _loadCatalog() async {
    if (!_sessionCurrent) throw StateError('STORE_SESSION_CHANGED');
    final response = await FirebaseFunctions.instance
        .httpsCallable('getStoreCatalog')
        .call();
    if (!_sessionCurrent) throw StateError('STORE_SESSION_CHANGED');
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['items'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }

  void _refresh() {
    if (_sessionCurrent) setState(() => _catalogFuture = _loadCatalog());
  }

  Future<bool> _confirmPurchase(StorePurchaseIntent intent, {required bool retry}) async {
    final name = intent.name;
    final price = intent.priceCoins;
    final duration = intent.durationDays;
    final version = intent.catalogVersion;
    return await showDialog<bool>(
      context: context,
      useRootNavigator: false,
      builder: (dialogContext) => AlertDialog(
        title: Text(retry
            ? _shopText(ar: 'متابعة طلب الشراء نفسه', en: 'Retry the same purchase', es: 'Reintentar la misma compra', fr: 'Réessayer le même achat')
            : _shopText(ar: 'تأكيد شراء العنصر', en: 'Confirm item purchase', es: 'Confirmar compra del artículo', fr: 'Confirmer l’achat de l’article')),
        content: SingleChildScrollView(child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
            Text(_shopText(ar: 'سيتم خصم $price BetaCoins من محفظتك مقابل "$name"، ومنح الاستحقاق عبر الخادم.', en: '$price BetaCoins will be deducted from your wallet for "$name" and the entitlement will be granted by the server.', es: 'Se descontarán $price BetaCoins de tu cartera por "$name" y el servidor concederá el beneficio.', fr: '$price BetaCoins seront déduits de votre portefeuille pour "$name" et le droit sera accordé par le serveur.')),
            Text(duration == null
                ? _shopText(ar: 'المدة: غير محددة بانتهاء زمني', en: 'Duration: no time-based expiry', es: 'Duración: sin caducidad temporal', fr: 'Durée : aucune expiration temporelle')
                : _shopText(ar: 'المدة: $duration يوماً', en: 'Duration: $duration days', es: 'Duración: $duration días', fr: 'Durée : $duration jours')),
            Text(_shopText(ar: 'نسخة الكتالوج: $version، الكمية: 1', en: 'Catalog version: $version, quantity: 1', es: 'Versión del catálogo: $version, cantidad: 1', fr: 'Version du catalogue : $version, quantité : 1')),
            if (retry) Text(_shopText(ar: 'نعيد إرسال الطلب الأصلي دون إنشاء طلب أو خصم مكرر. إذا لم يكن الخادم قد نفذه، سيعيد التحقق من الشروط المؤكدة.', en: 'The original request will be reused, not a new order. If it has not executed, the server will recheck the confirmed terms.', es: 'Se reutilizará la solicitud original, no un pedido nuevo. Si no se ejecutó, el servidor verificará las condiciones confirmadas.', fr: 'La demande d’origine sera réutilisée, sans nouvelle commande. Si elle n’a pas été exécutée, le serveur revérifiera les conditions confirmées.')),
          ],
        )),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: Text(_shopText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: Text(_shopText(ar: 'تأكيد الشراء', en: 'Confirm purchase', es: 'Confirmar compra', fr: 'Confirmer l’achat')),
          ),
        ],
      ),
    ) == true;
  }

  Future<void> _purchase(Map<String, dynamic> item) async {
    if (!_mayPurchase) return;
    final intent = StorePurchaseIntent.fromCatalog(
      memberUid: _memberUid, item: item, requestId: const Uuid().v4(),
    );
    if (intent == null) return;
    // Lock before the first await/dialog, not after confirmation.
    setState(() => _purchasingItemId = intent.itemId);
    try {
      if (!await _confirmPurchase(intent, retry: false) || !_sessionCurrent) return;
      final preferences = await SharedPreferences.getInstance();
      await preferences.reload();
      if (!_sessionCurrent) return;
      final existing = preferences.getString(intent.storageKey);
      if (existing != null) {
        final pending = StorePurchaseIntent.decode(existing, _memberUid);
        setState(() => _pendingPurchase = pending);
        return;
      }
      // Persist the confirmed idempotency tuple before any network mutation.
      if (!await preferences.setString(intent.storageKey, intent.encode())) {
        throw StateError('PURCHASE_JOURNAL_WRITE_FAILED');
      }
      await preferences.reload();
      if (!_sessionCurrent) return;
      if (preferences.getString(intent.storageKey) != intent.encode()) {
        throw StateError('PURCHASE_JOURNAL_CHANGED');
      }
      setState(() => _pendingPurchase = intent);
      await _submitPending(intent, firstSubmission: true);
    } catch (_) {
      if (_sessionCurrent) await _restorePendingPurchase();
    } finally {
      if (mounted) setState(() => _purchasingItemId = null);
    }
  }

  Future<void> _retryPendingPurchase() async {
    final intent = _pendingPurchase;
    if (!_sessionCurrent || !_pendingReady || intent == null ||
        _purchasingItemId != null) return;
    setState(() => _purchasingItemId = intent.itemId);
    try {
      if (!await _confirmPurchase(intent, retry: true) || !_sessionCurrent) return;
      final preferences = await SharedPreferences.getInstance();
      await preferences.reload();
      if (!_sessionCurrent) return;
      if (preferences.getString(intent.storageKey) != intent.encode()) {
        await _restorePendingPurchase();
        return;
      }
      await _submitPending(intent, firstSubmission: false);
    } catch (_) {
      if (_sessionCurrent) await _restorePendingPurchase();
    } finally {
      if (mounted) setState(() => _purchasingItemId = null);
    }
  }

  Future<bool> _removeResolvedIntent(StorePurchaseIntent intent) async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.reload();
    if (!_sessionCurrent || preferences.getString(intent.storageKey) != intent.encode()) return false;
    if (!await preferences.remove(intent.storageKey)) return false;
    await preferences.reload();
    return _sessionCurrent && preferences.getString(intent.storageKey) == null;
  }

  Future<void> _submitPending(StorePurchaseIntent intent, {required bool firstSubmission}) async {
    if (!_sessionCurrent || _pendingPurchase?.encode() != intent.encode()) return;
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('purchaseStoreItem').call(intent.request);
      if (!_sessionCurrent) return;
      final balance = intent.confirmReceipt(response.data);
      final cleared = await _removeResolvedIntent(intent);
      if (!_sessionCurrent) return;
      if (cleared) setState(() => _pendingPurchase = null);
      final name = intent.name;
      final purchaseId = intent.expectedPurchaseId;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(
        _shopText(ar: 'تم تأكيد شراء "$name". الرصيد بعد هذه العملية: $balance BetaCoins. رقم الإيصال: $purchaseId', en: 'Purchase of "$name" was confirmed. Balance after this transaction: $balance BetaCoins. Receipt: $purchaseId', es: 'Se confirmó la compra de "$name". Saldo tras esta operación: $balance BetaCoins. Recibo: $purchaseId', fr: 'L’achat de "$name" est confirmé. Solde après cette transaction : $balance BetaCoins. Reçu : $purchaseId'),
      )));
      _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (!_sessionCurrent) return;
      // A definitive first attempt rejection can be cleared; a replay may
      // refer to an earlier committed debit and must not silently be forgotten.
      const definitiveFirstRejections = {'invalid-argument', 'permission-denied', 'not-found', 'already-exists'};
      // failed-precondition additionally covers orphan ledger/audit and
      // receipt mismatch, so it is intentionally NOT classified as safe.
      if (firstSubmission && definitiveFirstRejections.contains(error.code)) {
        if (await _removeResolvedIntent(intent) && _sessionCurrent) {
          setState(() => _pendingPurchase = null);
        }
      }
      if (!_sessionCurrent) return;
      _showUnconfirmedPurchase();
    } catch (_) {
      if (_sessionCurrent) _showUnconfirmedPurchase();
    }
  }

  void _showUnconfirmedPurchase() {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(
      _shopText(ar: 'لم يؤكد الخادم اكتمال الشراء. راجع حالة الطلب وسجل المحفظة.', en: 'The server has not confirmed the purchase. Check the request status and wallet history.', es: 'El servidor no ha confirmado la compra. Revisa la solicitud y el historial de la cartera.', fr: 'Le serveur n’a pas confirmé l’achat. Vérifiez la demande et l’historique du portefeuille.'),
    )));
  }

  Widget _pendingPurchasePanel() => StorePurchaseRecoveryNotice(
    ready: _pendingReady,
    busy: _purchasingItemId != null || _loadingPending,
    pending: _pendingPurchase,
    onReload: _restorePendingPurchase,
    onRetry: _retryPendingPurchase,
  );

  String _categoryLabel(String category) => switch (category) {
    'avatar' || 'frame' => _shopText(ar: 'إطارات الصور', en: 'Avatar frames', es: 'Marcos de avatar', fr: 'Cadres d’avatar'),
    'username_style' => _shopText(ar: 'أنماط الأسماء', en: 'Username styles', es: 'Estilos de nombre de usuario', fr: 'Styles de nom d’utilisateur'),
    'theme' => _shopText(ar: 'الثيمات والخلفيات', en: 'Themes and backgrounds', es: 'Temas y fondos', fr: 'Thèmes et arrière-plans'),
    'title' => _shopText(ar: 'متجر الألقاب', en: 'Titles', es: 'Títulos', fr: 'Titres'),
    'badge' => _shopText(ar: 'متجر الأوسمة', en: 'Badges', es: 'Insignias', fr: 'Badges'),
    'vip' => _shopText(ar: 'عضوية VIP', en: 'VIP membership', es: 'Membresía VIP', fr: 'Adhésion VIP'),
    'analytics' => _shopText(ar: 'تحليلات الملف', en: 'Profile analytics', es: 'Analíticas del perfil', fr: 'Analyses du profil'),
    'profile_layout' => _shopText(ar: 'تطوير الملف الشخصي', en: 'Profile layout', es: 'Diseño del perfil', fr: 'Mise en page du profil'),
    'boost' => _shopText(ar: 'تعزيز الظهور', en: 'Visibility boost', es: 'Impulso de visibilidad', fr: 'Boost de visibilité'),
    'greeting' => _shopText(ar: 'ترحيب الزوار', en: 'Visitor greeting', es: 'Saludo de bienvenida', fr: 'Message d’accueil'),
    'voice_call' => _shopText(ar: 'المكالمات الصوتية', en: 'Voice calls', es: 'Llamadas de voz', fr: 'Appels vocaux'),
    'video_call' => _shopText(ar: 'المكالمات المرئية', en: 'Video calls', es: 'Videollamadas', fr: 'Appels vidéo'),
    'privacy' => _shopText(ar: 'الخصوصية - قيد التجهيز', en: 'Privacy — coming soon', es: 'Privacidad — próximamente', fr: 'Confidentialité — bientôt disponible'),
    _ => _shopText(ar: 'ميزات خاصة', en: 'Special features', es: 'Funciones especiales', fr: 'Fonctionnalités spéciales'),
  };

  String _storeGroup(Map<String, dynamic> item) {
    final category = item['category'] as String? ?? 'feature';
    return switch (category) {
      'voice_call' || 'video_call' => 'features',
      'vip' => 'vip',
      'title' => 'titles',
      'badge' => 'badges',
      'privacy' => 'privacy',
      _ => 'features',
    };
  }

  String _storeGroupLabel(String group) => switch (group) {
    'all' => _shopText(ar: 'كل المتاجر', en: 'All stores', es: 'Todas las tiendas', fr: 'Toutes les boutiques'),
    'features' => _shopText(ar: 'المميزات الخاصة', en: 'Features', es: 'Funciones', fr: 'Fonctionnalités'),
    'badges' => _shopText(ar: 'الأوسمة', en: 'Badges', es: 'Insignias', fr: 'Badges'),
    'titles' => _shopText(ar: 'الألقاب', en: 'Titles', es: 'Títulos', fr: 'Titres'),
    'vip' => 'VIP',
    'privacy' => _shopText(ar: 'الخصوصية', en: 'Privacy', es: 'Privacidad', fr: 'Confidentialité'),
    _ => _shopText(ar: 'المتجر', en: 'Store', es: 'Tienda', fr: 'Boutique'),
  };

  @override
  Widget build(BuildContext context) {
    if (!_sessionCurrent) return Scaffold(body: Center(child: Text(
      _shopText(ar: 'انتهت جلسة المتجر. أعد فتح المتجر بعد تسجيل الدخول.', en: 'The store session has ended. Reopen the store after signing in.', es: 'La sesión de compras ha terminado. Vuelve a abrir la tienda tras iniciar sesión.', fr: 'La session de la boutique est terminée. Rouvrez-la après connexion.'),
      textAlign: TextAlign.center,
    )));
    return Scaffold(
      appBar: AppBar(
        title: const PlatformBrandLockup(compact: true),
        actions: [
          IconButton(
            tooltip: _shopText(ar: 'سجل الاستحقاقات المجانية', en: 'Free entitlements history', es: 'Historial de beneficios gratuitos', fr: 'Historique des avantages gratuits'),
            onPressed: () {
              if (_sessionCurrent) Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => const MemberEntitlementHistoryScreen(),
              ));
            },
            icon: const Icon(Icons.card_giftcard_outlined),
          ),
          IconButton(
            tooltip: _shopText(ar: 'تحديث الكتالوج', en: 'Refresh catalog', es: 'Actualizar catálogo', fr: 'Actualiser le catalogue'),
            onPressed: _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Column(children: [
        _pendingPurchasePanel(),
        Expanded(child: FutureBuilder<List<Map<String, dynamic>>>(
        future: _catalogFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.storefront_outlined, size: 48),
                    const SizedBox(height: 12),
                    Text(
                      _shopText(ar: 'تعذر تحميل كتالوج المتجر. لم يتم تنفيذ أي عملية شراء أو خصم.', en: 'The store catalog could not be loaded. No purchase or debit was performed.', es: 'No se pudo cargar el catálogo. No se realizó ninguna compra ni cargo.', fr: 'Impossible de charger le catalogue. Aucun achat ni débit n’a été effectué.'),
                      textAlign: TextAlign.center,
                    ),
                    TextButton(onPressed: _refresh, child: Text(_shopText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer'))),
                  ],
                ),
              ),
            );
          }

          final items = snapshot.data ?? const [];
          if (items.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.shopping_bag_outlined, size: 56),
                    SizedBox(height: 16),
                    Text(
                      _shopText(ar: 'يجري تجهيز متجر X-MOOD PLATFORM.', en: 'The X-MOOD PLATFORM store is being prepared.', es: 'La tienda de X-MOOD PLATFORM está en preparación.', fr: 'La boutique X-MOOD PLATFORM est en préparation.'),
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                    ),
                    SizedBox(height: 8),
                    Text(
                      _shopText(ar: 'ستظهر هنا العناصر التي يعتمدها مالك المنصة بعد نشر كتالوجها من الخادم.', en: 'Owner-approved items will appear here after their catalog is published by the server.', es: 'Los artículos aprobados por el propietario aparecerán aquí cuando el servidor publique el catálogo.', fr: 'Les articles approuvés par le propriétaire apparaîtront ici après la publication du catalogue par le serveur.'),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
            );
          }

          final visibleItems = _selectedStore == 'all'
              ? items
              : items.where((item) => _storeGroup(item) == _selectedStore).toList(growable: false);

          return LayoutBuilder(
            builder: (context, constraints) {
              final contentWidth = constraints.maxWidth >= 1040
                  ? 1000.0
                  : constraints.maxWidth;
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Center(
                    child: SizedBox(
                      width: contentWidth,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
              const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  'all',
                  'features',
                  'badges',
                  'titles',
                  'vip',
                  'privacy',
                ].map((group) {
                  return ChoiceChip(
                    label: Text(_storeGroupLabel(group)),
                    selected: _selectedStore == group,
                    onSelected: (selected) {
                      if (selected) setState(() => _selectedStore = group);
                    },
                  );
                }).toList(growable: false),
              ),
              const SizedBox(height: 12),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Text(
                    _shopText(ar: 'العناصر وأسعارها مصدرها كتالوج الخادم. عند إتاحة الشراء، ينفّذ الخادم خصم BetaCoins وتسجيل الإيصال وقيد المحفظة ومنح الاستحقاق في معاملة واحدة. العناصر غير الجاهزة تبقى غير قابلة للشراء.', en: 'Items and prices come from the server catalog. When purchasing is enabled, the server performs the BetaCoins debit, receipt record, wallet ledger entry and entitlement grant in one transaction. Items that are not ready remain unavailable for purchase.', es: 'Los artículos y precios proceden del catálogo del servidor. Cuando la compra está habilitada, el servidor realiza en una sola transacción el débito de BetaCoins, el registro del recibo, el asiento de cartera y la concesión del beneficio. Los artículos no preparados siguen sin poder comprarse.', fr: 'Les articles et les prix proviennent du catalogue serveur. Lorsque l’achat est activé, le serveur effectue en une seule transaction le débit de BetaCoins, l’enregistrement du reçu, l’écriture du portefeuille et l’octroi du droit. Les articles non prêts restent indisponibles à l’achat.'),
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (visibleItems.isEmpty)
                Padding(
                  padding: const EdgeInsets.all(24),
                  child: Text(
                    _shopText(ar: 'لا توجد عناصر منشورة في ${_storeGroupLabel(_selectedStore)} حالياً.', en: 'There are no items currently published in ${_storeGroupLabel(_selectedStore)}.', es: 'No hay artículos publicados actualmente en ${_storeGroupLabel(_selectedStore)}.', fr: 'Aucun article n’est actuellement publié dans ${_storeGroupLabel(_selectedStore)}.'),
                    textAlign: TextAlign.center,
                  ),
                ),
              ...visibleItems.map((item) {
                final name = item['name'] as String? ?? _shopText(ar: 'عنصر من X-MOOD PLATFORM', en: 'X-MOOD PLATFORM item', es: 'Artículo de X-MOOD PLATFORM', fr: 'Article X-MOOD PLATFORM');
                final description = item['description'] as String? ?? '';
                final category = item['category'] as String? ?? 'feature';
                final price = StorePurchaseIntent.exactInteger(item['priceCoins'], min: 1) ?? 0;
                final duration = StorePurchaseIntent.exactInteger(item['durationDays'], min: 1);
                final canPurchase = StorePurchaseIntent.hasValidCatalogTerms(item);
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(name, style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 5),
                        Text(_categoryLabel(category),
                          style: Theme.of(context).textTheme.labelMedium),
                        if (description.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Text(description),
                        ],
                        const SizedBox(height: 12),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                              const Icon(Icons.monetization_on_outlined),
                              Text(price > 0 ? '$price BetaCoins' : _shopText(ar: 'السعر والمدة يحددهما المالك', en: 'Price and duration are set by the owner', es: 'El propietario define el precio y la duración', fr: 'Le propriétaire fixe le prix et la durée')),
                              if (duration != null)
                                Text(_shopText(ar: 'المدة: $duration يوماً', en: 'Duration: $duration days', es: 'Duración: $duration días', fr: 'Durée : $duration jours')),
                            ]),
                            const SizedBox(height: 8),
                            Wrap(spacing: 8, runSpacing: 8, children: [
                              FilledButton(
                                onPressed: canPurchase && _mayPurchase
                                    ? () => _purchase(item) : null,
                                child: _purchasingItemId == item['itemId']
                                    ? const SizedBox(
                                        width: 18, height: 18,
                                        child: CircularProgressIndicator(strokeWidth: 2),
                                      )
                                    : Text(canPurchase ? _shopText(ar: 'شراء', en: 'Purchase', es: 'Comprar', fr: 'Acheter') : _shopText(ar: 'غير متاح بعد', en: 'Not available yet', es: 'Aún no disponible', fr: 'Pas encore disponible')),
                              ),
                              Text(
                                _shopText(ar: 'لإهداء هذه الميزة، افتح ملف العضو المطلوب واختر «إهداء ميزة من المتجر».', en: 'To gift this feature, open the intended member profile and choose “Gift a store feature”.', es: 'Para regalar esta función, abre el perfil del miembro y elige “Regalar una función de la tienda”.', fr: 'Pour offrir cette fonctionnalité, ouvrez le profil du membre concerné et choisissez « Offrir une fonctionnalité de la boutique ». '),
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 12),
                              ),
                            ]),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          );
        },
      )),
      ]),
    );
  }
}
