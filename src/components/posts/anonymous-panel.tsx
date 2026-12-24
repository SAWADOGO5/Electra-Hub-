"use client";

import { useState } from "react";
import { sendAnonymous } from "@/actions/anonymous";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { LIMITS } from "@/lib/validation";

export function AnonymousPanel({ postId }: { postId: string }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = `anonyme-${postId}`;
  if (sent) {
    return (
      <p role="status" className="animate-rise rounded-2xl border border-line bg-raised px-4 py-3">
        Envoyé sans votre nom.
      </p>
    );
  }
  return (
    <form
      className="animate-rise space-y-3 rounded-2xl border border-line bg-raised p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const result = await sendAnonymous({ post_id: postId, body: text }).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
        setBusy(false);
        if (result.ok) setSent(true);
        else setError(result.message ?? "");
      }}
    >
      <label htmlFor={id} className="block font-semibold">
        Message anonyme à l&apos;auteur
      </label>
      <textarea
        id={id}
        dir="auto"
        rows={2}
        required
        autoFocus
        maxLength={LIMITS.anonymous}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="field max-h-48 resize-none bg-surface field-sizing-content"
      />
      <p className="text-sm text-muted">
        L&apos;auteur ne verra pas votre nom. VELORA le garde&nbsp;: si le message est signalé, l&apos;équipe de modération le voit et peut suspendre votre compte.
      </p>
      <Button type="submit" pending={busy} disabled={!text.trim()}>
        Envoyer sans mon nom
      </Button>
      {error && <Notice>{error}</Notice>}
    </form>
  );
}
