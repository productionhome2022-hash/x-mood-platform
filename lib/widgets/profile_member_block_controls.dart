import 'package:flutter/material.dart';
import '../services/app_language_service.dart';

String _text(String ar, String en, String es, String fr) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// The authenticated profile supplies its existing verified callable adapters.
/// This widget controls presentation only; it cannot grant communication or
/// change another member's block list. Unknown/failed status is NOT unblocked.
class ProfileMemberBlockControls extends StatefulWidget {
  const ProfileMemberBlockControls({
    super.key,
    required this.targetUid,
    required this.sessionCurrent,
    required this.readBlocked,
    required this.setBlocked,
    required this.openMessage,
  });
  final String targetUid;
  final bool Function() sessionCurrent;
  final Future<bool> Function(String targetUid) readBlocked;
  final Future<void> Function(String targetUid, bool blocked) setBlocked;
  final Future<void> Function(String targetUid) openMessage;

  @override
  State<ProfileMemberBlockControls> createState() =>
      _ProfileMemberBlockControlsState();
}

class _ProfileMemberBlockControlsState extends State<ProfileMemberBlockControls> {
  bool? _blocked;
  bool _busy = false;
  int _generation = 0;

  bool _sameTarget(int generation, String targetUid) =>
      mounted &&
      _generation == generation &&
      widget.targetUid == targetUid;

  bool _current(int generation, String targetUid) =>
      _sameTarget(generation, targetUid) && widget.sessionCurrent();

  void _finish(int generation, String targetUid) {
    if (!_sameTarget(generation, targetUid)) return;
    setState(() {
      _busy = false;
      if (!widget.sessionCurrent()) _blocked = null;
    });
  }

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void didUpdateWidget(covariant ProfileMemberBlockControls oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.targetUid != widget.targetUid) {
      // Responses for the preceding profile must never affect this one.
      _refresh();
    }
  }

  Future<void> _refresh() async {
    final generation = ++_generation;
    final targetUid = widget.targetUid;
    setState(() {
      _blocked = null;
      _busy = true;
    });
    try {
      if (!_current(generation, targetUid)) return;
      final blocked = await widget.readBlocked(targetUid);
      if (_current(generation, targetUid)) {
        setState(() => _blocked = blocked);
      }
    } catch (_) {
      // A malformed/failed reply must never be treated as an empty block list.
    } finally {
      _finish(generation, targetUid);
    }
  }

  Future<void> _toggle() async {
    final generation = _generation;
    final targetUid = widget.targetUid;
    final blocked = _blocked;
    if (_busy || blocked == null || !_current(generation, targetUid)) return;
    final nextBlocked = !blocked;
    // Lock before opening confirmation to prevent rapid taps or a chat opening
    // while the requested member's block-state transition is unresolved.
    setState(() => _busy = true);
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        useRootNavigator: false,
        builder: (dialogContext) => AlertDialog(
          title: Text(nextBlocked
              ? _text('حظر هذا العضو؟', 'Block this member?', '¿Bloquear a este miembro?', 'Bloquer ce membre ?')
              : _text('إلغاء حظر هذا العضو؟', 'Unblock this member?', '¿Desbloquear a este miembro?', 'Débloquer ce membre ?')),
          content: Text(nextBlocked
              ? _text('لن تتمكن أنت وهذا العضو من تبادل الرسائل الخاصة. لا يتلقى العضو إشعاراً بالحظر.', 'You and this member will not be able to exchange private messages. The member will not be notified of the block.', 'Tú y este miembro no podréis intercambiar mensajes privados. El miembro no recibirá una notificación del bloqueo.', 'Vous et ce membre ne pourrez plus échanger de messages privés. Le membre ne sera pas averti du blocage.')
              : _text('سيُسمح بتبادل الرسائل مجدداً إذا لم يوجد حظر متبادل أو قيد آخر.', 'Messaging will be allowed again unless a reciprocal block or another restriction applies.', 'Se permitirá volver a enviar mensajes salvo que exista un bloqueo mutuo u otra restricción.', 'Les messages pourront reprendre sauf en cas de blocage réciproque ou autre restriction.')),
          actions: [
            TextButton(
              key: const ValueKey('profile-cancel-block'),
              onPressed: () => Navigator.pop(dialogContext, false),
              child: Text(_text('إلغاء', 'Cancel', 'Cancelar', 'Annuler')),
            ),
            FilledButton(
              key: const ValueKey('profile-confirm-block'),
              onPressed: () => Navigator.pop(dialogContext, true),
              child: Text(nextBlocked
                  ? _text('تأكيد الحظر', 'Confirm block', 'Confirmar bloqueo', 'Confirmer le blocage')
                  : _text('إلغاء الحظر', 'Unblock', 'Desbloquear', 'Débloquer')),
            ),
          ],
        ),
      );
      if (confirmed != true || !_current(generation, targetUid)) return;
      // Target and desired state were captured before the dialog, not taken
      // from another profile after an asynchronous UI transition.
      await widget.setBlocked(targetUid, nextBlocked);
      if (!_current(generation, targetUid)) return;
      setState(() => _blocked = nextBlocked);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(nextBlocked
          ? _text('تم حظر العضو.', 'Member blocked.', 'Miembro bloqueado.', 'Membre bloqué.')
          : _text('تم إلغاء الحظر.', 'Member unblocked.', 'Miembro desbloqueado.', 'Membre débloqué.'))));
    } catch (_) {
      if (!_current(generation, targetUid)) return;
      // On an ambiguous failure, only a new verified read may restore the
      // block or messaging actions. No optimistic success is displayed.
      setState(() => _blocked = null);
    } finally {
      _finish(generation, targetUid);
    }
  }

  Future<void> _message() async {
    final generation = _generation;
    final targetUid = widget.targetUid;
    if (_busy || _blocked != false || !_current(generation, targetUid)) return;
    setState(() => _busy = true);
    try {
      // Recheck local block status immediately before opening the existing
      // chat route. That route independently enforces reciprocal blocks,
      // privacy, age, membership and account constraints on the server.
      final blocked = await widget.readBlocked(targetUid);
      if (!_current(generation, targetUid)) return;
      setState(() => _blocked = blocked);
      if (blocked) return;
      await widget.openMessage(targetUid);
      if (_current(generation, targetUid)) await _refresh();
    } catch (_) {
      if (_current(generation, targetUid)) setState(() => _blocked = null);
    } finally {
      _finish(generation, targetUid);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.sessionCurrent()) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_blocked == null && _busy)
            Semantics(
              liveRegion: true,
              child: Text(
                _text('جارٍ التحقق من حالة الحظر…', 'Checking block status…', 'Comprobando el bloqueo…', 'Vérification du blocage…'),
                textAlign: TextAlign.center,
              ),
            )
          else if (_blocked == null)
            OutlinedButton.icon(
              key: const ValueKey('profile-retry-block-status'),
              icon: const Icon(Icons.refresh),
              label: Text(_text('تعذر التحقق من حالة الحظر. إعادة المحاولة', 'Could not verify block status. Retry', 'No se pudo verificar el bloqueo. Reintentar', 'Impossible de vérifier le blocage. Réessayer')),
              onPressed: _refresh,
            )
          else ...[
            OutlinedButton.icon(
              key: const ValueKey('profile-member-block'),
              onPressed: _busy ? null : _toggle,
              icon: _busy
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : Icon(_blocked! ? Icons.check_circle_outline : Icons.block_outlined),
              label: Text(_blocked!
                  ? _text('إلغاء حظر العضو', 'Unblock member', 'Desbloquear miembro', 'Débloquer le membre')
                  : _text('حظر العضو', 'Block member', 'Bloquear miembro', 'Bloquer le membre')),
            ),
            if (!_blocked!)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: OutlinedButton.icon(
                  key: const ValueKey('profile-message-member'),
                  icon: const Icon(Icons.chat_bubble_outline),
                  label: Text(_text('مراسلة العضو', 'Message member', 'Enviar mensaje al miembro', 'Envoyer un message au membre')),
                  onPressed: _busy ? null : _message,
                ),
              ),
          ],
        ],
      ),
    );
  }
}
