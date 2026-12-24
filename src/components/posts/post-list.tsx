"use client";

import { Fragment, useState, useTransition, type ReactNode } from "react";
import { loadMorePosts } from "@/actions/posts";
import { SeenOnScreen } from "@/components/promotion/seen";
import { Button } from "@/components/ui/button";
import { setPostHidden, useHiddenPosts } from "@/lib/hidden-posts";
import type { FeedSource, Page, Sponsored } from "@/lib/queries";
import type { Post } from "@/lib/types";
import { PostCard } from "./post-card";

type Props = {
  first: Page<Post>;
  source: FeedSource;
  me: string;
  empty: ReactNode;
  sponsored?: Sponsored | null;
  /** Affiché après les premières publications du fil (réels, actualités). */
  between?: ReactNode;
  /** Fil : une croix permet de masquer la publication d'un autre membre. */
  hideable?: boolean;
};

/** La publicité vient après deux publications, jamais en premier si le fil n'est pas vide. */
const AD_AFTER = 2;

/**
 * La suite se charge sur demande et non toute seule : sur un forfait mobile
 * limité, c'est le membre qui décide de consommer des données.
 */
export function PostList({ first, source, me, empty, sponsored = null, between = null, hideable = false }: Props) {
  const [extra, setExtra] = useState<Post[]>([]);
  const [next, setNext] = useState(first.next);
  const [hidden, setHidden] = useState<string[]>([]);
  const masked = useHiddenPosts();
  const [undo, setUndo] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const seen = new Set<string>(sponsored ? [...hidden, sponsored.post.id] : hidden);
  const posts = [...first.items, ...extra].filter((p) => !seen.has(p.id) && (!hideable || !masked.includes(p.id) || undo.includes(p.id)) && seen.add(p.id));
  const ad = sponsored && (
    <SeenOnScreen id={sponsored.id}>
      <PostCard post={sponsored.post} me={me} sponsored />
    </SeenOnScreen>
  );
  if (!posts.length && !next) {
    return (
      <div className="space-y-2">
        {ad || <div className="sheet">{empty}</div>}
        {between}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {posts.map((post, i) => (
        <Fragment key={post.id}>
          {hideable && masked.includes(post.id) ? (
            <div role="status" className="sheet sheet-wide flex items-center justify-between gap-3 px-4 py-2">
              Publication masquée sur cet appareil.
              <Button variant="quiet" onClick={() => setPostHidden(post.id, false)}>
                Annuler
              </Button>
            </div>
          ) : (
            <PostCard
              post={post}
              me={me}
              showPin={source.kind === "author" || source.kind === "page"}
              onDeleted={() => setHidden((ids) => [...ids, post.id])}
              onHide={
                hideable && post.author.id !== me
                  ? () => {
                      setUndo((ids) => [...ids, post.id]);
                      setPostHidden(post.id, true);
                    }
                  : undefined
              }
            />
          )}
          {i === Math.min(AD_AFTER, posts.length) - 1 && (
            <>
              {ad}
              {between}
            </>
          )}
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
