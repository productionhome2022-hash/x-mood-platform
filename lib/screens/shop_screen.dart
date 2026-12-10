import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';
import '../services/app_language_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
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

  @override
  void initState() {
    super.initState();
    _catalogFuture = _loadCatalog();
  }

  Future<List<Map<String, dynamic>>> _loadCatalog() async {
    final response = await FirebaseFunctions.instance
        .httpsCallable('getStoreCatalog')
        .call();
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['items'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }

  void _refresh() => setState(() => _catalogFuture = _loadCatalog());

  Future<void> _purchase(Map<String, dynamic> item) async {
    final itemId = item['itemId'] as String?;
    final name = item['name'] as String? ?? _shopText(ar: 'عنصر X-MOOD PLATFORM', en: 'X-MOOD PLATFORM item', es: 'Artículo de X-MOOD PLATFORM', fr: 'Article X-MOOD PLATFORM');
    final price = (item['priceCoins'] as num?)?.toInt() ?? 0;
    final catalogVersion = (item['version'] as num?)?.toInt() ?? 0;
    if (itemId == null || itemId.isEmpty || price <= 0 ||
        catalogVersion < 1 || _purchasingItemId != null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(_shopText(ar: 'تأكيد شراء العنصر', en: 'Confirm item purchase', es: 'Confirmar compra del artículo', fr: 'Confirmer l’achat de l’article')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
            Text(_shopText(ar: 'سيتم خصم $price BetaCoins من محفظتك مقابل "$name"، ومنح الاستحقاق عبر الخادم.', en: '$price BetaCoins will be deducted from your wallet for "$name" and the entitlement will be granted by the server.', es: 'Se descontarán $price BetaCoins de tu cartera por "$name" y el servidor concederá el beneficio.', fr: '$price BetaCoins seront déduits de votre portefeuille pour "$name" et le droit sera accordé par le serveur.')),
          ],
        ),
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
    );
    if (confirmed != true || !mounted) return;
    setState(() => _purchasingItemId = itemId);
    try {
      final response = await FirebaseFunctions.instance.httpsCallable('purchaseStoreItem').call({
        'itemId': itemId,
        'requestId': const Uuid().v4(),
        'expectedPriceCoins': price,
        'expectedCatalogVersion': catalogVersion,
      });
      final result = Map<String, dynamic>.from(response.data as Map);
      final purchaseId = result['purchaseId'] as String?;
      final confirmedItemId = result['itemId'] as String?;
      final balance = (result['newBalance'] as num?)?.toInt();
      if (purchaseId == null || confirmedItemId != itemId || balance == null) {
        throw StateError('STORE_PURCHASE_RECEIPT_INCOMPLETE');
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(
          _shopText(ar: 'تم تأكيد شراء "$name" ومنح استحقاقه. رصيدك الجديد: $balance BetaCoins. رقم الإيصال: $purchaseId', en: 'Purchase of "$name" was confirmed and its entitlement granted. New balance: $balance BetaCoins. Receipt: $purchaseId', es: 'Se confirmó la compra de "$name" y se concedió el beneficio. Nuevo saldo: $balance BetaCoins. Recibo: $purchaseId', fr: 'L’achat de "$name" est confirmé et le droit a été accordé. Nouveau solde : $balance BetaCoins. Reçu : $purchaseId'),
        )),
      );
      _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? _shopText(ar: 'تعذر إتمام الشراء.', en: 'Could not complete the purchase.', es: 'No se pudo completar la compra.', fr: 'Impossible de finaliser l’achat.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_shopText(ar: 'تعذر إتمام الشراء؛ لم يتم تأكيد الخصم أو الاستحقاق.', en: 'The purchase could not be completed; no debit or entitlement was confirmed.', es: 'No se pudo completar la compra; no se confirmó ningún cargo ni beneficio.', fr: 'L’achat n’a pas abouti ; aucun débit ni droit n’a été confirmé.'))),
      );
    } finally {
      if (mounted) setState(() => _purchasingItemId = null);
    }
  }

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
    return Scaffold(
      appBar: AppBar(
        title: const PlatformBrandLockup(compact: true),
        actions: [
          IconButton(
            tooltip: _shopText(ar: 'سجل الاستحقاقات المجانية', en: 'Free entitlements history', es: 'Historial de beneficios gratuitos', fr: 'Historique des avantages gratuits'),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => const MemberEntitlementHistoryScreen(),
            )),
            icon: const Icon(Icons.card_giftcard_outlined),
          ),
          IconButton(
            tooltip: _shopText(ar: 'تحديث الكتالوج', en: 'Refresh catalog', es: 'Actualizar catálogo', fr: 'Actualiser le catalogue'),
            onPressed: _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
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
                    _shopText(ar: 'العناصر وأسعارها مصدرها كتالوج الخادم. عند إتاحة الشراء، ينفّذ الخادم خصم الكوينز وتسجيل الإيصال وقيد المحفظة ومنح الاستحقاق في معاملة واحدة. العناصر غير الجاهزة تبقى غير قابلة للشراء.', en: 'Items and prices come from the server catalog. When purchasing is enabled, the server performs the coin debit, receipt record, wallet ledger entry and entitlement grant in one transaction. Items that are not ready remain unavailable for purchase.', es: 'Los artículos y precios proceden del catálogo del servidor. Cuando la compra está habilitada, el servidor realiza en una sola transacción el débito de monedas, el registro del recibo, el asiento de cartera y la concesión del beneficio. Los artículos no preparados siguen sin poder comprarse.', fr: 'Les articles et les prix proviennent du catalogue serveur. Lorsque l’achat est activé, le serveur effectue en une seule transaction le débit des pièces, l’enregistrement du reçu, l’écriture du portefeuille et l’octroi du droit. Les articles non prêts restent indisponibles à l’achat.'),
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
                final price = (item['priceCoins'] as num?)?.toInt() ?? 0;
                final duration = (item['durationDays'] as num?)?.toInt();
                final canPurchase = item['purchaseEnabled'] == true &&
                    item['fulfillmentReady'] == true;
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
                            Row(children: [
                              const Icon(Icons.monetization_on_outlined),
                              const SizedBox(width: 6),
                              Flexible(child: Text(
                                price > 0 ? '$price BetaCoins' : _shopText(ar: 'السعر والمدة يحددهما المالك', en: 'Price and duration are set by the owner', es: 'El propietario define el precio y la duración', fr: 'Le propriétaire fixe le prix et la durée'),
                              )),
                              if (duration != null) ...[
                                const SizedBox(width: 12),
                                Text(_shopText(ar: 'المدة: $duration يوماً', en: 'Duration: $duration days', es: 'Duración: $duration días', fr: 'Durée : $duration jours')),
                              ],
                            ]),
                            const SizedBox(height: 8),
                            Wrap(spacing: 8, runSpacing: 8, children: [
                              FilledButton(
                                onPressed: canPurchase && _purchasingItemId == null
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
      ),
    );
  }
}
