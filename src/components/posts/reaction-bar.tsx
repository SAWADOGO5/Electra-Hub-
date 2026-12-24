"use client";

import { Bookmark, ChartNoAxesColumn, MessageCircle, Share2, SmilePlus, ThumbsUp, VenetianMask } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { react } from "@/actions/posts";
import { showToast } from "@/components/ui/toast";
import { formatCount } from "@/lib/locale";
import { playSound } from "@/lib/sounds";
import type { Post, ReactionType } from "@/lib/types";
import { AnonymousPanel } from "./anonymous-panel";
import { CommentForm } from "./comments";
import { SharePanel } from "./share-panel";
import { StatsPanel } from "./stats-panel";
import { REACTIONS, topReactions, withMine } from "./reactions";

const pill = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm transition-colors hover:bg-raised";
/** Le mot disparaît quand la place manque (petit écran ou très grand texte) ; l'icône et son nom lu à voix haute restent. */
const label = "hidden @min-[20rem]:inline";

type Panel = "" | "reactions" | "comment" | "share" | "anonymous" | "stats";
type Props = { post: Post; me: string; full?: boolean; saved: boolean; onSave: () => Promise<void> };

/** Sous chaque publication. Un seul volet ouvert à la fois. */
export function ReactionBar({ post, me, full = false, saved, onSave }: Props) {
  const [mine, setMine] = useState(post.my_reaction);
  const [panel, setPanel] = useState<Panel>("");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(0);
  const own = post.author.id === me;
  const comments = post.comments_count + sent;
  const toggle = (name: Panel) => () => setPanel(panel === name ? "" : name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = post.reactions_count + Number(mine !== null) - Number(post.my_reaction !== null);
  const current = REACTIONS.find((r) => r.type === mine);
  const top = topReactions(withMine(post.reaction_counts, post.my_reaction, mine));

  // Affichage immédiat, puis retour en arrière si le serveur refuse.
  async function choose(type: ReactionType) {
    const before = mine;
    const next = mine === type ? null : type;
    setPanel("");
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
      {(count > 0 || comments > 0 || post.shares_count > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 px-2 text-sm text-muted">
          {count > 0 && (
            <p className="flex items-center gap-2 py-1">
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
          <span className="flex-1" />
          {comments > 0 && (
            <Link href={`/publication/${post.id}`} aria-label={`Commentaires : ${comments}`} className="flex min-h-9 items-center">
              {formatCount(comments)} commentaire{comments > 1 && "s"}
            </Link>
          )}
          {post.shares_count > 0 && (
            <p>
              <span data-testid="shares-count">{formatCount(post.shares_count)}</span> partage{post.shares_count > 1 && "s"}
            </p>
          )}
        </div>
      )}
      <div className="@container border-t border-line">
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center">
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
            <button type="button" aria-expanded={panel === "reactions"} aria-label="Choisir une réaction" onClick={toggle("reactions")} className={`${pill} ${panel === "reactions" ? "text-accent" : "text-muted"}`}>
              <SmilePlus className="size-5" aria-hidden />
            </button>
          </div>
          <button
            type="button"
            aria-label="Commenter"
            aria-expanded={full ? undefined : panel === "comment"}
            // Page de la publication : le champ est déjà dessous.
            onClick={full ? () => document.getElementById(`comment-${post.id}`)?.focus() : toggle("comment")}
            className={`${pill} ${panel === "comment" ? "text-accent" : "text-muted"}`}
          >
            <MessageCircle className="size-5" aria-hidden />
            <span className={label}>Commenter</span>
          </button>
          <button type="button" aria-label="Partager" aria-expanded={panel === "share"} onClick={toggle("share")} className={`${pill} ${panel === "share" ? "text-accent" : "text-muted"}`}>
            <Share2 className="size-5" aria-hidden />
            <span className={label}>Partager</span>
          </button>
        </div>
        <div className="flex items-center justify-between">
          {own ? (
            <button type="button" aria-expanded={panel === "stats"} onClick={toggle("stats")} className={`${pill} ${panel === "stats" ? "text-accent" : "text-muted"}`}>
              <ChartNoAxesColumn className="size-5" aria-hidden />
              Statistiques
            </button>
          ) : post.accepts_anonymous ? (
            <button type="button" aria-expanded={panel === "anonymous"} onClick={toggle("anonymous")} className={`${pill} ${panel === "anonymous" ? "text-accent" : "text-muted"}`}>
              <VenetianMask className="size-5" aria-hidden />
              Message anonyme
            </button>
          ) : (
            <span />
          )}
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
            className={`${pill} ${saved ? "text-accent" : "text-muted"}`}
          >
            <Bookmark className="size-5" fill={saved ? "currentColor" : "none"} aria-hidden />
          </button>
        </div>
      </div>
      {panel === "reactions" && (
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
      {panel === "comment" && (
        <div className="animate-rise space-y-2 px-2 pb-2">
          {post.can_comment ? (
            <CommentForm
              me={me}
              postId={post.id}
              focus
              onDone={() => {
                setSent(sent + 1);
                setPanel("");
                showToast({ text: "Commentaire publié.", link: { href: `/publication/${post.id}`, label: "Voir" } });
              }}
            />
          ) : (
            <p className="text-muted">{post.comments_from === "followers" ? "Seuls les abonnés de l'auteur peuvent commenter." : "L'auteur a fermé les commentaires."}</p>
          )}
        </div>
      )}
      {panel === "anonymous" && <AnonymousPanel postId={post.id} />}
      {panel === "stats" && <StatsPanel postId={post.id} createdAt={post.created_at} />}
      {panel === "share" && <SharePanel postId={post.id} inside={post.visibility === "public" && !post.removed_at && (!post.is_share || post.original !== null)} />}
      {error && (
        <p role="alert" className="px-3 pt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
