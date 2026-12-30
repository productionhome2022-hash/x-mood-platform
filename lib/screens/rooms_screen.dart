import '../widgets/language_switcher_button.dart';
import '../services/app_language_service.dart';
import 'dart:async';
import 'dart:math';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/room_renewal_intent.dart';
import '../widgets/room_renewal_offer.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../services/room_entry_projection.dart';
import '../widgets/room_entry_actions.dart';
import 'package:flutter/material.dart';
import 'chat_room_screen.dart';
import '../widgets/responsive_room_card.dart';
import 'room_moderation_screen.dart';

enum RoomSection { all, public, rentedPrivate }

class RoomsScreen extends StatefulWidget {
  const RoomsScreen({super.key, required this.userId, this.section = RoomSection.all,required this.stageEpoch});
  final String userId;
  final RoomSection section;
  final int? Function() stageEpoch;

  @override
  State<RoomsScreen> createState() => _RoomsScreenState();
}

class _RoomsScreenState extends State<RoomsScreen> {
  late Future<RoomEntryProjection> _roomsFuture;
  late final String _memberUid;
  late final RoomEntryCoordinator _entries;
  late final RoomRenewalController _renewals;
  late final StreamSubscription<User?> _authSubscription;
  bool _sessionInvalidated = false;
  bool _joining = false;
  bool _rentalOutcomeUncertain = false;
  bool get _sessionCurrent => mounted && !_sessionInvalidated &&
      widget.userId == _memberUid && _verifiedMember(FirebaseAuth.instance.currentUser);
  bool _verifiedMember(User? user)=>user!=null&&user.uid==_memberUid&&!user.isAnonymous&&user.emailVerified;
  bool get _roomActionsBusy => _joining || _entries.busy || _renewals.busy;
  bool get _roomStageCurrent=>_sessionCurrent&&ModalRoute.of(context)?.isCurrent==true&&TickerMode.of(context);

  @override
  void initState() {
    super.initState();
    _memberUid = widget.userId;
    _sessionInvalidated = !_verifiedMember(FirebaseAuth.instance.currentUser);
    _entries = RoomEntryCoordinator(
      sessionCurrent: () => _sessionCurrent,
      readRooms: _loadRooms,
      joinRoom: (id) async => (await _callRoomService(FirebaseFunctions.instance.httpsCallable('joinRoom'), {'roomId': id})).data,
      openRoom: _openRoom,
      openModeration: _openModeration,
      nowMs: () => DateTime.now().millisecondsSinceEpoch,
    );
    _entries.addListener(_entryChanged);
    final renewalKey=RoomRenewalIntent.keyFor(_memberUid);
    _renewals=RoomRenewalController(memberUid:_memberUid,sessionCurrent:()=>_sessionCurrent,stageEpoch:()=>_roomStageCurrent?widget.stageEpoch():null,
      readRooms:_loadRooms,readPlans:()async=>(await _callRoomService(FirebaseFunctions.instance.httpsCallable('getRoomRentalPlans'))).data,
      submit:(request)async=>(await _callRoomService(FirebaseFunctions.instance.httpsCallable('renewRoomRental'),request)).data,
      readJournal:()async{final prefs=await SharedPreferences.getInstance();await prefs.reload();return prefs.getString(renewalKey);},
      saveJournal:(raw)async{final prefs=await SharedPreferences.getInstance();await prefs.reload();
        if(prefs.getString(renewalKey)!=null||!_roomStageCurrent||!await prefs.setString(renewalKey,raw))throw StateError('RENEWAL_JOURNAL_WRITE');},
      clearJournal:()async{final prefs=await SharedPreferences.getInstance();await prefs.reload();
        if(prefs.getString(renewalKey)!=_renewals.pending?.encode()||!_sessionCurrent||!await prefs.remove(renewalKey))throw StateError('RENEWAL_JOURNAL_CLEAR');},
      newRequestId:(){final random=Random.secure();return 'room_renew_${List.generate(16,(_)=>random.nextInt(256).toRadixString(16).padLeft(2,'0')).join()}';});
    _renewals.addListener(_entryChanged);
    unawaited(_renewals.initialize());
    _authSubscription = FirebaseAuth.instance.userChanges().listen(
      (user) { if (!_verifiedMember(user)) _invalidateSession(); },
      onError: (Object _) => _invalidateSession(),
    );
    _roomsFuture = _sessionCurrent ? _loadRooms()
        : Future.value(RoomEntryProjection.parse({'joined': [], 'discoverable': []}));
  }

  void _entryChanged() { if (mounted) setState(() {}); }
  void _invalidateSession() {
    if (mounted && !_sessionInvalidated) setState(() => _sessionInvalidated = true);
  }
  @override
  void didUpdateWidget(covariant RoomsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if(widget.userId != _memberUid) _sessionInvalidated = true;
  }
  @override
  void dispose() {
    unawaited(_authSubscription.cancel());
    _entries.removeListener(_entryChanged);
    _entries.close();
    _renewals.removeListener(_entryChanged);_renewals.close();
    super.dispose();
  }

  Future<HttpsCallableResult<dynamic>> _callRoomService(HttpsCallable callable, [Map<String,dynamic>? data]) async {
    if (!_sessionCurrent) throw FirebaseFunctionsException(code: 'permission-denied', message: 'Session changed');
    final response = await callable.call(data);
    if (!_sessionCurrent) throw FirebaseFunctionsException(code: 'permission-denied', message: 'Session changed');
    return response;
  }

  Future<RoomEntryProjection> _loadRooms() async =>
      RoomEntryProjection.parse((await _callRoomService(FirebaseFunctions.instance.httpsCallable('listMemberRooms'))).data);

  void _refresh() {
    if (_sessionCurrent) setState(() => _roomsFuture = _loadRooms());
  }

  Future<void> _roomEntryResult(RoomEntryResult result) async {
    if (!_sessionCurrent) return;
    if (result != RoomEntryResult.opened) {
      final message = result == RoomEntryResult.unavailable
        ? AppLanguageService.tr(ar: 'هذه الغرفة أو صلاحية الدخول غير متاحة الآن.', en: 'This room or its access is no longer available.', es: 'Esta sala o su acceso ya no está disponible.', fr: 'Ce salon ou son accès n’est plus disponible.')
        : AppLanguageService.tr(ar: 'تعذر التحقق من الدخول. حدّث القائمة قبل إعادة المحاولة.', en: 'Could not verify room access. Refresh before trying again.', es: 'No se pudo verificar el acceso. Actualiza antes de reintentar.', fr: 'Impossible de vérifier l’accès. Actualisez avant de réessayer.');
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    }
    _refresh();
  }

  Future<void> _rentRoom() async {
    if (!_sessionCurrent || _roomActionsBusy || _rentalOutcomeUncertain || _renewals.blocksNew) return;
    var rentalSubmitted = false;
    setState(() => _joining = true);
    try {
      final response = await _callRoomService(FirebaseFunctions.instance.httpsCallable('getRoomRentalPlans'));
      final plans=RoomRenewalPlan.parse(response.data);
      if (!_sessionCurrent || plans.isEmpty) return;
      final name = TextEditingController();
      int selectedCapacity = 50;
      String selected = plans.first.id;
      final values = await showDialog<Map<String, dynamic>>(context: context,
        builder: (ctx) => StatefulBuilder(builder: (ctx, update) {
          final plan = plans.firstWhere((p) => p.id == selected);
          return AlertDialog(
            title: const Text('استئجار غرفة خاصة'),
            content: SizedBox(width: 420, child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
              TextField(controller: name, decoration: const InputDecoration(labelText: 'اسم الغرفة')),
              DropdownButtonFormField<int>(
                initialValue: selectedCapacity,
                decoration: const InputDecoration(labelText: 'سعة الغرفة الخاصة المستأجرة'),
                items: const [5, 10, 25, 50, 100, 500, 1000].map((value) =>
                  DropdownMenuItem<int>(value: value, child: Text('$value عضو'))).toList(),
                onChanged: (value) { if (value != null) update(() => selectedCapacity = value); },
              ),
              DropdownButtonFormField<String>(
                initialValue: selected,
                decoration: const InputDecoration(labelText: 'مدة الاستئجار والسعر'),
                items: plans.map((p) => DropdownMenuItem<String>(
                  value: p.id,
                  child: Text('${p.name} • ${p.days} يوم • ${p.price} BetaCoins'),
                )).toList(),
                onChanged: (value) { if (value != null) update(() => selected = value); },
              ),
              const SizedBox(height: 8),
              Text('السعر النهائي: ${plan.price} BetaCoins'),
            ])),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')),
              FilledButton(onPressed: () {
                if (name.text.trim().length < 3) return;
                Navigator.pop(ctx, {'name': name.text.trim(), 'capacity': selectedCapacity,
                  'planId': selected, 'priceCoins': plan.price, 'durationDays':plan.days, 'version':plan.version});
              }, child: const Text('تأكيد الاستئجار')),
            ],
          );
        }));
      name.dispose();
      if (values == null || !_roomStageCurrent) return;
      final chosen=plans.firstWhere((plan)=>plan.id==values['planId']);
      final fresh=RoomRenewalPlan.parse((await _callRoomService(FirebaseFunctions.instance.httpsCallable('getRoomRentalPlans'))).data);
      if(!_roomStageCurrent||!fresh.any(chosen.same))return;
      final random=Random.secure();
      final requestId='room_rent_${List.generate(16,(_)=>random.nextInt(256).toRadixString(16).padLeft(2,'0')).join()}';
      rentalSubmitted = true;
      final result = await _callRoomService(FirebaseFunctions.instance.httpsCallable('createRentedRoom'), {
        'name':values['name'],'capacity':values['capacity'],'planId':chosen.id,
        'expectedPriceCoins': chosen.price,'expectedDurationDays':chosen.days,'expectedCatalogVersion':chosen.version,
        'expectedCurrency':'BetaCoins','requestId':requestId,
      });
      if (!_sessionCurrent) return;
      final receipt = result.data;
      if (receipt is! Map || !RoomEntryProjection.validId(receipt['roomId']) ||
          receipt['rentalId']!='${_memberUid}_$requestId' || receipt['requestId']!=requestId ||
          receipt['planId']!=chosen.id || receipt['currency']!='BetaCoins' ||
          RoomEntryProjection.exactInt(receipt['durationDays'])!=chosen.days ||
          RoomEntryProjection.exactInt(receipt['catalogVersion'])!=chosen.version ||
          RoomEntryProjection.exactInt(receipt['capacity'])!=values['capacity'] ||
          RoomEntryProjection.exactInt(receipt['priceCoins']) != values['priceCoins'] ||
          RoomEntryProjection.exactInt(receipt['newBalance']) == null ||
          (RoomEntryProjection.exactInt(receipt['expiresAt']) ?? 0) <= DateTime.now().millisecondsSinceEpoch ||
          receipt['idempotentReplay'] is! bool) {
        setState(() => _rentalOutcomeUncertain = true);
        await _roomEntryResult(RoomEntryResult.uncertain);
        return;
      }
      final roomId = receipt['roomId'] as String;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم استئجار الغرفة وخصم BetaCoins ذرياً.')),
      );
      final entryResult = await _entries.run({'roomId': roomId, 'kind': 'private'}, RoomEntryAction.open);
      if (_sessionCurrent && entryResult != RoomEntryResult.ignored) await _roomEntryResult(entryResult);
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent && rentalSubmitted) {
        setState(() => _rentalOutcomeUncertain = true);
        await _roomEntryResult(RoomEntryResult.uncertain);
      } else if (_sessionCurrent) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.message ?? 'تعذر استئجار الغرفة.')));
      }
    } catch (_) {
      if (_sessionCurrent) {
        if (rentalSubmitted) setState(() => _rentalOutcomeUncertain = true);
        await _roomEntryResult(RoomEntryResult.uncertain);
      }
    } finally { if (_sessionCurrent) setState(() => _joining = false); }
  }

  Future<void> _leaveRoom(Map<String, dynamic> room) async {
    try {
      await _callRoomService(FirebaseFunctions.instance.httpsCallable('leaveRoom'), {'roomId': room['roomId']});
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('غادرت الغرفة.')));
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر مغادرة الغرفة.')));
    }
  }

  Future<void> _renewRoom(Map<String,dynamic> room)async{
    if(!_roomStageCurrent||_roomActionsBusy||_rentalOutcomeUncertain||_renewals.blocksNew||
      !RoomRenewalIntent.eligible(room))return;
    final result=await _renewals.start(room['roomId'] as String,(plans,fresh)=>showDialog<RoomRenewalPlan>(
      context:context,builder:(_)=>RoomRenewalOffer(plans:plans,roomName:fresh['name'] as String,capacity:fresh['capacity'] as int)));
    if(_sessionCurrent)await _renewalResult(result);
  }
  Future<void> _retryRenewal()async{
    if(!_roomStageCurrent||_roomActionsBusy||_rentalOutcomeUncertain)return;
    final result=await _renewals.retry();
    if(_sessionCurrent)await _renewalResult(result);
  }
  Future<void> _renewalResult(RoomRenewalResult result)async{
    if(!_sessionCurrent||result==RoomRenewalResult.ignored||result==RoomRenewalResult.cancelled)return;
    if(_roomStageCurrent){
      final message=result==RoomRenewalResult.confirmed?AppLanguageService.tr(ar:'تم تجديد الغرفة والتحقق من انتهائها.',en:'Room renewal and expiry confirmed.',es:'Renovación y vencimiento confirmados.',fr:'Renouvellement et échéance confirmés.'):
        result==RoomRenewalResult.uncertain?AppLanguageService.tr(ar:'نتيجة التجديد غير مؤكدة. لا تنشئ طلباً جديداً.',en:'Renewal is unconfirmed. Do not create a new request.',es:'Renovación no confirmada. No crees una nueva solicitud.',fr:'Renouvellement non confirmé. Ne créez pas de nouvelle demande.'):
        AppLanguageService.tr(ar:'تغيرت شروط التجديد أو صلاحية الغرفة. حدّث القائمة.',en:'Renewal terms or access changed. Refresh the list.',es:'Cambió el acceso o las condiciones. Actualiza la lista.',fr:'Les conditions ou l’accès ont changé. Actualisez la liste.');
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(message)));
    }
    _refresh();
  }

  Future<void> _closeRoom(Map<String, dynamic> room) async {
    final confirmed = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('إغلاق الغرفة؟'),
      content: const Text('سيتم إيقاف الغرفة دون حذف سجلاتها أو رد رسوم الاستئجار السابقة.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('تراجع')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('إغلاق الغرفة')),
      ],
    ));
    if (confirmed != true || !_sessionCurrent) return;
    try {
      await _callRoomService(FirebaseFunctions.instance.httpsCallable('closeOwnedRoom'), {'roomId': room['roomId']});
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تم إغلاق الغرفة.')));
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر إغلاق الغرفة.')));
    }
  }

  Future<void> _enableGuestAudience(Map<String, dynamic> room) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('إتاحة الغرفة للزوار'),
        content: const Text(
          'سيتم تصنيف هذه الغرفة كغرفة عامة مناسبة لجميع الأعمار، وسيتمكن الزوار مجهولو العمر من دخولها. '
          'تأكد من أن محتوى الغرفة وإشرافها وقواعدها مناسبة للجمهور العام باستمرار.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('تأكيد التصنيف')),
        ],
      ),
    );
    if (confirmed != true || !_sessionCurrent) return;
    try {
      await _callRoomService(FirebaseFunctions.instance.httpsCallable('setRoomAudience'), {
        'roomId': room['roomId'],
        'audience': 'all_ages',
        'confirmGeneralAudienceModeration': true,
      });
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم اعتماد الغرفة للجمهور العام والزوار.')),
      );
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر تغيير تصنيف الغرفة.')),
      );
    }
  }

  Future<void> _transferRoom(Map<String, dynamic> room) async {
    final controller = TextEditingController();
    final uid = await showDialog<String>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('نقل ملكية الغرفة'),
      content: TextField(controller: controller, decoration: const InputDecoration(labelText: 'معرف العضو الجديد')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')),
        FilledButton(onPressed: () => Navigator.pop(ctx, controller.text.trim()),
          child: const Text('نقل الملكية')),
      ],
    ));
    controller.dispose();
    if (uid == null || uid.isEmpty || !_sessionCurrent) return;
    try {
      await _callRoomService(FirebaseFunctions.instance.httpsCallable('transferRoomOwnership'), {
        'roomId': room['roomId'], 'newOwnerUid': uid,
      });
      if (!_sessionCurrent) return;
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تم نقل ملكية الغرفة.')));
    } on FirebaseFunctionsException catch (error) {
      if (_sessionCurrent) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(error.message ?? 'تعذر نقل الملكية.')));
    }
  }

  Future<bool> _openRoom(Map<String, dynamic> room) async {
    if (!_sessionCurrent || ModalRoute.of(context)?.isCurrent != true || !TickerMode.of(context)) return false;
    await Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => ChatRoomScreen(
        chatId: room['roomId'] as String,
        currentUserId: _memberUid,
        isPublicRoom: room['kind'] == 'public',
        isSuperAdmin: room['isSuperAdmin'] == true,
        isRoomOwner: room['isRoomOwner'] == true,
        isModerator: room['isModerator'] == true,
        peerName: room['name'] as String?,
      ),
    ));
    return true;
  }

  Future<bool> _openModeration(Map<String, dynamic> room) async {
    if (!_sessionCurrent || ModalRoute.of(context)?.isCurrent != true || !TickerMode.of(context)) return false;
    await Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => RoomModerationScreen(
        roomId: room['roomId'] as String,
        roomName: room['name'] as String? ?? 'الغرفة',
        canAssignGuestApproval: room['isSuperAdmin'] == true,
      ),
    ));
    return true;
  }

  Widget _roomCard(Map<String, dynamic> room, {required bool joined}) {
    final count = room['memberCount'] is num
        ? (room['memberCount'] as num).toInt()
        : 0;
    final capacity = room['capacity'] is num
        ? (room['capacity'] as num).toInt()
        : 0;

    final actions = <Widget>[];
    if (joined) {
      if (room['canApproveGuestAccess'] == true && room['kind'] == 'public' && room['audience'] != 'all_ages') {
        actions.add(IconButton(
          tooltip: 'اعتماد دخول الضيوف إلى الغرفة',
          onPressed: _roomActionsBusy ? null : () => _enableGuestAudience(room),
          icon: const Icon(Icons.verified_user_outlined),
        ));
      }
      if (room['isRoomOwner'] == true) {
        actions.add(
          PopupMenuButton<String>(
            tooltip: 'خيارات الغرفة',
            enabled: !_roomActionsBusy,
            onSelected: (value) {
              if (value == 'renew') _renewRoom(room);
              if (value == 'transfer') _transferRoom(room);
              if (value == 'close') _closeRoom(room);
            },
            itemBuilder: (_) => [
              if (RoomRenewalIntent.eligible(room))
                PopupMenuItem(value:'renew',enabled:!_renewals.blocksNew&&!_rentalOutcomeUncertain,child:const Text('تجديد الاستئجار')),
              const PopupMenuItem(value: 'transfer', child: Text('نقل الملكية')),
              const PopupMenuItem(value: 'close', child: Text('إغلاق الغرفة')),
            ],
          ),
        );
      } else {
        actions.add(
          IconButton(
            tooltip: 'مغادرة الغرفة',
            onPressed: _roomActionsBusy ? null : () => _leaveRoom(room),
            icon: const Icon(Icons.logout),
          ),
        );
      }
    }
    actions.add(RoomEntryActions(room: room, joined: joined,
      coordinator: _entries, onResult: _roomEntryResult, otherActionBusy: _joining||_renewals.busy));

    final summary = ListTile(
      contentPadding: EdgeInsets.zero,
      leading: CircleAvatar(
        child: Icon(joined ? Icons.forum_outlined : Icons.meeting_room_outlined),
      ),
      title: Text(room['name'] as String? ?? 'غرفة X-Mood-Platform'),
      subtitle: Text(
        '${room['kind'] == 'private' ? 'خاصة' : 'عامة'}'
        ' • الأعضاء: $count${capacity > 0 ? ' / $capacity' : ''}',
      ),
    );

    return ResponsiveRoomCard(summary: summary, actions: actions);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.section == RoomSection.public
            ? AppLanguageService.tr(ar: 'الغرف العامة', en: 'Public rooms', es: 'Salas públicas', fr: 'Salons publics')
            : widget.section == RoomSection.rentedPrivate
                ? AppLanguageService.tr(ar: 'الغرف الخاصة المستأجرة', en: 'Rented private rooms', es: 'Salas privadas alquiladas', fr: 'Salons privés loués')
                : AppLanguageService.tr(ar: 'الغرف والمجتمعات', en: 'Rooms and communities', es: 'Salas y comunidades', fr: 'Salons et communautés')),
        actions: [
          IconButton(
            tooltip: 'تحديث',
            onPressed: _sessionCurrent && !_roomActionsBusy ? _refresh : null,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: !_sessionCurrent ? Center(child: Text(AppLanguageService.tr(
        ar: 'انتهت صلاحية الجلسة. افتح الغرف بعد تسجيل الدخول.', en: 'This session is no longer valid. Open rooms after signing in.',
        es: 'Esta sesión ya no es válida. Abre las salas después de iniciar sesión.', fr: 'Cette session n’est plus valide. Ouvrez les salons après connexion.')))
      : FutureBuilder<RoomEntryProjection>(
        future: _roomsFuture,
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
                    const Text('تعذر تحميل الغرف. تحقق من الاتصال والصلاحيات.'),
                    TextButton(onPressed: _refresh, child: const Text('إعادة المحاولة')),
                  ],
                ),
              ),
            );
          }
          final data = snapshot.data!;
          bool includesRoom(Map<String, dynamic> room) =>
              widget.section == RoomSection.all ||
              (widget.section == RoomSection.public && room['kind'] == 'public') ||
              (widget.section == RoomSection.rentedPrivate && room['kind'] == 'private');
          final joined = data.joined.where(includesRoom).toList();
          final discoverable = data.discoverable.where(includesRoom).toList();
          return Align(
            alignment: AlignmentDirectional.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1120),
              child: ListView(
                padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(child: Text('غرفي', style: Theme.of(context).textTheme.titleLarge)),
                  if (widget.section != RoomSection.public)
                  FilledButton.tonalIcon(
                    onPressed: _roomActionsBusy || _rentalOutcomeUncertain || _renewals.blocksNew ? null : _rentRoom,
                    icon: const Icon(Icons.add_home_work_outlined),
                    label: const Text('استئجار غرفة'),
                  ),
                ],
              ),
              if ((_renewals.pending!=null||_renewals.journalInvalid) && widget.section!=RoomSection.public)
                RoomRenewalRecoveryNotice(busy:_roomActionsBusy,pending:_renewals.pending,invalid:_renewals.journalInvalid,onRetry:_retryRenewal),
              if (_rentalOutcomeUncertain && widget.section != RoomSection.public)
                Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(AppLanguageService.tr(
                  ar: 'لم نتأكد من نتيجة الاستئجار. تحقّق من سجل الغرف والمحفظة قبل تقديم طلب آخر.',
                  en: 'Rental result is unconfirmed. Verify rooms and wallet records before another request.',
                  es: 'El resultado del alquiler no está confirmado. Verifica las salas y la cartera antes de otra solicitud.',
                  fr: 'Le résultat de location reste non confirmé. Vérifiez les salons et le portefeuille avant une autre demande.'))),
              const SizedBox(height: 8),
              if (joined.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 16),
                  child: Text('لم تنضم إلى أي غرفة بعد.'),
                )
              else
                ...joined.map((room) => _roomCard(room, joined: true)),
              if (widget.section != RoomSection.rentedPrivate) ...[
                const SizedBox(height: 20),
                Text('غرف عامة متاحة', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                if (discoverable.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 16),
                    child: Text('لا توجد غرف عامة مناسبة متاحة حالياً.'),
                  )
                else
                  ...discoverable.map((room) => _roomCard(room, joined: false)),
              ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
