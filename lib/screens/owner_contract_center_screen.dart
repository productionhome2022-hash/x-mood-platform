import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';
import '../services/app_language_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
const _ownerContractTranslations = {"مركز العقود والاتفاقيات":["Contracts and Agreements Center","Centro de contratos y acuerdos","Centre des contrats et accords"],"تحديث":["Refresh","Actualizar","Actualiser"],"إنشاء عقد":["Create contract","Crear contrato","Créer un contrat"],"إدارة مركزية للعقود والإصدارات والتوقيعات. لا يصبح العقد نافذاً قبل اكتمال التوقيعات واعتماد النفاذ.":["Centralized contract, version and signature management. A contract takes effect only after all signatures and activation approval.","Gestión centralizada de contratos, versiones y firmas. El contrato entra en vigor solo tras completar las firmas y aprobar su activación.","Gestion centralisée des contrats, versions et signatures. Le contrat ne prend effet qu’après toutes les signatures et l’approbation."],"لا توجد عقود مسجلة حالياً.":["No contracts are currently registered.","Actualmente no hay contratos registrados.","Aucun contrat n’est actuellement enregistré."],"عقد دون عنوان":["Untitled contract","Contrato sin título","Contrat sans titre"],"عرض نص العقد":["View contract text","Ver el texto del contrato","Afficher le texte du contrat"],"سبب الإجراء":["Reason for this action","Motivo de esta acción","Motif de cette action"],"سبب الإلغاء أو التعليق أو الإنهاء":["Reason for cancellation, suspension or termination","Motivo de cancelación, suspensión o finalización","Motif d’annulation, de suspension ou de résiliation"],"إلغاء":["Cancel","Cancelar","Annuler"],"متابعة":["Continue","Continuar","Continuer"],"توقيع الشركة":["Company signature","Firma de la empresa","Signature de l’entreprise"],"سيُثبت توقيع الشركة على الإصدار والبصمة المعروضين. يتطلب الإجراء جلسة مالك موثقة وMFA وبريداً إلكترونياً متحققاً وإعادة تحقق حديثة.":["The company signature applies to the displayed version and hash. This action requires a verified owner session, MFA, a verified email and recent re-authentication.","La firma de la empresa se aplica a la versión y al hash mostrados. Esta acción requiere una sesión de propietario verificada, MFA, correo verificado y reautenticación reciente.","La signature de l’entreprise porte sur la version et l’empreinte affichées. Cette action nécessite une session propriétaire vérifiée, MFA, un e-mail vérifié et une réauthentification récente."],"تأكيد التوقيع":["Confirm signature","Confirmar firma","Confirmer la signature"],"نص العقد":["Contract text","Texto del contrato","Texte du contrat"],"لا يوجد نص محفوظ.":["No contract text is stored.","No hay texto de contrato guardado.","Aucun texte de contrat n’est enregistré."],"إغلاق":["Close","Cerrar","Fermer"],"إرسال للمراجعة القانونية":["Send for legal review","Enviar a revisión legal","Envoyer pour examen juridique"],"اعتماد المراجعة":["Approve legal review","Aprobar revisión legal","Approuver l’examen juridique"],"اعتماد النسخة للإرسال":["Approve version for sending","Aprobar versión para envío","Approuver la version à envoyer"],"إتاحة العقد للطرف للتوقيع داخل X-MOOD PLATFORM":["Make contract available for counterparty signature in X-MOOD PLATFORM","Habilitar el contrato para firma de la contraparte en X-MOOD PLATFORM","Rendre le contrat disponible à la signature de la contrepartie dans X-MOOD PLATFORM"],"اعتماد النفاذ":["Activate contract","Activar contrato","Mettre le contrat en vigueur"],"تعليق العقد":["Suspend contract","Suspender contrato","Suspendre le contrat"],"إنهاء العقد":["Terminate contract","Finalizar contrato","Résilier le contrat"],"إعادة النفاذ":["Reinstate contract","Restablecer contrato","Remettre le contrat en vigueur"],"بدء التجديد أو التعديل":["Start renewal or amendment","Iniciar renovación o modificación","Démarrer le renouvellement ou la modification"],"إلغاء المسودة/الإجراء":["Cancel draft/action","Cancelar borrador/acción","Annuler le brouillon/l’action"],"هذا الحقل مطلوب":["This field is required","Este campo es obligatorio","Ce champ est obligatoire"],"إنشاء مسودة عقد":["Create contract draft","Crear borrador de contrato","Créer un brouillon de contrat"],"نوع العقد":["Contract type","Tipo de contrato","Type de contrat"],"عنوان العقد":["Contract title","Título del contrato","Titre du contrat"],"UID للطرف الآخر":["Counterparty UID","UID de la contraparte","UID de la contrepartie"],"اسم الطرف الآخر":["Counterparty name","Nombre de la contraparte","Nom de la contrepartie"],"البريد الإلكتروني الموثق للطرف الآخر":["Counterparty verified email","Correo verificado de la contraparte","E-mail vérifié de la contrepartie"],"النص الكامل للعقد":["Full contract text","Texto completo del contrato","Texte intégral du contrat"],"يجب ألا يقل النص عن 100 حرف.":["The text must contain at least 100 characters.","El texto debe tener al menos 100 caracteres.","Le texte doit contenir au moins 100 caractères."],"العملة (3 أحرف)":["Currency (3 letters)","Moneda (3 letras)","Devise (3 lettres)"],"القيمة بالوحدة الصغرى":["Amount in minor units","Importe en unidades menores","Montant en unités mineures"],"أدخل قيمة صحيحة غير سالبة.":["Enter a valid non-negative amount.","Introduce un importe válido no negativo.","Saisissez un montant valide non négatif."],"بيانات قانونية — تظل المسودة غير قابلة للإرسال حتى اكتمالها":["Legal details — the draft cannot be sent until complete","Datos legales: el borrador no se puede enviar hasta completarlos","Données juridiques — le brouillon ne peut pas être envoyé avant complétion"],"الاسم القانوني المثبت للشركة":["Company registered legal name","Nombre legal registrado de la empresa","Dénomination sociale enregistrée de l’entreprise"],"مرجع التسجيل القانوني للشركة":["Company legal registration reference","Referencia de registro legal de la empresa","Référence d’enregistrement légal de l’entreprise"],"اسم ممثل الشركة المخول":["Authorized company representative name","Nombre del representante autorizado","Nom du représentant autorisé"],"صفة وسند تمثيل الشركة":["Company representative capacity and authority","Cargo y facultad de representación","Qualité et pouvoir du représentant"],"دولة الاختصاص":["Jurisdiction country","País de jurisdicción","Pays de juridiction"],"القانون الواجب التطبيق":["Governing law","Ley aplicable","Droit applicable"],"المحكمة أو جهة فض النزاع":["Court or dispute resolution forum","Tribunal o foro de resolución de disputas","Tribunal ou instance de règlement des litiges"],"حفظ المسودة":["Save draft","Guardar borrador","Enregistrer le brouillon"],"أُنشئت المسودة:":["Draft created:","Borrador creado:","Brouillon créé:"],"النوع:":["Type:","Tipo:","Type :"],"الطرف الآخر:":["Counterparty:","Contraparte:","Contrepartie :"],"الحالة:":["Status:","Estado:","Statut :"],"الإصدار:":["Version:","Versión:","Version :"],"سجل:":["Record:","Registro:","Enregistrement :"],"القيمة بوحدات العملة الصغرى:":["Commitment in minor currency units:","Compromiso en unidades monetarias menores:","Engagement en unités monétaires mineures :"],"عضوية صُنّاع X-MOOD PLATFORM":["X-MOOD PLATFORM Creator Membership","Membresía de creadores X-MOOD PLATFORM","Adhésion des créateurs X-MOOD PLATFORM"],"تكليف مشرف إنتاج":["Production Supervisor Appointment","Nombramiento de supervisor de producción","Nomination du superviseur de production"],"تكليف المشرف العام للإنتاج":["General Production Supervisor Appointment","Nombramiento de supervisor general de producción","Nomination du superviseur général de production"],"تكليف المشرف العام للإعلانات":["General Advertising Supervisor Appointment","Nombramiento de supervisor general de publicidad","Nomination du superviseur général de publicité"],"اتفاقية مندوب إعلانات":["Advertising Representative Agreement","Acuerdo de representante publicitario","Accord de représentant publicitaire"],"الاتفاقية العامة للمؤثر":["Influencer Framework Agreement","Acuerdo marco de influencer","Accord-cadre influenceur"],"عقد عمل مؤثر مستقل":["Independent Influencer Work Contract","Contrato de trabajo de influencer independiente","Contrat de prestation d’influenceur indépendant"],"عقد إعلان مباشر":["Direct Advertising Contract","Contrato de publicidad directa","Contrat de publicité directe"],"تكليف مشرف قانوني وإداري":["Legal and Administrative Supervisor Appointment","Nombramiento de supervisor jurídico y administrativo","Nomination du superviseur juridique et administratif"],"تفويض مستقل بالتوقيع":["Independent Signing Delegation","Delegación independiente de firma","Délégation de signature indépendante"],"مسودة":["Draft","Borrador","Brouillon"],"قيد المراجعة القانونية":["Under legal review","En revisión legal","En examen juridique"],"بانتظار اعتماد المالك":["Awaiting owner approval","Pendiente de aprobación del propietario","En attente de l’approbation du propriétaire"],"جاهز للإرسال":["Ready to send","Listo para enviar","Prêt à envoyer"],"بانتظار توقيع الطرف الآخر":["Awaiting counterparty signature","Pendiente de firma de la contraparte","En attente de la signature de la contrepartie"],"بانتظار توقيع الشركة":["Awaiting company signature","Pendiente de firma de la empresa","En attente de la signature de l’entreprise"],"مكتمل التوقيع":["Signed","Firmado","Signé"],"نافذ":["Effective","Vigente","En vigueur"],"معلق":["Suspended","Suspendido","Suspendu"],"منتهٍ":["Expired","Vencido","Expiré"],"قيد التجديد أو التعديل":["Renewal or amendment in progress","Renovación o modificación en curso","Renouvellement ou modification en cours"],"منتهٍ بقرار إنهاء":["Terminated","Finalizado","Résilié"],"ملغى":["Cancelled","Cancelado","Annulé"],"تعذر تحميل مركز العقود.":["Unable to load the contract center.","No se pudo cargar el centro de contratos.","Impossible de charger le centre des contrats."],"تعذر تحميل مركز العقود. تحقق من الاتصال.":["Unable to load the contract center. Check your connection.","No se pudo cargar el centro de contratos. Comprueba tu conexión.","Impossible de charger le centre des contrats. Vérifiez votre connexion."],"تعذر إنشاء مسودة العقد.":["Unable to create the contract draft.","No se pudo crear el borrador del contrato.","Impossible de créer le brouillon du contrat."],"تعذر تحديث حالة العقد.":["Unable to update the contract status.","No se pudo actualizar el estado del contrato.","Impossible de mettre à jour le statut du contrat."],"تعذر توقيع العقد.":["Unable to sign the contract.","No se pudo firmar el contrato.","Impossible de signer le contrat."],"يجب كتابة سبب واضح لا يقل عن 10 أحرف.":["Enter a clear reason of at least 10 characters.","Escribe un motivo claro de al menos 10 caracteres.","Saisissez un motif clair d’au moins 10 caractères."]};
String _ownerContractText(String ar) { final values = _ownerContractTranslations[ar]; return AppLanguageService.tr(ar: ar, en: values?[0] ?? ar, es: values?[1] ?? ar, fr: values?[2] ?? ar); }


class OwnerContractCenterScreen extends StatefulWidget {
  const OwnerContractCenterScreen({super.key});

  @override
  State<OwnerContractCenterScreen> createState() => _OwnerContractCenterScreenState();
}

class _OwnerContractCenterScreenState extends State<OwnerContractCenterScreen> {
  final FirebaseFunctions _functions = FirebaseFunctions.instance;
  List<Map<String, dynamic>> _contracts = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  static const _types = <String, String>{
    'creator_membership': 'عضوية صُنّاع X-MOOD PLATFORM',
    'production_supervisor': 'تكليف مشرف إنتاج',
    'production_general_supervisor': 'تكليف المشرف العام للإنتاج',
    'advertising_general_supervisor': 'تكليف المشرف العام للإعلانات',
    'ad_representative_commission': 'اتفاقية مندوب إعلانات',
    'influencer_framework': 'الاتفاقية العامة للمؤثر',
    'influencer_campaign': 'عقد عمل مؤثر مستقل',
    'direct_advertiser': 'عقد إعلان مباشر',
    'legal_administrative_supervisor': 'تكليف مشرف قانوني وإداري',
    'signing_delegation': 'تفويض مستقل بالتوقيع',
  };

  static const _statuses = <String, String>{
    'draft': 'مسودة',
    'legal_review': 'قيد المراجعة القانونية',
    'pending_owner_approval': 'بانتظار اعتماد المالك',
    'ready_to_send': 'جاهز للإرسال',
    'awaiting_counterparty_signature': 'بانتظار توقيع الطرف الآخر',
    'awaiting_company_signature': 'بانتظار توقيع الشركة',
    'signed': 'مكتمل التوقيع',
    'effective': 'نافذ',
    'suspended': 'معلق',
    'expired': 'منتهٍ',
    'renewal_or_amendment': 'قيد التجديد أو التعديل',
    'terminated': 'منتهٍ بقرار إنهاء',
    'cancelled': 'ملغى',
  };

  @override
  void initState() { super.initState(); AppLanguageService.currentLocale.addListener(_onLocaleChanged); _load(); }
  void _onLocaleChanged() { if (mounted) setState(() {}); }
  @override
  void dispose() { AppLanguageService.currentLocale.removeListener(_onLocaleChanged); super.dispose(); }

  Future<void> _load() async {
    if (mounted) setState(() { _loading = true; _error = null; });
    try {
      final response = await _functions.httpsCallable('listOwnerContracts').call({
        'limit': 100,
      });
      final data = Map<String, dynamic>.from(response.data as Map);
      final contracts = (data['contracts'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList(growable: false);
      if (!mounted) return;
      setState(() {
        _contracts = contracts;
        _contracts.sort((a, b) =>
          ((b['recordVersion'] as num?)?.toInt() ?? 0)
              .compareTo((a['recordVersion'] as num?)?.toInt() ?? 0));
      });
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _ownerContractText('تعذر تحميل مركز العقود.'));
    } catch (_) {
      if (mounted) setState(() => _error = _ownerContractText('تعذر تحميل مركز العقود. تحقق من الاتصال.'));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createDraft() async {
    final input = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _CreateContractDialog(),
    );
    if (input == null || !mounted) return;
    setState(() { _busy = true; _error = null; });
    try {
      final response = await _functions.httpsCallable('createOwnerContractDraft').call({
        ...input,
        'idempotencyKey': const Uuid().v4().replaceAll('-', ''),
      });
      final data = Map<String, dynamic>.from(response.data as Map);
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('${_ownerContractText('أُنشئت المسودة:')} ${data['contractId']}'),
      ));
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _ownerContractText('تعذر إنشاء مسودة العقد.'));
    } catch (_) {
      if (mounted) setState(() => _error = _ownerContractText('تعذر إنشاء مسودة العقد.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _transition(Map<String, dynamic> contract, String nextStatus) async {
    if (_busy) return;
    String? reason;
    if (['cancelled', 'suspended', 'terminated'].contains(nextStatus)) {
      final controller = TextEditingController();
      reason = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(_ownerContractText('سبب الإجراء')),
          content: TextField(
            controller: controller,
            minLines: 3,
            maxLines: 5,
            decoration: InputDecoration(
              labelText: _ownerContractText('سبب الإلغاء أو التعليق أو الإنهاء'),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: Text(_ownerContractText('إلغاء'))),
            FilledButton(
              onPressed: () => Navigator.pop(context, controller.text.trim()),
              child: Text(_ownerContractText('متابعة')),
            ),
          ],
        ),
      );
      controller.dispose();
      if (reason == null || reason.trim().length < 10) {
        if (mounted && reason != null) {
          setState(() => _error = _ownerContractText('يجب كتابة سبب واضح لا يقل عن 10 أحرف.'));
        }
        return;
      }
    }
    setState(() { _busy = true; _error = null; });
    try {
      await _functions.httpsCallable('transitionOwnerContract').call({
        'contractId': contract['contractId'],
        'nextStatus': nextStatus,
        'expectedRecordVersion': contract['recordVersion'],
        'reason': reason,
      });
      await _load();
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _ownerContractText('تعذر تحديث حالة العقد.'));
    } catch (_) {
      if (mounted) setState(() => _error = _ownerContractText('تعذر تحديث حالة العقد.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signForCompany(Map<String, dynamic> contract) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(_ownerContractText('توقيع الشركة')),
        content: Text(
          'سيُثبت توقيع الشركة على الإصدار والبصمة المعروضين. '
          'يتطلب الإجراء جلسة مالك موثقة وMFA وبريداً إلكترونياً متحققاً وإعادة تحقق حديثة.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(_ownerContractText('إلغاء'))),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(_ownerContractText('تأكيد التوقيع'))),
        ],
      ),
    );
    if (confirmed != true || !mounted || _busy) return;
    setState(() { _busy = true; _error = null; });
    try {
      await _functions.httpsCallable('signContractForCompany').call({
        'contractId': contract['contractId'],
        'expectedVersion': contract['version'],
        'expectedContentHash': contract['contentHash'],
        'accept': true,
      });
      await _load();
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _ownerContractText('تعذر توقيع العقد.'));
    } catch (_) {
      if (mounted) setState(() => _error = _ownerContractText('تعذر توقيع العقد.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _showBody(Map<String, dynamic> contract) async {
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text((contract['title'] as String?) ?? _ownerContractText('نص العقد')),
        content: SizedBox(
          width: MediaQuery.sizeOf(context).width > 640 ? 520.0 : MediaQuery.sizeOf(context).width - 48,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const PlatformBrandLockup(compact: true),
                const SizedBox(height: 16),
                SelectableText((contract['body'] as String?) ?? _ownerContractText('لا يوجد نص محفوظ.')),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(_ownerContractText('إغلاق'))),
        ],
      ),
    );
  }

  List<Widget> _actionsFor(Map<String, dynamic> contract) {
    final status = contract['status'] as String? ?? '';
    final actions = <Widget>[];
    void add(String next, String label) {
      actions.add(OutlinedButton(
        onPressed: _busy ? null : () => _transition(contract, next),
        child: Text(_ownerContractText(label)),
      ));
    }
    switch (status) {
      case 'draft':
        add('legal_review', _ownerContractText('إرسال للمراجعة القانونية'));
        break;
      case 'legal_review':
        add('pending_owner_approval', _ownerContractText('اعتماد المراجعة'));
        break;
      case 'pending_owner_approval':
        add('ready_to_send', _ownerContractText('اعتماد النسخة للإرسال'));
        break;
      case 'ready_to_send':
        add('awaiting_counterparty_signature', _ownerContractText('إتاحة العقد للطرف للتوقيع داخل X-MOOD PLATFORM'));
        break;
      case 'awaiting_company_signature':
        actions.add(FilledButton(
          onPressed: _busy ? null : () => _signForCompany(contract),
          child: Text(_ownerContractText('توقيع الشركة')),
        ));
        break;
      case 'signed':
        add('effective', _ownerContractText('اعتماد النفاذ'));
        break;
      case 'effective':
        add('suspended', _ownerContractText('تعليق العقد'));
        add('terminated', _ownerContractText('إنهاء العقد'));
        break;
      case 'suspended':
        add('effective', _ownerContractText('إعادة النفاذ'));
        add('terminated', _ownerContractText('إنهاء العقد'));
        break;
      case 'expired':
        add('renewal_or_amendment', _ownerContractText('بدء التجديد أو التعديل'));
        break;
      default:
        break;
    }
    if (!['cancelled', 'terminated', 'expired', 'renewal_or_amendment'].contains(status) &&
        status != 'effective' && status != 'suspended') {
      add('cancelled', _ownerContractText('إلغاء المسودة/الإجراء'));
    }
    return actions;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: Text(_ownerContractText('مركز العقود والاتفاقيات')),
          actions: [
            IconButton(
              tooltip: _ownerContractText('تحديث'),
              onPressed: _loading || _busy ? null : _load,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: _busy ? null : _createDraft,
          icon: const Icon(Icons.add),
          label: Text(_ownerContractText('إنشاء عقد')),
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: _load,
                child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 1040), child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                  children: [
            Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
                    const PlatformBrandLockup(compact: true),
                    Text(
                      'إدارة مركزية للعقود والإصدارات والتوقيعات. '
                      'لا يصبح العقد نافذاً قبل اكتمال التوقيعات واعتماد النفاذ.',
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                    ],
                    const SizedBox(height: 12),
                    if (_contracts.isEmpty)
                      Card(
                        child: Padding(
                          padding: EdgeInsets.all(24),
                          child: Text(_ownerContractText('لا توجد عقود مسجلة حالياً.')),
                        ),
                      ),
                    for (final contract in _contracts) ...[
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                (contract['title'] as String?) ?? _ownerContractText('عقد دون عنوان'),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 6),
                              Text('${_ownerContractText('النوع:')} ${_ownerContractText(_types[contract['contractType']] ?? (contract['contractType'] as String? ?? ''))}'),
                              Text('${_ownerContractText('الطرف الآخر:')} ${contract['counterpartyName'] ?? '—'}'),
                              Text('${_ownerContractText('الحالة:')} ${_ownerContractText(_statuses[contract['status']] ?? (contract['status'] as String? ?? ''))}'),
                              Text('${_ownerContractText('الإصدار:')} ${contract['version'] ?? '—'} • ${_ownerContractText('سجل:')} ${contract['recordVersion'] ?? '—'}'),
                              if (contract['commitmentMinor'] != null)
                                Text('${_ownerContractText('القيمة بوحدات العملة الصغرى:')} ${contract['commitmentMinor']} ${contract['currency'] ?? ''}'),
                              const SizedBox(height: 6),
                              SelectableText(
                                'SHA-256: ${contract['contentHash'] ?? '—'}',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                              Align(
                                alignment: AlignmentDirectional.centerStart,
                                child: TextButton.icon(
                                  onPressed: () => _showBody(contract),
                                  icon: const Icon(Icons.description_outlined),
                                  label: Text(_ownerContractText('عرض نص العقد')),
                                ),
                              ),
                              if (_actionsFor(contract).isNotEmpty)
                                Wrap(spacing: 8, runSpacing: 8, children: _actionsFor(contract)),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ))),
              ),
      );
}

class _CreateContractDialog extends StatefulWidget {
  const _CreateContractDialog();

  @override
  State<_CreateContractDialog> createState() => _CreateContractDialogState();
}

class _CreateContractDialogState extends State<_CreateContractDialog> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _uid = TextEditingController();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _body = TextEditingController();
  final _currency = TextEditingController(text: 'EUR');
  final _amount = TextEditingController(text: '0');
  final _country = TextEditingController();
  final _law = TextEditingController();
  final _forum = TextEditingController();
  final _companyName = TextEditingController();
  final _representative = TextEditingController();
  final _capacity = TextEditingController();
  final _registration = TextEditingController();
  String _type = 'creator_membership';
  @override
  void initState() { super.initState(); AppLanguageService.currentLocale.addListener(_onLocaleChanged); }
  void _onLocaleChanged() { if (mounted) setState(() {}); }

  @override
  void dispose() {
    AppLanguageService.currentLocale.removeListener(_onLocaleChanged);
    for (final controller in [
      _title, _uid, _name, _email, _body, _currency, _amount, _country,
      _law, _forum, _companyName, _representative, _capacity, _registration,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  String? _required(String? value) =>
      value == null || value.trim().isEmpty ? _ownerContractText('هذا الحقل مطلوب') : null;

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    final amount = int.tryParse(_amount.text.trim());
    if (amount == null || amount < 0) return;
    Navigator.pop(context, <String, dynamic>{
      'contractType': _type,
      'title': _title.text.trim(),
      'counterpartyUid': _uid.text.trim(),
      'counterpartyName': _name.text.trim(),
      'counterpartyEmail': _email.text.trim(),
      'body': _body.text.trim(),
      'currency': _currency.text.trim().toUpperCase(),
      'commitmentMinor': amount,
      'termsVersion': 1,
      'startsAtMs': null,
      'endsAtMs': null,
      'jurisdictionCountry': _country.text.trim().isEmpty ? null : _country.text.trim(),
      'governingLaw': _law.text.trim().isEmpty ? null : _law.text.trim(),
      'disputeForum': _forum.text.trim().isEmpty ? null : _forum.text.trim(),
      'companyLegalName': _companyName.text.trim().isEmpty ? null : _companyName.text.trim(),
      'companyRepresentativeName': _representative.text.trim().isEmpty ? null : _representative.text.trim(),
      'companyRepresentativeCapacity': _capacity.text.trim().isEmpty ? null : _capacity.text.trim(),
      'companyRegistrationReference': _registration.text.trim().isEmpty ? null : _registration.text.trim(),
      'parentContractId': null,
    });
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(_ownerContractText('إنشاء مسودة عقد')),
        content: SizedBox(
          width: MediaQuery.sizeOf(context).width > 640 ? 520.0 : MediaQuery.sizeOf(context).width - 48,
          child: Form(
            key: _formKey,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<String>(
                    initialValue: _type,
                    decoration: InputDecoration(labelText: _ownerContractText('نوع العقد')),
                    items: _OwnerContractCenterScreenState._types.entries
                        .map((entry) => DropdownMenuItem(value: entry.key, child: Text(_ownerContractText(entry.value))))
                        .toList(),
                    onChanged: (value) => setState(() => _type = value ?? _type),
                  ),
                  TextFormField(controller: _title, decoration: InputDecoration(labelText: _ownerContractText('عنوان العقد')), validator: _required),
                  TextFormField(controller: _uid, decoration: InputDecoration(labelText: _ownerContractText('UID للطرف الآخر')), validator: _required),
                  TextFormField(controller: _name, decoration: InputDecoration(labelText: _ownerContractText('اسم الطرف الآخر')), validator: _required),
                  TextFormField(controller: _email, decoration: InputDecoration(labelText: _ownerContractText('البريد الإلكتروني الموثق للطرف الآخر')), keyboardType: TextInputType.emailAddress, validator: _required),
                  TextFormField(controller: _body, decoration: InputDecoration(labelText: _ownerContractText('النص الكامل للعقد')), minLines: 5, maxLines: 10, validator: (value) => (value?.trim().length ?? 0) < 100 ? _ownerContractText('يجب ألا يقل النص عن 100 حرف.') : null),
                  LayoutBuilder(builder: (context, constraints) {
                    final currencyField = TextFormField(controller: _currency, decoration: InputDecoration(labelText: _ownerContractText('العملة (3 أحرف)')), validator: _required);
                    final amountField = TextFormField(controller: _amount, decoration: InputDecoration(labelText: _ownerContractText('القيمة بالوحدة الصغرى')), keyboardType: TextInputType.number, validator: (value) { final amount = int.tryParse(value?.trim() ?? ''); return amount != null && amount >= 0 ? null : _ownerContractText('أدخل قيمة صحيحة غير سالبة.'); });
                    if (constraints.maxWidth < 440) return Column(children: [currencyField, amountField]);
                    return Row(children: [Expanded(child: currencyField), const SizedBox(width: 8), Expanded(child: amountField)]);
                  }),
                  const Divider(height: 24),
                  Align(alignment: AlignmentDirectional.centerStart, child: Text(_ownerContractText('بيانات قانونية — تظل المسودة غير قابلة للإرسال حتى اكتمالها'))),
                  TextFormField(controller: _companyName, decoration: InputDecoration(labelText: _ownerContractText('الاسم القانوني المثبت للشركة'))),
                  TextFormField(controller: _registration, decoration: InputDecoration(labelText: _ownerContractText('مرجع التسجيل القانوني للشركة'))),
                  TextFormField(controller: _representative, decoration: InputDecoration(labelText: _ownerContractText('اسم ممثل الشركة المخول'))),
                  TextFormField(controller: _capacity, decoration: InputDecoration(labelText: _ownerContractText('صفة وسند تمثيل الشركة'))),
                  TextFormField(controller: _country, decoration: InputDecoration(labelText: _ownerContractText('دولة الاختصاص'))),
                  TextFormField(controller: _law, decoration: InputDecoration(labelText: _ownerContractText('القانون الواجب التطبيق'))),
                  TextFormField(controller: _forum, decoration: InputDecoration(labelText: _ownerContractText('المحكمة أو جهة فض النزاع'))),
                ],
              ),
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(_ownerContractText('إلغاء'))),
          FilledButton(onPressed: _submit, child: Text(_ownerContractText('حفظ المسودة'))),
        ],
      );
}
