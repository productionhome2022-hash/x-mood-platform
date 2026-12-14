export type SafeDerivativeCategory = "gif" | "audio" | "video" | "document";

export type SafeDerivativeContract = {
  filename: string;
  contentType: string;
  pipeline: string;
  maxBytes: number;
};

const SAFE_DERIVATIVE_CONTRACTS: Readonly<Record<SafeDerivativeCategory, SafeDerivativeContract>> = {
  gif: {
    filename: "animation.gif",
    contentType: "image/gif",
    pipeline: "gif-sanitize-preserve-animation-v1",
    maxBytes: 3 * 1024 * 1024,
  },
  audio: {
    filename: "audio.mp3",
    contentType: "audio/mpeg",
    pipeline: "ffmpeg-audio-purpose-limit-v2",
    maxBytes: 5 * 1024 * 1024,
  },
  video: {
    filename: "video.mp4",
    contentType: "video/mp4",
    pipeline: "ffmpeg-video-transcode-v1",
    maxBytes: 15 * 1024 * 1024,
  },
  document: {
    filename: "document.pdf",
    contentType: "application/pdf",
    pipeline: "pdf-raster-flatten-v1",
    maxBytes: 20 * 1024 * 1024,
  },
};

export function expectedSafeDerivativeContract(
  category: string,
  purpose: string,
): SafeDerivativeContract | null {
  if (!Object.prototype.hasOwnProperty.call(SAFE_DERIVATIVE_CONTRACTS, category)) return null;
  if (category === "gif" && purpose === "sticker") return { filename: "animation-sticker-v2.gif", contentType: "image/gif", pipeline: "gif-sticker-sanitize-preserve-animation-v2", maxBytes: 512 * 1024 };
  if (category === "gif") return { filename: "animation-v2.gif", contentType: "image/gif", pipeline: "gif-sanitize-preserve-animation-v2", maxBytes: 3 * 1024 * 1024 };
  if (category === "audio") return { filename: "audio-v3.mp3", contentType: "audio/mpeg", pipeline: "ffmpeg-audio-purpose-limit-v3", maxBytes: 5 * 1024 * 1024 };
  if (category === "video") return { filename: "video-v2.mp4", contentType: "video/mp4", pipeline: "ffmpeg-video-transcode-v2", maxBytes: 15 * 1024 * 1024 };
  return SAFE_DERIVATIVE_CONTRACTS[category as SafeDerivativeCategory];
}

export function safeDerivativePurposeAllowed(
  category: SafeDerivativeCategory,
  purpose: string,
  uploaderRole: string,
): boolean {
  if (category === "audio") return purpose === "chat" || purpose === "room" || purpose === "biometric";
  if (category === "video") {
    return purpose === "chat" || purpose === "room" || purpose === "biometric" ||
      (purpose === "advertisement" && uploaderRole === "platform_owner");
  }
  if (category === "document") {
    return (purpose === "chat" || purpose === "room") && uploaderRole === "platform_owner";
  }
  if (purpose === "advertisement") return uploaderRole === "platform_owner";
  if (purpose === "sticker") return uploaderRole === "platform_owner" && category === "gif";
  return ["chat", "room", "profile_album", "avatar_cover", "story"].includes(purpose);
}
