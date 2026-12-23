"use client";

import { ImageIcon } from "lucide-react";
import { useState } from "react";
import { useDataSaver } from "@/components/settings-context";
import { postImageUrl } from "@/lib/media";
import type { Media } from "@/lib/types";
import { PostVideo } from "./post-video";

export function Photos({ media, author }: { media: Media[]; author: string }) {
  const saver = useDataSaver();
  const [shown, setShown] = useState(false);
  if (!media.length) return null;
  if (media[0]?.video_path) return <PostVideo media={media[0]} author={author} />;
  if (saver && !shown) {
    return (
      <button type="button" onClick={() => setShown(true)} className="flex min-h-20 w-full items-center justify-center gap-3 border-y border-line bg-raised px-4 font-semibold text-accent">
        <ImageIcon className="size-5" aria-hidden />
        {media.length > 1 ? `Voir les ${media.length} photos` : "Voir la photo"}
      </button>
    );
  }
  return (
    <div className={`grid gap-0.5 ${media.length > 1 ? "grid-cols-2" : ""}`}>
      {media.map((m, i) => (
        <a key={m.path} href={postImageUrl(m.path)} target="_blank" rel="noreferrer" className={media.length === 3 && i === 0 ? "col-span-2" : ""}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={postImageUrl(m.path)}
            alt={m.alt || `Photo de ${author}`}
            width={m.width}
            height={m.height}
            loading="lazy"
            decoding="async"
            className={`w-full bg-raised object-cover ${media.length > 1 ? "aspect-square" : "max-h-[36rem]"}`}
          />
        </a>
      ))}
    </div>
  );
}
