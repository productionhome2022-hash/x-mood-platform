import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/member_notification_view.dart';

/// Real fixed-bar entry: preserve the existing member-only callables, send
/// only the locale or exact notification ID, and never trust a requested UID.
class NotificationCenterScreen extends StatelessWidget {
  const NotificationCenterScreen({super.key,required this.currentUserId});
  final String currentUserId;
  @override
  Widget build(BuildContext context){
    final auth=FirebaseAuth.instance;
    String? member(User? user)=>user!=null&&!user.isAnonymous&&user.emailVerified?user.uid:null;
    bool sameMember()=>member(auth.currentUser)==currentUserId;
    void requireSession(){if(!sameMember())throw StateError('NOTIFICATION_SESSION_CHANGED');}
    return MemberNotificationView(memberUid:currentUserId,currentUid:()=>member(auth.currentUser),
      authChanges:auth.userChanges().map(member),
      load:(locale)async{
        requireSession();
        final result=await FirebaseFunctions.instance.httpsCallable('getMyNotifications').call({'locale':locale});
        requireSession();return result.data;
      },markRead:(id)async{
        requireSession();
        final result=await FirebaseFunctions.instance.httpsCallable('markNotificationRead').call({'notificationId':id});
        requireSession();return result.data;
      });
  }
}
