import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:just_audio/just_audio.dart';
import 'package:record/record.dart';
import 'package:uuid/uuid.dart';

import '../policies/chat_audio_policy.dart';
import '../services/audio_wav_encoder.dart';
import '../services/app_language_service.dart';
import '../services/member_media_upload_service.dart';

String _chatAudioText({required String ar, required String en, required String es, required String fr}) => AppLanguageService.tr(ar: ar, en: en, es: es, fr: fr);

/// Shared in-app microphone capture for authenticated member chats.
/// The server remains authoritative for room/direct-chat membership and media policy.
class ChatAudioComposerButton extends StatefulWidget {
  const ChatAudioComposerButton({
    super.key,
    required this.scope,
    required this.onSent,
    required this.onBusyChanged,
    required this.onError,
    this.enabled = true,
    this.communicationAllowed,
    this.recipientUid,
    this.roomId,
    this.onRequestRetentionMode,
  }) : assert(scope == 'direct' || scope == 'room');

  final String scope;
  final String? recipientUid;
  final String? roomId;
  final Future<String?> Function()? onRequestRetentionMode;
  final Future<void> Function() onSent;
  final ValueChanged<bool> onBusyChanged;
  final ValueChanged<String> onError;
  final bool enabled;
  final bool Function()? communicationAllowed;
  bool get admitted => communicationAllowed?.call() ?? true;

  @override
  State<ChatAudioComposerButton> createState() => _ChatAudioComposerButtonState();
}

class _ChatAudioComposerButtonState extends State<ChatAudioComposerButton> {
  final AudioRecorder _recorder = AudioRecorder();
  final BytesBuilder _pcm = BytesBuilder(copy: false);
  StreamSubscription<Uint8List>? _subscription;
  Timer? _limit;
  bool _recording = false;
  bool _uploading = false;
  bool _stopping = false;

  static const int _maxPcmBytes = 4 * 1024 * 1024;

  @override
  void dispose() {
    _limit?.cancel();
    unawaited(_subscription?.cancel());
    unawaited(_recorder.dispose());
    super.dispose();
  }

  void _setBusy(bool value) {
    if (mounted) setState(() => _uploading = value);
    widget.onBusyChanged(value || _recording);
  }

  Future<void> _start() async {
    if (_recording || _uploading || _stopping || !widget.enabled || !widget.admitted) return;
    try {
      if (!await _recorder.hasPermission()) {
        widget.onError(_chatAudioText(ar: 'لم يتم منح إذن الميكروفون. يمكنك تفعيله من إعدادات الجهاز.', en: 'Microphone permission was not granted. You can enable it in device settings.', es: 'No se concedió permiso para el micrófono. Puedes activarlo en los ajustes del dispositivo.', fr: 'L’autorisation du microphone n’a pas été accordée. Vous pouvez l’activer dans les paramètres de l’appareil.'));
        return;
      }
      if(!mounted||!widget.admitted)return;
      _pcm.clear();
      final stream = await _recorder.startStream(const RecordConfig(
        encoder: AudioEncoder.pcm16bits,
        sampleRate: 16000,
        numChannels: 1,
        autoGain: true,
        echoCancel: true,
        noiseSuppress: true,
      ));
      _subscription = stream.listen(
        (chunk) {
          _pcm.add(chunk);
          if (_pcm.length > _maxPcmBytes) {
            unawaited(_stop());
          }
        },
        onError: (Object _) {
          widget.onError(_chatAudioText(ar: 'توقف تسجيل الصوت بسبب خطأ في الميكروفون.', en: 'Audio recording stopped because of a microphone error.', es: 'La grabación de audio se detuvo debido a un error del micrófono.', fr: 'L’enregistrement audio s’est arrêté en raison d’une erreur du microphone.'));
          unawaited(_stop());
        },
      );
      if (!mounted) return;
      setState(() => _recording = true);
      widget.onBusyChanged(true);
      _limit = Timer(const Duration(seconds: maxLiveChatAudioRecordingSeconds), () => unawaited(_stop()));
    } catch (_) {
      widget.onError(_chatAudioText(ar: 'تعذر بدء التسجيل الصوتي.', en: 'Could not start audio recording.', es: 'No se pudo iniciar la grabación de audio.', fr: 'Impossible de démarrer l’enregistrement audio.'));
      widget.onBusyChanged(false);
    }
  }

  Future<void> _stop() async {
    if (!_recording || _stopping) return;
    _stopping = true;
    _limit?.cancel();
    _limit = null;
    MemberMediaUploadService? media;
    try {
      await _recorder.stop();
      await _subscription?.cancel();
      _subscription = null;
      final pcmBytes = _pcm.takeBytes();
      if(!mounted||!widget.admitted)return;
      if (mounted) setState(() => _recording = false);
      if (pcmBytes.lengthInBytes < 2048) {
        throw const FormatException('AUDIO_TOO_SHORT');
      }
      if (pcmBytes.lengthInBytes > _maxPcmBytes) {
        throw const FormatException('AUDIO_TOO_LONG');
      }
      final retentionMode = widget.scope == "direct"
          ? await widget.onRequestRetentionMode?.call()
          : null;
      if (widget.scope == "direct" && retentionMode == null) return;
      if(!mounted||!widget.admitted)return;
      _setBusy(true);
      final wav = encodePcm16MonoToWav(pcmBytes, sampleRate: 16000);
      final file = XFile.fromData(
        wav,
        name: 'voice_${DateTime.now().millisecondsSinceEpoch}.wav',
        mimeType: 'audio/wav',
      );
      media = MemberMediaUploadService();
      final mediaId = await media.uploadChatAttachment(file: file, scope: widget.scope);
      if(!mounted||!widget.admitted)return;
      await media.sendChatMediaAttachment(
        scope: widget.scope,
        mediaId: mediaId,
        clientMessageId: const Uuid().v4(),
        recipientUid: widget.recipientUid,
        roomId: widget.roomId,
        retentionMode: retentionMode,
      );
      await widget.onSent();
    } on FormatException catch (error) {
      final isTooShort = error.message == 'AUDIO_TOO_SHORT';
      widget.onError(isTooShort
          ? _chatAudioText(ar: 'التسجيل قصير جداً أو لم يلتقط صوتاً واضحاً.', en: 'The recording is too short or contains no clear audio.', es: 'La grabación es demasiado corta o no contiene audio claro.', fr: 'L’enregistrement est trop court ou ne contient pas de son clair.')
          : _chatAudioText(ar: 'تجاوز التسجيل الحد الأقصى المسموح به.', en: 'The recording exceeds the permitted maximum length.', es: 'La grabación supera la duración máxima permitida.', fr: 'L’enregistrement dépasse la durée maximale autorisée.'));
    } catch (_) {
      widget.onError(_chatAudioText(ar: 'تعذر إرسال الرسالة الصوتية.', en: 'Could not send the voice message.', es: 'No se pudo enviar el mensaje de voz.', fr: 'Impossible d’envoyer le message vocal.'));
    } finally {
      media?.close();
      _pcm.clear();
      _stopping = false;
      if (mounted) setState(() {
        _recording = false;
        _uploading = false;
      });
      widget.onBusyChanged(false);
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: _recording ? _chatAudioText(ar: 'إيقاف التسجيل وإرسال الرسالة', en: 'Stop recording and send', es: 'Detener la grabación y enviar', fr: 'Arrêter l’enregistrement et envoyer') : _chatAudioText(ar: 'تسجيل رسالة صوتية', en: 'Record a voice message', es: 'Grabar un mensaje de voz', fr: 'Enregistrer un message vocal'),
        onPressed: _uploading ? null : (_recording ? _stop : (widget.enabled ? _start : null)),
        icon: _uploading
            ? const SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : Icon(
                _recording ? Icons.stop_circle : Icons.mic_none,
                color: _recording ? Theme.of(context).colorScheme.error : null,
              ),
      );
}

/// In-app audio playback using the short-lived URL already authorized by the
/// parent chat screen. No public or permanent Storage URL is exposed.
class ChatAudioMessagePlayer extends StatefulWidget {
  const ChatAudioMessagePlayer({
    super.key,
    required this.url,
    required this.messageId,
  });

  final String url;
  final String messageId;

  @override
  State<ChatAudioMessagePlayer> createState() => _ChatAudioMessagePlayerState();
}

class _ChatAudioMessagePlayerState extends State<ChatAudioMessagePlayer> {
  final AudioPlayer _player = AudioPlayer();
  StreamSubscription<PlayerState>? _subscription;
  bool _loading = false;
  bool _loaded = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _subscription = _player.playerStateStream.listen((_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void didUpdateWidget(covariant ChatAudioMessagePlayer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.url != widget.url) {
      _loaded = false;
      _error = null;
      unawaited(_player.stop());
    }
  }

  @override
  void dispose() {
    unawaited(_subscription?.cancel());
    unawaited(_player.dispose());
    super.dispose();
  }

  Future<void> _toggle() async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_player.playing) {
        await _player.pause();
      } else {
        if (!_loaded) {
          await _player.setUrl(widget.url);
          _loaded = true;
        } else if (_player.processingState == ProcessingState.completed) {
          await _player.seek(Duration.zero);
        }
        unawaited(_player.play().catchError((Object _) {
          if (mounted) setState(() => _error = _chatAudioText(ar: 'تعذر مواصلة تشغيل الرسالة الصوتية.', en: 'Could not continue playing the voice message.', es: 'No se pudo continuar reproduciendo el mensaje de voz.', fr: 'Impossible de poursuivre la lecture du message vocal.'));
        }));
      }
    } catch (_) {
      _error = _chatAudioText(ar: 'تعذر تشغيل الرسالة الصوتية داخل التطبيق.', en: 'Could not play the voice message in the app.', es: 'No se pudo reproducir el mensaje de voz en la aplicación.', fr: 'Impossible de lire le message vocal dans l’application.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 260,
        child: Card(
          child: ListTile(
            leading: const Icon(Icons.audiotrack),
            title: Text(_chatAudioText(ar: 'رسالة صوتية', en: 'Voice message', es: 'Mensaje de voz', fr: 'Message vocal')),
            subtitle: Text(_error ?? (_player.playing ? _chatAudioText(ar: 'جارٍ تشغيل الصوت', en: 'Playing audio', es: 'Reproduciendo audio', fr: 'Lecture audio en cours') : _chatAudioText(ar: 'تشغيل الصوت داخل المحادثة', en: 'Play audio in the conversation', es: 'Reproducir audio en la conversación', fr: 'Lire l’audio dans la conversation'))),
            trailing: IconButton(
              tooltip: _player.playing ? _chatAudioText(ar: 'إيقاف مؤقت', en: 'Pause', es: 'Pausar', fr: 'Mettre en pause') : _chatAudioText(ar: 'تشغيل الرسالة الصوتية', en: 'Play voice message', es: 'Reproducir mensaje de voz', fr: 'Lire le message vocal'),
              onPressed: _loading ? null : _toggle,
              icon: _loading
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Icon(_player.playing ? Icons.pause_circle_filled : Icons.play_circle_fill),
            ),
            onTap: _loading ? null : _toggle,
          ),
        ),
      );
}
