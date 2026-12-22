"use client";

import { Bookmark, MessageCircle, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { react, savePost } from "@/actions/posts";
import { formatCount } from "@/lib/locale";
import type { Post, ReactionType } from "@/lib/types";
import { REACTIONS } from "./reactions";

const pill = "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm transition-colors hover:bg-raised";

export function ReactionBar({ post }: { post: Pick<Post, "id" | "reactions_count" | "comments_count" | "my_reaction" | "is_saved"> }) {
  const [mine, setMine] = useState(post.my_reaction);
  const [saved, setSaved] = useState(post.is_saved);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = post.reactions_count + Number(mine !== null) - Number(post.my_reaction !== null);
  const current = REACTIONS.find((r) => r.type === (mine ?? "love"))!;

  // Affichage immédiat, puis retour en arrière si le serveur refuse.
  async function choose(type: ReactionType) {
    const before = mine;
    const next = mine === type ? null : type;
    setOpen(false);
    setError("");
    setMine(next);
    setBusy(true);
    const result = await react(post.id, next).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    if (!result.ok) {
      setMine(before);
      setError(result.message ?? "");
    }
  }

  async function toggleSaved() {
    setError("");
    setSaved(!saved);
    setBusy(true);
    const result = await savePost(post.id, !saved).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    if (!result.ok) {
      setSaved(saved);
      setError(result.message ?? "");
    }
  }

  return (
    <div className="px-2 pb-2">
      <div className="flex items-center">
        <button
          type="button"
          disabled={busy}
          aria-pressed={mine !== null}
          aria-label={mine ? `Retirer ma réaction : ${current.label}` : "J'adore"}
          onClick={() => choose(mine ?? "love")}
          className={`${pill} ${mine ? "text-accent" : "text-muted"}`}
        >
          <current.Icon className="size-5" fill={mine === "love" ? "currentColor" : "none"} aria-hidden />
          <span data-testid="reactions-count">{formatCount(count)}</span>
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-label="Choisir une réaction"
          onClick={() => setOpen(!open)}
          className={`${pill} -ml-2 text-muted`}
        >
          <Plus className={`size-4 transition-transform ${open ? "rotate-45" : ""}`} aria-hidden />
        </button>
        <Link href={`/publication/${post.id}`} aria-label={`Commentaires : ${post.comments_count}`} className={`${pill} text-muted`}>
          <MessageCircle className="size-5" aria-hidden />
          <span>{formatCount(post.comments_count)}</span>
        </Link>
        <button
          type="button"
          disabled={busy}
          aria-pressed={saved}
          aria-label="Enregistrer"
          onClick={toggleSaved}
          className={`${pill} ml-auto ${saved ? "text-accent" : "text-muted"}`}
        >
          <Bookmark className="size-5" fill={saved ? "currentColor" : "none"} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="animate-rise flex flex-wrap gap-1 pt-1">
          {REACTIONS.map(({ type, label, Icon }) => (
            <button
              key={type}
              type="button"
              aria-pressed={mine === type}
              onClick={() => choose(type)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm ${mine === type ? "border-accent text-accent" : "border-line"}`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="px-3 pt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
