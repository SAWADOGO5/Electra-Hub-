"use client";

import { useState } from "react";
import { useDataSaver } from "@/components/settings-context";

/** Disparaît si le média ne répond pas, ou avec l'économiseur de données. */
export function NewsImage({ article, wide = false }: { article: string; wide?: boolean }) {
  const saver = useDataSaver();
  const [failed, setFailed] = useState(false);
  if (saver || failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/actualites/image?article=${encodeURIComponent(article)}${wide ? "&grande" : ""}`}
      alt=""
      width={wide ? 800 : 240}
      height={wide ? 450 : 240}
      loading="lazy"
      decoding="async"
      // Une image déjà en échec avant le démarrage de la page est aussi retirée.
      ref={(img) => void (img?.complete && !img.naturalWidth && img.src && setFailed(true))}
      onError={() => setFailed(true)}
      className={wide ? "mb-3 aspect-video w-full rounded-xl bg-raised object-cover" : "size-24 shrink-0 rounded-xl bg-raised object-cover"}
    />
  );
}
