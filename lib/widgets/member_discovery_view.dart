import 'dart:async';
import 'package:flutter/material.dart';
import '../services/app_language_service.dart';

String _tr(String ar,String en,String es,String fr)=>AppLanguageService.tr(ar:ar,en:en,es:es,fr:fr);

/// The discovery callable is the only source of membership eligibility. Keep
/// just the fields necessary to render cards, never links, images or private data.
class DiscoverableMember {
  const DiscoverableMember(this.uid,this.name,this.username,this.country,this.interests,this.relationship,this.boosted);
  final String uid,name,username,country,relationship;
  final List<String> interests;
  final bool boosted;
  static bool _validUid(Object? raw)=>raw is String&&raw.isNotEmpty&&raw.length<=128&&raw.trim()==raw&&
    raw!='.'&&raw!='..'&&!raw.codeUnits.any((unit)=>unit==0x2f||unit==0x5c||unit<0x20||unit==0x7f);
  static List<DiscoverableMember> parse(Object? raw,String viewer){
    if(raw is! Map||raw['members'] is! List)throw const FormatException('INVALID_DISCOVERY');
    final rows=raw['members'] as List;
    if(rows.length>50)throw const FormatException('INVALID_DISCOVERY');
    final seen=<String>{};final result=<DiscoverableMember>[];
    for(final item in rows){
      if(item is! Map)throw const FormatException('INVALID_MEMBER');
      final uid=item['uid'],name=item['displayName'],username=item['username'],country=item['country'],interests=item['interests'],relationship=item['maritalStatus'],boosted=item['isBoosted'];
      if(!_validUid(uid)||uid==viewer||!seen.add(uid as String)||name is! String||name.trim().isEmpty||name.length>256||
        username is! String||username.length>128||country is! String||country.length>128||relationship is! String||relationship.length>128||
        interests is! List||interests.length>20||interests.any((value)=>value is! String||value.length>256)||boosted is! bool){
        throw const FormatException('INVALID_MEMBER');
      }
      result.add(DiscoverableMember(uid as String,name=='X-Mood-Platform Member'?'X-MOOD PLATFORM':name,username,country,List<String>.unmodifiable(interests.cast<String>()),relationship,boosted));
    }
    return List<DiscoverableMember>.unmodifiable(result);
  }
  bool matches(String query){
    final lower=query.trim().toLowerCase();
    return lower.isEmpty||[username,country,relationship,...interests].any((value)=>value.toLowerCase().contains(lower));
  }
}

/// The actual members-stage component. A fresh server list must still include
/// the selected member before the already-protected profile route is opened.
class MemberDiscoveryView extends StatefulWidget {
  const MemberDiscoveryView({super.key,required this.viewerUid,required this.currentUid,required this.authChanges,
    required this.stageEpoch,required this.load,required this.openProfile});
  final String viewerUid;
  final String? Function() currentUid;
  final Stream<String?> authChanges;
  final int? Function() stageEpoch;
  final Future<Object?> Function() load;
  final Future<void> Function(String) openProfile;
  @override
  State<MemberDiscoveryView> createState()=>_MemberDiscoveryViewState();
}
class _MemberDiscoveryViewState extends State<MemberDiscoveryView>{
  late final String _viewer=widget.viewerUid;
  StreamSubscription<String?>? _auth;
  final _query=TextEditingController();
  List<DiscoverableMember> _members=const [];
  bool _invalid=false,_loading=true,_failed=false,_filter=false,_unavailable=false;
  Future<void>? _pending,_opening;
  bool get _current=>mounted&&!_invalid&&widget.viewerUid==_viewer&&widget.currentUid()==_viewer;
  @override
  void initState(){
    super.initState();_invalid=_viewer.isEmpty||widget.currentUid()!=_viewer;
    _auth=widget.authChanges.listen((uid){if(uid!=_viewer)_invalidate();},onError:(Object _)=>_invalidate());
    AppLanguageService.currentLocale.addListener(_languageChanged);
    if(_current)unawaited(_refresh());
  }
  @override
  void didUpdateWidget(covariant MemberDiscoveryView oldWidget){super.didUpdateWidget(oldWidget);if(widget.viewerUid!=_viewer)_invalidate();}
  @override
  void dispose(){_invalid=true;_members=const [];_query.dispose();unawaited(_auth?.cancel());AppLanguageService.currentLocale.removeListener(_languageChanged);super.dispose();}
  void _languageChanged(){if(mounted)setState((){});}
  void _invalidate(){if(_invalid)return;_invalid=true;_members=const [];if(mounted)setState((){});}
  Future<void> _refresh(){
    if(!_current)return Future<void>.value();
    if(_opening!=null)return _opening!;
    if(_pending!=null)return _pending!;
    setState((){_loading=true;_failed=false;_unavailable=false;_members=const [];});
    final operation=_load();_pending=operation;return operation;
  }
  Future<void> _load()async{
    try{
      final raw=await Future<Object?>.sync(widget.load);
      if(!_current)return;
      final parsed=DiscoverableMember.parse(raw,_viewer);
      setState(()=>_members=parsed);
    }catch(_){if(_current)setState(()=>_failed=true);}
    finally{if(_current){_pending=null;setState(()=>_loading=false);}}
  }
  Future<void> _open(String uid){
    final epoch=widget.stageEpoch();
    if(!_current||epoch==null||_loading||_opening!=null||!_members.any((item)=>item.uid==uid))return Future<void>.value();
    setState(()=>_unavailable=false);
    final operation=_verifyAndOpen(uid,epoch);_opening=operation;return operation;
  }
  Future<void> _verifyAndOpen(String uid,int epoch)async{
    try{
      final raw=await Future<Object?>.sync(widget.load);
      if(!_current||widget.stageEpoch()!=epoch)return;
      final fresh=DiscoverableMember.parse(raw,_viewer);
      setState(()=>_members=fresh);
      if(!fresh.any((item)=>item.uid==uid)){setState(()=>_unavailable=true);return;}
      if(!_current||widget.stageEpoch()!=epoch)return;
      await widget.openProfile(uid);
    }catch(_){if(_current&&widget.stageEpoch()==epoch)setState((){_members=const [];_failed=true;});}
    finally{if(_current){setState(()=>_opening=null);}}
  }
  @override
  Widget build(BuildContext context){
    final members=_members.where((member)=>!_filter||member.matches(_query.text)).toList(growable:false);
    final title=_tr('الأعضاء','Members','Miembros','Membres');
    final discover=_tr('استكشاف الأعضاء','Discover members','Descubrir miembros','Découvrir les membres');
    return Scaffold(appBar:AppBar(title:Text(title),actions:[IconButton(key:const ValueKey('discovery-refresh'),
      tooltip:_tr('تحديث','Refresh','Actualizar','Actualiser'),onPressed:_current&&_opening==null?_refresh:null,icon:const Icon(Icons.refresh))]),
      body:!_current?Center(child:Text(_tr('هذه الجلسة لم تعد صالحة.','This session is no longer valid.','Esta sesión ya no es válida.','Cette session n’est plus valide.'))):
        Column(children:[Padding(padding:const EdgeInsets.fromLTRB(12,4,12,4),child:SizedBox(width:double.infinity,
          child:OutlinedButton.icon(key:const ValueKey('discovery-filter'),onPressed:(){setState((){_filter=!_filter;_query.clear();});},
            icon:Icon(_filter?Icons.close:Icons.search),label:Text(discover)))),
          if(_filter)Padding(padding:const EdgeInsets.symmetric(horizontal:12),child:TextField(controller:_query,key:const ValueKey('discovery-query'),
            maxLength:128,onChanged:(_)=>setState((){}),decoration:InputDecoration(labelText:_tr('بحث ضمن الأعضاء المحمّلين','Search loaded members','Buscar miembros cargados','Rechercher les membres chargés'),
              helperText:_tr('اسم المستخدم، البلد، الاهتمامات، الحالة العاطفية','Username, country, interests, relationship','Usuario, país, intereses, relación','Identifiant, pays, intérêts, relation'),helperMaxLines:2))),
          if(_unavailable)Padding(padding:const EdgeInsets.all(8),child:Text(_tr('هذا الملف لم يعد متاحاً.','This profile is no longer available.','Este perfil ya no está disponible.','Ce profil n’est plus disponible.'))),
          Expanded(child:_loading?const Center(child:CircularProgressIndicator()):_failed?Center(child:Wrap(alignment:WrapAlignment.center,children:[Text(_tr('تعذر تحميل قائمة الأعضاء.','Could not load members.','No se pudieron cargar miembros.','Impossible de charger les membres.')),
            TextButton(key:const ValueKey('discovery-retry'),onPressed:_refresh,child:Text(_tr('إعادة المحاولة','Retry','Reintentar','Réessayer')))])):
            RefreshIndicator(onRefresh:_refresh,child:ListView.separated(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.all(12),
              itemCount:members.isEmpty?1:members.length,separatorBuilder:(_,__)=>const SizedBox(height:6),itemBuilder:(context,index){
                if(members.isEmpty)return Text(_tr('لا توجد نتائج متاحة حالياً.','No available results.','No hay resultados disponibles.','Aucun résultat disponible.'));
                final member=members[index];
                return Card(child:ListTile(key:ValueKey('discover-${member.uid}'),leading:const CircleAvatar(child:Icon(Icons.person_outline)),
                  title:Text(member.name,maxLines:1,overflow:TextOverflow.ellipsis),subtitle:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:[
                    if(member.username.isNotEmpty)Text('@${member.username}',maxLines:1,overflow:TextOverflow.ellipsis),
                    if(member.boosted)Text(_tr('ظهور معزز','Promoted listing','Perfil promocionado','Profil mis en avant'))]),
                  trailing:const Icon(Icons.chevron_right),onTap:_opening==null?()=>_open(member.uid):null));
              })))]) );
  }
}
