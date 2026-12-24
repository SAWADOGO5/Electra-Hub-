"use client";

import { Ban, Flag, Trash2 } from "lucide-react";
import { useState } from "react";
import { blockAnonymous, deleteAnonymous } from "@/actions/anonymous";
import { report } from "@/actions/social";
import { Button } from "@/components/ui/button";
import { REASONS } from "@/lib/moderation";
import type { ActionState } from "@/lib/types";

export function AnonymousActions({ id }: { id: string }) {
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(action: () => Promise<ActionState>) {
    setBusy(true);
    const result = await action().catch((): ActionState => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    setReporting(false);
    setMessage(result.message ?? "");
  }
  return (
    <div className="space-y-2">
      <div className="-ml-3 flex flex-wrap">
        <Button variant="quiet" disabled={busy} onClick={() => run(() => deleteAnonymous(id))}>
          <Trash2 className="size-5" aria-hidden />
          Supprimer
        </Button>
        <Button variant="quiet" disabled={busy} aria-expanded={reporting} onClick={() => setReporting(!reporting)}>
          <Flag className="size-5" aria-hidden />
          Signaler
        </Button>
        <Button variant="quiet" disabled={busy} onClick={() => run(() => blockAnonymous(id))}>
          <Ban className="size-5" aria-hidden />
          Bloquer cette personne
        </Button>
      </div>
      {reporting && (
        <fieldset disabled={busy} className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm text-muted">Pour quelle raison ?</legend>
          {Object.entries(REASONS).map(([reason, label]) => (
            <button key={reason} type="button" onClick={() => run(() => report({ target: "anonymous_id", id, reason }))} className="min-h-11 rounded-full border border-line px-4 text-sm">
              {label}
            </button>
          ))}
        </fieldset>
      )}
      {message && (
        <p role="status" className="text-sm text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
