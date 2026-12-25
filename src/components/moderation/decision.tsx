"use client";

import { useId, useState, useTransition } from "react";
import { moderate } from "@/actions/moderation";
import { Button } from "@/components/ui/button";
import { REASONS, type ModerationAction, type Reason, type TargetKind } from "@/lib/moderation";

type Target = { kind: TargetKind; id: string };

function useModeration({ kind, id }: Target) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (action: ModerationAction, question?: string, extra: { reason?: Reason; days?: number | null } = {}) => {
    if (question && !window.confirm(question)) return;
    start(async () => {
      const result = await moderate({ kind, id, action, reason: null, days: null, ...extra }).catch(() => ({
        ok: false,
        message: "Connexion interrompue. Réessayez.",
      }));
      setError(result.ok ? "" : (result.message ?? ""));
    });
  };
  const alert = error && (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );
  return { pending, run, alert };
}

/** Un seul bouton : « Rétablir » ou « Lever la suspension ». */
export function UndoButton({ action, label, question, ...target }: Target & { action: "restore" | "unsuspend"; label: string; question: string }) {
  const { pending, run, alert } = useModeration(target);
  return (
    <div className="space-y-1">
      <Button variant="line" pending={pending} onClick={() => run(action, question)}>
        {label}
      </Button>
      {alert}
    </div>
  );
}

/** Choix du motif et de la sanction pour un contenu signalé. */
export function Decision({ username, suggested, removed, held, ...target }: Target & { username: string; suggested: Reason; removed: boolean; held: boolean }) {
  const { pending, run, alert } = useModeration(target);
  const [reason, setReason] = useState<Reason>(suggested);
  const [days, setDays] = useState("7");
  const id = useId();
  const canRemove = target.kind !== "profile" && !removed;
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-r`} className="block text-sm font-semibold">
            Motif
          </label>
          <select id={`${id}-r`} className="field" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
            {Object.entries(REASONS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-d`} className="block text-sm font-semibold">
            Durée de suspension
          </label>
          <select id={`${id}-d`} className="field" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">1 jour</option>
            <option value="7">7 jours</option>
            <option value="30">30 jours</option>
            <option value="">Sans limite</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="line" pending={pending} onClick={() => run("dismiss")}>
          {held ? target.kind === "request" ? "Autoriser la demande" : "Autoriser l'annonce" : "Rien à signaler"}
        </Button>
        {canRemove && (
          <Button variant="danger" pending={pending} onClick={() => run("remove", "Retirer ce contenu ? Seul son auteur pourra encore le voir.", { reason })}>
            Retirer
          </Button>
        )}
        <Button
          variant="danger"
          pending={pending}
          onClick={() =>
            run(
              "suspend",
              `Suspendre @${username} ${days ? `pendant ${days} jour${days === "1" ? "" : "s"}` : "sans limite de durée"} ?${target.kind === "profile" ? "" : " Ce contenu sera aussi retiré."}`,
              { reason, days: days ? Number(days) : null },
            )
          }
        >
          {canRemove ? "Retirer et suspendre" : "Suspendre"}
        </Button>
      </div>
      {alert}
    </div>
  );
}
