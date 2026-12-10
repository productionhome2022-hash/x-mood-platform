import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';
import '../services/app_language_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';


String _myContractsText({
  required String ar,
  required String en,
  required String es,
  required String fr,
}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

String _myContractStatusLabel(Object? status) {
  switch (status?.toString()) {
    case 'draft':
      return _myContractsText(ar: 'مسودة', en: 'Draft', es: 'Borrador', fr: 'Brouillon');
    case 'legal_review':
      return _myContractsText(ar: 'قيد المراجعة القانونية', en: 'Legal review', es: 'Revisión legal', fr: 'Examen juridique');
    case 'pending_owner_approval':
      return _myContractsText(ar: 'بانتظار اعتماد الإدارة', en: 'Pending owner approval', es: 'Pendiente de aprobación del propietario', fr: 'En attente de l’approbation du propriétaire');
    case 'ready_to_send':
      return _myContractsText(ar: 'جاهز للإرسال', en: 'Ready to send', es: 'Listo para enviar', fr: 'Prêt à envoyer');
    case 'awaiting_counterparty_signature':
      return _myContractsText(ar: 'بانتظار توقيعك', en: 'Awaiting your signature', es: 'Pendiente de tu firma', fr: 'En attente de votre signature');
    case 'awaiting_company_signature':
      return _myContractsText(ar: 'وقعت — بانتظار توقيع الشركة', en: 'Signed — awaiting company signature', es: 'Firmado — pendiente de la firma de la empresa', fr: 'Signé — en attente de la signature de l’entreprise');
    case 'signed':
      return _myContractsText(ar: 'مكتمل التوقيع', en: 'Fully signed', es: 'Firmado por completo', fr: 'Entièrement signé');
    case 'effective':
      return _myContractsText(ar: 'نافذ', en: 'Effective', es: 'Vigente', fr: 'En vigueur');
    case 'suspended':
      return _myContractsText(ar: 'معلق', en: 'Suspended', es: 'Suspendido', fr: 'Suspendu');
    case 'expired':
      return _myContractsText(ar: 'منتهٍ', en: 'Expired', es: 'Vencido', fr: 'Expiré');
    case 'renewal_or_amendment':
      return _myContractsText(ar: 'قيد التجديد أو التعديل', en: 'Renewal or amendment in progress', es: 'Renovación o modificación en curso', fr: 'Renouvellement ou modification en cours');
    case 'terminated':
      return _myContractsText(ar: 'منتهٍ بقرار إنهاء', en: 'Terminated', es: 'Rescindido', fr: 'Résilié');
    case 'cancelled':
      return _myContractsText(ar: 'ملغى', en: 'Cancelled', es: 'Cancelado', fr: 'Annulé');
    default:
      return status?.toString() ??
          _myContractsText(ar: 'غير محدد', en: 'Unknown', es: 'Desconocido', fr: 'Inconnu');
  }
}

class MyContractsScreen extends StatefulWidget {
  const MyContractsScreen({super.key});

  @override
  State<MyContractsScreen> createState() => _MyContractsScreenState();
}

class _MyContractsScreenState extends State<MyContractsScreen> {
  final FirebaseFunctions _functions = FirebaseFunctions.instance;
  List<Map<String, dynamic>> _contracts = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (mounted) setState(() { _loading = true; _error = null; });
    try {
      final response = await _functions.httpsCallable('listMyContracts').call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final items = (data['contracts'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList(growable: false);
      if (!mounted) return;
      setState(() => _contracts = items);
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _myContractsText(ar: 'تعذر تحميل عقودك.', en: 'Could not load your contracts.', es: 'No se pudieron cargar tus contratos.', fr: 'Impossible de charger vos contrats.'));
    } catch (_) {
      if (mounted) setState(() => _error = _myContractsText(ar: 'تعذر تحميل عقودك. تحقق من الاتصال.', en: 'Could not load your contracts. Check your connection.', es: 'No se pudieron cargar tus contratos. Comprueba tu conexión.', fr: 'Impossible de charger vos contrats. Vérifiez votre connexion.'));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _showBody(Map<String, dynamic> contract) async {
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text((contract['title'] as String?) ?? _myContractsText(ar: 'نص العقد', en: 'Contract text', es: 'Texto del contrato', fr: 'Texte du contrat')),
        content: SizedBox(
          width: 560,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const PlatformBrandLockup(compact: true),
                const SizedBox(height: 16),
                SelectableText((contract['body'] as String?) ?? _myContractsText(ar: 'لا يوجد نص محفوظ.', en: 'No saved text is available.', es: 'No hay texto guardado.', fr: 'Aucun texte enregistré n’est disponible.')),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(_myContractsText(ar: 'إغلاق', en: 'Close', es: 'Cerrar', fr: 'Fermer'))),
        ],
      ),
    );
  }

  Future<void> _sign(Map<String, dynamic> contract) async {
    if (_busy) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(_myContractsText(ar: 'الموافقة والتوقيع الإلكتروني', en: 'Review and sign electronically', es: 'Revisar y firmar electrónicamente', fr: 'Examiner et signer électroniquement')),
        content: Text(_myContractsText(
          ar: 'أؤكد أنني قرأت نص العقد وإصداره وبصمته الرقمية، وأوافق على الالتزامات الواردة فيه. يتطلب التوقيع بريداً متحققاً وإعادة تحقق حديثة من الحساب.',
          en: 'I confirm that I have reviewed the contract text, version and digital fingerprint, and accept its obligations. Signing requires a verified email and a recent account re-verification.',
          es: 'Confirmo que he revisado el texto, la versión y la huella digital del contrato, y acepto sus obligaciones. La firma requiere un correo verificado y una nueva verificación reciente de la cuenta.',
          fr: 'Je confirme avoir examiné le texte, la version et l’empreinte numérique du contrat et accepter ses obligations. La signature exige une adresse e-mail vérifiée et une nouvelle vérification récente du compte.',
        )),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(_myContractsText(ar: 'مراجعة لاحقاً', en: 'Review later', es: 'Revisar más tarde', fr: 'Examiner plus tard'))),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(_myContractsText(ar: 'أوافق وأوقع', en: 'Accept and sign', es: 'Aceptar y firmar', fr: 'Accepter et signer'))),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() { _busy = true; _error = null; });
    try {
      await _functions.httpsCallable('signContractAsCounterparty').call({
        'contractId': contract['contractId'],
        'expectedVersion': contract['version'],
        'expectedContentHash': contract['contentHash'],
        'accept': true,
      });
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_myContractsText(ar: 'تم تسجيل توقيعك على النسخة المحددة.', en: 'Your signature was recorded for the specified version.', es: 'Tu firma se registró para la versión indicada.', fr: 'Votre signature a été enregistrée pour la version indiquée.'))),
        );
      }
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _error = error.message ?? _myContractsText(ar: 'تعذر توقيع العقد.', en: 'Could not sign the contract.', es: 'No se pudo firmar el contrato.', fr: 'Impossible de signer le contrat.'));
    } catch (_) {
      if (mounted) setState(() => _error = _myContractsText(ar: 'تعذر توقيع العقد.', en: 'Could not sign the contract.', es: 'No se pudo firmar el contrato.', fr: 'Impossible de signer le contrat.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }


  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: Text(_myContractsText(
            ar: 'عقودي واتفاقياتي',
            en: 'My contracts and agreements',
            es: 'Mis contratos y acuerdos',
            fr: 'Mes contrats et accords',
          )),
          actions: [
            IconButton(
              tooltip: _myContractsText(
                ar: 'تحديث',
                en: 'Refresh',
                es: 'Actualizar',
                fr: 'Actualiser',
              ),
              onPressed: _loading || _busy ? null : _load,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: _load,
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    final contentWidth = constraints.maxWidth >= 960
                        ? 920.0
                        : constraints.maxWidth;
                    return ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Center(
                          child: SizedBox(
                            width: contentWidth,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Align(
                                  alignment: AlignmentDirectional.centerEnd,
                                  child: LanguageSwitcherButton(),
                                ),
                                const PlatformBrandLockup(compact: true),
                                const SizedBox(height: 12),
                                Text(_myContractsText(
                                  ar: 'تظهر هنا العقود الموجهة إلى حسابك. راجع النص والإصدار والبصمة قبل التوقيع.',
                                  en: 'Contracts addressed to your account appear here. Review the text, version and fingerprint before signing.',
                                  es: 'Aquí aparecen los contratos dirigidos a tu cuenta. Revisa el texto, la versión y la huella antes de firmar.',
                                  fr: 'Les contrats adressés à votre compte apparaissent ici. Vérifiez le texte, la version et l’empreinte avant de signer.',
                                )),
                                if (_error != null) ...[
                                  const SizedBox(height: 12),
                                  Text(
                                    _error!,
                                    style: TextStyle(
                                      color: Theme.of(context).colorScheme.error,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 12),
                                if (_contracts.isEmpty)
                                  Card(
                                    child: Padding(
                                      padding: const EdgeInsets.all(24),
                                      child: Text(_myContractsText(
                                        ar: 'لا توجد عقود موجهة إلى حسابك حالياً.',
                                        en: 'There are no contracts addressed to your account yet.',
                                        es: 'Todavía no hay contratos dirigidos a tu cuenta.',
                                        fr: 'Aucun contrat ne vous est actuellement adressé.',
                                      )),
                                    ),
                                  ),
                                for (final contract in _contracts)
                                  Card(
                                    child: Padding(
                                      padding: const EdgeInsets.all(14),
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            (contract['title'] as String?) ??
                                                _myContractsText(
                                                  ar: 'عقد دون عنوان',
                                                  en: 'Untitled contract',
                                                  es: 'Contrato sin título',
                                                  fr: 'Contrat sans titre',
                                                ),
                                            style: Theme.of(context).textTheme.titleMedium,
                                          ),
                                          const SizedBox(height: 6),
                                          Text(
                                            '${_myContractsText(ar: 'الحالة', en: 'Status', es: 'Estado', fr: 'Statut')}: ${_myContractStatusLabel(contract['status'])}',
                                          ),
                                          Text(
                                            '${_myContractsText(ar: 'الإصدار', en: 'Version', es: 'Versión', fr: 'Version')}: ${contract['version'] ?? '—'}',
                                          ),
                                          if (contract['commitmentMinor'] != null)
                                            Text(
                                              '${_myContractsText(ar: 'القيمة بوحدات العملة الصغرى', en: 'Commitment (minor currency units)', es: 'Compromiso (unidades monetarias menores)', fr: 'Engagement (unités monétaires mineures)')}: ${contract['commitmentMinor']} ${contract['currency'] ?? ''}',
                                            ),
                                          const SizedBox(height: 6),
                                          SelectableText(
                                            'SHA-256: ${contract['contentHash'] ?? '—'}',
                                            style: Theme.of(context).textTheme.bodySmall,
                                          ),
                                          TextButton.icon(
                                            onPressed: () => _showBody(contract),
                                            icon: const Icon(Icons.description_outlined),
                                            label: Text(_myContractsText(
                                              ar: 'قراءة العقد كاملاً',
                                              en: 'Read full contract',
                                              es: 'Leer el contrato completo',
                                              fr: 'Lire le contrat complet',
                                            )),
                                          ),
                                          if (contract['status'] == 'awaiting_counterparty_signature')
                                            SizedBox(
                                              width: double.infinity,
                                              child: FilledButton.icon(
                                                onPressed: _busy ? null : () => _sign(contract),
                                                icon: const Icon(Icons.draw_outlined),
                                                label: Text(_myContractsText(
                                                  ar: 'الموافقة والتوقيع الإلكتروني',
                                                  en: 'Review and sign electronically',
                                                  es: 'Revisar y firmar electrónicamente',
                                                  fr: 'Examiner et signer électroniquement',
                                                )),
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    );
                  },
                ),
              ),
      );
}
