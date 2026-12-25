"use client";

import { useActionState, useState } from "react";
import { deleteQuote, deleteRequest, requestQuote, sendQuote, setRequestOpen } from "@/actions/shop";
import { useAction } from "@/components/market/actions";
import { Button, SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { CURRENCIES, MARKET_CATEGORIES, moneyLabel, toOptions, type Currency } from "@/lib/market";
import type { ActionState, Quote } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

const START: ActionState = { ok: false };

export function RequestForm({ title, country, countries }: { title: string; country: string; countries: { code: string; label: string }[] }) {
  const [state, action] = useActionState(requestQuote, START);
  const errors = state.fields ?? {};
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <Field label="Que cherchez-vous ?" name="title" required minLength={3} maxLength={LIMITS.title} placeholder="50 tee-shirts blancs avec un logo" defaultValue={title} error={errors.title} />
      <TextArea label="Détails" name="description" rows={5} dir="auto" maxLength={LIMITS.listing} placeholder="Taille, couleur, qualité, date souhaitée…" hint="N'écrivez pas votre adresse ni votre numéro : tous les membres peuvent lire." error={errors.description} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Quantité" name="quantity" required inputMode="numeric" maxLength={7} defaultValue={1} hint="1 pour un service." error={errors.quantity} />
        <Select label="Catégorie" name="category" required placeholder="Choisir" options={toOptions(MARKET_CATEGORIES)} defaultValue="" error={errors.category} />
        <Field label="Budget pour le tout (facultatif)" name="budget" inputMode="numeric" maxLength={14} placeholder="100000" error={errors.budget} />
        <Select label="Monnaie" name="currency" options={toOptions(CURRENCIES)} defaultValue="XOF" error={errors.currency} />
        <Field label="Ville de livraison" name="city" required maxLength={LIMITS.name} placeholder="Ouagadougou" error={errors.city} />
        <Select label="Pays" name="country" options={countries} defaultValue={country} error={errors.country} />
      </div>
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton>Publier ma demande</SubmitButton>
    </form>
  );
}

export function RequestButtons({ id, open, canChange }: { id: string; open: boolean; canChange: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {canChange && (
        <Button variant="line" disabled={pending} onClick={() => run(() => setRequestOpen(id, !open))}>
          {open ? "Fermer la demande" : "Rouvrir pour 30 jours"}
        </Button>
      )}
      <Button variant="danger" disabled={pending} onClick={() => window.confirm("Supprimer cette demande et les devis reçus ? Une commande déjà passée reste dans « Commandes ».") && run(() => deleteRequest(id))}>
        Supprimer
      </Button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

/** Envoyer mon devis, le changer ou le retirer. */
export function QuoteForm({ request, quantity, currency, quote }: { request: string; quantity: number; currency: Currency; quote: Quote | null }) {
  const { pending, error, run } = useAction();
  const [state, setState] = useState<ActionState>(START);
  const [price, setPrice] = useState(quote ? String(quote.price) : "");
  const errors = state.fields ?? {};
  const unit = Number(price.replace(/[\s.]/g, ""));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          const result = await sendQuote({ ...form, request });
          setState(result);
          return result;
        });
      }}
    >
      <Field label={quantity > 1 ? "Mon prix par pièce" : "Mon prix"} name="price" required inputMode="numeric" maxLength={14} value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} />
      {unit > 0 && (
        <p>
          Total pour {quantity} : <strong>{moneyLabel(unit * quantity, currency)}</strong>
        </p>
      )}
      <TextArea label="Message à l'acheteur" name="message" rows={4} required maxLength={1000} dir="auto" placeholder="Délai, livraison, qualité, garantie…" hint="Seul l'acheteur lit votre devis." defaultValue={quote?.message} error={errors.message} />
      {error && <Notice>{error}</Notice>}
      {state.ok && !pending && <Notice tone="success">Devis envoyé.</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {quote ? "Changer mon devis" : "Envoyer mon devis"}
        </Button>
        {quote && (
          <Button variant="danger" disabled={pending} onClick={() => window.confirm("Retirer votre devis ?") && run(() => deleteQuote(quote.id), () => { setState(START); setPrice(""); })}>
            Retirer
          </Button>
        )}
      </div>
    </form>
  );
}
