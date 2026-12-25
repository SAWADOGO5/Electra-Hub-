"use client";

import { useActionState, useState } from "react";
import { savePaymentSettings } from "@/actions/promotion";
import { SubmitButton } from "@/components/ui/button";
import { Field, Notice } from "@/components/ui/field";
import { DAYS, daysLabel } from "@/lib/promotion";
import type { ActionState, PaymentSettings } from "@/lib/types";

export function PaymentSettingsForm({ settings }: { settings: PaymentSettings }) {
  const [state, action] = useActionState(savePaymentSettings, { ok: false } as ActionState);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [values, setValues] = useState<Record<string, string>>({
    holder: settings.holder,
    orange: settings.orange ?? "",
    moov: settings.moov ?? "",
    wave: settings.wave ?? "",
    orange_code: settings.orange_code,
    moov_code: settings.moov_code,
    badge: String(settings.badge_price ?? ""),
    shop_month: String(settings.shop_month ?? ""),
    shop_year: String(settings.shop_year ?? ""),
    ...Object.fromEntries(DAYS.map((n) => [`price_${n}`, String(settings.prices[n] ?? "")])),
  });
  const bind = (name: string) => ({
    name,
    value: values[name] ?? "",
    error: state.fields?.[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <Field label="Nom du titulaire" hint="Le nom que l'acheteur voit au moment d'envoyer l'argent." maxLength={80} {...bind("holder")} />
      <Field label="Numéro Orange Money" type="tel" inputMode="tel" placeholder="8 chiffres" {...bind("orange")} />
      <Field
        label="Code Orange Money"
        hint="Le code que le client compose. Écrivez NUMERO et MONTANT à leur place : VELORA les remplit. Testez-le d'abord sur votre téléphone."
        maxLength={60}
        autoComplete="off"
        {...bind("orange_code")}
      />
      <Field label="Numéro Moov Money" type="tel" inputMode="tel" placeholder="8 chiffres" {...bind("moov")} />
      <Field label="Code Moov Money" hint="Même règle. *555# ouvre seulement le menu." maxLength={60} autoComplete="off" {...bind("moov_code")} />
      <Field label="Numéro Wave" hint="Le client paie dans son application Wave, sans code." type="tel" inputMode="tel" placeholder="8 chiffres" {...bind("wave")} />
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Prix des publicités, en FCFA</legend>
        <div className="grid grid-cols-2 gap-3">
          {DAYS.map((n) => (
            <Field key={n} label={daysLabel(n)} inputMode="numeric" {...bind(`price_${n}`)} />
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="enabled"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[var(--gold)]"
        />
        <span>Rendre les publicités payantes</span>
      </label>
      <Field
        label="Prix du badge pour un an, en FCFA"
        hint="Laissez vide pour fermer les demandes de badge."
        inputMode="numeric"
        {...bind("badge")}
      />
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">Abonnement des boutiques, en FCFA</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field label="1 mois" inputMode="numeric" {...bind("shop_month")} />
          <Field label="1 an" inputMode="numeric" {...bind("shop_year")} />
        </div>
        <p className="mt-1.5 text-sm text-muted">Laissez les deux vides pour fermer l&apos;ouverture de boutiques.</p>
      </fieldset>
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}
