"use client";

import { useId, useState, useTransition } from "react";
import { decideRequest } from "@/actions/promotion";
import { Button } from "@/components/ui/button";

type Target = "verification" | "ad" | "payment" | "badge_payment" | "shop_payment";

const QUESTIONS: Record<Target, { yes: string; no: string; approve: (name: string) => string; refuse: (name: string) => string }> = {
  verification: { yes: "Accepter", no: "Refuser", approve: (n) => `Donner le badge à ${n} ?`, refuse: (n) => `Refuser la demande de ${n} ?` },
  ad: { yes: "Accepter", no: "Refuser", approve: (n) => `Accepter la publicité de ${n} ?`, refuse: (n) => `Refuser la demande de ${n} ?` },
  badge_payment: {
    yes: "Paiement reçu",
    no: "Non reçu",
    approve: (n) => `Avez-vous vérifié les preuves de ${n} et bien vu l'argent arriver sur votre compte ? Le badge est donné tout de suite.`,
    refuse: (n) => `Dire à ${n} que le paiement n'est pas arrivé ?`,
  },
  shop_payment: {
    yes: "Paiement reçu",
    no: "Non reçu",
    approve: (n) => `Avez-vous bien vu l'argent de ${n} arriver sur votre compte ? Sa boutique est prolongée tout de suite.`,
    refuse: (n) => `Dire à ${n} que le paiement n'est pas arrivé ?`,
  },
  payment: {
    yes: "Paiement reçu",
    no: "Non reçu",
    approve: (n) => `Avez-vous bien vu l'argent de ${n} arriver sur votre compte ? La publicité démarre tout de suite.`,
    refuse: (n) => `Dire à ${n} que le paiement n'est pas arrivé ?`,
  },
};

/** « request » : publicité ou demande de badge liée au paiement, pour pouvoir la refuser alors que l'argent est arrivé. */
export function RequestDecision({ target, id, name, canApprove = true, request }: { target: Target; id: string; name: string; canApprove?: boolean; request?: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const field = useId();
  const badge = target === "badge_payment";
  const run = (action: "approve" | "refuse" | "stop", question: string, on: { target: Target; id: string } = { target, id }) => {
    if (!window.confirm(question)) return;
    start(async () => {
      const result = await decideRequest({ ...on, target: on.target === "badge_payment" || on.target === "shop_payment" ? "payment" : on.target, action, note }).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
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
            onClick={() => run("approve", QUESTIONS[target].approve(name))}
          >
            {QUESTIONS[target].yes}
          </Button>
        )}
        <Button variant="danger" pending={pending} onClick={() => run("refuse", QUESTIONS[target].refuse(name))}>
          {QUESTIONS[target].no}
        </Button>
        {request && (
          <Button
            variant="danger"
            pending={pending}
            onClick={() => run("refuse", `Refuser ${badge ? "la demande" : "la publicité"} de ${name} ? Vous devrez lui renvoyer l'argent reçu. Le rappel sera dans l'historique des paiements.`, { target: badge ? "verification" : "ad", id: request })}
          >
            {badge ? "Refuser la demande" : "Refuser la publicité"}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const STOP = {
  ad: { label: "Arrêter", question: (n: string) => `Arrêter la publicité de ${n} ?` },
  badge: { label: "Retirer le badge", question: (n: string) => `Retirer le badge de ${n} ?` },
  refund: { label: "J'ai remboursé", question: (n: string) => `Avez-vous bien renvoyé l'argent à ${n} ?` },
};

export function StopButton({ target, id, name }: { target: "ad" | "badge" | "refund"; id: string; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant="line"
        pending={pending}
        onClick={() => {
          if (!window.confirm(STOP[target].question(name))) return;
          start(async () => {
            const result = await decideRequest({ target, id, action: "stop", note: "" }).catch(() => ({
              ok: false,
              message: "Connexion interrompue. Réessayez.",
            }));
            setError(result.ok ? "" : (result.message ?? ""));
          });
        }}
      >
        {STOP[target].label}
      </Button>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
