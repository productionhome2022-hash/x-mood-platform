const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('brand lockup pairs the exact approved transparent artwork and source-derived horizontal wordmark', () => {
  const widget = read('lib/widgets/platform_brand_lockup.dart');
  assert.match(widget, /assets\/X-MOOD-PLATFORM-official-transparent\.png/);
  assert.match(widget, /assets\/X-MOOD-PLATFORM-official-horizontal-wordmark\.png/);
  assert.match(widget, /officialName = 'X-MOOD PLATFORM'/);
  assert.match(widget, /label: officialName/);
  assert.match(widget, /excludeSemantics:\s*true/);
  assert.match(widget, /textDirection:\s*TextDirection\.ltr/);
  assert.match(widget, /FittedBox\(/);
  assert.match(widget, /fit:\s*BoxFit\.scaleDown/);
  assert.match(widget, /Image\.asset\(\s*logoAsset,/);
  assert.match(widget, /Image\.asset\(\s*wordmarkAsset,/);
  assert.ok(widget.indexOf('key: logoKey') < widget.indexOf('key: wordmarkKey'));
  assert.doesNotMatch(widget, /TextOverflow\.ellipsis|X-MOOD Platform|Icons\.all_inclusive/);
});

test('the extracted RGBA logo and composed wordmark are pinned, and both original source assets are unchanged', () => {
  const pinned = {
    'assets/Xmodule platform logo web.webp': '54176c08d60df9ca7904221fce104e574562e2a3e04e27f51332bcc235b035be',
    'assets/file_00000000ce148210963fc5e72de98e9d.png': 'f21eb40d22ac815a83e12d797ae96164aca402c5c5cc17ab2d781e0da628307c',
    'assets/X-MOOD-PLATFORM-official-transparent.png': '88208f8cc8c8390efca2a3b1069a430d010c438b0fd0bbfacc057dfa85623458',
    'assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png': '7b90ac8fc2c44c51f8ccdfd7625caf50783420e44895bd387af3a16a2e560a2f',
  };
  for (const [relative, hash] of Object.entries(pinned)) {
    const bytes = fs.readFileSync(path.join(root, relative));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, relative);
  }
  // IHDR checks protect the approved source-derived RGBA canvas dimensions.
  for (const [relative, width, height] of [
    ['assets/X-MOOD-PLATFORM-official-transparent.png', 1536, 1024],
    ['assets/X-MOOD-PLATFORM-official-horizontal-wordmark.png', 2057, 227],
  ]) {
    const bytes = fs.readFileSync(path.join(root, relative));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.subarray(12, 16).toString('ascii'), 'IHDR');
    assert.equal(bytes.readUInt32BE(16), width);
    assert.equal(bytes.readUInt32BE(20), height);
    assert.equal(bytes[24], 8, 'expected 8-bit PNG channels');
    assert.equal(bytes[25], 6, 'expected RGBA color type');
  }
});

test('entry, member, guest, verification and contract surfaces render the canonical lockup', () => {
  const surfaces = [
    'lib/screens/login_screen.dart',
    'lib/screens/main_user_screen.dart',
    'lib/screens/guest_session_screen.dart',
    'lib/screens/privacy_acknowledgement_screen.dart',
    'lib/screens/biometric_verification_screen.dart',
    'lib/screens/owner_mfa_enrollment_screen.dart',
    'lib/screens/my_contracts_screen.dart',
    'lib/screens/owner_contract_center_screen.dart',
    'lib/screens/super_admin_screen.dart',
    'lib/screens/media_workspace_screen.dart',
    'lib/screens/shop_screen.dart',
    'lib/screens/production_application_screen.dart',
    'lib/screens/stories_screen.dart',
    'lib/main.dart',
  ];
  for (const file of surfaces) {
    const source = read(file);
    assert.match(source, /PlatformBrandLockup/, `${file} must include the canonical logo/name lockup`);
  }
});

test('web metadata uses only the official platform name and full branded PWA artwork', () => {
  const html = read('web/index.html');
  const manifest = JSON.parse(read('web/manifest.json'));
  assert.match(html, /<title>X-MOOD PLATFORM<\/title>/);
  assert.doesNotMatch(html, /X-MOOD PLATFORM 2026/);
  assert.equal(manifest.name, 'X-MOOD PLATFORM');
  assert.equal(manifest.short_name, 'X-MOOD PLATFORM');
  assert.ok(manifest.icons.length >= 2);
  for (const icon of ['web/icons/x-mood-192.svg', 'web/icons/x-mood-512.svg']) {
    const svg = read(icon);
    assert.match(svg, /X-MOOD PLATFORM/);
    assert.match(svg, /Xmodule%20platform%20logo%20web\.webp/);
  }
});

test('typography follows device defaults and uses Arabic fallback families without bundling a forced font', () => {
  const pubspec = read('pubspec.yaml');
  const main = read('lib/main.dart');
  const html = read('web/index.html');
  assert.doesNotMatch(pubspec, /family: IBM Plex Sans Arabic/);
  assert.doesNotMatch(pubspec, /IBMPlexSansArabic-/);
  assert.doesNotMatch(main, /fontFamily:\s*['"]IBM Plex Sans Arabic['"]/);
  assert.equal((main.match(/fontFamily: _platformSystemFontFamily\(\)/g) || []).length, 2);
  assert.match(main, /String _platformSystemFontFamily\(\)/);
  for (const systemFamily of [
    "'system-ui'", "'sans-serif'", "'CupertinoSystemText'",
    "'.AppleSystemUIFont'", "'Segoe UI'",
  ]) assert.ok(main.includes(systemFamily), `platform system font mapping is missing ${systemFamily}`);
  assert.equal((main.match(/fontFamilyFallback: const \[/g) || []).length, 2);
  for (const family of ['Noto Sans Arabic', 'Noto Naskh Arabic', 'Tahoma', 'Arial']) {
    assert.ok(main.includes(family), `Flutter Arabic fallback stack is missing ${family}`);
    assert.ok(html.includes(family), `Web Arabic fallback stack is missing ${family}`);
  }
  assert.match(html, /font-family:\s*system-ui,\s*-apple-system,\s*BlinkMacSystemFont/);
  assert.doesNotMatch(html, /@font-face|IBM Plex Sans Arabic|IBMPlexSansArabic-/);
});


test('login interface uses the shared four-language service for core actions and feedback', () => {
  const login = read('lib/screens/login_screen.dart');
  assert.match(login, /import '..\/services\/app_language_service\.dart';/);
  assert.match(login, /AppLanguageService\.tr\(/);
  for (const localizedCopy of [
    'Email Address',
    'Adresse e-mail',
    'Correo electrónico',
    'Continue as Guest',
    'Ingresar como invitado',
    'Continuer en tant qu’invité',
    'Forgot Your Password?',
    'Mot de passe oublié ?',
    'Two-step verification',
    'Verificación en dos pasos',
    'Vérification en deux étapes',
  ]) {
    assert.ok(login.includes(localizedCopy), `login screen is missing localized copy: ${localizedCopy}`);
  }
  const tagline = read('lib/widgets/platform_brand_tagline.dart');
  assert.match(login, /PlatformBrandTagline/);
  for (const approvedCopy of [
    'عالمك للتعارف والتواصل الاجتماعي، وبوابتك للإعلان والاقتصاد والتكنولوجيا الرقمية',
    'Your World for Dating and Social Networking, and Your Gateway for Advertising, the Economy, and Digital Technology',
    'Tu mundo para conocer gente y la comunicación social, y tu puerta de entrada a la publicidad, la economía y la tecnología digital.',
    'Votre univers de rencontres et de réseau social, et votre passerelle vers la publicité, l’économie et la technologie numérique.',
  ]) {
    assert.ok(tagline.includes(approvedCopy), `shared platform tagline is missing approved locale copy: ${approvedCopy}`);
  }
});


test('unavailable native distribution controls give the exact notice, never a download, and both PWA controls request installation', () => {
  const downloads = read('lib/widgets/x_mood_app_downloads.dart');
  const notice = read('lib/widgets/service_unavailable_notice.dart');
  assert.ok(downloads.includes('AppLanguageService.tr('));
  assert.ok(notice.includes("ar: 'قريباً، سيتم تفعيل الخدمة'"));
  for (const localizedCopy of [
    'Android APK — غير متاح للتنزيل حتى يتوفر ملف Release موقع ومتحقق منه.',
    'Android APK — unavailable until a signed, verified Release artifact is available.',
    'iOS — التوزيع غير جاهز بعد.',
    'iOS — distribution is not ready yet.',
    'PWA — install or view installation guidance',
    'Install the platform on my device',
    'Add to Home Screen',
  ]) assert.ok(downloads.includes(localizedCopy), `distribution guidance is missing localized copy: ${localizedCopy}`);
  for (const label of ['Android APK — unavailable until a signed, verified Release artifact is available.', 'iOS — distribution is not ready yet.']) {
    const offset = downloads.indexOf(label);
    const from = downloads.lastIndexOf('Tooltip(', offset);
    const to = downloads.indexOf('Tooltip(', offset + 1);
    assert.ok(from >= 0 && to > from);
    const control = downloads.slice(from, to);
    assert.ok(control.includes('onPressed: () => _message(context, serviceUnavailableMessage())'));
    assert.doesNotMatch(control, /onPressed: null|launchUrl|_openWebFallback|_requestDeviceInstall/);
  }
  assert.doesNotMatch(downloads, /development and testing continue in parallel|يستمر التطوير والاختبار بالتوازي/);
  assert.equal((downloads.match(/onPressed: \(\) => _requestDeviceInstall\(context\)/g) || []).length, 2);
});
test('Firebase bootstrap and canonical logo fallback follow the selected locale', () => {
  const main = read('lib/main.dart');
  const lockup = read('lib/widgets/platform_brand_lockup.dart');
  for (const localizedCopy of [
    'Securely initializing X-MOOD PLATFORM services...',
    'The platform services could not be reached or initialized.',
    'Check the Firebase configuration and your internet connection',
    "en: 'Retry'",
    "es: 'Reintentar'",
    "fr: 'Réessayer'",
  ]) {
    assert.ok(main.includes(localizedCopy), `bootstrap localization is missing: ${localizedCopy}`);
  }
  for (const localizedCopy of [
    'The approved logo could not be loaded',
    'No se pudo cargar el logotipo aprobado',
    'Le logo approuvé n’a pas pu être chargé',
  ]) {
    assert.ok(lockup.includes(localizedCopy), `logo fallback localization is missing: ${localizedCopy}`);
  }
  assert.match(lockup, /AppLanguageService\.tr/);
});

test('profile block, email renewal and custom-title flows have four-language copy', () => {
  const profile = read('lib/screens/profile_screen.dart') + '\n' + read('lib/widgets/profile_member_block_controls.dart');
  assert.ok(profile.includes("import '../services/app_language_service.dart';"));
  assert.ok(profile.includes('AppLanguageService.tr('));
  for (const copy of [
    'Block this member?', 'Unblock this member?', 'Member blocked.',
    'Email verification was renewed', 'We sent a new verification link to your email.',
    'Customize my title', 'Title displayed on your profile', 'Save title',
    '¿Bloquear a este miembro?', 'Personalizar mi título',
    'Bloquer ce membre ?', 'Personnaliser mon titre',
  ]) {
    assert.ok(profile.includes(copy), `profile localization missing: ${copy}`);
  }
});

test('profile visitor greeting, pinned sections, privacy and social-link flows are localized', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'Visitor greeting', 'A short message shown to visitors of your profile',
    'Choose pinned section', 'My interests', 'Your pinned profile section was updated.',
    'Ghost mode is now off.', 'Your profile is now private.',
    'Social links on my profile', 'Only official, secure links are accepted.',
    'Save links', 'Social links were updated securely.',
    'Mensaje de bienvenida para visitantes', 'Elegir sección fijada',
    'El modo invisible está desactivado.', 'Tu perfil ahora es privado.',
    'Liens sociaux sur mon profil', 'Seuls les liens officiels et sécurisés sont acceptés.',
  ]) {
    assert.ok(profile.includes(copy), `profile localization missing: ${copy}`);
  }
});

test('profile edit form, validation and media feedback are localized', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'Edit profile', 'Full name', 'Profession', 'Country', 'Region / city',
    'Gender', 'Marital status', 'Male', 'Female', 'Single', 'Married',
    'Divorced', 'Widowed', 'About you', 'Interests (optional, separate with commas)',
    'Goals (optional): friendship, social connection, dating, marriage',
    'Save changes', 'Profile changes saved successfully.', 'This field is required.',
    'The new profile photo was approved after review.',
    'The new cover photo was approved after review.',
    'The image was reset to the default X-MOOD PLATFORM design.',
    'Editar perfil', 'Nombre completo', 'Género', 'Estado civil',
    'Modifier le profil', 'Nom complet', 'État civil',
  ]) {
    assert.ok(profile.includes(copy), `profile edit localization missing: ${copy}`);
  }
  assert.ok(profile.includes('bioField: true'));
});

test('profile BetaCoins package and store gifting flows are localized', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'Gift a BetaCoins package', 'Gift an amount from your balance',
    'Total amount to be deducted from your balance', 'No BetaCoins packages are currently available.',
    'Choose a package to gift to this member', 'Confirm package gift request',
    'The package gift request was recorded.', 'No BetaCoins were issued.',
    'No store features are currently ready to be gifted.',
    'Choose a feature to gift', 'X-MOOD PLATFORM store feature',
    'Permanent feature', 'Confirm feature gift',
    'Recipient eligibility, deduction and feature granting will be verified and processed server-side.',
    'Confirm gift', 'was successfully gifted to this profile owner.',
    'Regalar un paquete de BetaCoins', 'No hay paquetes de BetaCoins disponibles en este momento.',
    'Offrir un pack de BetaCoins', 'Aucun pack BetaCoins n’est disponible pour le moment.',
  ]) {
    assert.ok(profile.includes(copy), `profile gifting localization missing: ${copy}`);
  }
  assert.ok(profile.includes('createCoinPurchaseRequest'));
  assert.ok(profile.includes('giftStoreEntitlement'));
});

test('profile transfer, sign-out and unavailable-profile states are localized', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'Review transfer and commission', 'Amount to be deducted',
    'Platform commission (', 'Net amount the member will receive',
    'Confirm transfer', 'Transfer complete:', 'Transaction ID:',
    'Could not complete the transfer. Try again.',
    'Sign out', 'Do you want to sign out of X-MOOD PLATFORM?',
    'Profile | X-MOOD PLATFORM', 'Could not display this profile.',
    'Cerrar sesión', 'Revisar transferencia y comisión',
    'Confirmer le transfert', 'Vérifiez votre connexion et réessayez.',
  ]) {
    assert.ok(profile.includes(copy), `profile transfer localization missing: ${copy}`);
  }
  assert.ok(profile.includes('expectedCommissionBps: quote.commissionBps'));
  assert.ok(profile.includes('_coinService.transferCoins('));
});

test('profile main presentation, premium features and member actions are localized', () => {
  const profile = read('lib/screens/profile_screen.dart') + '\n' + read('lib/widgets/profile_member_block_controls.dart');
  for (const copy of [
    'Change cover', 'Change profile photo', 'Default photo', 'Default cover',
    'Boosted visibility', 'Customize title', 'Premium frame', 'Username style',
    'Biometrically verified', 'BetaCoins balance hidden', 'Pinned biography',
    'Pinned interests', 'Pinned photo gallery', 'Profile visits in the last 7 days',
    'Safety and reports center', 'Manage social links', 'View X-MOOD PLATFORM stories',
    'Ghost mode', 'Make my profile available to members',
    'Transferring...', 'Gift BetaCoins', 'Gift a store feature',
    'Report this member', 'Unblock member', 'Block member', 'Message member',
    'Only information the member has chosen to share is shown here.',
    'Cambiar portada', 'Cambiar foto de perfil', 'Centro de seguridad e informes',
    'Voir les stories de X-MOOD PLATFORM', 'Mode furtif',
  ]) {
    assert.ok(profile.includes(copy), `profile presentation localization missing: ${copy}`);
  }
});

test('profile dialog cancel actions and fallback member name follow the selected locale', () => {
  const profile = read('lib/screens/profile_screen.dart');
  assert.ok(!profile.includes("const Text('إلغاء')"));
  for (const copy of [
    "en: 'Cancel'", "es: 'Cancelar'", "fr: 'Annuler'",
    'X-MOOD PLATFORM member', 'Miembro de X-MOOD PLATFORM',
    'Membre de X-MOOD PLATFORM',
  ]) {
    assert.ok(profile.includes(copy), `profile fallback localization missing: ${copy}`);
  }
});

test('profile gallery copy is localized and the grid adapts to wider screens', () => {
  const gallery = read('lib/screens/profile_gallery_screen.dart');
  for (const copy of [
    'The image was added after passing the security scan.',
    'Could not add the image. Try again.',
    'Photo gallery', 'Scanning...', 'Add photo',
    'Only images that pass the security scan appear here.',
    'Could not load the photo gallery.', 'There are no active photos in the gallery right now.',
    'Expires ', 'La imagen se añadió tras superar el análisis de seguridad.',
    'Galería de fotos', 'Aucune photo active dans la galerie pour le moment.',
    'Galerie photos', 'Analyse en cours...',
  ]) {
    assert.ok(gallery.includes(copy), `gallery localization missing: ${copy}`);
  }
  assert.ok(gallery.includes('SliverGridDelegateWithMaxCrossAxisExtent'));
  assert.ok(gallery.includes('maxCrossAxisExtent: 320'));
  assert.ok(gallery.includes('getProfileGalleryItems'));
  assert.ok(gallery.includes("purpose: 'profile_album'"));
});

test('main navigation and membership onboarding copy is localized in four languages', () => {
  const main = read('lib/screens/main_user_screen.dart');
  const nav = read('lib/widgets/member_navigation_shell.dart');
  const combined = main + nav;
  assert.ok(main.includes("import '../services/app_language_service.dart';"));
  assert.ok(main.includes('AppLanguageService.tr('));
  for (const copy of [
    'New notification from X-MOOD PLATFORM', 'Incoming call',
    'My profile', 'Rewards center', 'Direct advertising request',
    'Contracts', 'Safety and privacy center', 'Services', 'Featured commercial ads',
    'Home', 'Members', 'Chats', 'Public rooms', 'Retry', 'Notifications', 'Sign out',
    'Stores', 'Wallet', 'Stories', 'Featured ads', 'Complete membership',
    'Complete your membership details to continue.',
    'Username must be 3 to 20 characters', 'Age must be at least 16',
    'Select your gender and marital status.', 'Choose at least one interest.',
    'Country', 'Profession', 'Region / area', 'About you (up to 500 characters)',
    'Interests (separate with commas)', 'Single', 'Married', 'Divorced', 'Widowed',
    'Friendship', 'Social connection', 'Dating (16+)', 'Marriage intention (18+)',
    '500 BetaCoins are granted after the first successful email verification',
    'every 90 days', 'cada 90 días', 'tous les 90 jours',
    'X-MOOD PLATFORM', 'Watch Ads', 'Rented private rooms',
    'Nueva notificación de X-MOOD PLATFORM', 'Centro de recompensas',
    'Nom complet', 'Objectifs d’adhésion',
  ]) {
    assert.ok(combined.includes(copy), `main screen localization missing: ${copy}`);
  }
  assert.ok(!main.includes('SuperAdminScreen'), 'sovereign entry remains profile-only');
  assert.match(read('lib/screens/profile_screen.dart'), /_checkOwnSovereignAdmission/);
  assert.ok(!main.includes('ثلاثة أشهر تقويمية'), 'stale calendar-month Arabic reward copy must not return');
  assert.ok(!main.includes('three calendar months'), 'stale calendar-month English reward copy must not return');
  assert.ok(!main.includes('tres meses naturales'), 'stale calendar-month Spanish reward copy must not return');
  assert.ok(!main.includes('trois mois calendaires'), 'stale calendar-month French reward copy must not return');
});

test('wallet labels, ledger types and signed BetaCoins amounts are localized', () => {
  const wallet = read('lib/screens/wallet_screen.dart');
  for (const copy of [
    'My wallet and transaction history', 'Gift BetaCoins',
    'Received gifts history', 'Request BetaCoins purchase',
    'Current balance', 'Balance currently unavailable',
    'Could not load wallet history.', 'No transactions have been recorded in your wallet yet.',
    'BetaCoins sent', 'BetaCoins received', 'Purchase from X-MOOD PLATFORM store',
    'Platform commission:', 'Net amount received:', 'Recipient ID:', 'Sender ID:',
    'Purchase ID:', 'Transfer ID:', 'Saldo actual', 'Solde actuel',
    'Historial de regalos recibidos', 'Historique des cadeaux reçus',
  ]) {
    assert.ok(wallet.includes(copy), `wallet localization missing: ${copy}`);
  }
  assert.ok(wallet.includes("orderBy('createdAt', descending: true)"));
  assert.ok(wallet.includes("collection('walletLedger')"));
});

test('direct chat call, blocking, retention and composer copy is localized', () => {
  const chat = read('lib/screens/direct_chat_screen.dart');
  assert.ok(chat.includes("import '../services/app_language_service.dart';"));
  assert.ok(chat.includes('AppLanguageService.tr('));
  for (const copy of [
    'Incoming video call', 'Incoming voice call', 'Decline', 'Accept',
    'Block member', 'Confirm block', 'Member blocked.',
    'Choose conversation retention', 'Temporary — 4 hours',
    'Standard — 7 days', 'Important — 30 days', 'X-MOOD PLATFORM administration', 'Administración de X-MOOD PLATFORM', 'Administration de X-MOOD PLATFORM',
    'Voice call', 'Video call', 'Report member', 'Refresh messages',
    'Retry', 'Write a message...', 'Send',
    'Videollamada entrante', 'Elegir la conservación de la conversación',
    'Écrivez un message...',
  ]) assert.ok(chat.includes(copy), `direct chat localization missing: ${copy}`);
});

test('direct chat audio recording and playback controls are localized', () => {
  const audio = read('lib/widgets/chat_audio_controls.dart');
  assert.ok(audio.includes("import '../services/app_language_service.dart';"));
  assert.ok(audio.includes('AppLanguageService.tr('));
  for (const copy of [
    'Microphone permission was not granted.',
    'Could not start audio recording.',
    'The recording is too short or contains no clear audio.',
    'The recording exceeds the permitted maximum length.',
    'Could not send the voice message.',
    'Stop recording and send',
    'Record a voice message',
    'Voice message',
    'Playing audio',
    'Play audio in the conversation',
    'Pause',
    'Reproducir mensaje de voz',
    'Message vocal',
  ]) assert.ok(audio.includes(copy), `chat audio localization missing: ${copy}`);
});

test('conversations list empty, loading and retry states are localized', () => {
  const adapter = read('lib/screens/conversations_screen.dart');
  assert.match(adapter, /import '\.\.\/widgets\/private_inbox_view\.dart';/);
  assert.match(adapter, /return PrivateInboxView\(/);
  // The actual production presentation moved to the isolated, real view.
  // Keep the entire approved copy inventory and check the wired view.
  const screen = read('lib/widgets/private_inbox_view.dart');
  assert.match(screen, /CircularProgressIndicator\(/);
  assert.match(screen, /انتهت صلاحية هذه الجلسة/);
  assert.match(screen, /This session is no longer valid/);
  assert.match(screen, /This conversation is no longer available\./);
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  for (const copy of [
    'Messages and conversations', 'Refresh conversations',
    'Could not load conversations. Check your connection and try again.',
    'No conversations yet', 'Discover X-MOOD PLATFORM members and start a new conversation.',
    'Discover members', 'X-MOOD PLATFORM conversation', 'New',
    'Mensajes y conversaciones', 'Aucune conversation pour le moment',
    'Découvrir les membres',
  ]) assert.ok(screen.includes(copy), `conversations localization missing: ${copy}`);
});

test('discovery list title, errors and empty state are localized', () => {
  const screen = read('lib/screens/discovery_screen.dart');
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  for (const copy of [
    'Discover X-MOOD PLATFORM members', 'Could not load the discovery list.',
    'No public profiles are currently available in your age group.',
    'Refresh', 'Retry', 'Descubre miembros de X-MOOD PLATFORM',
    'Aucun profil public n’est actuellement disponible dans votre tranche d’âge.',
  ]) assert.ok(screen.includes(copy), `discovery localization missing: ${copy}`);
});


test('profile verification reward labels match the constitutional renewal cycles in all locales', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'كل 90 يوماً',
    'every 90 days',
    'cada 90 días',
    'tous les 90 jours',
    'كل تجديد مقبول بعد 30 يوماً',
    'including renewals after 30 days',
    'incluidas las renovaciones tras 30 días',
    'y compris les renouvellements après 30 jours',
  ]) {
    assert.ok(profile.includes(copy), `verification reward label missing: ${copy}`);
  }
  assert.ok(!profile.includes('كل ثلاثة أشهر تقويمية'), 'stale calendar-month email renewal label must not return');
});


test('profile member actions and BetaCoins presentation are localized without raw Arabic fallbacks', () => {
  const profile = read('lib/screens/profile_screen.dart');
  for (const copy of [
    'Gift from BetaCoins balance', 'Continue', 'BetaCoins package',
    'Balance:', 'Social links', 'Edit visitor greeting', 'Choose pinned section',
    'Edit profile', 'Photo gallery', 'Show link to members', 'Hide link from members',
    'Adding new social links requires active biometric verification.',
    'Hides your profile from discovery results while the entitlement is active.',
    'Your profile is private and hidden from other members.',
    'Biometric verification',
  ]) {
    assert.ok(profile.includes(copy), `profile action localization missing: ${copy}`);
  }
  assert.ok(!profile.includes('بيتا بيتا كوينز'), 'duplicate BetaCoins currency label must not return');
  const rawArabicUiLines = profile.split(String.fromCharCode(10)).filter((line) =>
    /[ء-ي]/.test(line) && !line.includes('_profileText') && !line.includes('ar:') &&
    !line.trimStart().startsWith('//') && !line.includes('/*'));
  assert.deepEqual(rawArabicUiLines, [], 'visible profile copy must use the four-locale helper');
});


test('privacy, email-verification and owner-MFA gates use four-locale copy', () => {
  const authGate = read('lib/screens/auth_gate.dart');
  assert.ok(authGate.includes("import '../services/app_language_service.dart';"));
  for (const copy of [
    'Could not save the acknowledgement.',
    'Could not reach the privacy service.',
    'Protected content remains unavailable until verification succeeds.',
    'Return to sign-in',
    'Verified. Updating your sign-in status.',
    'Verification email sent again.',
    'Could not send the email.',
    'Check your Inbox and Spam/Junk folders.',
    'I have verified — refresh status',
    'Resend verification email',
    'Could not verify MFA setup for the owner account.',
    'The Super Owner dashboard remains locked until the check succeeds.',
    'Volver a iniciar sesión',
    'Renvoyer l’e-mail de vérification',
  ]) {
    assert.ok(authGate.includes(copy), `auth gate localization missing: ${copy}`);
  }
  const rawArabicUiLines = authGate.split(String.fromCharCode(10)).filter((line) =>
    /[ء-ي]/.test(line) && !line.includes('_authText') && !line.includes('ar:') &&
    !line.trimStart().startsWith('//') && !line.includes('/*'));
  assert.deepEqual(rawArabicUiLines, [], 'authentication gate copy must use the four-locale helper');
});


test('authenticated members reach their preserved stage only after profile verification', () => {
  const main = read('lib/screens/main_user_screen.dart');
  const nav = read('lib/widgets/member_navigation_shell.dart');
  assert.match(main, /MemberSection _selectedSection = MemberSection.home/);
  assert.match(main, /return const _HomeDashboardPanel\(\)/);
  assert.match(main, /MemberNavigationShell\(/);
  assert.match(main, /Source.server/);
  assert.match(main, /_memberCanNavigate/);
  assert.match(main, /IndexedStack\(/);
  assert.match(main, /member-home-awaiting-approved-production-scene/);
  assert.ok(nav.includes('PlatformBrandLockup('));
  assert.ok(!main.includes('assets/landing_cinematic_hero.webp'));
  assert.ok(!main.includes('assets/file_000000006c9c8210a6de5d8d15df75c3.png'));
  assert.ok(!main.includes('Your world for social discovery and connection'));
  assert.ok(!main.includes('Your X-MOOD PLATFORM membership is complete'));
  assert.ok(!main.includes('Your profile was created by the trusted server.'));
  const formStart = main.indexOf('class _MemberProfileFormState');
  const formEnd = main.indexOf('class _HomeDashboardPanel extends StatelessWidget');
  assert.ok(formStart >= 0 && formEnd > formStart, 'member profile completion form must remain present');
  const profileForm = main.slice(formStart, formEnd);
  assert.ok(profileForm.includes('const PlatformBrandLockup()'), 'profile completion must use the canonical logo and name');
  assert.ok(profileForm.includes('Complete your member profile'), 'profile completion must use a task heading, not a welcome message');
  assert.ok(!profileForm.includes('Icons.favorite'), 'a generic heart must not replace the canonical brand lockup');
  assert.ok(!profileForm.includes('Welcome to X-MOOD PLATFORM'), 'no welcome message may appear in the post-authentication profile flow');
});


test('authenticated member navigation follows fixed mobile groups and distinct wide layout', () => {
  const main = read('lib/screens/main_user_screen.dart');
  const nav = read('lib/widgets/member_navigation_shell.dart');
  const theme = read('lib/widgets/theme_switcher_button.dart');
  assert.match(nav, /mobileTopFixed = \[MemberSection.notifications, MemberSection.chats\]/);
  assert.match(nav, /mobileBottomFixed = \[MemberSection.ads, MemberSection.stores\]/);
  assert.match(nav, /PageView.builder/);
  assert.match(nav, /crossAxisCount: 3/);
  assert.match(nav, /member-services-list/);
  assert.match(nav, /ThemeSwitcherButton\(compact: true\)/);
  assert.match(main, /MemberSection.language/);
  assert.match(main, /AppLanguageService.supportedLocales/);
  assert.match(main, /DirectChatScreen.stageRouteName/);
  assert.ok(theme.includes('AppLanguageService.tr'));
  for (const copy of [
    'Change appearance', 'Cambiar apariencia', 'Changer l’apparence',
    "'Light'", "'Dark'", "'System (always dark)'",
    "'Claro'", "'Oscuro'", "'Sistema (siempre oscuro)'",
    "'Clair'", "'Sombre'", "'Système (toujours sombre)'",
    "'النظام (داكن دائماً)'",
  ]) {
    assert.ok(theme.includes(copy), `theme switcher localization is missing ${copy}`);
  }
});


test('Watch Ads and standard-ad geographic selection are localized and responsive', () => {
  const ads = read('lib/screens/ad_viewing_screen.dart');
  assert.ok(ads.includes("import '../services/app_language_service.dart';"));
  assert.ok(ads.includes('AppLanguageService.tr('));
  for (const copy of [
    'Watch Ads', 'Ver anuncios', 'Regarder les publicités',
    'Standard commercial ads', 'Anuncios comerciales estándar',
    'Publicités commerciales standard', 'Choose a geographic area',
    'Elige un área geográfica', 'Choisissez une zone géographique',
    'All Arab countries', 'Todos los países árabes', 'Tous les pays arabes',
    'Gulf Cooperation Council countries', 'Pays du Conseil de coopération du Golfe',
    'Asia and the Middle East', 'Asie et Moyen-Orient',
  ]) {
    assert.ok(ads.includes(copy), `Watch Ads localization is missing: ${copy}`);
  }
  assert.ok(ads.includes('constraints.maxWidth >= 640'));
  assert.ok(ads.includes('constraints.maxWidth < 480 ? 420 : 240'));
  assert.ok(ads.includes('child: LanguageSwitcherButton()'));
  assert.ok(ads.includes('ListView('), 'narrow layouts must keep the ad cards scrollable');
  assert.ok(ads.includes("geographicTarget: region.$1"));
});


test('member contracts screen uses four-locale copy and bounded responsive content', () => {
  const screen = read('lib/screens/my_contracts_screen.dart');
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  assert.ok(screen.includes('LayoutBuilder'));
  assert.ok(screen.includes('contentWidth'));
  assert.ok(screen.includes("httpsCallable('listMyContracts')"));
  assert.ok(screen.includes("httpsCallable('signContractAsCounterparty')"));
  for (const copy of [
    'My contracts and agreements', 'Mis contratos y acuerdos', 'Mes contrats et accords',
    'Could not load your contracts.', 'Impossible de charger vos contrats.',
    'Review and sign electronically', 'Examiner et signer électroniquement',
    'There are no contracts addressed to your account yet.',
    'Aucun contrat ne vous est actuellement adressé.',
    'Commitment (minor currency units)', 'Engagement (unités monétaires mineures)',
  ]) assert.ok(screen.includes(copy), `member contracts localization missing: ${copy}`);
  const rawArabicUiLines = screen.split(String.fromCharCode(10)).filter((line) =>
    /[ء-ي]/.test(line) && !line.includes('ar:') && !line.includes('_myContractsText') &&
    !line.trimStart().startsWith('//') && !line.includes('/*'));
  assert.deepEqual(rawArabicUiLines, [], 'visible member contract copy must use the four-locale helper');
});


test('shop screen localizes purchase guidance and adapts catalog width without changing server purchase contracts', () => {
  const screen = read('lib/screens/shop_screen.dart');
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  assert.ok(screen.includes('LayoutBuilder'));
  assert.ok(screen.includes('contentWidth'));
  assert.ok(screen.includes("httpsCallable('getStoreCatalog')"));
  assert.ok(screen.includes("httpsCallable('purchaseStoreItem')"));
  for (const copy of [
    'Confirm item purchase', 'Confirmar compra del artículo', 'Confirmer l’achat de l’article',
    'The store catalog could not be loaded.', 'Impossible de charger le catalogue.',
    'All stores', 'Todas las tiendas', 'Toutes les boutiques',
    'Items and prices come from the server catalog.',
    'Los artículos y precios proceden del catálogo del servidor.',
    'Price and duration are set by the owner', 'Le propriétaire fixe le prix et la durée',
    'To gift this feature, open the intended member profile',
  ]) assert.ok(screen.includes(copy), `shop localization missing: ${copy}`);
  const rawArabicUiLines = screen.split(String.fromCharCode(10)).filter((line) =>
    /[ء-ي]/.test(line) && !line.includes('ar:') && !line.includes('_shopText') &&
    !line.trimStart().startsWith('//') && !line.includes('/*'));
  assert.deepEqual(rawArabicUiLines, [], 'visible shop copy must use the four-locale helper');
});


test('Media Workspace and creator proposal form use four locales while preserving submission and geography contracts', () => {
  const screen = read('lib/screens/media_workspace_screen.dart');
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  assert.ok(screen.includes('BoxConstraints(maxWidth: 1040)'));
  assert.ok(screen.includes('BoxConstraints(maxWidth: 840)'));
  assert.ok(screen.includes('static const _geographyKeys'));
  assert.ok(screen.includes("httpsCallable('submitCreatorProposal')"));
  assert.ok(screen.includes("'targetGeographies': _geographies.toList()..sort()"));
  assert.ok(screen.includes("'idempotencyKey': _idempotencyKey"));
  assert.ok(screen.includes("'rightsConfirmed': _rightsConfirmed"));
  for (const copy of [
    'A dedicated workspace for advertising, production collaboration',
    'Un espacio dedicado a la colaboración publicitaria',
    'Impossible d’envoyer la demande.', 'All Arab countries', 'Tous les pays arabes',
    'Target geographic areas', 'Zones géographiques ciblées',
    'Request a quotation from management', 'Demander un devis à la direction',
    'Submitting this request does not automatically create a campaign',
    'L’envoi de cette demande ne crée pas automatiquement une campagne',
  ]) assert.ok(screen.includes(copy), `Media Workspace localization missing: ${copy}`);
  const rawArabicUiLines = screen.split(String.fromCharCode(10)).filter((line) =>
    /[ء-ي]/.test(line) && !line.includes('ar:') &&
    !line.includes('_mediaWorkspaceText') && !line.includes('_geographyLabel') &&
    !line.trimStart().startsWith('//') && !line.includes('/*'));
  assert.deepEqual(rawArabicUiLines, [], 'visible Media Workspace copy must use the four-locale helper');
});


test('owner contract center localizes four locales, responds to viewport changes and preserves server contracts', () => {
  const screen = read('lib/screens/owner_contract_center_screen.dart');
  assert.ok(screen.includes("import '../services/app_language_service.dart';"));
  assert.ok(screen.includes('AppLanguageService.tr('));
  assert.ok(screen.includes('AppLanguageService.currentLocale.addListener(_onLocaleChanged)'));
  assert.ok(screen.includes('AppLanguageService.currentLocale.removeListener(_onLocaleChanged)'));
  for (const phrase of ['Contracts and Agreements Center', 'Centro de contratos y acuerdos', 'Centre des contrats et accords', 'Company signature', 'Firma de la empresa', 'Signature de l’entreprise', 'Create contract draft', 'Crear borrador de contrato', 'Créer un brouillon de contrat', 'Awaiting owner approval', 'En attente de l’approbation du propriétaire']) assert.ok(screen.includes(phrase), 'Missing owner contract translation: ' + phrase);
  assert.ok(screen.includes('BoxConstraints(maxWidth: 1040)'));
  assert.ok(screen.includes('constraints.maxWidth < 440'));
  assert.equal((screen.match(/MediaQuery\.sizeOf\(context\)\.width > 640/g) || []).length, 2,
    'contract preview and draft dialogs must use bounded viewport-aware widths');
  assert.ok(screen.includes('MediaQuery.sizeOf(context).width - 48'));
  assert.ok(screen.includes('LayoutBuilder'));
  for (const callable of ['listOwnerContracts', 'createOwnerContractDraft', 'transitionOwnerContract', 'signContractForCompany']) assert.ok(screen.includes("httpsCallable('" + callable + "')"));
  for (const invariant of ['idempotencyKey', 'expectedRecordVersion', 'expectedVersion', 'expectedContentHash', 'contentHash', 'MFA', "'accept': true"]) assert.ok(screen.includes(invariant), 'Contract invariant missing: ' + invariant);
  assert.ok(screen.includes("SelectableText((contract['body'] as String?) ?? _ownerContractText('لا يوجد نص محفوظ.'))"));
});


test('native app labels and launcher icon generation use the canonical complete identity', () => {
  const main = read('lib/main.dart');
  const android = read('android/app/src/main/AndroidManifest.xml');
  const ios = read('ios/Runner/Info.plist');
  const generator = read('tool/generate_native_app_icons.py');
  assert.match(main, /title: 'X-MOOD PLATFORM'/);
  assert.match(android, /android:label="X-MOOD PLATFORM"/);
  assert.match(ios, /<key>CFBundleDisplayName<\/key>\s*<string>X-MOOD PLATFORM<\/string>/);
  assert.match(generator, /SOURCE = ROOT \/ "assets" \/ "Xmodule platform logo web\.webp"/);
  assert.match(generator, /Image\.open\(SOURCE\)/);
  assert.doesNotMatch(generator, /Xmodule platform symbol web\.webp/);
  for (const asset of ['assets/Xmodule platform logo web.webp','assets/landing_cinematic_hero.webp','assets/file_000000006c9c8210a6de5d8d15df75c3.png']) {
    assert.ok(fs.existsSync(path.join(root, asset)), 'Missing Article 81 source asset: ' + asset);
  }
  for (const obsolete of ['web/mawdda-app-icon.svg','web/icons/mawdda-192.svg','web/icons/mawdda-512.svg']) {
    assert.equal(fs.existsSync(path.join(root, obsolete)), false, 'Obsolete public brand asset remains: ' + obsolete);
  }
});

test('System theme selection resolves to the constitutional dark ThemeData', () => {
  const service = read('lib/services/app_theme_service.dart');
  const main = read('lib/main.dart');
  assert.match(service, /static ThemeMode get effectiveMode/);
  assert.match(service, /currentMode\.value == ThemeMode\.system \? ThemeMode\.dark/);
  assert.match(main, /themeMode: AppThemeService\.effectiveMode/);
});

test('Super Owner and contract dialogs adapt to narrow web viewports', () => {
  const owner = read('lib/screens/super_admin_screen.dart');
  const contracts = read('lib/screens/owner_contract_center_screen.dart');
  assert.equal((owner.match(/MediaQuery\.sizeOf\(context\)\.width >/g) || []).length, 6,
    'all six fixed Super Owner dialog widths must be viewport-aware');
  assert.equal((contracts.match(/MediaQuery\.sizeOf\(context\)\.width > 640/g) || []).length, 2,
    'contract preview and draft dialogs must use narrow-viewport sizing');
  assert.ok(owner.includes('MediaQuery.sizeOf(context).width - 64'));
  assert.ok(contracts.includes('MediaQuery.sizeOf(context).width - 48'));
});
