/// Bounded, read-only presentation of the existing member-scoped callable.
/// Server data is not navigation authority. Never project sender IDs, chat
/// IDs, URLs, internal fields or unrecognized direct-message preview content.
class MemberNotificationProjection {
  const MemberNotificationProjection._();
  static bool validId(Object? value)=>value is String&&value.length>=8&&value.length<=128&&
    value.trim()==value&&value!='.'&&value!='..'&&!value.codeUnits.any((unit)=>unit==0x2f||unit==0x5c||unit<0x20||unit==0x7f);
  static List<MemberNotification> parse(Object? raw){
    if(raw is! Map||raw['notifications'] is! List)throw const FormatException('INVALID_NOTIFICATION_LIST');
    final rows=raw['notifications'] as List;
    if(rows.length>50)throw const FormatException('INVALID_NOTIFICATION_LIST');
    final seen=<String>{};
    final result=<MemberNotification>[];
    for(final item in rows){
      if(item is! Map)throw const FormatException('INVALID_NOTIFICATION_ROW');
      final id=item['notificationId'],type=item['type'],title=item['title'],
        body=item['body'],read=item['isRead'],createdAt=item['createdAt'],chat=item['chatId'];
      if(!validId(id)||!seen.add(id as String)||type is! String||type.isEmpty||type.length>128||
          title is! String||title.length>1000||body is! String||body.length>20000||read is! bool||
          (chat!=null&&chat is! String)||
          (createdAt!=null&&(createdAt is! num||!createdAt.isFinite||createdAt!=createdAt.truncate()||
            createdAt<0||createdAt>253402300799999)))throw const FormatException('INVALID_NOTIFICATION_ROW');
      // Keep only a recognized official role label for direct notifications.
      // No raw message body or preview survives in client state.
      final knownPrivate=const ['direct_message','owner_review_notice','owner_live_stream','coin_purchase_payment_instructions'].contains(type);
      final privateMessage=knownPrivate||(chat is String&&chat.isNotEmpty);
      final safeType=privateMessage&&!knownPrivate?'conversation_notice':type;
      final role=title=='Super Owner (مالك المنصة)'?'owner':
        title=='إدارة منصة X-Mood-Platform'?'administration':title=='مجهول'?'anonymous':null;
      result.add(MemberNotification(id:id as String,type:safeType,title:privateMessage?'':title,
        body:privateMessage?'':body,role:privateMessage?role:null,isRead:read));
    }
    return List<MemberNotification>.unmodifiable(result);
  }
  static bool exactReadReceipt(Object? raw,String id)=>validId(id)&&raw is Map&&raw.length==2&&
    raw['notificationId']==id&&raw['isRead']==true;
}

class MemberNotification {
  const MemberNotification({required this.id,required this.type,required this.title,
    required this.body,required this.role,required this.isRead});
  final String id,type,title,body;
  final String? role;
  final bool isRead;
}
