import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import 'service_unavailable_notice.dart';

/// Chapter 18 entry points, not admissions. The support-desk server and
/// delegated first-responder grants are not operational; these entries never
/// collect a complaint, create a ticket, open a route or claim receipt.
enum UnavailableSupportDesk { external, ads, mediaWorkspace }

class SupportDeskUnavailableEntry extends StatelessWidget {
  const SupportDeskUnavailableEntry({super.key,required this.desk,required this.bottomNavigationHeight});
  final UnavailableSupportDesk desk;
  final double bottomNavigationHeight;

  static String label(UnavailableSupportDesk desk)=>desk==UnavailableSupportDesk.external
    ? AppLanguageService.tr(ar:'مركز الإبلاغ عن الشكاوى والدعم التقني',
      en:'Complaints Reporting & Technical Support Center',
      es:'Centro de denuncias, quejas y soporte técnico',
      fr:'Centre de signalement des plaintes et assistance technique')
    : AppLanguageService.tr(ar:'التواصل وخدمة العملاء',
      en:'Contact & Customer Service',es:'Contacto y atención al cliente',
      fr:'Contact et service client');

  @override
  Widget build(BuildContext context)=>ValueListenableBuilder<Locale>(
    valueListenable:AppLanguageService.currentLocale,
    builder:(context,_,__)=>_entry(context),
  );

  Widget _entry(BuildContext context){
    void notify()=>showServiceStatusNotice(context,serviceUnavailableMessage(),
      bottomNavigationHeight:bottomNavigationHeight);
    final entryKey=ValueKey('support-entry-${desk.name}');
    if(desk==UnavailableSupportDesk.external){
      return TextButton(key:entryKey,onPressed:notify,
        child:Text(label(desk),textAlign:TextAlign.center));
    }
    final office=desk==UnavailableSupportDesk.ads
      ? AppLanguageService.tr(ar:'مكتب الإعلانات',en:'Ads desk',es:'Oficina de publicidad',fr:'Bureau Ads')
      : AppLanguageService.tr(ar:'مكتب مساحة الإعلام',en:'Media Workspace desk',
        es:'Oficina de medios',fr:'Bureau Media Workspace');
    return Card(child:ListTile(key:entryKey,
      leading:const Icon(Icons.support_agent_outlined),
      title:Text(label(desk)),subtitle:Text(office),
      trailing:const Icon(Icons.info_outline),
      onTap:notify));
  }
}
