import 'dart:async';
import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import '../services/member_notification_projection.dart';

String _text(String ar,String en,String es,String fr)=>AppLanguageService.tr(ar:ar,en:en,es:es,fr:fr);

/// Real member notification UI. All requests are supplied by the existing
/// authenticated screen adapter; this component has no provider dependencies.
class MemberNotificationView extends StatefulWidget {
  const MemberNotificationView({super.key,required this.memberUid,required this.currentUid,
    required this.authChanges,required this.load,required this.markRead});
  final String memberUid;
  final String? Function() currentUid;
  final Stream<String?> authChanges;
  final Future<Object?> Function(String locale) load;
  final Future<Object?> Function(String id) markRead;
  @override
  State<MemberNotificationView> createState()=>_MemberNotificationViewState();
}

class _MemberNotificationViewState extends State<MemberNotificationView>{
  late final String _member;
  StreamSubscription<String?>? _auth;
  bool _invalidated=false,_loading=true,_failed=false,_unconfirmed=false;
  int _readEpoch=0;
  List<MemberNotification> _items=const [];
  String? _marking;
  Future<void>? _reading,_mutation;
  bool get _current=>mounted&&!_invalidated&&widget.memberUid==_member&&widget.currentUid()==_member;
  @override
  void initState(){
    super.initState();_member=widget.memberUid;
    _invalidated=_member.isEmpty||widget.currentUid()!=_member;
    _auth=widget.authChanges.listen((uid){if(uid!=_member)_invalidate();},onError:(Object _)=>_invalidate());
    AppLanguageService.currentLocale.addListener(_languageChanged);
    if(_current)unawaited(_read(force:true));
  }
  @override
  void didUpdateWidget(covariant MemberNotificationView oldWidget){
    super.didUpdateWidget(oldWidget);
    if(oldWidget.memberUid!=widget.memberUid)_invalidate();
  }
  @override
  void dispose(){
    _invalidated=true;_readEpoch++;_items=const [];
    AppLanguageService.currentLocale.removeListener(_languageChanged);
    unawaited(_auth?.cancel());super.dispose();
  }
  void _invalidate(){
    if(_invalidated)return;
    _invalidated=true;_readEpoch++;_items=const [];_marking=null;_unconfirmed=false;
    if(mounted)setState((){});
  }
  void _languageChanged(){
    if(!_current)return;
    setState(()=>_items=const []);
    unawaited(_read(force:true));
  }
  Future<void> _read({bool force=false}){
    if(!_current)return Future<void>.value();
    if(!force&&_reading!=null)return _reading!;
    final epoch=++_readEpoch,locale=AppLanguageService.languageCode;
    setState((){_loading=true;_failed=false;});
    final operation=_load(epoch,locale);
    _reading=operation;
    return operation;
  }
  Future<void> _load(int epoch,String locale)async{
    try{
      final raw=await Future<Object?>.sync(()=>widget.load(locale));
      if(!_current||epoch!=_readEpoch||locale!=AppLanguageService.languageCode)return;
      final result=MemberNotificationProjection.parse(raw);
      setState((){_items=result;_failed=false;});
    }catch(_){
      if(_current&&epoch==_readEpoch)setState((){_items=const [];_failed=true;});
    }finally{
      if(_current&&epoch==_readEpoch){
        _reading=null;setState(()=>_loading=false);
      }
    }
  }
  /// Pull-to-refresh must await the actual read, including a pending update.
  Future<void> _refresh(){
    if(_mutation!=null)return _mutation!;
    if(_current&&_unconfirmed)setState(()=>_unconfirmed=false);
    return _read();
  }

  Future<void> _mark(String id){
    if(!_current||_loading||_marking!=null||
      !_items.any((item)=>item.id==id&&!item.isRead))return Future<void>.value();
    setState((){_marking=id;_unconfirmed=false;});
    final operation=_update(id);
    _mutation=operation;
    return operation;
  }
  Future<void> _update(String id)async{
    bool acknowledged=false;
    try{
      final reply=await Future<Object?>.sync(()=>widget.markRead(id));
      acknowledged=MemberNotificationProjection.exactReadReceipt(reply,id);
    }catch(_){/* A lost response doesn't prove the transaction failed. */}
    if(!_current)return;
    try{
      // Always re-read even on ambiguous outcome; never optimistically mark
      // any row or send an automatic duplicate write. The verified list is
      // authoritative even if a notification was concurrently removed.
      await _read(force:true);
      while(_current&&_reading!=null){await _reading!;}
      if(!_current)return;
      final records=_items.where((item)=>item.id==id);
      setState(()=>_unconfirmed=!acknowledged||_failed||records.any((item)=>!item.isRead));
    }finally{
      if(_current){
        _mutation=null;setState(()=>_marking=null);
      }
    }
  }
  String _official(String text)=>text.replaceAll(RegExp('X-Mood[- ]Platform',caseSensitive:false),'X-MOOD PLATFORM');
  String _title(MemberNotification item){
    switch(item.type){
      case 'direct_message':
        switch(item.role){
          case 'owner':return 'Super Owner';
          case 'administration':return _text('إدارة X-MOOD PLATFORM','X-MOOD PLATFORM administration','Administración de X-MOOD PLATFORM','Administration de X-MOOD PLATFORM');
          case 'anonymous':return _text('مجهول','Anonymous','Anónimo','Anonyme');
          default:return _text('رسالة جديدة','New message','Nuevo mensaje','Nouveau message');
        }
      case 'owner_review_notice':return _text('إشعار إداري','Administrative notice','Notificación administrativa','Notification administrative');
      case 'owner_live_stream':return _text('بث مباشر من Super Owner','Live stream from Super Owner','Transmisión en directo de Super Owner','Diffusion en direct de Super Owner');
      case 'coin_purchase_payment_instructions':return _text('تعليمات دفع من Super Owner','Payment instructions from Super Owner','Instrucciones de pago de Super Owner','Instructions de paiement de Super Owner');
      case 'conversation_notice':return _text('إشعار محادثة','Conversation notification','Notificación de conversación','Notification de conversation');
      default:return item.title.isEmpty?_text('إشعار من X-MOOD PLATFORM','Notification from X-MOOD PLATFORM','Notificación de X-MOOD PLATFORM','Notification de X-MOOD PLATFORM'):_official(item.title);
    }
  }
  String _body(MemberNotification item){
    switch(item.type){
      case 'direct_message':return _text('لديك رسالة جديدة. افتح المحادثات لقراءتها.','You have a new message. Open conversations to read it.','Tienes un mensaje nuevo. Abre las conversaciones para leerlo.','Vous avez un nouveau message. Ouvrez les conversations pour le lire.');
      case 'owner_review_notice':return _text('تم نشر إشعار إداري في محادثتك. افتح المحادثات للاطلاع عليه.','An administrative notice was posted in your conversation. Open conversations to view it.','Se publicó un aviso administrativo en tu conversación. Abre las conversaciones para verlo.','Un avis administratif a été publié dans votre conversation. Ouvrez les conversations pour le consulter.');
      case 'owner_live_stream':return _text('أرسل Super Owner بثاً مباشراً في محادثتك.','Super Owner sent a live stream in your conversation.','Super Owner envió una transmisión en directo a tu conversación.','Super Owner a envoyé une diffusion en direct dans votre conversation.');
      case 'coin_purchase_payment_instructions':return _text('أرسل Super Owner تعليمات الدفع لطلب BetaCoins. افتح المحادثات للاطلاع عليها.','Super Owner sent payment instructions for a BetaCoins request. Open conversations to view them.','Super Owner envió instrucciones de pago para una solicitud de BetaCoins. Abre las conversaciones para verlas.','Super Owner a envoyé des instructions de paiement pour une demande de BetaCoins. Ouvrez les conversations pour les consulter.');
      case 'conversation_notice':return _text('لديك إشعار في المحادثات. افتح المحادثات للاطلاع عليه.','You have a conversation notification. Open conversations to view it.','Tienes una notificación en las conversaciones. Ábrelas para verla.','Vous avez une notification dans les conversations. Ouvrez-les pour la consulter.');
      default:return _official(item.body);
    }
  }
  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:Text(_text('الإشعارات','Notifications','Notificaciones','Notifications')),
      actions:[IconButton(key:const ValueKey('notification-refresh'),
        tooltip:_text('تحديث الإشعارات','Refresh notifications','Actualizar notificaciones','Actualiser les notifications'),
        onPressed:_current&&!_loading&&_marking==null?_refresh:null,icon:const Icon(Icons.refresh))]),
    body:!_current?Center(child:Text(_text('انتهت صلاحية هذه الجلسة.','This session is no longer valid.','Esta sesión ya no es válida.','Cette session n’est plus valide.'))):
      Column(children:[
        if(_loading)const LinearProgressIndicator(key:ValueKey('notification-loading')),
        if(_unconfirmed)Padding(padding:const EdgeInsets.all(8),child:Text(
          _text('لم نتأكد من تحديث الإشعار. أعد التحديث.','Notification update was not confirmed. Refresh to check.','No se confirmó la actualización. Actualiza para comprobarlo.','La mise à jour n’est pas confirmée. Actualisez pour vérifier.'),
          key:const ValueKey('notification-unconfirmed'),textAlign:TextAlign.center)),
        Expanded(child:_failed?Center(child:TextButton(key:const ValueKey('notification-retry'),onPressed:_refresh,
          child:Text(_text('تعذر تحميل الإشعارات؛ أعد المحاولة','Could not load notifications. Retry.','No se pudieron cargar las notificaciones. Reintentar.','Impossible de charger les notifications. Réessayer.')))):
          RefreshIndicator(onRefresh:_refresh,child:ListView(
            key:const PageStorageKey('member-notification-list'),physics:const AlwaysScrollableScrollPhysics(),
            padding:const EdgeInsets.all(12),children:[
              if(!_loading&&_items.isEmpty)Padding(padding:const EdgeInsets.all(16),child:Text(
                _text('لا توجد إشعارات حالياً.','No notifications yet.','Todavía no hay notificaciones.','Aucune notification pour le moment.'),
                key:const ValueKey('notification-empty'),textAlign:TextAlign.center)),
              for(final item in _items)Card(child:ListTile(
                key:ValueKey('notification-row-${item.id}'),
                leading:Icon(item.isRead?Icons.notifications_none:Icons.notifications_active_outlined),
                title:Text(_title(item)),subtitle:Text(_body(item)),
                trailing:item.isRead?Icon(Icons.done,key:ValueKey('notification-read-${item.id}'),size:18):
                  IconButton(key:ValueKey('notification-mark-${item.id}'),
                    tooltip:_text('تحديد كمقروء','Mark as read','Marcar como leída','Marquer comme lue'),
                    onPressed:_loading||_marking!=null?null:()=>_mark(item.id),
                    icon:const Icon(Icons.mark_email_read_outlined)),
              )),
            ]))),
      ]),
  );
}
