"use client";

import { Lock, Megaphone, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { deletePost } from "@/actions/posts";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import { postImageUrl } from "@/lib/media";
import type { Post } from "@/lib/types";
import { ItemMenu } from "./post-menu";
import { ReactionBar } from "./reaction-bar";

const LONG = 600;

export function PostCard({ post, me, full = false, sponsored = false, onDeleted }: { post: Post; me: string; full?: boolean; sponsored?: boolean; onDeleted?: () => void }) {
  const [expanded, setExpanded] = useState(full);
  const { author, media } = post;
  const cut = !expanded && post.body.length > LONG;
  return (
    <article className="sheet animate-rise overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 pb-3">
        <Link href={`/u/${author.username}`} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar person={author} />
          <span className="min-w-0">
            <PersonName person={author} />
            <span className="block truncate text-sm text-muted">@{author.username}</span>
          </span>
        </Link>
        <Link href={`/publication/${post.id}`} className="flex items-center gap-1.5 text-sm text-muted">
          {post.visibility === "followers" && <Users className="size-3.5" aria-label="Abonnés uniquement" />}
          {post.visibility === "private" && <Lock className="size-3.5" aria-label="Moi uniquement" />}
          {sponsored ? (
            "Sponsorisé"
          ) : (
            <time dateTime={post.created_at} suppressHydrationWarning>
              {timeAgo(post.created_at)}
            </time>
          )}
        </Link>
        <ItemMenu
          target="post_id"
          id={post.id}
          canReport={author.id !== me}
          onDelete={
            author.id === me
              ? async () => {
                  const result = await deletePost(post.id);
                  if (result.ok) onDeleted?.();
                  return result;
                }
              : undefined
          }
        />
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
      {media.length > 0 && (
        <div className={`grid gap-0.5 ${media.length > 1 ? "grid-cols-2" : ""}`}>
          {media.map((m, i) => (
            <a
              key={m.path}
              href={postImageUrl(m.path)}
              target="_blank"
              rel="noreferrer"
              className={media.length === 3 && i === 0 ? "col-span-2" : ""}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={postImageUrl(m.path)}
                alt={m.alt || `Photo de ${author.display_name}`}
                width={m.width}
                height={m.height}
                loading="lazy"
                decoding="async"
                className={`w-full bg-raised object-cover ${media.length > 1 ? "aspect-square" : "max-h-[36rem]"}`}
              />
            </a>
          ))}
        </div>
      )}
      <ReactionBar post={post} />
      {author.id === me && post.visibility === "public" && !post.removed_at && (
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
