"use client";

import { Globe, Lock, Megaphone, Pin, Users, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import { signature } from "@/lib/pages";
import { usePostSeen } from "@/lib/post-views";
import type { Post } from "@/lib/types";
import { Photos } from "./photos";
import { PostOptions } from "./post-options";
import { ReactionBar } from "./reaction-bar";
import { SharedNews, SharedOriginal } from "./shared";
import { TrashActions } from "./trash";
import { useSaved } from "./use-saved";

/** Au-delà, le texte est coupé ; plus tôt avec une photo, pour la laisser visible. */
const LONG = 400;
const LONG_WITH_PHOTO = 120;

type Props = {
  post: Post;
  me: string;
  full?: boolean;
  sponsored?: boolean;
  /** Affiche « Épinglée » : seulement sur le profil ou la page. */
  showPin?: boolean;
  onDeleted?: () => void;
  onHide?: () => void;
};

export function PostCard({ post, me, full = false, sponsored = false, showPin = false, onDeleted, onHide }: Props) {
  const [expanded, setExpanded] = useState(full);
  const { saved, toggleSaved, error } = useSaved(post);
  const by = signature(post);
  const mine = post.author.id === me;
  const box = useRef<HTMLElement>(null);
  usePostSeen(box, post.id, !mine && !post.trashed_at);
  const limit = post.media.length ? LONG_WITH_PHOTO : LONG;
  // Un texte à peine trop long reste entier.
  const cut = !expanded && post.body.length > limit + 40;

  return (
    <article ref={box} className="sheet sheet-wide animate-rise overflow-hidden">
      {showPin && post.pinned_at && (
        <p className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold text-accent">
          <Pin className="size-4" aria-hidden />
          Épinglée
        </p>
      )}
      <header className="flex flex-wrap items-center gap-x-1 gap-y-2 py-3 pl-4 pr-2">
        <Link href={by.href} tabIndex={-1} aria-hidden className="mr-2 shrink-0">
          <Avatar person={by.person} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={by.href} className="flex min-w-0">
            <PersonName person={by.person} />
          </Link>
          <Link href={`/publication/${post.id}`} className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            {sponsored ? (
              <span>Sponsorisé</span>
            ) : (
              <time dateTime={post.created_at} suppressHydrationWarning>
                {timeAgo(post.created_at)}
              </time>
            )}
            <span aria-hidden>·</span>
            {post.visibility === "public" && <Globe className="size-3.5" role="img" aria-label="Tout le monde" />}
            {post.visibility === "followers" && <Users className="size-3.5" role="img" aria-label="Abonnés uniquement" />}
            {post.visibility === "private" && <Lock className="size-3.5" role="img" aria-label="Moi uniquement" />}
            {post.edited_at && <span>· Modifiée</span>}
          </Link>
        </div>
        {!post.trashed_at && <PostOptions post={post} mine={mine} saved={saved} onSave={toggleSaved} onDeleted={onDeleted} />}
        {onHide && (
          <button type="button" onClick={onHide} aria-label="Masquer cette publication" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised">
            <X className="size-6" strokeWidth={1.6} aria-hidden />
          </button>
        )}
      </header>
      {post.removed_at && (
        <p className="mx-4 mb-3 rounded-xl border border-danger px-4 py-3 text-sm text-danger">
          Publication retirée par la modération. Vous seul la voyez.
        </p>
      )}
      {post.body && (
        <p dir="auto" className={`whitespace-pre-wrap break-words px-4 pb-3 leading-relaxed ${full ? "text-lg" : ""}`}>
          {cut ? `${post.body.slice(0, limit).replace(/\s+\S*$/, "")}… ` : post.body}
          {cut && (
            <button type="button" onClick={() => setExpanded(true)} aria-label="Lire la suite" className="font-semibold text-muted">
              plus
            </button>
          )}
        </p>
      )}
      {(post.is_share || post.link_url) && (
        <div className="px-4 pb-3">
          {post.link_url ? <SharedNews url={post.link_url} title={post.link_title!} source={post.link_source!} /> : <SharedOriginal post={post.original} />}
        </div>
      )}
      <Photos media={post.media} author={by.person.display_name} />
      {post.trashed_at ? (
        <TrashActions id={post.id} trashedAt={post.trashed_at} onDone={onDeleted} />
      ) : (
        <ReactionBar post={post} me={me} full={full} saved={saved} onSave={toggleSaved} />
      )}
      {error && (
        <p role="alert" className="px-5 pb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {mine && post.visibility === "public" && !post.removed_at && !post.trashed_at && !post.is_share && !post.link_url && (
        <Link
          href={`/promouvoir?publication=${post.id}`}
          className="flex min-h-12 items-center gap-2 border-t border-line px-5 text-sm text-accent hover:bg-raised"
        >
          <Megaphone className="size-4" aria-hidden />
          Booster la publication
        </Link>
      )}
    </article>
  );
}
