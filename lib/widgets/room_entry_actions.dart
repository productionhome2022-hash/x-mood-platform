import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import '../services/room_entry_projection.dart';

enum RoomEntryAction { join, open, moderation }
enum RoomEntryResult { opened, unavailable, uncertain, ignored }

/// One screen-level shared lock for all row entry actions (never a role grant).
/// A fresh server projection is mandatory before every navigation and after
/// join. Explicit receipt and confirmed membership are separate conditions.
class RoomEntryCoordinator extends ChangeNotifier {
  RoomEntryCoordinator({required this.sessionCurrent, required this.readRooms,
    required this.joinRoom, required this.openRoom, required this.openModeration,
    required this.nowMs});
  final bool Function() sessionCurrent;
  final Future<RoomEntryProjection> Function() readRooms;
  final Future<Object?> Function(String) joinRoom;
  final Future<bool> Function(Map<String,dynamic>) openRoom;
  final Future<bool> Function(Map<String,dynamic>) openModeration;
  final int Function() nowMs;
  bool _busy=false, _closed=false;
  bool get busy => _busy;
  bool get available => !_closed && sessionCurrent();

  void close() {
    _closed=true;
    dispose();
  }

  Future<RoomEntryResult> run(Map<String,dynamic> previous, RoomEntryAction action) async {
    if (!available || _busy) return RoomEntryResult.ignored;
    final id=previous['roomId'], kind=previous['kind'];
    if (id is! String || !RoomEntryProjection.validId(id) ||
        (kind!='public' && kind!='private')) return RoomEntryResult.unavailable;
    _busy=true; notifyListeners();
    try {
      final fresh=await readRooms();
      if (!available) return RoomEntryResult.ignored;
      var confirmed=fresh.find(id,kind as String,member:true);
      if (action==RoomEntryAction.join && confirmed==null) {
        final discoverable=fresh.find(id,kind,member:false);
        if(discoverable==null || !RoomEntryProjection.joinable(discoverable)) return RoomEntryResult.unavailable;
        final receipt=await joinRoom(id);
        if (!available) return RoomEntryResult.ignored;
        if(!RoomEntryProjection.joinReceipt(receipt,id)) return RoomEntryResult.uncertain;
        final joined=await readRooms();
        if (!available) return RoomEntryResult.ignored;
        confirmed=joined.find(id,kind,member:true);
      }
      if(confirmed==null || !RoomEntryProjection.activeMember(confirmed,nowMs())) return RoomEntryResult.unavailable;
      if(!available) return RoomEntryResult.ignored;
      final bool opened;
      if(action==RoomEntryAction.moderation){
        if(confirmed['isSuperAdmin']!=true && confirmed['isRoomOwner']!=true) return RoomEntryResult.unavailable;
        opened=await openModeration(confirmed);
      }else{
        opened=await openRoom(confirmed);
      }
      return available && opened ? RoomEntryResult.opened : RoomEntryResult.ignored;
    } catch (_) {
      // A transport failure may have committed; never automatically repeat a
      // join or grant navigation without an exact fresh server projection.
      return available ? RoomEntryResult.uncertain : RoomEntryResult.ignored;
    } finally {
      _busy=false;
      if (!_closed) notifyListeners();
    }
  }
}

String _text(String ar,String en,String es,String fr)=>AppLanguageService.tr(ar:ar,en:en,es:es,fr:fr);

/// Real room card's provider-free entry controls. Each room uses the same
/// coordinator; role/eligibility hints only change visibility, never grant.
class RoomEntryActions extends StatelessWidget {
  const RoomEntryActions({super.key,required this.room,required this.joined,
    required this.coordinator,required this.onResult, this.otherActionBusy=false});
  final Map<String,dynamic> room;
  final bool joined;
  final RoomEntryCoordinator coordinator;
  final Future<void> Function(RoomEntryResult) onResult;
  final bool otherActionBusy;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable:coordinator,
    builder:(context,_) {
      final enabled=coordinator.available && !coordinator.busy && !otherActionBusy;
      Future<void> run(RoomEntryAction action) async {
        final result=await coordinator.run(room,action);
        if(context.mounted && coordinator.available && result!=RoomEntryResult.ignored) await onResult(result);
      }
      return Wrap(spacing:4,runSpacing:4,children:[
        if(joined && (room['isSuperAdmin']==true || room['isRoomOwner']==true))
          IconButton(
            tooltip:_text('إدارة مشرفي الغرفة','Manage room moderators','Gestionar moderadores de la sala','Gérer les modérateurs du salon'),
            onPressed:enabled && RoomEntryProjection.activeMember(room,coordinator.nowMs())
              ? ()=>run(RoomEntryAction.moderation):null,
            icon:const Icon(Icons.admin_panel_settings_outlined)),
        if(joined)
          IconButton(
            tooltip:_text('فتح الغرفة','Open room','Abrir sala','Ouvrir le salon'),
            onPressed:enabled && RoomEntryProjection.activeMember(room,coordinator.nowMs())
              ? ()=>run(RoomEntryAction.open):null,
            icon:const Icon(Icons.arrow_forward_ios))
        else
          FilledButton(
            onPressed:enabled && RoomEntryProjection.joinable(room)?()=>run(RoomEntryAction.join):null,
            child:Text(_text('انضمام','Join','Unirse','Rejoindre'))),
      ]);
    });
}
