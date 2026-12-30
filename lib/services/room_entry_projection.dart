/// Bounded member-room projection from listMemberRooms. This is a UI guard,
/// not an independent authorization source; server operations remain decisive.
class RoomEntryProjection {
  RoomEntryProjection._(this.joined, this.discoverable);
  final List<Map<String, dynamic>> joined;
  final List<Map<String, dynamic>> discoverable;

  static bool validId(Object? value) => value is String && value.isNotEmpty &&
      value.length <= 128 && value.trim() == value && value != '.' && value != '..' &&
      !value.codeUnits.any((unit)=>unit==0x2f||unit==0x5c||unit<0x20||unit==0x7f);

  static int? exactInt(Object? value) => value is num && value.isFinite &&
      value >= 0 && value <= 9007199254740991 && value == value.truncate()
      ? value.toInt() : null;

  static RoomEntryProjection parse(Object? raw) {
    if (raw is! Map || raw['joined'] is! List || raw['discoverable'] is! List) {
      throw const FormatException('INVALID_ROOM_PROJECTION');
    }
    final ids = <String>{};
    List<Map<String,dynamic>> rows(List source, bool member) {
      if (source.length > 100) throw const FormatException('INVALID_ROOM_PROJECTION');
      return List<Map<String,dynamic>>.unmodifiable(source.map((row) {
        if (row is! Map) throw const FormatException('INVALID_ROOM_ROW');
        final id = row['roomId'];
        final name = row['name'];
        final kind = row['kind'];
        final count = exactInt(row['memberCount']);
        final capacity = exactInt(row['capacity']);
        if (id is! String || !validId(id) || !ids.add(id) ||
            name is! String || name.trim().isEmpty ||
            !const ['public','private'].contains(kind) ||
            count == null || capacity == null || row['isMember'] != member ||
            (!member && kind != 'public') ||
            (member && (!const ['active','frozen'].contains(row['status']) ||
              const ['isRoomOwner','isModerator','isSuperAdmin','isRented',
                'canApproveGuestAccess'].any((key) => row[key] is! bool)))) {
          throw const FormatException('INVALID_ROOM_ROW');
        }
        // Discoverable API rows deliberately do not carry roles/status.
        // Never allow role fields from that branch to authorize navigation.
        return Map<String,dynamic>.unmodifiable({
          'roomId':id, 'name':name, 'kind':kind,
          'audience': row['audience'] is String ? row['audience'] : 'unknown',
          'memberCount':count,'capacity':capacity,'isMember':member,
          'isRoomOwner':member && row['isRoomOwner'] == true,
          'isModerator':member && row['isModerator'] == true,
          'isSuperAdmin':member && row['isSuperAdmin'] == true,
          'canApproveGuestAccess':member && row['canApproveGuestAccess'] == true,
          'isRented':member && row['isRented'] == true,
          'status':member ? row['status'] : 'active',
          'rentalPlanId':member ? row['rentalPlanId'] : null,
          'expiresAt':member ? exactInt(row['expiresAt']) : null,
        });
      }));
    }
    return RoomEntryProjection._(rows(raw['joined'] as List,true),rows(raw['discoverable'] as List,false));
  }

  Map<String,dynamic>? find(String id, String kind, {required bool member}) {
    for(final room in member ? joined : discoverable) {
      if(room['roomId']==id && room['kind']==kind) return room;
    }
    return null;
  }

  static bool activeMember(Map<String,dynamic> room, int nowMs) =>
      room['isMember'] == true && room['status'] == 'active' &&
      (room['kind'] == 'public' || (room['kind'] == 'private' &&
       room['isRented'] == true && (exactInt(room['expiresAt']) ?? 0) > nowMs));

  static bool joinable(Map<String,dynamic> room) =>
      room['isMember'] == false && room['kind'] == 'public' &&
      (exactInt(room['capacity']) ?? 0) > (exactInt(room['memberCount']) ?? 0);

  static bool joinReceipt(Object? raw,String id) => raw is Map &&
      raw['roomId']==id && raw['joined']==true && raw['guest']==false;
}
