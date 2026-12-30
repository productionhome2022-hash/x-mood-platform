import '../widgets/language_switcher_button.dart';
import '../widgets/platform_brand_lockup.dart';
import '../widgets/member_navigation_shell.dart' show memberNavigationNoticeClearance;
import '../widgets/support_desk_unavailable_entry.dart';
import '../services/app_language_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import 'featured_ads_screen.dart';
import 'my_contracts_screen.dart';
import 'advertising_intake_screen.dart';
import 'production_application_screen.dart';


String _mediaWorkspaceText({
  required String ar,
  required String en,
  required String es,
  required String fr,
}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class MediaWorkspaceScreen extends StatelessWidget {
  const MediaWorkspaceScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(_mediaWorkspaceText(ar: 'مساحة الإعلام', en: 'Media Workspace', es: 'Espacio de medios', fr: 'Espace média'))),
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1040),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
            const PlatformBrandLockup(compact: true),
            Text(
              _mediaWorkspaceText(ar: 'مساحة مستقلة للتعاون الإعلاني والإنتاجي والتواصل مع إدارة X-MOOD PLATFORM.', en: 'A dedicated workspace for advertising, production collaboration and communication with X-MOOD PLATFORM management.', es: 'Un espacio dedicado a la colaboración publicitaria, la producción y la comunicación con la administración de X-MOOD PLATFORM.', fr: 'Un espace dédié à la collaboration publicitaire, à la production et à la communication avec la direction de X-MOOD PLATFORM.'),
              style: TextStyle(fontSize: 16),
            ),
            const SizedBox(height: 16),
            const SupportDeskUnavailableEntry(desk:UnavailableSupportDesk.mediaWorkspace,
              bottomNavigationHeight:memberNavigationNoticeClearance),
            _WorkspaceEntry(
              icon: Icons.assignment_outlined,
              title: _mediaWorkspaceText(ar: 'عقودي واتفاقياتي', en: 'My contracts and agreements', es: 'Mis contratos y acuerdos', fr: 'Mes contrats et accords'),
              enabled: kIsWeb,
              subtitle: kIsWeb
                  ? _mediaWorkspaceText(ar: 'بوابة الويب: مراجعة العقود والاتفاقيات والتوقيع الإلكتروني حصراً', en: 'Web portal only: review contracts and agreements and sign electronically', es: 'Solo en el portal web: revisar contratos y acuerdos y firmar electrónicamente', fr: 'Portail web uniquement : consulter les contrats et accords et signer électroniquement')
                  : _mediaWorkspaceText(ar: 'متاح عبر موقع X-MOOD PLATFORM فقط — لا تعرض العقود أو توقعها من التطبيق', en: 'Available only on the X-MOOD PLATFORM website — contracts cannot be viewed or signed in the app', es: 'Disponible solo en el sitio web de X-MOOD PLATFORM — los contratos no se pueden ver ni firmar en la aplicación', fr: 'Disponible uniquement sur le site X-MOOD PLATFORM — les contrats ne peuvent pas être consultés ni signés dans l’application'),
              onTap: kIsWeb ? () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const MyContractsScreen()),
              ) : null,
            ),
            _WorkspaceEntry(
              icon: Icons.campaign_outlined,
              title: _mediaWorkspaceText(ar: 'انضم كمندوب إعلاني معتمد', en: 'Apply as an approved advertising representative', es: 'Solicitar ser representante publicitario aprobado', fr: 'Devenir représentant publicitaire agréé'),
              enabled: kIsWeb,
              subtitle: _mediaWorkspaceText(ar: 'التقديم ومراجعة الاتفاقية والتوقيع عبر موقع الويب حصراً', en: 'Applications, agreement review and signing are available on the website only', es: 'Las solicitudes, la revisión del acuerdo y la firma están disponibles solo en el sitio web', fr: 'La candidature, l’examen de l’accord et la signature sont disponibles uniquement sur le site web'),
              onTap: kIsWeb ? () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const AdvertisingIntakeScreen(
                  kind: 'representative_application',
                )),
              ) : null,
            ),
            _WorkspaceEntry(
              icon: Icons.movie_creation_outlined,
              title: _mediaWorkspaceText(ar: 'انضم إلى صُنّاع X-MOOD PLATFORM', en: 'Join X-MOOD PLATFORM creators', es: 'Únete a los creadores de X-MOOD PLATFORM', fr: 'Rejoindre les créateurs de X-MOOD PLATFORM'),
              subtitle: _mediaWorkspaceText(ar: 'تقديم ملف العضوية أو الترشيح للإشراف عبر موقع الويب حصراً', en: 'Submit creator membership or supervisory nomination through the website only', es: 'Envía la solicitud de membresía de creador o nominación de supervisión solo a través del sitio web', fr: 'Soumettez une demande d’adhésion créateur ou de nomination à la supervision uniquement via le site web'),
              enabled: kIsWeb,
              onTap: kIsWeb ? () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const ProductionApplicationScreen(),
                ),
              ) : null,
            ),
            _WorkspaceEntry(
              icon: Icons.business_center_outlined,
              title: _mediaWorkspaceText(ar: 'الإعلان المباشر', en: 'Direct advertising', es: 'Publicidad directa', fr: 'Publicité directe'),
              subtitle: _mediaWorkspaceText(ar: 'تقديم طلب حملة إعلانية للأفراد والشركات ومتابعته بعد المراجعة', en: 'Submit an advertising campaign request for individuals or businesses and track it after review', es: 'Envía una solicitud de campaña publicitaria para particulares o empresas y haz seguimiento tras la revisión', fr: 'Soumettez une demande de campagne publicitaire pour particuliers ou entreprises et suivez-la après examen'),
              enabled: true,
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const AdvertisingIntakeScreen(
                    kind: 'direct_advertiser',
                  ),
                ),
              ),
            ),
            _WorkspaceEntry(
              icon: Icons.video_library_outlined,
              title: _mediaWorkspaceText(ar: 'عروض المؤثرين وصنّاع المحتوى', en: 'Influencer and creator proposals', es: 'Propuestas de influencers y creadores', fr: 'Propositions d’influenceurs et de créateurs'),
              subtitle: _mediaWorkspaceText(ar: 'تقديم عروض المؤثرين ومتابعة الاتفاقيات والمراسلات عبر موقع الويب حصراً', en: 'Submit creator proposals and manage agreements and correspondence on the website only', es: 'Envía propuestas de creadores y gestiona acuerdos y comunicaciones solo en el sitio web', fr: 'Soumettez des propositions de créateurs et gérez les accords et échanges uniquement sur le site web'),
              enabled: kIsWeb,
              onTap: kIsWeb ? () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const CreatorProposalScreen()),
              ) : null,
            ),
            _WorkspaceEntry(
              icon: Icons.support_agent_outlined,
              title: _mediaWorkspaceText(ar: 'مراسلة المشرفين العامين', en: 'Contact general supervisors', es: 'Contactar a los supervisores generales', fr: 'Contacter les superviseurs généraux'),
              subtitle: _mediaWorkspaceText(ar: 'ستظهر أسماء المشرفين النشطين المكلفين فعلياً بعد ربط سجل التكليفات', en: 'Assigned active supervisors will appear after the assignment register is connected', es: 'Los supervisores activos asignados aparecerán cuando se conecte el registro de asignaciones', fr: 'Les superviseurs actifs désignés apparaîtront après la connexion du registre des affectations'),
            ),
            _WorkspaceEntry(
              icon: Icons.admin_panel_settings_outlined,
              title: _mediaWorkspaceText(ar: 'مراسلة الإدارة العامة', en: 'Contact general administration', es: 'Contactar con la administración general', fr: 'Contacter l’administration générale'),
              subtitle: _mediaWorkspaceText(ar: 'قناة مراسلة مرتبطة بصلاحيات المالك والإحالة المعتمدة — قيد الاستكمال', en: 'A communication channel governed by owner permissions and approved referrals — in progress', es: 'Canal de comunicación sujeto a permisos del propietario y derivaciones aprobadas — en desarrollo', fr: 'Canal de communication régi par les autorisations du propriétaire et les renvois approuvés — en cours'),
            ),
            _WorkspaceEntry(
              icon: Icons.stars_rounded,
              title: _mediaWorkspaceText(ar: 'مكافآت مشاهدة الإعلانات', en: 'Watch Ads rewards', es: 'Recompensas por ver anuncios', fr: 'Récompenses de visionnage des publicités'),
              subtitle: _mediaWorkspaceText(ar: 'شروط الأهلية وسجل مكافآت المشاهدة الخاصة بك', en: 'Your viewing eligibility and rewards history', es: 'Tu elegibilidad de visualización e historial de recompensas', fr: 'Votre éligibilité au visionnage et votre historique de récompenses'),
              enabled: true,
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const FeaturedAdRewardsScreen(),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              _mediaWorkspaceText(ar: 'لا تُفعّل المسارات التي لم تكتمل خدماتها الخادمية وصلاحياتها بعد.', en: 'Do not enable workflows whose server services and permissions are not yet complete.', es: 'No habilites flujos cuyos servicios del servidor y permisos aún no estén completos.', fr: 'N’activez pas les parcours dont les services serveur et les autorisations ne sont pas encore finalisés.'),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white70),
            ),
              ],
            ),
          ),
        ),
      );
}

class _WorkspaceEntry extends StatelessWidget {
  const _WorkspaceEntry({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.enabled = false,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool enabled;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Card(
        child: ListTile(
          leading: Icon(icon),
          title: Text(title),
          subtitle: Text(subtitle),
          enabled: enabled && onTap != null,
          trailing: enabled ? const Icon(Icons.chevron_right) : const Icon(Icons.lock_outline),
          onTap: enabled ? onTap : null,
        ),
      );
}

class CreatorProposalScreen extends StatefulWidget {
  const CreatorProposalScreen({super.key});

  @override
  State<CreatorProposalScreen> createState() => _CreatorProposalScreenState();
}

class _CreatorProposalScreenState extends State<CreatorProposalScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _category = TextEditingController();
  final _platform = TextEditingController();
  final _url = TextEditingController();
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _audience = TextEditingController();
  final _duration = TextEditingController();
  final _budget = TextEditingController();
  final _currency = TextEditingController();


  static const _geographyKeys = <String>[
    'all_arab_countries', 'syria', 'lebanon_palestine', 'iraq_jordan', 'gcc',
    'egypt', 'tunisia_libya_sudan', 'algeria_morocco', 'europe_turkey', 'asia_middle_east',
  ];

  String _geographyLabel(String key) => switch (key) {
    'all_arab_countries' => _mediaWorkspaceText(ar: 'جميع البلدان العربية', en: 'All Arab countries', es: 'Todos los países árabes', fr: 'Tous les pays arabes'),
    'syria' => _mediaWorkspaceText(ar: 'سوريا', en: 'Syria', es: 'Siria', fr: 'Syrie'),
    'lebanon_palestine' => _mediaWorkspaceText(ar: 'لبنان وفلسطين', en: 'Lebanon and Palestine', es: 'Líbano y Palestina', fr: 'Liban et Palestine'),
    'iraq_jordan' => _mediaWorkspaceText(ar: 'العراق والأردن', en: 'Iraq and Jordan', es: 'Irak y Jordania', fr: 'Irak et Jordanie'),
    'gcc' => _mediaWorkspaceText(ar: 'دول مجلس التعاون الخليجي', en: 'Gulf Cooperation Council countries', es: 'Países del Consejo de Cooperación del Golfo', fr: 'Pays du Conseil de coopération du Golfe'),
    'egypt' => _mediaWorkspaceText(ar: 'مصر', en: 'Egypt', es: 'Egipto', fr: 'Égypte'),
    'tunisia_libya_sudan' => _mediaWorkspaceText(ar: 'تونس وليبيا والسودان', en: 'Tunisia, Libya and Sudan', es: 'Túnez, Libia y Sudán', fr: 'Tunisie, Libye et Soudan'),
    'algeria_morocco' => _mediaWorkspaceText(ar: 'الجزائر والمغرب', en: 'Algeria and Morocco', es: 'Argelia y Marruecos', fr: 'Algérie et Maroc'),
    'europe_turkey' => _mediaWorkspaceText(ar: 'أوروبا وتركيا', en: 'Europe and Türkiye', es: 'Europa y Turquía', fr: 'Europe et Turquie'),
    'asia_middle_east' => _mediaWorkspaceText(ar: 'آسيا والشرق الأوسط', en: 'Asia and the Middle East', es: 'Asia y Oriente Medio', fr: 'Asie et Moyen-Orient'),
    _ => key,
  };


  final Set<String> _geographies = <String>{};
  String _sourceType = 'external_url';
  bool _quoteRequested = true;
  bool _rightsConfirmed = false;
  bool _submitting = false;
  bool _submitted = false;
  String? _error;
  String? _requestId;
  String? _idempotencyKey;

  @override
  void dispose() {
    _name.dispose();
    _category.dispose();
    _platform.dispose();
    _url.dispose();
    _title.dispose();
    _description.dispose();
    _audience.dispose();
    _duration.dispose();
    _budget.dispose();
    _currency.dispose();
    super.dispose();
  }

  void _invalidateRequest() => _idempotencyKey = null;

  String? _required(String? value) =>
      value == null || value.trim().isEmpty ? _mediaWorkspaceText(ar: 'هذا الحقل مطلوب', en: 'This field is required', es: 'Este campo es obligatorio', fr: 'Ce champ est obligatoire') : null;

  String? _budgetValidator(String? value) {
    if (_quoteRequested) return null;
    final amount = value?.trim() ?? '';
    if (!RegExp(r'^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$').hasMatch(amount) ||
        double.tryParse(amount) == null ||
        double.parse(amount) <= 0) {
      return _mediaWorkspaceText(ar: 'أدخل ميزانية موجبة وصحيحة.', en: 'Enter a valid positive budget.', es: 'Introduce un presupuesto positivo válido.', fr: 'Saisissez un budget positif valide.');
    }
    return null;
  }

  String? _currencyValidator(String? value) {
    if (_quoteRequested) return null;
    return RegExp(r'^[A-Z]{3}$').hasMatch(value?.trim() ?? '')
        ? null
        : _mediaWorkspaceText(ar: 'أدخل رمز عملة من ثلاثة أحرف كبيرة.', en: 'Enter a three-letter uppercase currency code.', es: 'Introduce un código de moneda de tres letras mayúsculas.', fr: 'Saisissez un code de devise de trois lettres majuscules.');
  }

  Future<void> _submit() async {
    if (_submitted || _submitting) return;
    if (!_formKey.currentState!.validate()) return;
    if (_geographies.isEmpty) {
      setState(() => _error = _mediaWorkspaceText(ar: 'اختر نطاقاً جغرافياً واحداً على الأقل.', en: 'Select at least one geographic area.', es: 'Selecciona al menos un área geográfica.', fr: 'Sélectionnez au moins une zone géographique.'));
      return;
    }
    if (!_rightsConfirmed) {
      setState(() => _error = _mediaWorkspaceText(ar: 'يجب تأكيد امتلاك الحقوق أو الأذونات اللازمة.', en: 'You must confirm that you hold the required rights or permissions.', es: 'Debes confirmar que tienes los derechos o permisos necesarios.', fr: 'Vous devez confirmer que vous détenez les droits ou autorisations nécessaires.'));
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });
    _idempotencyKey ??= const Uuid().v4().replaceAll('-', '');

    try {
      final callable =
          FirebaseFunctions.instance.httpsCallable('submitCreatorProposal');
      final result = await callable.call({
        'creatorDisplayName': _name.text.trim(),
        'creatorCategory': _category.text.trim(),
        'platformName':
            _sourceType == 'external_url' ? _platform.text.trim() : null,
        'sourceType': _sourceType,
        'contentUrl': _sourceType == 'external_url' ? _url.text.trim() : null,
        'proposalTitle': _title.text.trim(),
        'proposalDescription': _description.text.trim(),
        'audienceDescription':
            _audience.text.trim().isEmpty ? null : _audience.text.trim(),
        'proposedDuration': _duration.text.trim(),
        'targetGeographies': _geographies.toList()..sort(),
        'quoteRequested': _quoteRequested,
        'proposedBudgetAmount':
            _quoteRequested ? null : _budget.text.trim(),
        'currency': _quoteRequested ? null : _currency.text.trim(),
        'rightsConfirmed': _rightsConfirmed,
        'idempotencyKey': _idempotencyKey,
      });
      final data = Map<String, dynamic>.from(result.data as Map);
      if (!mounted) return;
      setState(() {
        _requestId = data['requestId'] as String?;
        _submitted = true;
      });
    } on FirebaseFunctionsException catch (error) {
      if (mounted) {
        setState(() => _error = error.message ?? _mediaWorkspaceText(ar: 'تعذر إرسال الطلب. حاول مجدداً.', en: 'Could not submit the request. Try again.', es: 'No se pudo enviar la solicitud. Inténtalo de nuevo.', fr: 'Impossible d’envoyer la demande. Réessayez.'));
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error = _mediaWorkspaceText(ar: 'تعذر إرسال الطلب بسبب مشكلة اتصال. حاول مجدداً.', en: 'A connection problem prevented submission. Try again.', es: 'Un problema de conexión impidió el envío. Inténtalo de nuevo.', fr: 'Un problème de connexion a empêché l’envoi. Réessayez.'));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_submitted) {
      return Scaffold(
        appBar: AppBar(title: Text(_mediaWorkspaceText(ar: 'طلب عرض محتوى', en: 'Creator proposal', es: 'Propuesta de creador', fr: 'Proposition de créateur'))),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.check_circle_outline, size: 56),
                const SizedBox(height: 12),
                Text(_mediaWorkspaceText(ar: 'تم استلام طلبك وإرساله للمراجعة الإدارية.', en: 'Your proposal was received and sent for administrative review.', es: 'Tu propuesta fue recibida y enviada a revisión administrativa.', fr: 'Votre proposition a été reçue et transmise à l’examen administratif.')),
                const SizedBox(height: 8),
                SelectableText(_mediaWorkspaceText(ar: 'رقم الطلب: ${_requestId ?? "—"}', en: 'Request ID: ${_requestId ?? "—"}', es: 'ID de solicitud: ${_requestId ?? "—"}', fr: 'Identifiant de demande : ${_requestId ?? "—"}')),
                const SizedBox(height: 12),
                Text(_mediaWorkspaceText(ar: 'هذا الاستلام لا يعني الموافقة أو الحجز أو النشر.', en: 'Receipt of this request does not mean approval, booking or publication.', es: 'La recepción de esta solicitud no implica aprobación, reserva ni publicación.', fr: 'La réception de cette demande ne signifie pas approbation, réservation ou publication.')),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(_mediaWorkspaceText(ar: 'عروض المؤثرين وصنّاع المحتوى', en: 'Influencer and creator proposals', es: 'Propuestas de influencers y creadores', fr: 'Propositions d’influenceurs et de créateurs'))),
      body: Form(
        key: _formKey,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 840),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
            Text(
              _mediaWorkspaceText(ar: 'قدّم قناتك أو محتواك أو مقترح تعاونك إلى الإدارة العامة. الاتفاق النهائي لكل عمل يتم بعقد مستقل.', en: 'Submit your channel, content or collaboration proposal to general administration. Each final engagement is governed by a separate contract.', es: 'Envía tu canal, contenido o propuesta de colaboración a la administración general. Cada colaboración final se formaliza mediante un contrato independiente.', fr: 'Soumettez votre chaîne, contenu ou proposition de collaboration à l’administration générale. Chaque engagement final fait l’objet d’un contrat distinct.'),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _name,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'الاسم المهني أو اسم العرض', en: 'Professional or display name', es: 'Nombre profesional o público', fr: 'Nom professionnel ou nom d’affichage')),
              validator: _required,
              onChanged: (_) => _invalidateRequest(),
            ),
            TextFormField(
              controller: _category,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'صفة مقدم الطلب / نوع صانع المحتوى', en: 'Applicant role / creator type', es: 'Función del solicitante / tipo de creador', fr: 'Rôle du demandeur / type de créateur')),
              validator: _required,
              onChanged: (_) => _invalidateRequest(),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _sourceType,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'طريقة تقديم المحتوى', en: 'Content submission method', es: 'Método de envío del contenido', fr: 'Méthode de soumission du contenu')),
              items: [
                DropdownMenuItem(
                  value: 'external_url',
                  child: Text(_mediaWorkspaceText(ar: 'رابط قناة أو منشور عام', en: 'Public channel or post URL', es: 'URL de canal o publicación pública', fr: 'URL de chaîne ou de publication publique')),
                ),
                DropdownMenuItem(
                  value: 'written_proposal',
                  child: Text(_mediaWorkspaceText(ar: 'مقترح مكتوب', en: 'Written proposal', es: 'Propuesta escrita', fr: 'Proposition écrite')),
                ),
              ],
              onChanged: (value) => setState(() {
                _invalidateRequest();
                _sourceType = value ?? 'external_url';
              }),
            ),
            if (_sourceType == 'external_url') ...[
              TextFormField(
                controller: _platform,
                decoration: InputDecoration(
                  labelText: _mediaWorkspaceText(ar: 'اسم المنصة (مثل YouTube أو Instagram)', en: 'Platform name (e.g. YouTube or Instagram)', es: 'Nombre de la plataforma (p. ej., YouTube o Instagram)', fr: 'Nom de la plateforme (p. ex. YouTube ou Instagram)'),
                ),
                validator: _required,
                onChanged: (_) => _invalidateRequest(),
              ),
              TextFormField(
                controller: _url,
                decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'الرابط العام HTTPS', en: 'Public HTTPS URL', es: 'URL pública HTTPS', fr: 'URL publique HTTPS')),
                keyboardType: TextInputType.url,
                validator: _required,
                onChanged: (_) => _invalidateRequest(),
              ),
            ],
            TextFormField(
              controller: _title,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'عنوان المقترح', en: 'Proposal title', es: 'Título de la propuesta', fr: 'Titre de la proposition')),
              validator: _required,
              onChanged: (_) => _invalidateRequest(),
            ),
            TextFormField(
              controller: _description,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'وصف المحتوى أو التعاون', en: 'Content or collaboration description', es: 'Descripción del contenido o colaboración', fr: 'Description du contenu ou de la collaboration')),
              minLines: 3,
              maxLines: 6,
              validator: _required,
              onChanged: (_) => _invalidateRequest(),
            ),
            TextFormField(
              controller: _audience,
              decoration: InputDecoration(
                labelText: _mediaWorkspaceText(ar: 'وصف الجمهور ونوع المحتوى (اختياري)', en: 'Audience and content type (optional)', es: 'Audiencia y tipo de contenido (opcional)', fr: 'Public et type de contenu (facultatif)'),
              ),
              minLines: 2,
              maxLines: 4,
              onChanged: (_) => _invalidateRequest(),
            ),
            TextFormField(
              controller: _duration,
              decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'المدة المقترحة', en: 'Proposed duration', es: 'Duración propuesta', fr: 'Durée proposée')),
              validator: _required,
              onChanged: (_) => _invalidateRequest(),
            ),
            const SizedBox(height: 12),
            Text(_mediaWorkspaceText(ar: 'النطاق الجغرافي المستهدف', en: 'Target geographic areas', es: 'Áreas geográficas objetivo', fr: 'Zones géographiques ciblées')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _geographyKeys.map((key) {
                final selected = _geographies.contains(key);
                return FilterChip(
                  label: Text(_geographyLabel(key)),
                  selected: selected,
                  onSelected: (value) => setState(() {
                    _invalidateRequest();
                    if (value) {
                      _geographies.add(key);
                    } else {
                      _geographies.remove(key);
                    }
                  }),
                );
              }).toList(),
            ),
            const SizedBox(height: 12),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(_mediaWorkspaceText(ar: 'أطلب عرض سعر من الإدارة', en: 'Request a quotation from management', es: 'Solicitar un presupuesto a la administración', fr: 'Demander un devis à la direction')),
              value: _quoteRequested,
              onChanged: (value) => setState(() {
                _invalidateRequest();
                _quoteRequested = value;
              }),
            ),
            if (!_quoteRequested) ...[
              TextFormField(
                controller: _budget,
                decoration: InputDecoration(labelText: _mediaWorkspaceText(ar: 'الميزانية المقترحة', en: 'Proposed budget', es: 'Presupuesto propuesto', fr: 'Budget proposé')),
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                validator: _budgetValidator,
                onChanged: (_) => _invalidateRequest(),
              ),
              TextFormField(
                controller: _currency,
                decoration: InputDecoration(
                  labelText: _mediaWorkspaceText(ar: 'رمز العملة (3 أحرف كبيرة)', en: 'Currency code (3 uppercase letters)', es: 'Código de moneda (3 letras mayúsculas)', fr: 'Code devise (3 lettres majuscules)'),
                ),
                textCapitalization: TextCapitalization.characters,
                validator: _currencyValidator,
                onChanged: (_) => _invalidateRequest(),
              ),
            ],
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _rightsConfirmed,
              onChanged: (value) => setState(() {
                _invalidateRequest();
                _rightsConfirmed = value == true;
              }),
              title: Text(
                _mediaWorkspaceText(ar: 'أؤكد أن لدي الحقوق أو الأذونات اللازمة لتقديم هذا المحتوى وطلب استخدامه المقترح.', en: 'I confirm that I hold the rights or permissions required to submit this content and proposed use.', es: 'Confirmo que tengo los derechos o permisos necesarios para enviar este contenido y el uso propuesto.', fr: 'Je confirme détenir les droits ou autorisations nécessaires pour soumettre ce contenu et l’usage proposé.'),
              ),
              controlAffinity: ListTileControlAffinity.leading,
            ),
            Text(
              _mediaWorkspaceText(ar: 'لن يؤدي تقديم الطلب إلى إنشاء حملة أو حجز مساحة أو نشر المحتوى تلقائياً.', en: 'Submitting this request does not automatically create a campaign, reserve inventory or publish content.', es: 'Enviar esta solicitud no crea automáticamente una campaña, reserva inventario ni publica contenido.', fr: 'L’envoi de cette demande ne crée pas automatiquement une campagne, ne réserve pas d’espace et ne publie aucun contenu.'),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: _submitting ? null : _submit,
              icon: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.send_outlined),
              label: Text(_submitting ? _mediaWorkspaceText(ar: 'جارٍ الإرسال...', en: 'Submitting...', es: 'Enviando...', fr: 'Envoi en cours...') : _mediaWorkspaceText(ar: 'إرسال المقترح للمراجعة', en: 'Submit proposal for review', es: 'Enviar propuesta para revisión', fr: 'Soumettre la proposition pour examen')),
            ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
