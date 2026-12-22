"use client";

import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { report } from "@/actions/social";
import type { ActionState } from "@/lib/types";

const REASONS = [
  ["spam", "Spam"],
  ["scam", "Arnaque"],
  ["harassment", "Harcèlement"],
  ["hate", "Haine"],
  ["violence", "Violence"],
  ["nudity", "Nudité"],
  ["other", "Autre"],
] as const;

type Props = {
  target: "post_id" | "comment_id" | "profile_id";
  id: string;
  /** Présent seulement si le membre a le droit de supprimer. */
  onDelete?: (() => Promise<ActionState>) | undefined;
  canReport: boolean;
};

export function ItemMenu({ target, id, onDelete, canReport }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(action: () => Promise<ActionState>) {
    setBusy(true);
    const result = await action().catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    setMessage(result.message ?? "");
    if (result.ok) setOpen(false);
  }

  return (
    <div className="contents">
      <button
        type="button"
        aria-label="Options"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setMessage("");
        }}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised"
      >
        <Ellipsis className="size-5" aria-hidden />
      </button>
      {open && (
        <div className="animate-rise flex w-full basis-full flex-wrap gap-2 rounded-xl bg-raised p-3">
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() => window.confirm("Supprimer définitivement ?") && run(onDelete)}
              className="min-h-11 rounded-full border border-danger px-4 text-sm text-danger"
            >
              Supprimer
            </button>
          )}
          {canReport && (
            <fieldset className="flex flex-wrap gap-2" disabled={busy}>
              <legend className="mb-2 text-sm text-muted">Signaler pour :</legend>
              {REASONS.map(([reason, label]) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => run(() => report({ target, id, reason }))}
                  className="min-h-11 rounded-full border border-line px-4 text-sm"
                >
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
