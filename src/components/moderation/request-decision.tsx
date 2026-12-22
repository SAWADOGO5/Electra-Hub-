"use client";

import { useId, useState, useTransition } from "react";
import { decideRequest } from "@/actions/promotion";
import { Button } from "@/components/ui/button";

type Target = "verification" | "ad" | "badge";

export function RequestDecision({ target, id, name, canApprove = true }: { target: Target; id: string; name: string; canApprove?: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const field = useId();
  const run = (action: "approve" | "refuse" | "stop", question: string) => {
    if (!window.confirm(question)) return;
    start(async () => {
      const result = await decideRequest({ target, id, action, note }).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
      setError(result.ok ? "" : (result.message ?? ""));
    });
  };
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="space-y-1.5">
        <label htmlFor={field} className="block text-sm font-semibold">
          Message au membre (facultatif)
        </label>
        <input id={field} className="field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {canApprove && (
          <Button
            pending={pending}
            onClick={() => run("approve", target === "ad" ? `Mettre en ligne la publicité de ${name} ?` : `Donner le badge à ${name} ?`)}
          >
            Accepter
          </Button>
        )}
        <Button variant="danger" pending={pending} onClick={() => run("refuse", `Refuser la demande de ${name} ?`)}>
          Refuser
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

export function StopButton({ target, id, name }: { target: "ad" | "badge"; id: string; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant="line"
        pending={pending}
        onClick={() => {
          if (!window.confirm(target === "ad" ? `Arrêter la publicité de ${name} ?` : `Retirer le badge de ${name} ?`)) return;
          start(async () => {
            const result = await decideRequest({ target, id, action: "stop", note: "" }).catch(() => ({
              ok: false,
              message: "Connexion interrompue. Réessayez.",
            }));
            setError(result.ok ? "" : (result.message ?? ""));
          });
        }}
      >
        {target === "ad" ? "Arrêter" : "Retirer le badge"}
      </Button>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
