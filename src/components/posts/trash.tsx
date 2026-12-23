"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deletePost, trashPost } from "@/actions/posts";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/types";

const DAYS = 30;

/** Bas d'une publication placée dans la corbeille. */
export function TrashActions({ id, trashedAt, onDone }: { id: string; trashedAt: string; onDone?: (() => void) | undefined }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // eslint-disable-next-line react-hooks/purity -- un jour de décalage à l'affichage est sans conséquence
  const left = Math.max(0, Math.ceil(DAYS - (Date.now() - new Date(trashedAt).getTime()) / 86_400_000));

  async function run(action: () => Promise<ActionState>, text: string) {
    setBusy(true);
    const result = await action().catch((): ActionState => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setBusy(false);
    if (!result.ok) return setError(result.message ?? "");
    showToast({ text });
    onDone?.();
    router.refresh();
  }

  return (
    <div className="space-y-3 border-t border-line p-4">
      <p suppressHydrationWarning className="text-sm text-muted">
        Dans la corbeille. Vous seul la voyez. {left > 0 ? `Effacement définitif dans ${left} jour${left > 1 ? "s" : ""}.` : "Effacement définitif très bientôt."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="line" disabled={busy} onClick={() => run(() => trashPost(id, false), "Publication restaurée.")}>
          Restaurer
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => window.confirm("Supprimer définitivement cette publication ? Personne ne pourra la récupérer.") && run(() => deletePost(id), "Publication supprimée définitivement.")}
        >
          Supprimer définitivement
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
