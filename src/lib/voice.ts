"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LIMITS } from "@/lib/validation";

export type Voice = { blob: Blob; seconds: number; url: string };

/** WebM pour Chrome et Firefox, MP4 pour les iPhone. */
const FORMATS = [
  { mime: "audio/webm;codecs=opus", type: "audio/webm", extension: "webm" },
  { mime: "audio/mp4", type: "audio/mp4", extension: "m4a" },
] as const;

/**
 * Enregistre la voix. Le micro n'est ouvert qu'entre « start » et « stop » ou
 * « cancel », et il est toujours relâché si l'on quitte la page.
 */
export function useRecorder(onVoice: (voice: Voice) => void, max: number = LIMITS.voice) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef(false);
  const gone = useRef(false);
  const deliver = useRef(onVoice);
  useEffect(() => {
    deliver.current = onVoice;
  });
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      keep.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  /** Renvoie un message si l'enregistrement est impossible. */
  async function start(): Promise<string | null> {
    if (recorder.current) return null;
    const format = typeof MediaRecorder === "undefined" ? undefined : FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mime));
    if (!format || !navigator.mediaDevices) return "Ce navigateur ne permet pas d'enregistrer la voix. Mettez-le à jour, ou utilisez Chrome.";
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (cause) {
      return cause instanceof DOMException && cause.name === "NotAllowedError"
        ? "Le micro est bloqué. Touchez l'icône à gauche de l'adresse du site, puis Autorisations, et autorisez le micro."
        : "Micro introuvable ou déjà utilisé par une autre application.";
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (gone.current) {
      release();
      return null;
    }
    // 24 kbit/s : environ 180 Ko par minute, la voix reste claire.
    const active = new MediaRecorder(stream, { mimeType: format.mime, audioBitsPerSecond: 24_000 });
    const parts: Blob[] = [];
    const began = Date.now();
    const elapsed = () => (Date.now() - began) / 1000;
    const timer = setInterval(() => {
      setSeconds(Math.floor(elapsed()));
      // Au maximum, l'enregistrement s'arrête et attend l'envoi.
      if (elapsed() >= max && active.state === "recording") active.stop();
    }, 250);
    // Vrai par défaut : une coupure (appel téléphonique, casque retiré) ne perd rien.
    keep.current = true;
    active.ondataavailable = (event) => event.data.size && parts.push(event.data);
    active.onstop = () => {
      const length = Math.min(max, Math.max(1, Math.round(elapsed())));
      clearInterval(timer);
      release();
      recorder.current = null;
      if (gone.current) return;
      setSeconds(null);
      const blob = new Blob(parts, { type: format.type });
      if (keep.current && blob.size) deliver.current({ blob, seconds: length, url: URL.createObjectURL(blob) });
    };
    recorder.current = active;
    setSeconds(0);
    active.start(1000);
    return null;
  }
  function finish(save: boolean) {
    keep.current = save;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }
  return { seconds, start, stop: () => finish(true), cancel: () => finish(false) };
}

export async function uploadVoice(userId: string, { blob, seconds }: Voice, bucket: "message-media" | "post-media" = "message-media") {
  const path = `${userId}/${crypto.randomUUID()}.${FORMATS.find((f) => f.type === blob.type)!.extension}`;
  const { error } = await createClient().storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return { path, seconds };
}
