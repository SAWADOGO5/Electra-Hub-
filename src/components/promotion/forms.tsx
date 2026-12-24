"use client";

import { useActionState, useState, useTransition } from "react";
import { cancelSponsorship, cancelVerification, requestSponsorship, requestVerification } from "@/actions/promotion";
import { Button, SubmitButton } from "@/components/ui/button";
import { Notice, Select, TextArea } from "@/components/ui/field";
import { CATEGORIES, DAYS, daysLabel, priceLabel } from "@/lib/promotion";
import type { ActionState } from "@/lib/types";

const START: ActionState = { ok: false };
type Options = { code: string; label: string }[];

/** Garde les saisies après une erreur (React vide le formulaire après l'envoi). */
function useValues(initial: Record<string, string>, state: ActionState) {
  const [values, setValues] = useState(initial);
  return (name: string) => ({
    name,
    value: values[name] ?? "",
    error: state.fields?.[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
}

export function VerificationForm({ price, last }: { /** Vide = rien à payer. */ price: number | null; last?: { category: string; evidence: string } | null }) {
  const [state, action] = useActionState(requestVerification, START);
  const bind = useValues({ category: last?.category ?? "person", evidence: last?.evidence ?? "" }, state);
  return (
    <form action={action} className="space-y-4">
      <Select label="Vous êtes" options={Object.entries(CATEGORIES).map(([code, label]) => ({ code, label }))} {...bind("category")} />
      <TextArea
        label="Vos preuves publiques"
        rows={5}
        required
        maxLength={1000}
        hint="Site officiel, autre réseau social, article de presse… Collez les adresses. N'envoyez jamais de pièce d'identité ni de mot de passe."
        {...bind("evidence")}
      />
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton>{price ? "Continuer vers le paiement" : "Demander la vérification"}</SubmitButton>
    </form>
  );
}

export function SponsorForm({ postId, countries, prices, freeDays, freeOnly }: { postId: string; countries: Options; prices: Record<string, number> | null; freeDays: number; freeOnly: boolean }) {
  const [state, action] = useActionState(requestSponsorship, START);
  const bind = useValues({ country: "", days: freeOnly && freeDays < 3 ? "1" : "3" }, state);
  const [free, setFree] = useState(false);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <input type="hidden" name="post_id" value={postId} />
      {freeOnly && <input type="hidden" name="free" value="on" />}
      <Select
        label="Pays"
        placeholder="Tous les pays"
        options={countries}
        hint="Si vous choisissez un pays, seuls ses membres qui ont accepté les publicités locales la verront."
        {...bind("country")}
      />
      <Select
        label="Durée"
        options={DAYS.filter((n) => !freeOnly || n <= freeDays).map((n) => ({ code: String(n), label: prices?.[n] ? `${daysLabel(n)} : ${priceLabel(prices[n])}` : daysLabel(n) }))}
        hint={freeOnly ? `Il vous reste ${daysLabel(freeDays)} à utiliser.` : prices ? "Vous payez à l'étape suivante. Si la publicité est refusée, vous êtes remboursé." : undefined}
        {...bind("days")}
      />
      {prices && freeDays > 0 && (
        <label className="flex items-start gap-3 leading-relaxed">
          <input type="checkbox" name="free" checked={free} onChange={(e) => setFree(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--gold)]" />
          <span>
            Utiliser mes jours offerts <span className="text-muted">(il vous en reste {freeDays})</span>
          </span>
        </label>
      )}
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton>{prices && !free && !freeOnly ? "Continuer vers le paiement" : "Envoyer la demande"}</SubmitButton>
    </form>
  );
}

export function CancelVerificationButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="space-y-1">
      <Button
        variant="line"
        pending={pending}
        onClick={() => {
          if (!window.confirm("Annuler cette demande de badge ? Si vous avez déjà envoyé l'argent, n'annulez pas : envoyez la preuve.")) return;
          start(async () => {
            const result = await cancelVerification(id).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          });
        }}
      >
        Annuler la demande
      </Button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function CancelAdButton({ id, pendingRequest, paid }: { id: string; pendingRequest: boolean; paid: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="space-y-1">
      <Button
        variant="line"
        pending={pending}
        onClick={() => {
          if (!window.confirm(pendingRequest ? "Annuler cette demande ?" : paid ? "Arrêter cette publicité ? Elle n'est pas remboursée automatiquement." : "Arrêter cette publicité ?")) return;
          start(async () => {
            const result = await cancelSponsorship(id).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          });
        }}
      >
        {pendingRequest ? "Annuler la demande" : "Arrêter"}
      </Button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
