import 'package:flutter/material.dart';

import '../services/app_language_service.dart';
import '../widgets/language_switcher_button.dart';
import 'featured_ads_screen.dart';
import 'reward_center_screen.dart';

String _adsText({
  required String ar,
  required String en,
  required String es,
  required String fr,
}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

class AdViewingScreen extends StatelessWidget {
  const AdViewingScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: Text(_adsText(
            ar: 'مشاهدة الإعلانات',
            en: 'Watch Ads',
            es: 'Ver anuncios',
            fr: 'Regarder les publicités',
          )),
        ),
        body: LayoutBuilder(
          builder: (context, constraints) {
            final horizontal = constraints.maxWidth >= 640;
            final cards = [
              _AdSectionCard(
                title: _adsText(
                  ar: 'الإعلانات التجارية العادية',
                  en: 'Standard commercial ads',
                  es: 'Anuncios comerciales estándar',
                  fr: 'Publicités commerciales standard',
                ),
                subtitle: _adsText(
                  ar: 'تصفح الإعلانات حسب البلد والمنطقة.',
                  en: 'Browse ads by country and region.',
                  es: 'Explora anuncios por país y región.',
                  fr: 'Parcourez les publicités par pays et région.',
                ),
                icon: Icons.public,
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const StandardCommercialAdsScreen(),
                  ),
                ),
              ),
              _AdSectionCard(
                title: _adsText(
                  ar: 'الإعلانات التجارية المميزة',
                  en: 'Featured commercial ads',
                  es: 'Anuncios comerciales destacados',
                  fr: 'Publicités commerciales à la une',
                ),
                subtitle: _adsText(
                  ar: 'اكتشف الإعلانات المميزة المختارة.',
                  en: 'Discover selected featured campaigns.',
                  es: 'Descubre campañas destacadas seleccionadas.',
                  fr: 'Découvrez les campagnes à la une sélectionnées.',
                ),
                icon: Icons.stars_rounded,
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const FeaturedAdsScreen(),
                  ),
                ),
              ),
            ];
            return Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Align(
                    alignment: AlignmentDirectional.centerEnd,
                    child: LanguageSwitcherButton(),
                  ),
                  const SizedBox(height: 12),
                  Expanded(
                    child: horizontal
                        ? Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Expanded(child: cards[0]),
                              const SizedBox(width: 12),
                              Expanded(child: cards[1]),
                            ],
                          )
                        : ListView(
                            padding: EdgeInsets.zero,
                            children: [
                              cards[0],
                              const SizedBox(height: 12),
                              cards[1],
                            ],
                          ),
                  ),
                ],
              ),
            );
          },
        ),
      );
}

class _AdSectionCard extends StatelessWidget {
  const _AdSectionCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Icon(icon, size: 42),
                const SizedBox(height: 12),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                Text(subtitle, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                const Align(
                  alignment: Alignment.center,
                  child: Icon(Icons.arrow_forward_rounded),
                ),
              ],
            ),
          ),
        ),
      );
}

class StandardCommercialAdsScreen extends StatelessWidget {
  const StandardCommercialAdsScreen({super.key});

  static const _regions = <(String, String, String, String, String)>[
    ('all_arab_countries', 'جميع البلدان العربية', 'All Arab countries', 'Todos los países árabes', 'Tous les pays arabes'),
    ('syria', 'سوريا', 'Syria', 'Siria', 'Syrie'),
    ('lebanon_palestine', 'لبنان وفلسطين', 'Lebanon and Palestine', 'Líbano y Palestina', 'Liban et Palestine'),
    ('iraq_jordan', 'العراق والأردن', 'Iraq and Jordan', 'Irak y Jordania', 'Irak et Jordanie'),
    ('gcc', 'دول مجلس التعاون الخليجي', 'Gulf Cooperation Council countries', 'Países del Consejo de Cooperación del Golfo', 'Pays du Conseil de coopération du Golfe'),
    ('egypt', 'مصر', 'Egypt', 'Egipto', 'Égypte'),
    ('tunisia_libya_sudan', 'تونس وليبيا والسودان', 'Tunisia, Libya and Sudan', 'Túnez, Libia y Sudán', 'Tunisie, Libye et Soudan'),
    ('algeria_morocco', 'الجزائر والمغرب', 'Algeria and Morocco', 'Argelia y Marruecos', 'Algérie et Maroc'),
    ('europe_turkey', 'أوروبا وتركيا', 'Europe and Türkiye', 'Europa y Turquía', 'Europe et Turquie'),
    ('asia_middle_east', 'آسيا والشرق الأوسط', 'Asia and the Middle East', 'Asia y Oriente Medio', 'Asie et Moyen-Orient'),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: Text(_adsText(
            ar: 'الإعلانات التجارية العادية',
            en: 'Standard commercial ads',
            es: 'Anuncios comerciales estándar',
            fr: 'Publicités commerciales standard',
          )),
        ),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Align(
              alignment: AlignmentDirectional.centerEnd,
              child: LanguageSwitcherButton(),
            ),
            const SizedBox(height: 12),
            Text(
              _adsText(
                ar: 'اختر النطاق الجغرافي',
                en: 'Choose a geographic area',
                es: 'Elige un área geográfica',
                fr: 'Choisissez une zone géographique',
              ),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            LayoutBuilder(
              builder: (context, constraints) => GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _regions.length,
              gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: constraints.maxWidth < 480 ? 420 : 240,
                mainAxisExtent: 116,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
              ),
              itemBuilder: (context, index) {
                final region = _regions[index];
                return Card(
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => RewardCenterScreen(
                          adType: 'standard',
                          geographicTarget: region.$1,
                        ),
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.public, size: 28),
                          const SizedBox(height: 8),
                          Text(
                            _adsText(
                              ar: region.$2,
                              en: region.$3,
                              es: region.$4,
                              fr: region.$5,
                            ),
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
            ),
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Text(
                  _adsText(
                    ar: 'بعد اختيار البلد أو المنطقة، يجلب المشغل الحملات المؤهلة من الخادم ويتحقق من أهلية الحساب قبل بدء جلسة المشاهدة.',
                    en: 'After you choose a country or region, the viewer loads eligible campaigns from the server and checks account eligibility before a viewing session starts.',
                    es: 'Después de elegir un país o región, el reproductor obtiene del servidor las campañas aptas y comprueba la elegibilidad de la cuenta antes de iniciar la sesión de visualización.',
                    fr: 'Après le choix d’un pays ou d’une région, le lecteur récupère les campagnes admissibles depuis le serveur et vérifie l’éligibilité du compte avant de démarrer une session de visionnage.',
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          ],
        ),
      );
}
