"use client";

import { useActionState, useState } from "react";
import { submitAdPayment } from "@/actions/promotion";
import { SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select } from "@/components/ui/field";
import { OPERATORS, phoneLabel, priceLabel, type Operator } from "@/lib/promotion";
import type { ActionState, PaymentDetails } from "@/lib/types";

const START: ActionState = { ok: false };

/** Le membre paie depuis son téléphone, puis donne le numéro de la transaction. */
export function PaymentForm({ adId, amount, details }: { adId: string; amount: number; details: PaymentDetails }) {
  const [state, action] = useActionState(submitAdPayment, START);
  const available = (Object.keys(OPERATORS) as Operator[]).filter((o) => details[o]);
  const [operator, setOperator] = useState<string>(available[0] ?? "");
  const [reference, setReference] = useState("");
  return (
    <div className="space-y-4 rounded-2xl border border-line bg-raised p-4">
      <h3 className="text-lg font-semibold">À payer : {priceLabel(amount)}</h3>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Depuis votre téléphone, envoyez exactement <strong>{priceLabel(amount)}</strong> à :
          <ul className="mt-1 space-y-1">
            {available.map((o) => (
              <li key={o}>
                {OPERATORS[o]} : <strong className="select-all whitespace-nowrap">{phoneLabel(details[o]!)}</strong>
              </li>
            ))}
          </ul>
        </li>
        <li>
          Avant de valider, vérifiez que le nom affiché est <strong>{details.holder}</strong>.
        </li>
        <li>Écrivez ici le numéro de transaction reçu par SMS.</li>
      </ol>
      <p className="text-sm text-muted">Ne donnez jamais votre code secret, à personne. VELORA ne le demande pas.</p>
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={adId} />
        <Select
          label="Payé avec"
          options={available.map((o) => ({ code: o, label: OPERATORS[o] }))}
          name="operator"
          value={operator}
          onChange={(e) => setOperator(e.target.value)}
          error={state.fields?.operator}
        />
        <Field
          label="Numéro de transaction"
          name="reference"
          required
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          error={state.fields?.reference}
        />
        {state.message && <Notice>{state.message}</Notice>}
        <SubmitButton>J&apos;ai payé</SubmitButton>
      </form>
    </div>
  );
}
