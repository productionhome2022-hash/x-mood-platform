import 'app_language_service.dart';

/// Complete four-language copy for guest entry and public-room chat surfaces.
/// Keep this copy independent from server-provided content and user-generated text.
class GuestLocalization {
  GuestLocalization._();

  static const Map<String, Map<String, String>> _messages = {
    'defaultCountry': {'ar': 'سويسرا', 'en': 'Switzerland', 'es': 'Suiza', 'fr': 'Suisse'},
    'loadStatusError': {'ar': 'تعذر تحميل حالة جلسة الزائر.', 'en': 'Could not load guest session status.', 'es': 'No se pudo cargar el estado de la sesión de invitado.', 'fr': 'Impossible de charger l’état de la session invité.'},
    'loadConnectionError': {'ar': 'تعذر تحميل جلسة الزائر. تحقق من الاتصال.', 'en': 'Could not load the guest session. Check your connection.', 'es': 'No se pudo cargar la sesión de invitado. Comprueba tu conexión.', 'fr': 'Impossible de charger la session invité. Vérifiez votre connexion.'},
    'usernameCountryRequired': {'ar': 'يرجى إدخال اسم المستخدم والبلد أولاً.', 'en': 'Enter your username and country first.', 'es': 'Introduce primero tu nombre de usuario y tu país.', 'fr': 'Saisissez d’abord votre nom d’utilisateur et votre pays.'},
    'guestStartFailed': {'ar': 'تعذر تفعيل جلسة الضيف، يرجى المحاولة مرة أخرى.', 'en': 'Could not activate the guest session. Try again.', 'es': 'No se pudo activar la sesión de invitado. Inténtalo de nuevo.', 'fr': 'Impossible d’activer la session invité. Réessayez.'},
    'guestStartError': {'ar': 'تعذر بدء جلسة الضيف.', 'en': 'Could not start the guest session.', 'es': 'No se pudo iniciar la sesión de invitado.', 'fr': 'Impossible de démarrer la session invité.'},
    'guestStartGeneric': {'ar': 'تعذر بدء جلسة الضيف حالياً.', 'en': 'The guest session cannot be started right now.', 'es': 'No se puede iniciar la sesión de invitado en este momento.', 'fr': 'La session invité ne peut pas démarrer pour le moment.'},
    'endSessionTitle': {'ar': 'إنهاء جلسة الزائر؟', 'en': 'End the guest session?', 'es': '¿Finalizar la sesión de invitado?', 'fr': 'Terminer la session invité ?'},
    'endSessionContent': {'ar': 'سيُغلق الوصول إلى الغرف الآن، وتظل نافذة الـ24 ساعة محسوبة من وقت بدء الجلسة. لن يُحذف حسابك المجهول أو سجل الخصوصية.', 'en': 'Room access will close now. The 24-hour cooldown remains measured from the session start. Your anonymous account and privacy record will not be deleted.', 'es': 'El acceso a las salas se cerrará ahora. El periodo de espera de 24 horas seguirá calculándose desde el inicio de la sesión. No se eliminarán tu cuenta anónima ni tu registro de privacidad.', 'fr': 'L’accès aux salons sera fermé maintenant. Le délai de 24 heures restera calculé depuis le début de la session. Votre compte anonyme et votre registre de confidentialité ne seront pas supprimés.'},
    'cancel': {'ar': 'إلغاء', 'en': 'Cancel', 'es': 'Cancelar', 'fr': 'Annuler'},
    'endSession': {'ar': 'إنهاء الجلسة', 'en': 'End session', 'es': 'Finalizar sesión', 'fr': 'Terminer la session'},
    'endSessionError': {'ar': 'تعذر إنهاء الجلسة.', 'en': 'Could not end the session.', 'es': 'No se pudo finalizar la sesión.', 'fr': 'Impossible de terminer la session.'},
    'upgradeInactive': {'ar': 'لا توجد جلسة ضيف نشطة للترقية.', 'en': 'There is no active guest session to upgrade.', 'es': 'No hay una sesión de invitado activa para convertir.', 'fr': 'Aucune session invité active à convertir.'},
    'invalidCredentials': {'ar': 'أدخل بريدًا إلكترونيًا صحيحًا وكلمة مرور من 8 أحرف على الأقل.', 'en': 'Enter a valid email address and a password of at least 8 characters.', 'es': 'Introduce un correo válido y una contraseña de al menos 8 caracteres.', 'fr': 'Saisissez une adresse e-mail valide et un mot de passe d’au moins 8 caractères.'},
    'guestLinkFailed': {'ar': 'تعذر ربط جلسة الضيف بالحساب.', 'en': 'Could not link the guest session to the account.', 'es': 'No se pudo vincular la sesión de invitado a la cuenta.', 'fr': 'Impossible de rattacher la session invité au compte.'},
    'guestLinked': {'ar': 'تم ربط جلسة الضيف بالبريد الإلكتروني. تحقق من بريدك، ثم أكمل بيانات العضو والتوثيق.', 'en': 'The guest session is now linked to your email. Verify your email, then complete your member profile and verification.', 'es': 'La sesión de invitado ya está vinculada a tu correo. Verifica tu correo y completa tu perfil y la verificación.', 'fr': 'La session invité est liée à votre e-mail. Vérifiez votre adresse, puis complétez votre profil et la vérification.'},
    'upgradeError': {'ar': 'تعذر ترقية الحساب.', 'en': 'Could not upgrade the account.', 'es': 'No se pudo actualizar la cuenta.', 'fr': 'Impossible de convertir le compte.'},
    'upgradeGeneric': {'ar': 'تعذر ترقية الحساب حالياً.', 'en': 'The account cannot be upgraded right now.', 'es': 'La cuenta no se puede actualizar en este momento.', 'fr': 'Le compte ne peut pas être converti pour le moment.'},
    'inactiveSession': {'ar': 'جلسة الزائر غير نشطة', 'en': 'Guest session is inactive', 'es': 'La sesión de invitado está inactiva', 'fr': 'La session invité est inactive'},
    'expiredSession': {'ar': 'انتهت جلسة الزائر', 'en': 'Guest session expired', 'es': 'La sesión de invitado ha caducado', 'fr': 'La session invité a expiré'},
    'remainingTime': {'ar': 'الوقت المتبقي: {first} دقيقة و{second} ثانية', 'en': 'Time remaining: {first} min {second} sec', 'es': 'Tiempo restante: {first} min {second} s', 'fr': 'Temps restant : {first} min {second} s'},
    'guestProfileTitle': {'ar': 'بيانات الدخول كزائر', 'en': 'Guest access details', 'es': 'Datos de acceso como invitado', 'fr': 'Informations d’accès invité'},
    'guestProfileDescription': {'ar': 'اسم المستخدم والدولة والجنس فقط. لا يوجد حقل للعمر ولا نطلب بريداً أو توثيقاً.', 'en': 'Only a username, country and gender are requested. No age field, email address or verification is required for guest access.', 'es': 'Solo se solicitan el nombre de usuario, el país y el género. El acceso de invitado no requiere edad, correo ni verificación.', 'fr': 'Seuls le nom d’utilisateur, le pays et le genre sont demandés. L’accès invité ne requiert ni âge, ni e-mail, ni vérification.'},
    'username': {'ar': 'اسم المستخدم', 'en': 'Username', 'es': 'Nombre de usuario', 'fr': 'Nom d’utilisateur'},
    'country': {'ar': 'الدولة', 'en': 'Country', 'es': 'País', 'fr': 'Pays'},
    'countryHint': {'ar': 'مثال: سويسرا أو Switzerland', 'en': 'Example: Switzerland', 'es': 'Ejemplo: Suiza', 'fr': 'Exemple : Suisse'},
    'gender': {'ar': 'الجنس', 'en': 'Gender', 'es': 'Género', 'fr': 'Genre'},
    'male': {'ar': 'ذكر', 'en': 'Male', 'es': 'Hombre', 'fr': 'Homme'},
    'female': {'ar': 'أنثى', 'en': 'Female', 'es': 'Mujer', 'fr': 'Femme'},
    'enterPublicRooms': {'ar': 'دخول الغرف العامة', 'en': 'Enter public rooms', 'es': 'Entrar en salas públicas', 'fr': 'Accéder aux salons publics'},
    'membershipTitle': {'ar': 'الانضمام إلى عضوية X-MOOD PLATFORM', 'en': 'Join X-MOOD PLATFORM membership', 'es': 'Unirse a la membresía de X-MOOD PLATFORM', 'fr': 'Rejoindre l’adhésion X-MOOD PLATFORM'},
    'membershipExitConfirmation': {'ar': 'سيتم إنهاء جلسة الضيف وتسجيل الخروج والعودة إلى شاشة الهبوط. أنشئ حساب عضو مستقلاً من هناك؛ لن تُنقل بيانات الضيف أو هويته إلى الحساب الجديد.', 'en': 'Your guest session will end and you will sign out to the landing page. Create an independent member account there; guest data and identity will not be transferred.', 'es': 'Se cerrará la sesión de invitado y volverás a la página de inicio. Crea allí una cuenta independiente; no se transferirán los datos ni la identidad del invitado.', 'fr': 'La session invité prendra fin et vous serez déconnecté vers la page d’accueil. Créez-y un compte indépendant ; les données et l’identité de l’invité ne seront pas transférées.'},
    'membershipDescription': {'ar': 'عند اختيار العضوية تبدأ خطوات التسجيل المعتادة، بما فيها بيانات العضو والعمر والتحقق والملف الشخصي. لا نضيف عمراً إلى سجل الزائر.', 'en': 'Choosing membership starts the standard registration flow, including member details, age, verification and profile setup. Guest records do not collect age.', 'es': 'Al elegir la membresía comienza el registro habitual, con datos del miembro, edad, verificación y perfil. No añadimos la edad al registro de invitado.', 'fr': 'Le choix de l’adhésion lance l’inscription habituelle : informations du membre, âge, vérification et profil. L’âge n’est pas ajouté au dossier invité.'},
    'email': {'ar': 'البريد الإلكتروني', 'en': 'Email address', 'es': 'Correo electrónico', 'fr': 'Adresse e-mail'},
    'password': {'ar': 'كلمة مرور جديدة (8 أحرف على الأقل)', 'en': 'New password (at least 8 characters)', 'es': 'Nueva contraseña (mínimo 8 caracteres)', 'fr': 'Nouveau mot de passe (8 caractères minimum)'},
    'continueMembership': {'ar': 'متابعة الانضمام للعضوية', 'en': 'Continue to membership', 'es': 'Continuar con la membresía', 'fr': 'Continuer vers l’adhésion'},
    'guestPortalTitle': {'ar': 'بوابة زائر X-MOOD PLATFORM', 'en': 'X-MOOD PLATFORM guest portal', 'es': 'Portal de invitados de X-MOOD PLATFORM', 'fr': 'Portail invité X-MOOD PLATFORM'},
    'guestPermissions': {'ar': 'الزائر يدخل الغرف العامة المؤهلة فقط، ويرسل ويستقبل النص والصوت فقط. لا رسائل خاصة أو محفظة أو متجر أو هدايا أو مشتريات أو غرف خاصة.', 'en': 'Guests can access eligible public rooms and send or receive text and audio only. Private messages, wallet, store, gifts, purchases and private rooms are unavailable.', 'es': 'Los invitados solo pueden acceder a salas públicas habilitadas y enviar o recibir texto y audio. No tienen mensajes privados, cartera, tienda, regalos, compras ni salas privadas.', 'fr': 'Les invités peuvent accéder aux salons publics éligibles et envoyer ou recevoir uniquement du texte et de l’audio. Messages privés, portefeuille, boutique, cadeaux, achats et salons privés sont indisponibles.'},
    'welcome': {'ar': 'مرحباً {first}', 'en': 'Welcome, {first}', 'es': 'Te damos la bienvenida, {first}', 'fr': 'Bienvenue, {first}'},
    'fallbackGuest': {'ar': 'بزائر X-MOOD PLATFORM', 'en': 'X-MOOD PLATFORM guest', 'es': 'invitado de X-MOOD PLATFORM', 'fr': 'invité X-MOOD PLATFORM'},
    'publicRoomsTitle': {'ar': 'الغرف العامة المتاحة للزوار', 'en': 'Public rooms available to guests', 'es': 'Salas públicas disponibles para invitados', 'fr': 'Salons publics accessibles aux invités'},
    'emptyGuestRooms': {'ar': 'لا توجد حالياً غرف عامة مصنفة لجميع الأعمار. لن نعرض غرفاً عمرية أو خاصة للزوار.', 'en': 'There are currently no public rooms classified for all ages. Age-restricted and private rooms are not shown to guests.', 'es': 'Actualmente no hay salas públicas clasificadas para todas las edades. No se muestran a los invitados salas restringidas por edad ni privadas.', 'fr': 'Aucun salon public n’est actuellement classé pour tous les âges. Les salons soumis à une limite d’âge et les salons privés ne sont pas affichés aux invités.'},
    'publicRoom': {'ar': 'غرفة عامة', 'en': 'Public room', 'es': 'Sala pública', 'fr': 'Salon public'},
    'memberCount': {'ar': 'الأعضاء: {first} / {second} • نص وصوت', 'en': 'Members: {first} / {second} • Text & audio', 'es': 'Miembros: {first} / {second} • Texto y audio', 'fr': 'Membres : {first} / {second} • Texte et audio'},
    'roomJoinError': {'ar': 'تعذر دخول الغرفة.', 'en': 'Could not join the room.', 'es': 'No se pudo entrar en la sala.', 'fr': 'Impossible de rejoindre le salon.'},
    'join': {'ar': 'انضمام', 'en': 'Join', 'es': 'Unirse', 'fr': 'Rejoindre'},
    'cooldownTitle': {'ar': 'لا توجد جلسة زائر نشطة. يُحسب موعد العودة على الخادم ولا يمكن إعادة ضبطه بتغيير ساعة الجهاز.', 'en': 'No guest session is active. The next eligible time is calculated by the server and cannot be reset by changing the device clock.', 'es': 'No hay una sesión de invitado activa. El servidor calcula cuándo podrás volver y no se puede reiniciar cambiando el reloj del dispositivo.', 'fr': 'Aucune session invité n’est active. Le prochain accès est calculé par le serveur et ne peut pas être réinitialisé en modifiant l’horloge de l’appareil.'},
    'nextEligibleAt': {'ar': 'موعد السماح التالي: {first}', 'en': 'Next eligible time: {first}', 'es': 'Próximo acceso permitido: {first}', 'fr': 'Prochain accès autorisé : {first}'},
    'startNewGuest': {'ar': 'بدء جلسة زائر جديدة', 'en': 'Start a new guest session', 'es': 'Iniciar una nueva sesión de invitado', 'fr': 'Démarrer une nouvelle session invité'},
    'loadMessagesError': {'ar': 'تعذر تحميل الرسائل.', 'en': 'Could not load messages.', 'es': 'No se pudieron cargar los mensajes.', 'fr': 'Impossible de charger les messages.'},
    'loadMessagesExpired': {'ar': 'تعذر تحميل الرسائل. ربما انتهت جلسة الزائر.', 'en': 'Could not load messages. The guest session may have expired.', 'es': 'No se pudieron cargar los mensajes. Es posible que la sesión de invitado haya caducado.', 'fr': 'Impossible de charger les messages. La session invité a peut-être expiré.'},
    'sendTextError': {'ar': 'تعذر إرسال الرسالة النصية.', 'en': 'Could not send the text message.', 'es': 'No se pudo enviar el mensaje de texto.', 'fr': 'Impossible d’envoyer le message texte.'},
    'micPermission': {'ar': 'لم تمنح إذن استخدام الميكروفون. يمكنك تفعيله من إعدادات الجهاز.', 'en': 'Microphone permission was not granted. You can enable it in device settings.', 'es': 'No se concedió permiso para usar el micrófono. Puedes activarlo en los ajustes del dispositivo.', 'fr': 'L’autorisation du microphone n’a pas été accordée. Vous pouvez l’activer dans les paramètres de l’appareil.'},
    'micRuntimeError': {'ar': 'توقف تسجيل الصوت بسبب خطأ في الميكروفون: {first}', 'en': 'Audio recording stopped because of a microphone error: {first}', 'es': 'La grabación se detuvo por un error del micrófono: {first}', 'fr': 'L’enregistrement s’est arrêté à cause d’une erreur du microphone : {first}'},
    'micStartError': {'ar': 'تعذر بدء التسجيل الصوتي: {first}', 'en': 'Could not start audio recording: {first}', 'es': 'No se pudo iniciar la grabación de audio: {first}', 'fr': 'Impossible de démarrer l’enregistrement audio : {first}'},
    'recordingTooShort': {'ar': 'التسجيل قصير جداً أو لم يلتقط صوتاً واضحاً.', 'en': 'The recording is too short or did not capture clear audio.', 'es': 'La grabación es demasiado corta o no captó audio claro.', 'fr': 'L’enregistrement est trop court ou n’a pas capté de son clair.'},
    'recordingTooLarge': {'ar': 'تجاوز التسجيل الحد الأقصى المسموح به.', 'en': 'The recording exceeds the permitted size limit.', 'es': 'La grabación supera el tamaño máximo permitido.', 'fr': 'L’enregistrement dépasse la taille maximale autorisée.'},
    'recordingSendError': {'ar': 'تعذر إرسال التسجيل الصوتي: {first}', 'en': 'Could not send the audio recording: {first}', 'es': 'No se pudo enviar la grabación de audio: {first}', 'fr': 'Impossible d’envoyer l’enregistrement audio : {first}'},
    'audioPlaybackError': {'ar': 'تعذر تشغيل الرسالة الصوتية داخل التطبيق: {first}', 'en': 'Could not play the voice message in the app: {first}', 'es': 'No se pudo reproducir el mensaje de voz en la aplicación: {first}', 'fr': 'Impossible de lire le message vocal dans l’application : {first}'},
    'audioFileReadError': {'ar': 'تعذر قراءة الملف الصوتي.', 'en': 'Could not read the audio file.', 'es': 'No se pudo leer el archivo de audio.', 'fr': 'Impossible de lire le fichier audio.'},
    'audioFileSendError': {'ar': 'تعذر إرسال الملف الصوتي: {first}', 'en': 'Could not send the audio file: {first}', 'es': 'No se pudo enviar el archivo de audio: {first}', 'fr': 'Impossible d’envoyer le fichier audio : {first}'},
    'memberFallback': {'ar': 'عضو', 'en': 'Member', 'es': 'Miembro', 'fr': 'Membre'},
    'voiceMessageTitle': {'ar': 'رسالة صوتية • {first}', 'en': 'Voice message • {first}', 'es': 'Mensaje de voz • {first}', 'fr': 'Message vocal • {first}'},
    'playAudioInApp': {'ar': 'تشغيل الصوت داخل التطبيق', 'en': 'Play audio in the app', 'es': 'Reproducir audio en la aplicación', 'fr': 'Lire l’audio dans l’application'},
    'pause': {'ar': 'إيقاف مؤقت', 'en': 'Pause', 'es': 'Pausar', 'fr': 'Pause'},
    'play': {'ar': 'تشغيل', 'en': 'Play', 'es': 'Reproducir', 'fr': 'Lire'},
    'guestRoomNotice': {'ar': 'الغرفة العامة: النص والرسائل الصوتية فقط للزائر.', 'en': 'Public room: guests can use text and voice messages only.', 'es': 'Sala pública: los invitados solo pueden usar texto y mensajes de voz.', 'fr': 'Salon public : les invités peuvent uniquement utiliser le texte et les messages vocaux.'},
    'emptyMessages': {'ar': 'لا توجد رسائل بعد. ابدأ الحديث.', 'en': 'No messages yet. Start the conversation.', 'es': 'Aún no hay mensajes. Inicia la conversación.', 'fr': 'Aucun message pour le moment. Lancez la conversation.'},
    'stopAndSend': {'ar': 'إيقاف التسجيل وإرساله', 'en': 'Stop recording and send', 'es': 'Detener la grabación y enviar', 'fr': 'Arrêter l’enregistrement et envoyer'},
    'recordVoice': {'ar': 'تسجيل رسالة صوتية', 'en': 'Record a voice message', 'es': 'Grabar un mensaje de voz', 'fr': 'Enregistrer un message vocal'},
    'chooseAudio': {'ar': 'اختيار ملف صوتي', 'en': 'Choose an audio file', 'es': 'Elegir un archivo de audio', 'fr': 'Choisir un fichier audio'},
    'messageHint': {'ar': 'اكتب رسالة', 'en': 'Write a message', 'es': 'Escribe un mensaje', 'fr': 'Écrire un message'},
  };

  static List<String> get keys => _messages.keys.toList(growable: false);

  static String text(String key, {Object? first, Object? second}) {
    final translations = _messages[key];
    if (translations == null) {
      throw ArgumentError.value(key, 'key', 'Unknown guest localization key');
    }
    final code = AppLanguageService.languageCode;
    var value = translations[code] ?? translations['ar']!;
    if (first != null) value = value.replaceAll('{first}', first.toString());
    if (second != null) value = value.replaceAll('{second}', second.toString());
    return value;
  }
}
