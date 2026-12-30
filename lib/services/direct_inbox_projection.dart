/// Validates the bounded, server-owned private inbox projection. It is not
/// an authorization source: every open still requires a current server read.
class DirectInboxProjection {
  const DirectInboxProjection._();

  static bool memberUid(Object? value) => value is String &&
      value.isNotEmpty && value.length <= 128 && value.trim() == value &&
      value != '.' && value != '..' &&
      !RegExp(r'[/\x00-\x1f]').hasMatch(value);

  static List<Map<String, dynamic>> parse(Object? raw, String member) {
    if (!memberUid(member) || raw is! Map || raw['chats'] is! List) {
      throw const FormatException('INVALID_DIRECT_INBOX');
    }
    final rows = raw['chats'] as List;
    if (rows.length > 50) throw const FormatException('INVALID_DIRECT_INBOX');
    final chatIds = <String>{};
    final peerIds = <String>{};
    final result = <Map<String, dynamic>>[];
    for (final item in rows) {
      if (item is! Map) throw const FormatException('INVALID_DIRECT_INBOX_ROW');
      final id = item['chatId'];
      final peer = item['peerUid'];
      final name = item['peerName'];
      final preview = item['lastMessagePreview'];
      final unread = item['hasUnread'];
      final sender = item['lastMessageSenderUid'];
      final time = item['lastMessageAt'];
      if (id is! String || !RegExp(r'^[a-f0-9]{64}$').hasMatch(id) ||
          peer is! String || !memberUid(peer) || peer == member ||
          !chatIds.add(id) || !peerIds.add(peer) ||
          name is! String || name.trim().isEmpty || name.length > 80 ||
          preview is! String || preview.length > 120 || unread is! bool ||
          sender is! String || (sender.isNotEmpty && sender != member && sender != peer) ||
          (time != null && (time is! num || !time.isFinite || time < 0 ||
            time > 253402300799999 || time != time.truncate())) ||
          (time == null && (preview.isNotEmpty || sender.isNotEmpty || unread)) ||
          (unread && sender != peer)) {
        throw const FormatException('INVALID_DIRECT_INBOX_ROW');
      }
      result.add(Map<String, dynamic>.unmodifiable({
        'chatId': id, 'peerUid': peer, 'peerName': name,
        'lastMessagePreview': preview, 'lastMessageAt': time,
        'hasUnread': unread, 'lastMessageSenderUid': sender,
      }));
    }
    return List<Map<String, dynamic>>.unmodifiable(result);
  }
}
