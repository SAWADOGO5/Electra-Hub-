"use client";

import { Bookmark, MessageCircle, Share2, SmilePlus, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { react } from "@/actions/posts";
import { formatCount } from "@/lib/locale";
import { playSound } from "@/lib/sounds";
import type { Post, ReactionType } from "@/lib/types";
import { SharePanel } from "./share-panel";
import { REACTIONS, topReactions, withMine } from "./reactions";

const pill = "inline-flex min-h-11 items-center gap-2 rounded-full px-2.5 text-sm transition-colors hover:bg-raised";

export function ReactionBar({ post, saved, onSave }: { post: Post; saved: boolean; onSave: () => Promise<void> }) {
  const [mine, setMine] = useState(post.my_reaction);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = post.reactions_count + Number(mine !== null) - Number(post.my_reaction !== null);
  const current = REACTIONS.find((r) => r.type === mine);
  const top = topReactions(withMine(post.reaction_counts, post.my_reaction, mine));

  // Affichage immédiat, puis retour en arrière si le serveur refuse.
  async function choose(type: ReactionType) {
    const before = mine;
    const next = mine === type ? null : type;
    setOpen(false);
    setSharing(false);
    setError("");
    setMine(next);
    setBusy(true);
    const result = await react(post.id, next).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    if (!result.ok) {
      setMine(before);
      setError(result.message ?? "");
    } else if (next) {
      void playSound("reaction"); // après la réponse du serveur : le son confirme l'enregistrement
    }
  }

  return (
    <div className="px-2 pb-2">
      {count > 0 && (
        <p className="flex items-center gap-2 px-3 pt-1 text-sm text-muted">
          <span role="img" aria-label={`Réactions : ${top.map((r) => r.label).join(", ")}`} className="flex -space-x-1">
            {top.map((r) => (
              <span key={r.type} className="grid size-6 place-items-center rounded-full bg-raised text-[0.95rem] leading-none ring-2 ring-surface">
                {r.emoji}
              </span>
            ))}
          </span>
          <span data-testid="reactions-count">{formatCount(count)}</span>
        </p>
      )}
      <div className="flex items-center">
        <button
          type="button"
          disabled={busy}
          aria-pressed={mine !== null}
          aria-label={current ? `Retirer ma réaction : ${current.label}` : "J'aime"}
          onClick={() => choose(mine ?? "like")}
          className={`${pill} min-w-0 font-semibold ${current?.color ?? "text-muted"}`}
        >
          {current ? (
            <span key={current.type} className="animate-pop text-xl leading-none" aria-hidden>
              {current.emoji}
            </span>
          ) : (
            <ThumbsUp className="size-5" aria-hidden />
          )}
          <span className="truncate">{current?.label ?? "J'aime"}</span>
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-label="Choisir une réaction"
          onClick={() => {
            setOpen(!open);
            setSharing(false);
          }}
          className={`${pill} -ml-2 ${open ? "text-accent" : "text-muted"}`}
        >
          <SmilePlus className="size-5" aria-hidden />
        </button>
        <Link href={`/publication/${post.id}`} aria-label={`Commentaires : ${post.comments_count}`} className={`${pill} text-muted`}>
          <MessageCircle className="size-5" aria-hidden />
          <span>{formatCount(post.comments_count)}</span>
        </Link>
        <button
          type="button"
          aria-label="Partager"
          aria-expanded={sharing}
          onClick={() => {
            setSharing(!sharing);
            setOpen(false);
          }}
          className={`${pill} ${sharing ? "text-accent" : "text-muted"}`}
        >
          <Share2 className="size-5" aria-hidden />
          <span className="hidden min-[360px]:inline">Partager</span>
          {post.shares_count > 0 && <span data-testid="shares-count">{formatCount(post.shares_count)}</span>}
        </button>
        <button
          type="button"
          disabled={saving}
          aria-pressed={saved}
          aria-label="Enregistrer"
          onClick={async () => {
            setSaving(true);
            await onSave();
            setSaving(false);
          }}
          className={`${pill} ml-auto ${saved ? "text-accent" : "text-muted"}`}
        >
          <Bookmark className="size-5" fill={saved ? "currentColor" : "none"} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="animate-rise grid grid-cols-4 gap-1 rounded-2xl border border-line bg-raised p-2 sm:grid-cols-6">
          {REACTIONS.map(({ type, label, emoji, color }) => (
            <button
              key={type}
              type="button"
              aria-pressed={mine === type}
              onClick={() => choose(type)}
              className={`group flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl text-[0.7rem] ${mine === type ? `bg-surface font-semibold ${color}` : "text-muted hover:bg-surface"}`}
            >
              <span className="text-[1.7rem] leading-none transition-transform duration-200 group-hover:scale-125 group-active:scale-125" aria-hidden>
                {emoji}
              </span>
              {label}
            </button>
          ))}
        </div>
      )}
      {sharing && <SharePanel postId={post.id} inside={post.visibility === "public" && !post.removed_at && (!post.is_share || post.original !== null)} />}
      {error && (
        <p role="alert" className="px-3 pt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
