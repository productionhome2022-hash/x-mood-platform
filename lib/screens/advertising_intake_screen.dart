import '../widgets/language_switcher_button.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../services/advertising_intake_submission.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show visibleForTesting;
import 'package:uuid/uuid.dart';

class AdvertisingIntakeScreen extends StatefulWidget {
  const AdvertisingIntakeScreen({super.key, required this.kind})
      : _testSubmission = null;
  @visibleForTesting
  const AdvertisingIntakeScreen.forTest({
    super.key, required this.kind, required AdvertisingIntakeSubmission submission,
  }) : _testSubmission = submission;
  final String kind;
  final AdvertisingIntakeSubmission? _testSubmission;

  @override
  State<AdvertisingIntakeScreen> createState() => _AdvertisingIntakeScreenState();
}

class _AdvertisingIntakeScreenState extends State<AdvertisingIntakeScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _organization = TextEditingController();
  final _phone = TextEditingController();
  final _category = TextEditingController();
  final _description = TextEditingController();
  final _experience = TextEditingController();
  final _portfolio = TextEditingController();
  final _duration = TextEditingController();
  final _budget = TextEditingController();
  final _currency = TextEditingController();
  final Set<String> _regions = {};
  bool _quoteRequested = true;
  bool _rightsConfirmed = false;
  String? _error;
  late final AdvertisingIntakeSubmission _submission;
  static AdvertisingIntakeSession? _session;
  static AdvertisingIntakeSession _sessionForAuth() {
    // One observer for the app lifetime; no stored personal information.
    if (_session != null) return _session!;
    final auth = FirebaseAuth.instance;
    final session = AdvertisingIntakeSession(() => auth.currentUser?.uid);
    auth.authStateChanges().listen(
      (user) => session.authChanged(user?.uid),
      onError: (Object _) => session.authChanged(null),
    );
    _session = session;
    return session;
  }

  @override
  void initState() {
    super.initState();
    _submission = widget._testSubmission ?? _sessionForAuth().entry(widget.kind);
    _submission.addListener(_onSubmissionChanged);
  }

  void _onSubmissionChanged() {
    if (!mounted) return;
    if (!_submission.available || _submission.requestId != null) {
      for (final controller in [_name, _organization, _phone, _category,
        _description, _experience, _portfolio, _duration, _budget, _currency]) {
        controller.clear();
      }
      _regions.clear();
      _quoteRequested = true;
      _rightsConfirmed = false;
      _error = null;
    }
    setState(() {});
  }

  static bool _isValidationRejection(Object error) {
    return error is FirebaseFunctionsException &&
        error.code == 'invalid-argument' &&
        const {
          'invalid_request', 'invalid_kind', 'invalid_display_name',
          'invalid_organization_name', 'invalid_contact_phone',
          'invalid_category', 'invalid_description', 'invalid_experience',
          'invalid_portfolio_url', 'unsafe_portfolio_url', 'portfolio_required',
          'rights_confirmation_required', 'invalid_target_geographies',
          'unsupported_target_geography', 'invalid_duration',
          'invalid_quote_choice', 'quote_and_budget_are_mutually_exclusive',
          'invalid_budget', 'invalid_idempotency_key',
        }.contains(error.message);
  }

  static const _geographies = <String, String>{
    'all_arab_countries': 'جميع البلدان العربية',
    'syria': 'سوريا',
    'lebanon_palestine': 'لبنان وفلسطين',
    'iraq_jordan': 'العراق والأردن',
    'gcc': 'دول مجلس التعاون الخليجي',
    'egypt': 'مصر',
    'tunisia_libya_sudan': 'تونس وليبيا والسودان',
    'algeria_morocco': 'الجزائر والمغرب',
    'europe_turkey': 'أوروبا وتركيا',
    'asia_middle_east': 'آسيا والشرق الأوسط',
  };

  bool get _representative => widget.kind == 'representative_application';
  String get _title => _representative ? 'طلب اعتماد مندوب إعلانات' : 'طلب إعلان مباشر';

  @override
  void dispose() {
    _submission.removeListener(_onSubmissionChanged);
    for (final controller in [
      _name, _organization, _phone, _category, _description,
      _experience, _portfolio, _duration, _budget, _currency,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  String? _length(String? value, int min, int max) {
    final length = value?.trim().length ?? 0;
    return length < min || length > max ? 'عدد الحروف المطلوب: $min–$max.' : null;
  }

  String? _budgetValidator(String? value) {
    if (_quoteRequested) return null;
    final raw = value?.trim() ?? '';
    final amount = double.tryParse(raw);
    return amount != null && amount > 0 && RegExp(r'^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$').hasMatch(raw)
        ? null : 'أدخل ميزانية موجبة صحيحة.';
  }

  Future<void> _submit() async {
    if (!_submission.available || _submission.busy) return;
    if (_submission.locked) {
      await _send();
      return;
    }
    if (!_formKey.currentState!.validate()) return;
    if (_regions.isEmpty) {
      setState(() => _error = 'اختر منطقة جغرافية واحدة على الأقل.');
      return;
    }
    if (!_rightsConfirmed) {
      setState(() => _error = 'يجب تأكيد صحة البيانات والحقوق اللازمة.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() => _error = null);
    await _send({
      'kind': widget.kind,
      'displayName': _name.text.trim(),
      'organizationName': _organization.text.trim().isEmpty ? null : _organization.text.trim(),
      'contactPhone': _phone.text.trim().isEmpty ? null : _phone.text.trim(),
      'category': _category.text.trim(),
      'description': _description.text.trim(),
      'experience': _representative ? _experience.text.trim() : null,
      'portfolioUrl': _portfolio.text.trim().isEmpty ? null : _portfolio.text.trim(),
      'targetGeographies': _regions.toList()..sort(),
      'proposedDuration': _duration.text.trim(),
      'quoteRequested': _quoteRequested,
      'proposedBudgetAmount': _quoteRequested ? null : _budget.text.trim(),
      'currency': _quoteRequested ? null : _currency.text.trim().toUpperCase(),
      'rightsConfirmed': _rightsConfirmed,
      'idempotencyKey': const Uuid().v4().replaceAll('-', ''),
    });
  }

  Future<void> _send([Map<String, dynamic>? payload]) => _submission.send(
    initialPayload: payload,
    isDefiniteValidationRejection: _isValidationRejection,
    submit: (snapshot) async {
      if (widget._testSubmission != null) throw StateError('TEST_ONLY_NO_PROVIDER');
      final response = await FirebaseFunctions.instance
          .httpsCallable('submitAdvertisingIntake').call(snapshot);
      return response.data;
    },
  );

  @override
  Widget build(BuildContext context) {
    if (!_submission.available) {
      return Scaffold(appBar: AppBar(title: Text(_title)),
        body: const Center(child: Text('انتهت الجلسة. افتح القسم بعد تسجيل الدخول.')));
    }
    final requestId = _submission.requestId;
    if (requestId != null) {
      return Scaffold(
        appBar: AppBar(title: Text(_title)),
        body: Center(
          child: SingleChildScrollView(child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
              const Icon(Icons.check_circle_outline, size: 56),
              const SizedBox(height: 12),
              const Text('استلمت الإدارة طلبك للمراجعة. هذا الاستلام لا يعني اعتماداً أو عقداً أو حجزاً أو نشراً.'),
              const SizedBox(height: 12),
              SelectableText('رقم الطلب: $requestId'),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: _submission.beginNewRequest,
                child: const Text('إنشاء طلب جديد مستقل'),
              ),
            ]),
          )),
        ),
      );
    }
    if (_submission.locked) {
      return Scaffold(
        appBar: AppBar(title: Text(_title)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          Text(_submission.busy ? 'جارٍ إرسال الطلب...' : 'لم نتأكد من استلام الطلب. أعد إرسال الطلب الأصلي دون إنشاء طلب جديد.'),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: _submission.busy ? null : _submit,
            icon: const Icon(Icons.refresh),
            label: const Text('إعادة محاولة الطلب نفسه'),
          ),
        ]),
      );
    }
    return Scaffold(
      appBar: AppBar(title: Text(_title)),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(_representative
                ? 'قدّم بياناتك وخبرتك وملف أعمالك. لا يصبح اعتماد المندوب نافذاً إلا بعد مراجعة الإدارة وتوقيع الاتفاقية.'
                : 'قدّم طلب الحملة ومواصفاتها. لا ينشأ حجز أو نشر أو استحقاق مالي قبل العقد والاعتماد واستكمال شروط التسوية.'),
            const SizedBox(height: 16),
            TextFormField(controller: _name, decoration: const InputDecoration(labelText: 'الاسم الكامل أو الاسم المهني'), validator: (v) => _length(v, 2, 120)),
            TextFormField(controller: _organization, decoration: const InputDecoration(labelText: 'اسم الشركة أو الجهة (اختياري)')),
            TextFormField(controller: _phone, decoration: const InputDecoration(labelText: 'رقم التواصل (اختياري حالياً)'), keyboardType: TextInputType.phone),
            TextFormField(controller: _category, decoration: InputDecoration(labelText: _representative ? 'مجالات العمل الإعلاني' : 'تصنيف الإعلان أو النشاط'), validator: (v) => _length(v, 2, 100)),
            TextFormField(controller: _description, minLines: 4, maxLines: 8, decoration: const InputDecoration(labelText: 'الوصف والتفاصيل'), validator: (v) => _length(v, 30, 5000)),
            if (_representative) ...[
              TextFormField(controller: _experience, minLines: 3, maxLines: 6, decoration: const InputDecoration(labelText: 'الخبرة وسجل العمل'), validator: (v) => _length(v, 20, 3000)),
              TextFormField(controller: _portfolio, decoration: const InputDecoration(labelText: 'رابط ملف الأعمال العام HTTPS'), validator: (v) => _length(v, 10, 2048), keyboardType: TextInputType.url),
            ] else
              TextFormField(controller: _portfolio, decoration: const InputDecoration(labelText: 'رابط مادة الإعلان أو موقع الجهة (اختياري)'), keyboardType: TextInputType.url),
            TextFormField(controller: _duration, decoration: const InputDecoration(labelText: 'المدة المقترحة'), validator: (v) => _length(v, 2, 120)),
            const SizedBox(height: 12),
            Text('النطاق الجغرافي المستهدف', style: Theme.of(context).textTheme.titleMedium),
            for (final entry in _geographies.entries)
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _regions.contains(entry.key),
                title: Text(entry.value),
                onChanged: (value) => setState(() { value == true ? _regions.add(entry.key) : _regions.remove(entry.key); }),
              ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _quoteRequested,
              title: const Text('أطلب عرض سعر من الإدارة'),
              onChanged: (value) => setState(() { _quoteRequested = value; }),
            ),
            if (!_quoteRequested) ...[
              TextFormField(controller: _budget, decoration: const InputDecoration(labelText: 'الميزانية المقترحة'), keyboardType: const TextInputType.numberWithOptions(decimal: true), validator: _budgetValidator),
              TextFormField(controller: _currency, decoration: const InputDecoration(labelText: 'رمز العملة (3 أحرف)'), textCapitalization: TextCapitalization.characters, validator: (v) => RegExp(r'^[A-Za-z]{3}$').hasMatch(v?.trim() ?? '') ? null : 'أدخل رمز عملة من 3 أحرف.'),
            ],
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _rightsConfirmed,
              title: const Text('أؤكد صحة البيانات وامتلاكي الحقوق أو الأذونات اللازمة للمواد المقدمة.'),
              onChanged: (value) => setState(() => _rightsConfirmed = value == true),
            ),
            if (_submission.uncertain) const Text('رفض الخادم البيانات. راجع الحقول قبل إعادة الإرسال.'),
            if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _submission.busy ? null : _submit,
              icon: _submission.busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
              label: Text(_submission.busy ? 'جارٍ الإرسال...' : 'إرسال الطلب للمراجعة'),
            ),
          ],
        ),
      ),
    );
  }
}
