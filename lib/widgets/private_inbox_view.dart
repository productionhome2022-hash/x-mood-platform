import 'dart:async';
import 'package:flutter/material.dart';
import '../services/direct_inbox_projection.dart';
import '../services/app_language_service.dart';
import 'language_switcher_button.dart';

String _conversationsText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// The real private-inbox presentation and session gate. Production provides
/// authenticated callable/navigation adapters; this file imports no providers,
/// chat implementation or app initializer and is independently widget-testable.
class PrivateInboxView extends StatefulWidget {
  const PrivateInboxView({super.key, required this.currentUserId,
    required this.currentUid, required this.authChanges,
    required this.load, required this.open, this.discover});

  final String currentUserId;
  final String? Function() currentUid;
  final Stream<String?> authChanges;
  final Future<Object?> Function() load;
  final Future<void> Function(BuildContext, Map<String, dynamic>) open;
  final Future<void> Function(BuildContext)? discover;

  @override
  State<PrivateInboxView> createState() => _PrivateInboxViewState();
}

class _PrivateInboxViewState extends State<PrivateInboxView> {
  late final String _memberUid;
  StreamSubscription<String?>? _authSubscription;
  bool _sessionInvalidated = false;
  bool _loading = false;
  bool _opening = false;
  bool _failed = false;
  bool _accessLost = false;
  List<Map<String, dynamic>> _items = const [];
  String? _currentUid() => widget.currentUid();
  bool get _sessionCurrent => mounted && !_sessionInvalidated &&
      widget.currentUserId == _memberUid && _currentUid() == _memberUid;

  @override
  void initState() {
    super.initState();
    _memberUid = widget.currentUserId;
    _sessionInvalidated = !DirectInboxProjection.memberUid(_memberUid) ||
        _currentUid() != _memberUid;
    _authSubscription = widget.authChanges.listen(
      (uid) { if (uid != _memberUid) _invalidateSession(); },
      onError: (Object _) => _invalidateSession(),
    );
    unawaited(_refresh());
  }

  @override
  void didUpdateWidget(covariant PrivateInboxView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.currentUserId != _memberUid) {
      _sessionInvalidated = true;
      _items = const [];
    }
  }

  void _invalidateSession() {
    if (!mounted || _sessionInvalidated) return;
    setState(() {
      _sessionInvalidated = true;
      _items = const [];
      _accessLost = false;
    });
  }

  @override
  void dispose() {
    unawaited(_authSubscription?.cancel());
    super.dispose();
  }

  Future<List<Map<String, dynamic>>> _loadConversations() async {
    if (!_sessionCurrent) throw StateError('DIRECT_INBOX_SESSION_CHANGED');
    final raw = await widget.load();
    if (!_sessionCurrent) throw StateError('DIRECT_INBOX_SESSION_CHANGED');
    return DirectInboxProjection.parse(raw, _memberUid);
  }

  Future<void> _refresh() async {
    if (!_sessionCurrent || _loading || _opening) return;
    setState(() {
      _loading = true; _failed = false; _accessLost = false;
      // Do not display old previews while access is being rechecked.
      _items = const [];
    });
    try {
      final items = await _loadConversations();
      if (_sessionCurrent) setState(() => _items = items);
    } catch (_) {
      if (_sessionCurrent) setState(() => _failed = true);
    } finally {
      if (_sessionCurrent) setState(() => _loading = false);
    }
  }

  String _formatTimestamp(dynamic value) {
    if (value is! num) return '';
    final date = DateTime.fromMillisecondsSinceEpoch(value.toInt());
    if (DateUtils.isSameDay(date, DateTime.now())) {
      return TimeOfDay.fromDateTime(date).format(context);
    }
    return '${date.day}/${date.month}';
  }

  Future<void> _openConversation(Map<String, dynamic> item) async {
    if (!_sessionCurrent || _opening || _loading || _failed ||
        !_items.contains(item)) return;
    final peerUid = item['peerUid'];
    final chatId = item['chatId'];
    // Lock synchronously before checking the existing authenticated callable.
    // The old preview is not authority, and can become stale after a block.
    setState(() { _opening = true; _items = const []; _accessLost = false; });
    try {
      final fresh = await _loadConversations();
      if (!_sessionCurrent) return;
      final matches = fresh.where((row) =>
          row['chatId'] == chatId && row['peerUid'] == peerUid).toList();
      setState(() => _items = fresh);
      if (matches.length != 1) {
        setState(() => _accessLost = true);
        return;
      }
      final confirmed = matches.single;
      if (!_sessionCurrent || ModalRoute.of(context)?.isCurrent != true ||
          !TickerMode.of(context)) return;
      await widget.open(context, confirmed);
      if (!_sessionCurrent) return;
      // Refresh before exposing previews after returning from the private route.
      setState(() => _items = const []);
      final returned = await _loadConversations();
      if (_sessionCurrent) setState(() => _items = returned);
    } catch (_) {
      if (_sessionCurrent) setState(() { _items = const []; _failed = true; });
    } finally {
      if (_sessionCurrent) setState(() => _opening = false);
    }
  }

  Future<void> _discover() async {
    if (!_sessionCurrent || _opening || _loading || _failed || widget.discover == null) return;
    setState(() => _opening = true);
    try {
      await widget.discover!(context);
    } catch (_) {
      if (_sessionCurrent) setState(() => _failed = true);
    } finally {
      if (_sessionCurrent) {
        setState(() => _opening = false);
        await _refresh();
      }
    }
  }

  Widget _accessLostNotice() => Padding(
    key: const ValueKey('private-inbox-access-lost-notice'),
    padding: const EdgeInsets.all(8),
    child: Text(_conversationsText(ar: 'هذه المحادثة غير متاحة الآن.', en: 'This conversation is no longer available.', es: 'Esta conversación ya no está disponible.', fr: 'Cette conversation n’est plus disponible.'), textAlign: TextAlign.center),
  );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_conversationsText(ar: 'الرسائل والمحادثات', en: 'Messages and conversations', es: 'Mensajes y conversaciones', fr: 'Messages et conversations')),
        actions: [
          IconButton(
            tooltip: _conversationsText(ar: 'تحديث المحادثات', en: 'Refresh conversations', es: 'Actualizar conversaciones', fr: 'Actualiser les conversations'),
            onPressed: _sessionCurrent && !_loading && !_opening ? _refresh : null,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Builder(
        builder: (context) {
          if (!_sessionCurrent) {
            return Center(child: Text(_conversationsText(ar: 'انتهت صلاحية هذه الجلسة. افتح المحادثات بعد تسجيل الدخول.', en: 'This session is no longer valid. Open conversations after signing in.', es: 'Esta sesión ya no es válida. Abre las conversaciones después de iniciar sesión.', fr: 'Cette session n’est plus valide. Ouvrez les conversations après connexion.')));
          }
          if (_loading || _opening) {
            return const Center(child: CircularProgressIndicator());
          }
          if (_failed) {
            return Center(
              child: SingleChildScrollView(child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                    const Icon(Icons.cloud_off_outlined, size: 44),
                    const SizedBox(height: 12),
                    Text(
                      _conversationsText(ar: 'تعذر تحميل المحادثات. تحقق من الاتصال ثم حاول مجدداً.', en: 'Could not load conversations. Check your connection and try again.', es: 'No se pudieron cargar las conversaciones. Comprueba tu conexión e inténtalo de nuevo.', fr: 'Impossible de charger les conversations. Vérifiez votre connexion et réessayez.'),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      onPressed: _refresh,
                      icon: const Icon(Icons.refresh),
                      label: Text(_conversationsText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                    ),
                  ],
                ),
              )),
            );
          }

          final items = _items;
          if (items.isEmpty) {
            return Column(children: [
              if (_accessLost) _accessLostNotice(),
              Expanded(child: RefreshIndicator(
              onRefresh: _refresh,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(28),
                children: [
                  const SizedBox(height: 64),
                  const Icon(Icons.forum_outlined, size: 64),
                  const SizedBox(height: 16),
                  Text(
                    _conversationsText(ar: 'لا توجد محادثات بعد', en: 'No conversations yet', es: 'Todavía no hay conversaciones', fr: 'Aucune conversation pour le moment'),
                    textAlign: TextAlign.center,
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _conversationsText(ar: 'اكتشف أعضاء X-MOOD PLATFORM وابدأ محادثة جديدة. ستظهر محادثاتك هنا تلقائياً.', en: 'Discover X-MOOD PLATFORM members and start a new conversation. Your conversations will appear here automatically.', es: 'Descubre miembros de X-MOOD PLATFORM e inicia una conversación. Tus conversaciones aparecerán aquí automáticamente.', fr: 'Découvrez les membres de X-MOOD PLATFORM et démarrez une conversation. Vos conversations apparaîtront ici automatiquement.'),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  Center(
                    child: FilledButton.icon(
                      onPressed: widget.discover != null ? _discover : null,
                      icon: const Icon(Icons.people_outline),
                      label: Text(_conversationsText(ar: 'اكتشاف الأعضاء', en: 'Discover members', es: 'Descubrir miembros', fr: 'Découvrir les membres')),
                    ),
                  ),
                ],
              ),
            )),
            ]);
          }

          return Column(children: [
            if (_accessLost) _accessLostNotice(),
            Expanded(child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              key: PageStorageKey('private-inbox-$_memberUid'),
              physics: const AlwaysScrollableScrollPhysics(),
              itemCount: items.length,
              separatorBuilder: (_, __) => const Divider(height: 1, indent: 76),
              itemBuilder: (context, index) {
                final item = items[index];
                final name = item['peerName'] as String? ?? _conversationsText(ar: 'عضو X-MOOD PLATFORM', en: 'X-MOOD PLATFORM member', es: 'Miembro de X-MOOD PLATFORM', fr: 'Membre de X-MOOD PLATFORM');
                final preview = item['lastMessagePreview'] as String? ?? '';
                final hasUnread = item['hasUnread'] == true;
                final time = _formatTimestamp(item['lastMessageAt']);
                return ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                  leading: CircleAvatar(
                    child: Text(name.isNotEmpty ? name.substring(0, 1) : 'X'),
                  ),
                  title: Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontWeight: hasUnread ? FontWeight.bold : FontWeight.w500),
                  ),
                  subtitle: Text(
                    preview.isEmpty ? _conversationsText(ar: 'محادثة X-MOOD PLATFORM', en: 'X-MOOD PLATFORM conversation', es: 'Conversación de X-MOOD PLATFORM', fr: 'Conversation X-MOOD PLATFORM') : preview,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontWeight: hasUnread ? FontWeight.w600 : FontWeight.normal,
                    ),
                  ),
                  trailing: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      if (time.isNotEmpty)
                        Text(time, style: Theme.of(context).textTheme.labelSmall),
                      if (hasUnread) ...[
                        const SizedBox(height: 5),
                        Badge(label: Text(_conversationsText(ar: 'جديد', en: 'New', es: 'Nuevo', fr: 'Nouveau'))),
                      ],
                    ],
                  ),
                  onTap: () => _openConversation(item),
                );
              },
            ),
          )),
          ]);
        },
      ),
    );
  }
}
