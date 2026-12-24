"use client";

import { ImageIcon, Play } from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { loadMorePosts } from "@/actions/posts";
import { useDataSaver } from "@/components/settings-context";
import { Button } from "@/components/ui/button";
import { postImageUrl } from "@/lib/media";
import type { FeedSource, Page } from "@/lib/queries";
import type { Post } from "@/lib/types";

/** Onglets « Photos » et « Réels » d'un profil ou d'une page. */
export function MediaGrid({ first, source, empty }: { first: Page<Post>; source: FeedSource; empty: ReactNode }) {
  const saver = useDataSaver();
  const [posts, setPosts] = useState(first.items);
  const [next, setNext] = useState(first.next);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  if (!posts.length) return <div className="sheet">{empty}</div>;
  return (
    <div className="space-y-3">
      <ul className="sheet sheet-wide grid grid-cols-3 gap-1 overflow-hidden p-1">
        {posts.flatMap((post) =>
          post.media.map((media) => {
            const reel = Boolean(media.video_path);
            return (
              <li key={media.path}>
                <Link
                  href={reel ? `/reels?debut=${post.id}` : `/publication/${post.id}`}
                  aria-label={reel ? "Voir le réel" : media.alt || "Voir la photo"}
                  className={`relative grid place-items-center overflow-hidden bg-raised text-muted ${reel ? "aspect-[9/16]" : "aspect-square"}`}
                >
                  {saver ? (
                    <ImageIcon className="size-7" aria-hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={postImageUrl(media.path)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
                  )}
                  {reel && <Play className="absolute bottom-2 left-2 size-5 text-white drop-shadow" aria-hidden />}
                </Link>
              </li>
            );
          }),
        )}
      </ul>
      {failed && (
        <p role="alert" className="text-center text-sm text-danger">
          Impossible de charger la suite. Vérifiez votre connexion.
        </p>
      )}
      {next && (
        <div className="text-center">
          <Button
            variant="line"
            pending={pending}
            onClick={() =>
              start(async () => {
                try {
                  const page = await loadMorePosts(source, next);
                  setPosts((old) => [...old, ...page.items]);
                  setNext(page.next);
                  setFailed(false);
                } catch {
                  setFailed(true);
                }
              })
            }
          >
            Voir plus
          </Button>
        </div>
      )}
    </div>
  );
}
