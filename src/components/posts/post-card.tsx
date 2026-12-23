"use client";

import { Lock, Megaphone, Pin, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { savePost } from "@/actions/posts";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import type { Post } from "@/lib/types";
import { Photos } from "./photos";
import { PostOptions } from "./post-options";
import { ReactionBar } from "./reaction-bar";
import { SharedNews, SharedOriginal } from "./shared";
import { TrashActions } from "./trash";

const LONG = 600;

type Props = {
  post: Post;
  me: string;
  full?: boolean;
  sponsored?: boolean;
  /** Affiche « Épinglée » : seulement sur le profil. */
  showPin?: boolean;
  onDeleted?: () => void;
};

export function PostCard({ post, me, full = false, sponsored = false, showPin = false, onDeleted }: Props) {
  const [expanded, setExpanded] = useState(full);
  const [saved, setSaved] = useState(post.is_saved);
  const [error, setError] = useState("");
  const { author } = post;
  const mine = author.id === me;
  const cut = !expanded && post.body.length > LONG;

  // Affichage immédiat, puis retour en arrière si le serveur refuse.
  async function toggleSaved() {
    setError("");
    setSaved(!saved);
    const result = await savePost(post.id, !saved).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (!result.ok) {
      setSaved(saved);
      setError(result.message ?? "");
    }
  }

  return (
    <article className="sheet animate-rise overflow-hidden">
      {showPin && post.pinned_at && (
        <p className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold text-accent">
          <Pin className="size-4" aria-hidden />
          Épinglée
        </p>
      )}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 pb-3">
        <Link href={`/u/${author.username}`} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar person={author} />
          <span className="min-w-0">
            <PersonName person={author} />
            <span className="block truncate text-sm text-muted">@{author.username}</span>
          </span>
        </Link>
        <Link href={`/publication/${post.id}`} className="text-right text-sm text-muted">
          <span className="flex items-center justify-end gap-1.5">
            {post.visibility === "followers" && <Users className="size-3.5" aria-label="Abonnés uniquement" />}
            {post.visibility === "private" && <Lock className="size-3.5" aria-label="Moi uniquement" />}
            {sponsored ? (
              "Sponsorisé"
            ) : (
              <time dateTime={post.created_at} suppressHydrationWarning>
                {timeAgo(post.created_at)}
              </time>
            )}
          </span>
          {post.edited_at && <span className="block text-xs">Modifiée</span>}
        </Link>
        {!post.trashed_at && <PostOptions post={post} mine={mine} saved={saved} onSave={toggleSaved} onDeleted={onDeleted} />}
      </header>
      {post.removed_at && (
        <p className="mx-4 mb-3 rounded-xl border border-danger px-4 py-3 text-sm text-danger">
          Publication retirée par la modération. Vous seul la voyez.
        </p>
      )}
      {post.body && (
        <p dir="auto" className={`whitespace-pre-wrap break-words px-4 pb-3 leading-relaxed ${full ? "text-lg" : ""}`}>
          {cut ? `${post.body.slice(0, LONG).trimEnd()}… ` : post.body}
          {cut && (
            <button type="button" onClick={() => setExpanded(true)} className="font-semibold text-accent">
              Lire la suite
            </button>
          )}
        </p>
      )}
      {(post.is_share || post.link_url) && (
        <div className="px-4 pb-3">
          {post.link_url ? <SharedNews url={post.link_url} title={post.link_title!} source={post.link_source!} /> : <SharedOriginal post={post.original} />}
        </div>
      )}
      <Photos media={post.media} author={author.display_name} />
      {post.trashed_at ? (
        <TrashActions id={post.id} trashedAt={post.trashed_at} onDone={onDeleted} />
      ) : (
        <ReactionBar post={post} saved={saved} onSave={toggleSaved} />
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
          Sponsoriser
        </Link>
      )}
    </article>
  );
}
