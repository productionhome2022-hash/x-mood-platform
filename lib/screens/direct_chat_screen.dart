import '../widgets/language_switcher_button.dart';
import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/member_media_upload_service.dart';
import '../services/app_language_service.dart';
import '../services/direct_message_page.dart';
import '../widgets/chat_audio_controls.dart';
import 'safety_center_screen.dart';
import 'x_mood_call_screen.dart';

String _directChatText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class DirectChatScreen extends StatefulWidget {
  const DirectChatScreen({
    super.key,
    this.peerUid = '',
    this.peerName = 'إدارة منصة X-Mood-Platform',
    this.chatId,
    required this.currentUserId,
  });

  final String peerUid;
  final String peerName;
  final String? chatId;
  final String currentUserId;

  @override
  State<DirectChatScreen> createState() => _DirectChatScreenState();
}

class _DirectChatScreenState extends State<DirectChatScreen> {
  final TextEditingController _messageController = TextEditingController();
  final ImagePicker _imagePicker = ImagePicker();
  final MemberMediaUploadService _mediaService = MemberMediaUploadService();
  final Map<String, ({Future<String?> future, DateTime expiresAt})> _attachmentUrlFutures = {};
  late Future<Map<String, dynamic>> _messagesFuture;
  bool _sending = false;
  bool _refreshing = false;
  bool _peerBlocked = false;
  bool _loadingBlockStatus = true;
  String _resolvedPeerUid = '';
  Timer? _refreshTimer;
  Timer? _callCheckTimer;
  String? _promptedIncomingCallId;
  bool _showingIncomingCall = false;
  Map<String, dynamic>? _currentMessageData;
  String? _latestMessagePageToken;
  String? _olderPageToken;
  bool _hasOlderMessages = false;
  bool _loadingOlderMessages = false;
  bool _initialLoadInProgress = false;
  int _messageDeletionRevision = 0;

  @override
  void initState() {
    super.initState();
    _messagesFuture = _loadMessages();
    _loadBlockStatus();
    _callCheckTimer = Timer.periodic(const Duration(seconds: 2), (_) => _checkIncomingCall());
    _refreshTimer = Timer.periodic(const Duration(seconds: 8), (_) {
      if (mounted && !_sending) _refresh();
    });
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _callCheckTimer?.cancel();
    _messageController.dispose();
    _mediaService.close();
    super.dispose();
  }

  Future<void> _loadBlockStatus() async {
    try {
      await _messagesFuture;
      final result = await FirebaseFunctions.instance
          .httpsCallable('getMyBlockedUsers')
          .call();
      final data = Map<String, dynamic>.from(result.data as Map);
      final blocked = (data['blockedUids'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .contains(_resolvedPeerUid);
      if (mounted) setState(() {
        _peerBlocked = blocked;
        _loadingBlockStatus = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loadingBlockStatus = false);
    }
  }



  Future<void> _checkIncomingCall() async {
    if (!mounted || _showingIncomingCall || _peerBlocked) return;
    final chatId = (_currentMessageData?['chatId'] as String?) ?? widget.chatId ?? '';
    if (chatId.isEmpty) return;
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getActiveCall').call();
      final call = Map<String, dynamic>.from(response.data as Map);
      if (call['active'] != true || call['status'] != 'ringing' ||
          call['callerUid'] == widget.currentUserId ||
          call['scope'] != 'direct' || call['targetId'] != chatId) return;
      final callId = call['callId'] as String?;
      if (callId == null || callId.isEmpty || _promptedIncomingCallId == callId) return;
      _promptedIncomingCallId = callId;
      _showingIncomingCall = true;
      final mode = call['mode'] == 'video' ? 'video' : 'audio';
      final accepted = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          title: Text(mode == 'video' ? _directChatText(ar: 'مكالمة مرئية واردة', en: 'Incoming video call', es: 'Videollamada entrante', fr: 'Appel vidéo entrant') : _directChatText(ar: 'مكالمة صوتية واردة', en: 'Incoming voice call', es: 'Llamada de voz entrante', fr: 'Appel vocal entrant')),
          content: Text(_directChatText(ar: 'يرغب عضو المحادثة في الاتصال بك. هل تريد قبول المكالمة؟', en: 'The other member is calling you. Would you like to accept?', es: 'El otro miembro te está llamando. ¿Quieres aceptar la llamada?', fr: 'L’autre membre vous appelle. Voulez-vous accepter l’appel ?')),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_directChatText(ar: 'رفض', en: 'Decline', es: 'Rechazar', fr: 'Refuser')),
            ),
            FilledButton.icon(
              onPressed: () => Navigator.pop(dialogContext, true),
              icon: const Icon(Icons.call),
              label: Text(_directChatText(ar: 'قبول', en: 'Accept', es: 'Aceptar', fr: 'Accepter')),
            ),
          ],
        ),
      );
      if (!mounted) return;
      await FirebaseFunctions.instance.httpsCallable('respondToCall').call({
        'callId': callId,
        'response': accepted == true ? 'accept' : 'reject',
      });
      if (accepted == true && mounted) {
        await Navigator.of(context).push(MaterialPageRoute(
          builder: (_) => x_moodCallScreen(
            callId: callId,
            scope: 'direct',
            targetId: chatId,
            mode: mode,
            currentUserId: widget.currentUserId,
            outgoing: false,
          ),
        ));
      }
    } catch (_) {
      // A stale or already-answered incoming call is safely ignored and rechecked.
    } finally {
      _showingIncomingCall = false;
      _promptedIncomingCallId = null;
    }
  }

  Future<void> _openCall(String mode) async {
    final chatId = (_currentMessageData?['chatId'] as String?) ?? widget.chatId ?? '';
    if (chatId.isEmpty || _peerBlocked || _loadingBlockStatus) return;
    await Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => x_moodCallScreen(
        callId: const Uuid().v4(),
        scope: 'direct',
        targetId: chatId,
        mode: mode,
        currentUserId: widget.currentUserId,
        outgoing: true,
      ),
    ));
  }

  Future<void> _togglePeerBlock() async {
    if (_sending || _loadingBlockStatus) return;
    final nextBlocked = !_peerBlocked;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(nextBlocked ? _directChatText(ar: 'حظر العضو', en: 'Block member', es: 'Bloquear miembro', fr: 'Bloquer le membre') : _directChatText(ar: 'إلغاء حظر العضو', en: 'Unblock member', es: 'Desbloquear miembro', fr: 'Débloquer le membre')),
        content: Text(nextBlocked
            ? _directChatText(ar: 'لن تتمكن أنت أو هذا العضو من إرسال رسائل خاصة لبعضكما ما دام الحظر قائماً.', en: 'You and this member cannot send private messages while the block is active.', es: 'Tú y este miembro no podéis enviaros mensajes privados mientras el bloqueo esté activo.', fr: 'Vous et ce membre ne pouvez pas échanger de messages privés tant que le blocage est actif.') : _directChatText(ar: 'سيُسمح بإرسال الرسائل الخاصة مجدداً إذا لم يوجد حظر من الطرف الآخر.', en: 'Private messaging will resume unless the other member has also blocked you.', es: 'Los mensajes privados se reanudarán salvo que el otro miembro también te haya bloqueado.', fr: 'Les messages privés reprendront sauf si l’autre membre vous a également bloqué.')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(_directChatText(ar: 'إلغاء', en: 'Cancel', es: 'Cancelar', fr: 'Annuler'))),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true),
            child: Text(nextBlocked ? _directChatText(ar: 'تأكيد الحظر', en: 'Confirm block', es: 'Confirmar bloqueo', fr: 'Confirmer le blocage') : _directChatText(ar: 'إلغاء الحظر', en: 'Unblock', es: 'Desbloquear', fr: 'Débloquer'))),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _loadingBlockStatus = true);
    try {
      await FirebaseFunctions.instance.httpsCallable('setMemberBlock').call({
        'targetUid': _resolvedPeerUid,
        'blocked': nextBlocked,
      });
      if (!mounted) return;
      setState(() {
        _peerBlocked = nextBlocked;
        _loadingBlockStatus = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(nextBlocked ? _directChatText(ar: 'تم حظر العضو.', en: 'Member blocked.', es: 'Miembro bloqueado.', fr: 'Membre bloqué.') : _directChatText(ar: 'تم إلغاء الحظر.', en: 'Member unblocked.', es: 'Miembro desbloqueado.', fr: 'Membre débloqué.')),
      ));
      await _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (mounted) {
        setState(() => _loadingBlockStatus = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.message ?? 'تعذر تحديث قائمة الحظر.')),
        );
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingBlockStatus = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('تعذر تحديث قائمة الحظر؛ لم يتم تأكيد نجاح العملية.')),
        );
      }
    }
  }

  Future<void> _markConversationReadIfNeeded(
    String? chatId,
    List<Map<String, dynamic>> newMessages,
  ) async {
    if (chatId == null ||
        !newMessages.any((message) => message['senderUid'] != widget.currentUserId)) {
      return;
    }
    try {
      await FirebaseFunctions.instance
          .httpsCallable('markDirectChatRead')
          .call(<String, dynamic>{'chatId': chatId});
    } on FirebaseFunctionsException {
      // Message reading remains available if receipt persistence is temporarily unavailable.
    }
  }

  Future<Map<String, dynamic>> _loadMessages({
    Set<String>? previouslyKnownMessageIds,
  }) async {
    _initialLoadInProgress = true;
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getDirectMessages')
          .call(<String, dynamic>{
            if (widget.chatId != null) 'chatId': widget.chatId,
            if (widget.chatId == null) 'peerUid': widget.peerUid,
            'limit': 50,
          });
      final data = Map<String, dynamic>.from(response.data as Map);
      final messages = (data['messages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((message) => Map<String, dynamic>.from(message))
          .toList(growable: false);
      _resolvedPeerUid = data['peerUid'] as String? ?? widget.peerUid;
      _latestMessagePageToken = data['latestMessagePageToken'] as String?;
      _olderPageToken = data['nextPageToken'] as String?;
      _hasOlderMessages = data['hasMore'] == true;
      final revision = data['messageDeletionRevision'];
      _messageDeletionRevision = revision is num ? revision.toInt() : 0;

      final newlyReceived = messages.where((message) {
        if (message['senderUid'] == widget.currentUserId) return false;
        final id = message['messageId'];
        return previouslyKnownMessageIds == null ||
            id is! String ||
            !previouslyKnownMessageIds.contains(id);
      }).toList(growable: false);
      await _markConversationReadIfNeeded(data['chatId'] as String?, newlyReceived);

      final normalized = applyPeerReadCursor(
        messages: messages,
        currentUserId: widget.currentUserId,
        peerLastReadAt: data['peerLastReadAt'],
      );
      _currentMessageData = {...data, 'messages': normalized};
      return _currentMessageData!;
    } finally {
      _initialLoadInProgress = false;
    }
  }

  Future<void> _refresh() async {
    if (!mounted || _refreshing || _initialLoadInProgress) return;
    setState(() => _refreshing = true);
    try {
      final current = _currentMessageData;
      if (current == null) {
        final next = _loadMessages();
        setState(() => _messagesFuture = next);
        await next;
        return;
      }

      final chatId = current['chatId'] as String? ?? widget.chatId;
      final request = <String, dynamic>{'limit': 50};
      if (chatId != null) {
        request['chatId'] = chatId;
      } else {
        request['peerUid'] = _resolvedPeerUid.isNotEmpty ? _resolvedPeerUid : widget.peerUid;
      }
      if (_latestMessagePageToken != null) {
        request['afterPageToken'] = _latestMessagePageToken;
      }

      final response = await FirebaseFunctions.instance
          .httpsCallable('getDirectMessages')
          .call(request);
      final data = Map<String, dynamic>.from(response.data as Map);
      final revisionValue = data['messageDeletionRevision'];
      final revision = revisionValue is num ? revisionValue.toInt() : 0;
      if (revision != _messageDeletionRevision) {
        final previousIds = (current['messages'] as List<dynamic>? ?? const [])
            .whereType<Map>()
            .map((message) => message['messageId'])
            .whereType<String>()
            .toSet();
        final fullRefresh = _loadMessages(previouslyKnownMessageIds: previousIds);
        setState(() => _messagesFuture = fullRefresh);
        await fullRefresh;
        return;
      }

      final newMessages = (data['messages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((message) => Map<String, dynamic>.from(message))
          .toList(growable: false);
      await _markConversationReadIfNeeded(chatId, newMessages);

      final existingMessages = (current['messages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((message) => Map<String, dynamic>.from(message))
          .toList(growable: false);
      final merged = mergeDirectMessagePages(
        existing: existingMessages,
        incoming: newMessages,
      );
      final updatedMessages = applyPeerReadCursor(
        messages: merged,
        currentUserId: widget.currentUserId,
        peerLastReadAt: data['peerLastReadAt'],
      );
      final latestToken = data['latestMessagePageToken'];
      if (latestToken is String && latestToken.isNotEmpty) {
        _latestMessagePageToken = latestToken;
      }
      _currentMessageData = {
        ...current,
        ...data,
        'messages': updatedMessages,
      };
      if (mounted) {
        setState(() => _messagesFuture = Future.value(_currentMessageData!));
      }
    } catch (error) {
      if (mounted) setState(() => _messagesFuture = Future.error(error));
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  Future<void> _loadOlderMessages() async {
    if (!mounted || _loadingOlderMessages || !_hasOlderMessages ||
        _olderPageToken == null) {
      return;
    }
    final current = _currentMessageData;
    final chatId = current?['chatId'] as String? ?? widget.chatId;
    if (current == null || chatId == null) return;

    setState(() => _loadingOlderMessages = true);
    try {
      final response = await FirebaseFunctions.instance
          .httpsCallable('getDirectMessages')
          .call(<String, dynamic>{
            'chatId': chatId,
            'beforePageToken': _olderPageToken,
            'limit': 50,
          });
      final data = Map<String, dynamic>.from(response.data as Map);
      final olderMessages = (data['messages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((message) => Map<String, dynamic>.from(message))
          .toList(growable: false);
      final existingMessages = (current['messages'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((message) => Map<String, dynamic>.from(message))
          .toList(growable: false);
      final merged = mergeDirectMessagePages(
        existing: existingMessages,
        incoming: olderMessages,
      );
      final peerReadAt = data['peerLastReadAt'] ?? current['peerLastReadAt'];
      final updatedMessages = applyPeerReadCursor(
        messages: merged,
        currentUserId: widget.currentUserId,
        peerLastReadAt: peerReadAt,
      );
      _olderPageToken = data['nextPageToken'] as String?;
      _hasOlderMessages = data['hasMore'] == true;
      _currentMessageData = {
        ...current,
        'peerLastReadAt': peerReadAt,
        'messages': updatedMessages,
      };
      if (mounted) {
        setState(() => _messagesFuture = Future.value(_currentMessageData!));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('تعذر تحميل الرسائل الأقدم؛ يمكنك المحاولة مجدداً.')),
        );
      }
    } finally {
      if (mounted) setState(() => _loadingOlderMessages = false);
    }
  }

  Future<String?> _retentionModeForFirstMessage() async {
    final conversation = await _messagesFuture;
    final messages = conversation['messages'];
    final existingMode = conversation['retentionMode'];
    if (messages is List && messages.isNotEmpty) {
      return existingMode == 'temporary' || existingMode == 'normal' || existingMode == 'important'
          ? existingMode as String
          : 'normal';
    }
    if (existingMode == 'temporary' || existingMode == 'normal' || existingMode == 'important') {
      return existingMode as String;
    }
    return showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        title: Text(_directChatText(ar: 'اختيار وضع المحادثة', en: 'Choose conversation retention', es: 'Elegir la conservación de la conversación', fr: 'Choisir la conservation de la conversation')),
        content: Text(_directChatText(ar: 'اختر وضع الاحتفاظ للمحادثة. هذا الاختيار يحدده مرسل أول رسالة ولا يمكن تغييره لاحقاً.', en: 'Choose how long this conversation is retained. The sender of the first message sets this choice, and it cannot be changed later.', es: 'Elige cuánto tiempo se conserva esta conversación. El remitente del primer mensaje establece esta opción y no podrá cambiarse después.', fr: 'Choisissez la durée de conservation de cette conversation. L’expéditeur du premier message définit ce choix, qui ne pourra plus être modifié.')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'temporary'),
            child: Text(_directChatText(ar: 'مؤقتة — 4 ساعات', en: 'Temporary — 4 hours', es: 'Temporal — 4 horas', fr: 'Temporaire — 4 heures')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'normal'),
            child: Text(_directChatText(ar: 'عادية — 7 أيام', en: 'Standard — 7 days', es: 'Normal — 7 días', fr: 'Standard — 7 jours')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, 'important'),
            child: Text(_directChatText(ar: 'مهمة — 30 يوماً', en: 'Important — 30 days', es: 'Importante — 30 días', fr: 'Important — 30 jours')),
          ),
        ],
      ),
    );
  }

  Future<void> _sendMessage() async {
    final text = _messageController.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      final retentionMode = await _retentionModeForFirstMessage();
      if (!mounted) return;
      final conversation = await _messagesFuture;
      final existingMessages = conversation['messages'];
      if ((existingMessages is! List || existingMessages.isEmpty) && retentionMode == null &&
          !(conversation['retentionMode'] == 'temporary' || conversation['retentionMode'] == 'normal' || conversation['retentionMode'] == 'important')) return;
      await FirebaseFunctions.instance.httpsCallable('sendDirectMessage').call({
        'recipientUid': _resolvedPeerUid,
        'text': text,
        'clientMessageId': const Uuid().v4(),
        if (retentionMode != null) 'retentionMode': retentionMode,
      });
      if (!mounted) return;
      _messageController.clear();
      _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر إرسال الرسالة.')),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_directChatText(ar: 'حدث خطأ أثناء إرسال الرسالة.', en: 'An error occurred while sending the message.', es: 'Se produjo un error al enviar el mensaje.', fr: 'Une erreur s’est produite lors de l’envoi du message.'))),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _pickAndSendImage() async {
    if (_sending) return;
    final file = await _imagePicker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 90,
      maxWidth: 2048,
      maxHeight: 2048,
    );
    if (file == null || !mounted) return;
    final retentionMode = await _retentionModeForFirstMessage();
    if (!mounted) return;
    final conversation = await _messagesFuture;
    final existingMessages = conversation['messages'];
    if ((existingMessages is! List || existingMessages.isEmpty) && retentionMode == null &&
        !(conversation['retentionMode'] == 'temporary' || conversation['retentionMode'] == 'normal' || conversation['retentionMode'] == 'important')) return;
    setState(() => _sending = true);
    try {
      final mediaId = await _mediaService.uploadImage(file: file, purpose: 'chat');
      await _mediaService.sendChatImageAttachment(
        scope: 'direct',
        recipientUid: _resolvedPeerUid,
        mediaId: mediaId,
        clientMessageId: const Uuid().v4(),
        retentionMode: retentionMode,
      );
      if (!mounted) return;
      await _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('أُرسلت الصورة بعد اجتياز فحص الأمان.')),
      );
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر إرسال الصورة.')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('تعذر إرسال الصورة: $error')),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _pickAndSendAttachment() async {
    if (_sending) return;
    final picked = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const [
        'jpg', 'jpeg', 'png', 'webp', 'gif',
        'mp3', 'm4a', 'ogg', 'wav', 'mp4',
      ],
      allowMultiple: false,
      withData: kIsWeb,
    );
    if (picked == null || picked.files.isEmpty || !mounted) return;
    final selected = picked.files.single;
    final path = selected.path;
    final XFile? selectedFile = path != null && path.isNotEmpty
        ? XFile(path, name: selected.name)
        : selected.bytes != null
            ? XFile.fromData(selected.bytes!, name: selected.name)
            : null;
    if (selectedFile == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر الوصول إلى الملف المحدد على هذا الجهاز.')),
      );
      return;
    }
    final retentionMode = await _retentionModeForFirstMessage();
    if (!mounted) return;
    final conversation = await _messagesFuture;
    final existingMessages = conversation['messages'];
    if ((existingMessages is! List || existingMessages.isEmpty) && retentionMode == null &&
        !(conversation['retentionMode'] == 'temporary' || conversation['retentionMode'] == 'normal' || conversation['retentionMode'] == 'important')) return;
    setState(() => _sending = true);
    try {
      final mediaId = await _mediaService.uploadChatAttachment(
        file: selectedFile,
        scope: 'direct',
      );
      await _mediaService.sendChatMediaAttachment(
        scope: 'direct',
        recipientUid: _resolvedPeerUid,
        mediaId: mediaId,
        clientMessageId: const Uuid().v4(),
        retentionMode: retentionMode,
      );
      if (!mounted) return;
      await _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم إرسال المرفق بعد الفحص والمعالجة الآمنة.')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('تعذر إرسال المرفق: $error')),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _saveAttachmentWithMediaSaver(Map<String, dynamic> message) async {
    final mediaId = message['mediaId'] as String? ?? '';
    final messageId = message['messageId'] as String? ?? '';
    if (mediaId.isEmpty || messageId.isEmpty) return;
    try {
      final conversation = await _messagesFuture;
      final chatId = conversation['chatId'] as String? ?? '';
      if (chatId.isEmpty) throw StateError('CHAT_ID_MISSING');
      await _mediaService.saveMediaWithMediaSaver(
        scope: 'direct',
        chatId: chatId,
        mediaId: mediaId,
        messageId: messageId,
        suggestedName: 'x_mood_media',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم حفظ الوسيط محلياً عبر X-Mood-Platform Media Saver.')),
      );
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'لا يوجد استحقاق Media Saver فعال.')),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر حفظ الوسيط محلياً.')),
      );
    }
  }

  Future<void> _openAttachment(String url) async {
    final opened = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر فتح المرفق على هذا الجهاز.')),
      );
    }
  }

  Future<String?> _attachmentUrl(Map<String, dynamic> message) {
    final mediaId = message['mediaId'] as String? ?? '';
    final messageId = message['messageId'] as String? ?? '';
    final key = '$messageId:$mediaId';
    final cached = _attachmentUrlFutures[key];
    if (cached != null && cached.expiresAt.isAfter(DateTime.now())) {
      return cached.future;
    }
    final future = () async {
      if (mediaId.isEmpty || messageId.isEmpty) return null;
      try {
        final conversation = await _messagesFuture;
        final chatId = conversation['chatId'] as String? ?? '';
        if (chatId.isEmpty) return null;
        return await _mediaService.getChatMediaAttachmentUrl(
          scope: 'direct', chatId: chatId,
          messageId: messageId, mediaId: mediaId,
        );
      } catch (_) {
        return null;
      }
    }();
    _attachmentUrlFutures[key] = (
      future: future,
      expiresAt: DateTime.now().add(const Duration(seconds: 100)),
    );
    return future;
  }

  Future<void> _deleteMessage(Map<String, dynamic> message) async {
    final hasMedia = (message['type'] != null && message['type'] != 'text' && message['type'] != 'live_stream') ||
        message['mediaId'] != null || message['mediaIds'] != null || message['attachments'] != null;
    if (message['senderUid'] != widget.currentUserId || !hasMedia) return;
    final messageId = message['messageId'] as String? ?? '';
    if (messageId.isEmpty) return;
    final mine = message['senderUid'] == widget.currentUserId;
    final action = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('خيارات حذف الوسيط'),
        content: const Text('اختر طريقة إزالة الوسيط من المحادثة.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('إلغاء'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, 'me'),
            child: const Text('الحذف لدي'),
          ),
          if (mine)
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, 'everyone'),
              child: const Text('الحذف لدى الجميع'),
            ),
        ],
      ),
    );
    if (action == null || !mounted) return;
    try {
      final data = await _messagesFuture;
      final currentChatId = data['chatId'] as String? ?? '';
      if (currentChatId.isEmpty) {
        throw StateError('المحادثة غير متاحة');
      }
      final callable = FirebaseFunctions.instance.httpsCallable(
        action == 'me' ? 'deleteDirectMessageForMe' : 'deleteDirectMessageForEveryone',
      );
      await callable.call(<String, dynamic>{
        'chatId': currentChatId,
        'messageId': messageId,
      });
      if (mounted) _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر حذف الرسالة.')),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر حذف الرسالة. حاول تحديث المحادثة ثم أعد المحاولة.')),
      );
    }
  }

  String _timeLabel(dynamic value) {
    if (value is! num) return '';
    final date = DateTime.fromMillisecondsSinceEpoch(value.toInt()).toLocal();
    final hour = date.hour.toString().padLeft(2, '0');
    final minute = date.minute.toString().padLeft(2, '0');
    return '$hour:$minute';
  }

  Future<void> _openLiveStream(String rawUrl) async {
    final uri = Uri.tryParse(rawUrl);
    if (uri == null || uri.scheme != 'https') return;
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر فتح رابط البث في التطبيق أو المتصفح الخارجي.')),
      );
    }
  }

  Widget _liveStreamCard(Map<String, dynamic> message) {
    final stream = Map<String, dynamic>.from(message['liveStream'] as Map);
    final url = stream['url'] as String? ?? '';
    final title = stream['title'] as String? ?? 'بث مباشر من مالك X-Mood-Platform';
    final description = stream['description'] as String? ?? '';
    final host = stream['hostname'] as String? ?? '';
    return Card(
      margin: const EdgeInsets.only(top: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
          const Row(children: [
            Icon(Icons.live_tv_outlined), SizedBox(width: 8),
            Text('بث مباشر من إدارة X-Mood-Platform', style: TextStyle(fontWeight: FontWeight.bold)),
          ]),
          const SizedBox(height: 8),
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          if (description.isNotEmpty) Text(description),
          if (host.isNotEmpty) Text(host, style: Theme.of(context).textTheme.labelSmall),
          const SizedBox(height: 8),
          const Text('يُفتح البث من المصدر الأصلي؛ قد لا تسمح بعض المنصات بالتشغيل المضمّن داخل X-Mood-Platform.'),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: url.isEmpty ? null : () => _openLiveStream(url),
            icon: const Icon(Icons.open_in_new),
            label: const Text('فتح البث من المصدر الرسمي'),
          ),
        ]),
      ),
    );
  }

  Widget _messageBubble(Map<String, dynamic> message) {
    final mine = message['senderUid'] == widget.currentUserId;
    final text = message['text'] as String? ?? '';
    return Align(
      alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 340),
        child: Card(
          color: mine
              ? Theme.of(context).colorScheme.primaryContainer
              : Theme.of(context).colorScheme.surfaceContainerHighest,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                if (!mine && message['isPlatformOwnerMessage'] == true)
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text(
                        message['senderLabel'] as String? ?? 'إدارة منصة X-Mood-Platform',
                        style: Theme.of(context).textTheme.labelLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                if (message['isOwnerReviewNotice'] == true)
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.campaign_outlined,
                            size: 14,
                            color: Theme.of(context).colorScheme.primary,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'إشعار مراجعة معلنة',
                            style: Theme.of(context).textTheme.labelSmall?.copyWith(
                              color: Theme.of(context).colorScheme.primary,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                if (message['type'] == 'attachment' && message['mediaId'] is String)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: FutureBuilder<String?>(
                      future: _attachmentUrl(message),
                      builder: (context, imageSnapshot) {
                        if (imageSnapshot.connectionState == ConnectionState.waiting) {
                          return const SizedBox(
                            height: 120,
                            child: Center(child: CircularProgressIndicator()),
                          );
                        }
                        final url = imageSnapshot.data;
                        if (url == null) {
                          return const Text('الصورة غير متاحة أو انتهت مدة الاحتفاظ بها.');
                        }
                        final mediaType = message['mediaContentType'] as String? ?? '';
                        final category = message['mediaCategory'] as String? ??
                            (mediaType == 'image/gif' ? 'gif' :
                              mediaType.startsWith('audio/') ? 'audio' :
                              mediaType.startsWith('video/') ? 'video' :
                              mediaType == 'application/pdf' ? 'document' : 'image');
                        if (category == 'audio') {
                          return Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              ChatAudioMessagePlayer(
                                url: url,
                                messageId: message['messageId'] as String? ?? '',
                              ),
                              Align(
                                alignment: AlignmentDirectional.centerEnd,
                                child: TextButton.icon(
                                  onPressed: () => _saveAttachmentWithMediaSaver(message),
                                  icon: const Icon(Icons.download_outlined, size: 18),
                                  label: const Text('حفظ محلياً'),
                                ),
                              ),
                            ],
                          );
                        }
                        if (category == 'image' || category == 'gif') {
                          return Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(12),
                                child: Image.network(
                                  url, width: 260, height: 220, fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => const SizedBox(
                                    height: 100,
                                    child: Center(child: Text('تعذر تحميل الصورة الآمنة.')),
                                  ),
                                ),
                              ),
                              Align(
                                alignment: AlignmentDirectional.centerEnd,
                                child: TextButton.icon(
                                  onPressed: () => _saveAttachmentWithMediaSaver(message),
                                  icon: const Icon(Icons.download_outlined, size: 18),
                                  label: const Text('حفظ محلياً'),
                                ),
                              ),
                            ],
                          );
                        }
                        final isDocument = category == 'document';
                        final label = category == 'audio' ? 'ملف صوتي آمن' :
                            category == 'video' ? 'مقطع فيديو آمن' : 'مستند PDF من إدارة X-Mood-Platform';
                        final icon = category == 'audio' ? Icons.audio_file_outlined :
                            category == 'video' ? Icons.video_file_outlined : Icons.picture_as_pdf_outlined;
                        return SizedBox(
                          width: 260,
                          child: Card(
                            child: ListTile(
                              leading: Icon(icon),
                              title: Text(label),
                              subtitle: Text(isDocument ? 'تنزيل المستند' : 'فتح المرفق'),
                              trailing: Wrap(
                                spacing: 0,
                                children: [
                                  if (!isDocument)
                                    IconButton(
                                      tooltip: 'حفظ محلياً عبر Media Saver',
                                      onPressed: () => _saveAttachmentWithMediaSaver(message),
                                      icon: const Icon(Icons.download_outlined),
                                    ),
                                  IconButton(
                                    tooltip: 'فتح المرفق',
                                    onPressed: () => _openAttachment(url),
                                    icon: const Icon(Icons.open_in_new),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                if (message['type'] == 'live_stream' && message['liveStream'] is Map)
                  _liveStreamCard(message),
                if (text.isNotEmpty) SelectableText(text),
                const SizedBox(height: 4),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _timeLabel(message['createdAt']),
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                    if (mine) ...[
                      const SizedBox(width: 6),
                      Icon(
                        message['isReadByPeer'] == true ? Icons.done_all : Icons.check,
                        size: 14,
                        color: message['isReadByPeer'] == true
                            ? Theme.of(context).colorScheme.primary
                            : Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                      const SizedBox(width: 3),
                      Text(
                        message['isReadByPeer'] == true ? 'مقروءة' : 'مرسلة',
                        style: Theme.of(context).textTheme.labelSmall,
                      ),
                    ],
                    const SizedBox(width: 4),
                    if (mine && ((message['type'] != null && message['type'] != 'text' && message['type'] != 'live_stream') || message['mediaId'] != null || message['mediaIds'] != null || message['attachments'] != null)) IconButton(
                      tooltip: 'خيارات حذف الوسيط',
                      visualDensity: VisualDensity.compact,
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                      onPressed: () => _deleteMessage(message),
                      icon: const Icon(Icons.delete_outline, size: 18),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.peerName.isEmpty ? _directChatText(ar: 'محادثة خاصة', en: 'Private chat', es: 'Chat privado', fr: 'Discussion privée') : widget.peerName),
        actions: [
          IconButton(
            tooltip: _directChatText(ar: 'مكالمة صوتية', en: 'Voice call', es: 'Llamada de voz', fr: 'Appel vocal'),
            onPressed: _peerBlocked || _loadingBlockStatus ||
                ((_currentMessageData?['chatId'] as String?) ?? widget.chatId ?? '').isEmpty
                ? null
                : () => _openCall('audio'),
            icon: const Icon(Icons.call_outlined),
          ),
          IconButton(
            tooltip: _directChatText(ar: 'مكالمة مرئية', en: 'Video call', es: 'Videollamada', fr: 'Appel vidéo'),
            onPressed: _peerBlocked || _loadingBlockStatus ||
                ((_currentMessageData?['chatId'] as String?) ?? widget.chatId ?? '').isEmpty
                ? null
                : () => _openCall('video'),
            icon: const Icon(Icons.videocam_outlined),
          ),
          IconButton(
            tooltip: _directChatText(ar: 'الإبلاغ عن العضو', en: 'Report member', es: 'Denunciar miembro', fr: 'Signaler le membre'),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(
              builder: (_) => SafetyCenterScreen(initialTargetUid: _resolvedPeerUid),
            )),
            icon: const Icon(Icons.flag_outlined),
          ),
          IconButton(
            tooltip: _peerBlocked ? 'إلغاء حظر العضو' : 'حظر العضو',
            onPressed: _loadingBlockStatus ? null : _togglePeerBlock,
            icon: Icon(_peerBlocked ? Icons.person_remove_outlined : Icons.block_outlined),
          ),
          IconButton(
            tooltip: _directChatText(ar: 'تحديث الرسائل', en: 'Refresh messages', es: 'Actualizar mensajes', fr: 'Actualiser les messages'),
            onPressed: _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: FutureBuilder<Map<String, dynamic>>(
              future: _messagesFuture,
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
                          const Text(
                            'تعذر تحميل المحادثة. قد لا تسمح إعدادات العضوية أو الخصوصية بفتحها.',
                            textAlign: TextAlign.center,
                          ),
                          TextButton(
                            onPressed: _refresh,
                            child: Text(_directChatText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                          ),
                        ],
                      ),
                    ),
                  );
                }
                final data = snapshot.data ?? const <String, dynamic>{};
                final messages = (data['messages'] as List<dynamic>? ?? const [])
                    .whereType<Map>()
                    .map((message) => Map<String, dynamic>.from(message))
                    .toList(growable: false);
                if (messages.isEmpty) {
                  return const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Text(
                        'هذه بداية المحادثة. أرسل رسالة محترمة لبدء التواصل.',
                        textAlign: TextAlign.center,
                      ),
                    ),
                  );
                }
                final showOlderButton = _hasOlderMessages;
                return ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: messages.length + (showOlderButton ? 1 : 0),
                  itemBuilder: (context, index) {
                    if (showOlderButton && index == 0) {
                      return Center(
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: TextButton.icon(
                            onPressed: _loadingOlderMessages ? null : _loadOlderMessages,
                            icon: _loadingOlderMessages
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(strokeWidth: 2),
                                  )
                                : const Icon(Icons.history),
                            label: Text(_loadingOlderMessages
                                ? 'جارٍ تحميل الرسائل الأقدم...'
                                : 'تحميل الرسائل الأقدم'),
                          ),
                        ),
                      );
                    }
                    final messageIndex = index - (showOlderButton ? 1 : 0);
                    return _messageBubble(messages[messageIndex]);
                  },
                );
              },
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'إرفاق صورة',
                    onPressed: _sending ? null : _pickAndSendImage,
                    icon: const Icon(Icons.image_outlined),
                  ),
                  IconButton(
                    tooltip: 'إرفاق GIF أو صوت أو فيديو',
                    onPressed: _sending ? null : _pickAndSendAttachment,
                    icon: const Icon(Icons.attach_file),
                  ),
                  ChatAudioComposerButton(
                    scope: 'direct',
                    recipientUid: _resolvedPeerUid,
                    enabled: !_sending,
                    onBusyChanged: (busy) {
                      if (mounted && _sending != busy) setState(() => _sending = busy);
                    },
                    onSent: _refresh,
                    onError: (message) {
                      if (mounted) ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text(message)),
                      );
                    },
                  ),
                  Expanded(
                    child: TextField(
                      controller: _messageController,
                      minLines: 1,
                      maxLines: 5,
                      maxLength: 4000,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _sendMessage(),
                      decoration: InputDecoration(
                        hintText: _directChatText(ar: 'اكتب رسالتك...', en: 'Write a message...', es: 'Escribe un mensaje...', fr: 'Écrivez un message...'),
                        border: OutlineInputBorder(),
                        counterText: '',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: _directChatText(ar: 'إرسال', en: 'Send', es: 'Enviar', fr: 'Envoyer'),
                    onPressed: _sending ? null : _sendMessage,
                    icon: _sending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
