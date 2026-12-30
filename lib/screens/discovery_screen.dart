import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/member_discovery_view.dart';
import 'profile_screen.dart';

class DiscoveryScreen extends StatelessWidget {
  const DiscoveryScreen({super.key,required this.currentUserId,required this.stageEpoch});
  final String currentUserId;
  final int? Function() stageEpoch;
  @override
  Widget build(BuildContext context){
    final auth=FirebaseAuth.instance;
    String? member(User? user)=>user!=null&&!user.isAnonymous&&user.emailVerified?user.uid:null;
    bool current()=>member(auth.currentUser)==currentUserId;
    return MemberDiscoveryView(viewerUid:currentUserId,currentUid:()=>member(auth.currentUser),
      authChanges:auth.userChanges().map(member),stageEpoch:stageEpoch,load:()async{
        if(!current())throw StateError('DISCOVERY_SESSION_CHANGED');
        final result=await FirebaseFunctions.instance.httpsCallable('discoverMembers').call();
        if(!current())throw StateError('DISCOVERY_SESSION_CHANGED');
        return result.data;
      },openProfile:(uid)async{
        if(!current()||stageEpoch()==null||!context.mounted)return;
        await Navigator.of(context).push(MaterialPageRoute<void>(settings:const RouteSettings(name:'member-discovery-profile'),
          builder:(_)=>ProfileScreen(profileUserId:uid,currentUserId:currentUserId)));
      });
  }
}
