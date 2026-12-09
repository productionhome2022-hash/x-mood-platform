import '../widgets/language_switcher_button.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../services/member_media_upload_service.dart';
import '../services/app_language_service.dart';

String _galleryText({required String ar, required String en, required String es, required String fr}) =>
    AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Shows only scanner-approved, short-lived safe derivatives. Originals remain
/// private in quarantine and gallery entries expire automatically after 7 days.
class ProfileGalleryScreen extends StatefulWidget {
  final String profileUserId;
  final String currentUserId;

  const ProfileGalleryScreen({
    super.key,
    required this.profileUserId,
    required this.currentUserId,
  });

  @override
  State<ProfileGalleryScreen> createState() => _ProfileGalleryScreenState();
}

class _ProfileGalleryScreenState extends State<ProfileGalleryScreen> {
  final ImagePicker _picker = ImagePicker();
  final MemberMediaUploadService _media = MemberMediaUploadService();
  late Future<List<Map<String, dynamic>>> _galleryFuture;
  bool _uploading = false;

  bool get _isOwner => widget.profileUserId == widget.currentUserId;

  @override
  void initState() {
    super.initState();
    _galleryFuture = _loadGallery();
  }

  Future<List<Map<String, dynamic>>> _loadGallery() {
    return _media.getProfileGalleryItems(userId: widget.profileUserId);
  }

  Future<void> _uploadImage() async {
    if (!_isOwner || _uploading) return;
    final file = await _picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 88,
      maxWidth: 1800,
      maxHeight: 1800,
    );
    if (file == null || !mounted) return;

    setState(() => _uploading = true);
    try {
      await _media.uploadImage(file: file, purpose: 'profile_album');
      if (!mounted) return;
      setState(() => _galleryFuture = _loadGallery());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_galleryText(ar: 'تمت إضافة الصورة بعد اجتياز الفحص الأمني.', en: 'The image was added after passing the security scan.', es: 'La imagen se añadió tras superar el análisis de seguridad.', fr: 'L’image a été ajoutée après avoir passé le contrôle de sécurité.'))),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_galleryText(ar: 'تعذر إضافة الصورة. حاول مرة أخرى.', en: 'Could not add the image. Try again.', es: 'No se pudo añadir la imagen. Inténtalo de nuevo.', fr: 'Impossible d’ajouter l’image. Réessayez.'))),
      );
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  void dispose() {
    _media.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_galleryText(ar: 'معرض الصور', en: 'Photo gallery', es: 'Galería de fotos', fr: 'Galerie photos'))),
      floatingActionButton: _isOwner
          ? FloatingActionButton.extended(
              onPressed: _uploading ? null : _uploadImage,
              icon: _uploading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.add_photo_alternate_outlined),
              label: Text(_uploading ? _galleryText(ar: 'جارٍ الفحص...', en: 'Scanning...', es: 'Analizando...', fr: 'Analyse en cours...') : _galleryText(ar: 'إضافة صورة', en: 'Add photo', es: 'Añadir foto', fr: 'Ajouter une photo')),
            )
          : null,
      body: Column(
        children: [
            const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageSwitcherButton()),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Text(
              _galleryText(ar: 'تظهر هنا الصور التي اجتازت الفحص الأمني فقط. تُحذف صور المعرض تلقائياً بعد 7 أيام من رفعها.', en: 'Only images that pass the security scan appear here. Gallery images are automatically deleted 7 days after upload.', es: 'Aquí solo aparecen las imágenes que superan el análisis de seguridad. Las imágenes de la galería se eliminan automáticamente 7 días después de subirlas.', fr: 'Seules les images ayant passé le contrôle de sécurité apparaissent ici. Les images de la galerie sont automatiquement supprimées 7 jours après leur envoi.'),
              textAlign: TextAlign.center,
            ),
          ),
          Expanded(
            child: FutureBuilder<List<Map<String, dynamic>>>(
              future: _galleryFuture,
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
                          const Icon(Icons.cloud_off_outlined, size: 40),
                          const SizedBox(height: 12),
                          Text(_galleryText(ar: 'تعذر تحميل معرض الصور.', en: 'Could not load the photo gallery.', es: 'No se pudo cargar la galería de fotos.', fr: 'Impossible de charger la galerie photos.')),
                          TextButton(
                            onPressed: () => setState(
                              () => _galleryFuture = _loadGallery(),
                            ),
                            child: Text(_galleryText(ar: 'إعادة المحاولة', en: 'Retry', es: 'Reintentar', fr: 'Réessayer')),
                          ),
                        ],
                      ),
                    ),
                  );
                }
                final items = snapshot.data ?? const [];
                if (items.isEmpty) {
                  return RefreshIndicator(
                    onRefresh: () async {
                      setState(() => _galleryFuture = _loadGallery());
                      await _galleryFuture;
                    },
                    child: ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        const SizedBox(height: 100),
                        const Icon(Icons.photo_library_outlined, size: 56),
                        const SizedBox(height: 12),
                        Center(child: Text(_galleryText(ar: 'لا توجد صور نشطة في المعرض حالياً.', en: 'There are no active photos in the gallery right now.', es: 'No hay fotos activas en la galería en este momento.', fr: 'Aucune photo active dans la galerie pour le moment.'))),
                      ],
                    ),
                  );
                }
                return RefreshIndicator(
                  onRefresh: () async {
                    setState(() => _galleryFuture = _loadGallery());
                    await _galleryFuture;
                  },
                  child: GridView.builder(
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 96),
                    physics: const AlwaysScrollableScrollPhysics(),
                    gridDelegate:
                        const SliverGridDelegateWithMaxCrossAxisExtent(
                      maxCrossAxisExtent: 320,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                      childAspectRatio: 0.82,
                    ),
                    itemCount: items.length,
                    itemBuilder: (context, index) {
                      final item = items[index];
                      final url = item['url'] as String;
                      final expiry = item['expiresAt'] is int
                          ? DateTime.fromMillisecondsSinceEpoch(
                              item['expiresAt'] as int,
                            )
                          : null;
                      return ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: Material(
                          color: Theme.of(context).colorScheme.surfaceContainer,
                          child: Column(
                            children: [
                              Expanded(
                                child: Image.network(
                                  url,
                                  width: double.infinity,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => const Center(
                                    child: Icon(Icons.broken_image_outlined),
                                  ),
                                ),
                              ),
                              if (expiry != null)
                                Padding(
                                  padding: const EdgeInsets.all(8),
                                  child: Text(
                                    _galleryText(ar: 'تنتهي ${MaterialLocalizations.of(context).formatMediumDate(expiry)}', en: 'Expires ${MaterialLocalizations.of(context).formatMediumDate(expiry)}', es: 'Caduca el ${MaterialLocalizations.of(context).formatMediumDate(expiry)}', fr: 'Expire le ${MaterialLocalizations.of(context).formatMediumDate(expiry)}'),
                                    style:
                                        Theme.of(context).textTheme.bodySmall,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
