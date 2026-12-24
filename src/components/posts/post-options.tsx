"use client";

import { Bookmark, ChevronDown, Ellipsis, Flag, Megaphone, MessageCircle, Pencil, Pin, PinOff, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { pinPost, setCommentsFrom, trashPost } from "@/actions/posts";
import { report } from "@/actions/social";
import { showToast } from "@/components/ui/toast";
import { REASONS } from "@/lib/moderation";
import type { ActionState, Post } from "@/lib/types";
import { COMMENTS_FROM } from "./audience";

const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-surface disabled:opacity-50";
type Props = { post: Post; mine: boolean; saved: boolean; onSave: () => Promise<void>; onDeleted?: (() => void) | undefined };

/** Le menu « ··· » d'une publication. Seul l'auteur voit les options qui la changent ; la base le revérifie. */
export function PostOptions({ post, mine, saved, onSave, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<"" | "comments" | "report">("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(action: () => Promise<ActionState>, done?: () => void) {
    setBusy(true);
    const result = await action().catch((): ActionState => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    setMessage(result.message ?? "");
    if (!result.ok) return;
    setOpen(false);
    done?.();
  }

  const item = (Icon: LucideIcon, color: string, label: string, onClick: () => void, more?: "comments" | "report") => (
    <button type="button" disabled={busy} onClick={onClick} aria-expanded={more && sub === more} className={row}>
      <Icon className={`size-5 shrink-0 ${color}`} aria-hidden />
      <span className="flex-1">{label}</span>
      {more && <ChevronDown className={`size-4 text-muted ${sub === more ? "rotate-180" : ""}`} aria-hidden />}
    </button>
  );
  // On ne booste que ce qu'on a écrit : pour un partage de sa propre publication, l'originale.
  const boost = !mine || post.removed_at || post.link_url ? null : !post.is_share ? post.id : post.original?.author.id === post.author.id && !post.original.link_url ? post.original.id : null;
  const toggle = (value: "comments" | "report") => () => setSub(sub === value ? "" : value);

  return (
    <div className="contents">
      <button
        type="button"
        aria-label="Options"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setSub("");
          setMessage("");
        }}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised"
      >
        <Ellipsis className="size-5" aria-hidden />
      </button>
      {open && (
        <div className="animate-rise w-full basis-full space-y-1 rounded-2xl border border-line bg-raised p-2 text-[0.95rem]">
          {boost && (
            <Link href={`/promouvoir?publication=${boost}`} className={row}>
              <Megaphone className="size-5 shrink-0 text-emerald" aria-hidden />
              Booster la publication
            </Link>
          )}
          {mine && !post.removed_at && (
            <Link href={`/publication/${post.id}/modifier`} className={row}>
              <Pencil className="size-5 shrink-0 text-sapphire" aria-hidden />
              Modifier la publication
            </Link>
          )}
          {mine &&
            !post.removed_at &&
            item(post.pinned_at ? PinOff : Pin, "text-amber", post.pinned_at ? "Ne plus épingler" : post.page ? "Épingler sur la page" : "Épingler sur mon profil", () =>
              run(
                () => pinPost(post.id, !post.pinned_at),
                () => showToast({ text: post.pinned_at ? "Publication désépinglée." : `Épinglée en haut de votre ${post.page ? "page" : "profil"}.` }),
              ),
            )}
          {item(Bookmark, "text-accent", saved ? "Retirer des enregistrements" : "Enregistrer la publication", () => {
            setOpen(false);
            void onSave();
          })}
          {mine && !post.removed_at && item(MessageCircle, "text-turquoise", "Qui peut commenter ?", toggle("comments"), "comments")}
          {sub === "comments" && (
            <fieldset disabled={busy} className="flex flex-wrap gap-2 px-3 pb-2">
              <legend className="sr-only">Qui peut commenter ?</legend>
              {COMMENTS_FROM.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={post.comments_from === value}
                  onClick={() =>
                    run(
                      () => setCommentsFrom(post.id, value),
                      () => showToast({ text: `Peuvent commenter : ${label.toLowerCase()}.` }),
                    )
                  }
                  className={`min-h-11 rounded-full border px-4 text-sm ${post.comments_from === value ? "border-accent font-semibold text-accent" : "border-line"}`}
                >
                  {label}
                </button>
              ))}
            </fieldset>
          )}
          {mine &&
            item(Trash2, "text-ruby", "Mettre à la corbeille", () =>
              run(
                () => trashPost(post.id, true),
                () => {
                  showToast({ text: "Placée dans la corbeille pour 30 jours.", link: { href: "/corbeille", label: "Voir" } });
                  onDeleted?.();
                },
              ),
            )}
          {!mine && item(Flag, "text-ruby", "Signaler", toggle("report"), "report")}
          {sub === "report" && (
            <fieldset disabled={busy} className="flex flex-wrap gap-2 px-3 pb-2">
              <legend className="mb-2 text-sm text-muted">Pour quelle raison ?</legend>
              {Object.entries(REASONS).map(([reason, label]) => (
                <button key={reason} type="button" onClick={() => run(() => report({ target: "post_id", id: post.id, reason }))} className="min-h-11 rounded-full border border-line px-4 text-sm">
                  {label}
                </button>
              ))}
            </fieldset>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="w-full basis-full text-sm text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
