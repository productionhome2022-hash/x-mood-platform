import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/private_inbox_view.dart';
import 'direct_chat_screen.dart';
import 'discovery_screen.dart';

/// Real entry point: only the existing authenticated callable and real member
/// routes. The isolated presentation cannot initialize Firebase or open routes
/// itself. No test provider configuration is included in this adapter.
class ConversationsScreen extends StatelessWidget {
  const ConversationsScreen({super.key, required this.currentUserId, required this.discoveryStageEpoch});
  final String currentUserId;
  final int? Function() discoveryStageEpoch;

  @override
  Widget build(BuildContext context) {
    final auth = FirebaseAuth.instance;
    bool sameMember() => auth.currentUser?.uid == currentUserId;
    return PrivateInboxView(
      currentUserId: currentUserId,
      currentUid: () => auth.currentUser?.uid,
      authChanges: auth.authStateChanges().map((user) => user?.uid),
      load: () async {
        if (!sameMember()) throw StateError('DIRECT_INBOX_SESSION_CHANGED');
        final response = await FirebaseFunctions.instance
            .httpsCallable('getMyDirectChats').call();
        if (!sameMember()) throw StateError('DIRECT_INBOX_SESSION_CHANGED');
        return response.data;
      },
      open: (viewContext, confirmed) async {
        if (!sameMember()) return;
        await Navigator.of(viewContext).push(MaterialPageRoute<void>(
          settings: const RouteSettings(name: DirectChatScreen.stageRouteName),
          builder: (_) => DirectChatScreen(
            peerUid: confirmed['peerUid'] as String,
            peerName: confirmed['peerName'] as String,
            chatId: confirmed['chatId'] as String,
            currentUserId: currentUserId,
          ),
        ));
      },
      discover: (viewContext) async {
        if (!sameMember()) return;
        await Navigator.of(viewContext).push(MaterialPageRoute<void>(
          settings: const RouteSettings(name: 'member-inbox-discovery'),
          builder: (_) => DiscoveryScreen(currentUserId:currentUserId,stageEpoch:discoveryStageEpoch),
        ));
      },
    );
  }
}
