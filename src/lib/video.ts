"use client";

import type { ConversionOptions } from "mediabunny";
import { createClient } from "@/lib/supabase/client";
import { LIMITS } from "@/lib/validation";

export type ReelVideo = { blob: Blob; extension: "mp4" | "webm"; seconds: number; width: number; height: number; poster: File; cut: boolean; silent: boolean };

/** 540 × 960 à 0,9 Mbit/s : environ 7 Mo par minute, lisible sur un téléphone et léger pour les forfaits. */
const MAX_SIDE = 960;
const BITRATE = 900_000;
/** En dessous, la vidéo est déjà légère : on ne la recompresse pas. */
const LIGHT = 1_500_000;

export class VideoError extends Error {}

/**
 * Coupe à 60 secondes, réduit la vidéo dans le téléphone et efface les informations cachées
 * (dont la position GPS) AVANT l'envoi. L'outil ne se charge qu'ici, pour ne pas alourdir le reste du site.
 */
export async function prepareVideo(file: File, onProgress: (percent: number) => void): Promise<ReelVideo> {
  const lib = await import("mediabunny");
  const input = new lib.Input({ source: new lib.BlobSource(file), formats: lib.ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack().catch(() => null);
    if (!video) throw new VideoError("Ce fichier n'est pas une vidéo que VELORA peut lire.");
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    if (!(duration >= 1)) throw new VideoError("Cette vidéo est trop courte : une seconde au minimum.");
    const [codec, sound, shownWidth, shownHeight] = await Promise.all([video.getCodec(), audio?.getCodec() ?? null, video.getDisplayWidth(), video.getDisplayHeight()]);
    const scale = Math.min(1, MAX_SIDE / Math.max(shownWidth, shownHeight));
    const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
    const [width, height] = [even(shownWidth), even(shownHeight)];
    const quality = new lib.Quality({ bitrate: BITRATE });

    const universal = codec === "avc" || codec === "vp8" || codec === "vp9";
    const light = universal && Math.max(shownWidth, shownHeight) <= 1280 && (file.size * 8) / duration <= LIGHT;
    // H.264 se lit partout ; sinon un format libre, lu par les navigateurs récents.
    const target = light ? null : await lib.getFirstEncodableVideoCodec(["avc", "vp9", "vp8"], { width, height, quality });
    if (!target && !universal) throw new VideoError("Votre navigateur ne sait pas préparer cette vidéo. Essayez avec Chrome à jour, ou une autre vidéo.");
    const extension = (target ?? codec) === "avc" ? "mp4" : "webm";
    const wanted = extension === "mp4" ? (["aac", "opus"] as const) : (["opus"] as const);
    const voice = sound && ((wanted as readonly string[]).includes(sound) ? (sound as "aac" | "opus") : await lib.getFirstEncodableAudioCodec([...wanted]));

    const output = new lib.Output({
      format: extension === "mp4" ? new lib.Mp4OutputFormat({ fastStart: "in-memory" }) : new lib.WebMOutputFormat(),
      target: new lib.BufferTarget(),
    });
    const options: ConversionOptions = {
      input,
      output,
      tracks: "primary",
      trim: { start: 0, end: Math.min(duration, LIMITS.reel) },
      tags: {},
      showWarnings: false,
      copy: { boundaryPolicy: "shrink", shiftTolerance: Infinity },
      video: target ? { codec: target, width, height, fit: "contain", frameRate: 30, quality, forceTranscode: true, allowTransformationMetadata: false } : {},
      audio: voice ? { codec: voice } : { discard: true },
    };
    const conversion = await lib.Conversion.init(options);
    if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.type === "video")) throw new VideoError("Cette vidéo ne peut pas être préparée. Essayez-en une autre.");
    conversion.onProgress = (part) => onProgress(Math.min(99, Math.round(part * 100)));
    await conversion.execute();
    const type = `video/${extension}`;
    const blob = new Blob([output.target.buffer!], { type });
    if (blob.size > LIMITS.reelBytes) throw new VideoError("Cette vidéo est trop lourde pour ce navigateur. Choisissez-en une plus courte, ou utilisez Chrome à jour.");
    return {
      blob,
      extension,
      ...(await readFrame(blob)),
      cut: duration > LIMITS.reel + 0.5,
      silent: Boolean(audio) && !conversion.utilizedTracks.some((t) => t.type === "audio"),
    };
  } finally {
    input.dispose();
  }
}

/** Relit la vidéo terminée : preuve qu'elle fonctionne, durée réelle et image d'aperçu. */
async function readFrame(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  const event = (name: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new VideoError("L'aperçu de cette vidéo n'a pas pu être préparé. Réessayez.")), 20_000);
      video.addEventListener(name, () => (clearTimeout(timer), resolve()), { once: true });
      video.addEventListener("error", () => (clearTimeout(timer), reject(new VideoError("Cette vidéo ne peut pas être lue. Essayez-en une autre."))), { once: true });
    });
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const loaded = event("loadeddata");
    video.src = url;
    await loaded;
    const seconds = Math.min(LIMITS.reel, Math.max(1, Math.round(video.duration)));
    const seeked = event("seeked");
    video.currentTime = Math.min(0.5, video.duration / 2);
    await seeked;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!image) throw new VideoError("L'aperçu de cette vidéo n'a pas pu être préparé. Réessayez.");
    return { seconds, width: video.videoWidth, height: video.videoHeight, poster: new File([image], "apercu.jpg", { type: "image/jpeg" }) };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function uploadVideo(userId: string, { blob, extension }: ReelVideo): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await createClient().storage.from("post-videos").upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}
