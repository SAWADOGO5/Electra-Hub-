"use client";

import { Fragment, useState, useTransition, type ReactNode } from "react";
import { loadMorePosts } from "@/actions/posts";
import { SeenOnScreen } from "@/components/promotion/seen";
import { Button } from "@/components/ui/button";
import type { FeedSource, Page, Sponsored } from "@/lib/queries";
import type { Post } from "@/lib/types";
import { PostCard } from "./post-card";

type Props = { first: Page<Post>; source: FeedSource; me: string; empty: ReactNode; sponsored?: Sponsored | null };

/** La publicité vient après deux publications, jamais en premier si le fil n'est pas vide. */
const AD_AFTER = 2;

/**
 * La suite se charge sur demande et non toute seule : sur un forfait mobile
 * limité, c'est le membre qui décide de consommer des données.
 */
export function PostList({ first, source, me, empty, sponsored = null }: Props) {
  const [extra, setExtra] = useState<Post[]>([]);
  const [next, setNext] = useState(first.next);
  const [hidden, setHidden] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const seen = new Set<string>(sponsored ? [...hidden, sponsored.post.id] : hidden);
  const posts = [...first.items, ...extra].filter((p) => !seen.has(p.id) && seen.add(p.id));
  const ad = sponsored && (
    <SeenOnScreen id={sponsored.id}>
      <PostCard post={sponsored.post} me={me} sponsored />
    </SeenOnScreen>
  );
  if (!posts.length && !next) return ad || <div className="sheet">{empty}</div>;

  return (
    <div className="space-y-4">
      {posts.map((post, i) => (
        <Fragment key={post.id}>
          <PostCard post={post} me={me} showPin={source.kind === "author"} onDeleted={() => setHidden((ids) => [...ids, post.id])} />
          {i === Math.min(AD_AFTER, posts.length) - 1 && ad}
        </Fragment>
      ))}
      {failed && (
        <p role="alert" className="text-center text-sm text-danger">
          Impossible de charger la suite. Vérifiez votre connexion.
        </p>
      )}
      {next && (
        <div className="py-2 text-center">
          <Button
            variant="line"
            pending={pending}
            onClick={() =>
              start(async () => {
                try {
                  const page = await loadMorePosts(source, next);
                  setExtra((old) => [...old, ...page.items]);
                  setNext(page.next);
                  setFailed(false);
                } catch {
                  setFailed(true);
                }
              })
            }
          >
            Voir plus de publications
          </Button>
        </div>
      )}
    </div>
  );
}
