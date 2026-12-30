import 'package:flutter/material.dart';
import '../services/app_language_service.dart';
import '../services/room_renewal_intent.dart';

String _tr(String ar,String en,String es,String fr)=>AppLanguageService.tr(ar:ar,en:en,es:es,fr:fr);

/// Actual member confirmation: one immutable server plan, no price fallback.
class RoomRenewalOffer extends StatefulWidget {
  const RoomRenewalOffer({super.key,required this.plans,required this.roomName,required this.capacity});
  final List<RoomRenewalPlan> plans;
  final String roomName;
  final int capacity;
  @override
  State<RoomRenewalOffer> createState()=>_RoomRenewalOfferState();
}
class _RoomRenewalOfferState extends State<RoomRenewalOffer>{
  RoomRenewalPlan? selected;
  @override
  Widget build(BuildContext context)=>AlertDialog(title:Text(_tr('تجديد استئجار الغرفة','Renew room rental','Renovar alquiler','Renouveler la location')),
    content:SizedBox(width:420,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      Text(widget.roomName),Text('${widget.capacity} ${_tr('عضو','members','miembros','membres')}'),
      for(final plan in widget.plans)ListTile(key:ValueKey('renew-plan-${plan.id}'),selected:selected?.id==plan.id,
        leading:Icon(selected?.id==plan.id?Icons.radio_button_checked:Icons.radio_button_unchecked),
        title:Text(plan.name),subtitle:Text('${plan.days} ${_tr('يوم','days','días','jours')} • ${plan.price} BetaCoins'),
        onTap:()=>setState(()=>selected=plan)),
    ]))),actions:[TextButton(onPressed:()=>Navigator.pop(context),child:Text(_tr('إلغاء','Cancel','Cancelar','Annuler'))),
      FilledButton(key:const ValueKey('renew-confirm'),onPressed:selected==null?null:()=>Navigator.pop(context,selected),
        child:Text(_tr('تأكيد التجديد','Confirm renewal','Confirmar renovación','Confirmer le renouvellement')))]);
}

class RoomRenewalRecoveryNotice extends StatelessWidget {
  const RoomRenewalRecoveryNotice({super.key,required this.busy,required this.pending,required this.invalid,required this.onRetry});
  final bool busy,invalid;
  final RoomRenewalIntent? pending;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context)=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
    Text(_tr('نتيجة التجديد غير مؤكدة. تحقّق من سجل الغرف والمحفظة قبل تقديم طلب جديد.','Renewal is unconfirmed. Verify rooms and wallet records before a new request.','La renovación no está confirmada. Verifica las salas y la cartera antes de una nueva solicitud.','Le renouvellement reste non confirmé. Vérifiez les salons et le portefeuille avant une nouvelle demande.')),
    if(pending!=null&&!invalid) ...[Text('${pending!.plan.name} • ${pending!.plan.days} ${_tr('يوم','days','días','jours')} • ${pending!.plan.price} BetaCoins'),
      OutlinedButton(key:const ValueKey('renew-recover'),onPressed:busy?null:onRetry,
        child:Text(_tr('إعادة محاولة الطلب نفسه فقط','Retry the same request only','Reintentar solo la misma solicitud','Réessayer uniquement la même demande')))],
  ]);
}
