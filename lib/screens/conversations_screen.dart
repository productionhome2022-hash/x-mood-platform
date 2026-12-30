import '../widgets/language_switcher_button.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../services/app_language_service.dart';

import 'direct_chat_screen.dart';
import 'discovery_screen.dart';

String _conversationsText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class ConversationsScreen extends StatefulWidget {
  const ConversationsScreen({super.key, required this.currentUserId});

  final String currentUserId;

  @override
  State<ConversationsScreen> createState() => _ConversationsScreenState();
}

class _ConversationsScreenState extends State<ConversationsScreen> {
  late Future<List<Map<String, dynamic>>> _conversations;

  @override
  void initState() {
    super.initState();
    _conversations = _loadConversations();
  }

  Future<List<Map<String, dynamic>>> _loadConversations() async {
    final response = await FirebaseFunctions.instance
        .httpsCallable('getMyDirectChats')
        .call();
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['chats'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }

  Future<void> _refresh() async {
    setState(() => _conversations = _loadConversations());
    await _conversations;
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
    final peerUid = item['peerUid'] as String? ?? '';
    final peerName = item['peerName'] as String? ?? _conversationsText(ar: 'عضو X-MOOD PLATFORM', en: 'X-MOOD PLATFORM member', es: 'Miembro de X-MOOD PLATFORM', fr: 'Membre de X-MOOD PLATFORM');
    final chatId = item['chatId'] as String? ?? '';
    if (peerUid.isEmpty || chatId.isEmpty) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        settings: const RouteSettings(name: DirectChatScreen.stageRouteName),
        builder: (_) => DirectChatScreen(
          peerUid: peerUid,
          peerName: peerName,
          chatId: chatId,
          currentUserId: widget.currentUserId,
        ),
      ),
    );
    if (mounted) await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_conversationsText(ar: 'الرسائل والمحادثات', en: 'Messages and conversations', es: 'Mensajes y conversaciones', fr: 'Messages et conversations')),
        actions: [
          IconButton(
            tooltip: _conversationsText(ar: 'تحديث المحادثات', en: 'Refresh conversations', es: 'Actualizar conversaciones', fr: 'Actualiser les conversations'),
            onPressed: _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _conversations,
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
              ),
            );
          }

          final items = snapshot.data ?? const [];
          if (items.isEmpty) {
            return RefreshIndicator(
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
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => DiscoveryScreen(
                            currentUserId: widget.currentUserId,
                          ),
                        ),
                      ),
                      icon: const Icon(Icons.people_outline),
                      label: Text(_conversationsText(ar: 'اكتشاف الأعضاء', en: 'Discover members', es: 'Descubrir miembros', fr: 'Découvrir les membres')),
                    ),
                  ),
                ],
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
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
          );
        },
      ),
    );
  }
}
