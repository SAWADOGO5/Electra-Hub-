"use client";

import { Check, Copy, MessageCircle, Repeat2, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-surface";

/** S'ouvre après un appui : on est donc toujours dans le navigateur. */
export function SharePanel({ postId, inside }: { postId: string; inside: boolean }) {
  const [copied, setCopied] = useState<"" | "ok" | "failed">("");
  const url = `${location.origin}/publication/${postId}`;
  const text = "À voir sur VELORA :";
  return (
    <div className="animate-rise space-y-1 rounded-2xl border border-line bg-raised p-2 text-[0.95rem]">
      {inside && (
        <Link href={`/publier?partager=${postId}`} className={row}>
          <Repeat2 className="size-5 text-emerald" aria-hidden />
          Partager dans mon fil
        </Link>
      )}
      <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer" className={row}>
        <MessageCircle className="size-5 text-emerald" aria-hidden />
        Envoyer par WhatsApp
      </a>
      <button
        type="button"
        className={row}
        onClick={() =>
          navigator.clipboard.writeText(url).then(
            () => setCopied("ok"),
            () => setCopied("failed"),
          )
        }
      >
        {copied === "ok" ? <Check className="size-5 text-emerald" aria-hidden /> : <Copy className="size-5 text-sapphire" aria-hidden />}
        {copied === "ok" ? "Lien copié" : copied === "failed" ? "Copie refusée par le téléphone" : "Copier le lien"}
      </button>
      {"share" in navigator && (
        <button type="button" className={row} onClick={() => void navigator.share({ title: "VELORA", text, url }).catch(() => {})}>
          <Share2 className="size-5 text-amethyst" aria-hidden />
          Autre application
        </button>
      )}
      <p className="px-3 py-1 text-sm text-muted">
        {inside ? "Le lien s'ouvre pour les personnes qui ont un compte VELORA." : "Le lien ne s'ouvre que pour les personnes autorisées à voir cette publication."}
      </p>
    </div>
  );
}
