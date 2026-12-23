"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { clock } from "@/components/messages/voice-player";
import { useDataSaver } from "@/components/settings-context";
import { postImageUrl, videoUrl } from "@/lib/media";
import type { Media } from "@/lib/types";

/** La vidéo ne se charge qu'après un appui : rien n'est consommé en faisant défiler le fil. */
export function PostVideo({ media, author }: { media: Media; author: string }) {
  const saver = useDataSaver();
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = "mx-auto max-h-[36rem] w-full bg-[#090807] object-contain";
  if (on) {
    return (
      <>
        <video
          src={videoUrl(media.video_path!)}
          poster={postImageUrl(media.path)}
          width={media.width}
          height={media.height}
          controls
          autoPlay
          playsInline
          onError={() => setFailed(true)}
          className={box}
        />
        {failed && (
          <p role="alert" className="px-4 pt-2 text-sm text-danger">
            Lecture impossible. Vérifiez votre connexion ou mettez à jour votre navigateur.
          </p>
        )}
      </>
    );
  }
  return (
    <button type="button" onClick={() => setOn(true)} aria-label={`Lire la vidéo de ${author}, ${clock(media.video_seconds ?? 0)}`} className="relative block w-full">
      {saver ? (
        <span className="block h-40 bg-raised" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={postImageUrl(media.path)} alt="" width={media.width} height={media.height} loading="lazy" decoding="async" className={box} />
      )}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-16 place-items-center rounded-full bg-gold text-night">
          <Play className="size-7 translate-x-0.5" aria-hidden />
        </span>
      </span>
      <span className="absolute bottom-3 right-3 rounded-full bg-[#090807]/80 px-3 py-1 text-sm tabular-nums text-[#f5efe1]">{clock(media.video_seconds ?? 0)}</span>
    </button>
  );
}
