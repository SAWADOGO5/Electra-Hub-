"use client";

import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";

const TEXT = "Rejoins-moi sur VELORA, le réseau social né en Afrique et ouvert au monde :";

export function ShareInvite({ url, label = "Votre lien d'invitation", text = TEXT, send = "Inviter par WhatsApp" }: { url: string; label?: string; text?: string; send?: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    () => () => {},
    () => "share" in navigator,
    () => false,
  );
  return (
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">{label}</span>
        <input readOnly value={url} onFocus={(e) => e.target.select()} className="field" />
      </label>
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
          <MessageCircle className="size-5" aria-hidden />
          {send}
        </a>
        <Button
          variant="line"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
          {copied ? "Lien copié" : "Copier le lien"}
        </Button>
        {canShare && (
          <Button variant="line" onClick={() => void navigator.share({ title: "VELORA", text, url }).catch(() => {})}>
            <Share2 className="size-5" aria-hidden />
            Partager
          </Button>
        )}
      </div>
    </div>
  );
}
