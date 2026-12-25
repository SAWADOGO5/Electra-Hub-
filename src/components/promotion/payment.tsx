"use client";

import { ImagePlus, Phone } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { submitAdPayment } from "@/actions/promotion";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { Field, Notice, Select } from "@/components/ui/field";
import { OPERATORS, paymentCode, phoneLabel, priceLabel, type Operator } from "@/lib/promotion";
import type { ActionState, PaymentDetails } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { usePictures } from "@/lib/use-pictures";

const START: ActionState = { ok: false };
const STEP = "text-lg font-semibold";

/** Le membre s'identifie, paie depuis son téléphone, puis envoie la capture. L'administrateur vérifie ensuite. */
export function PaymentForm({ userId, targetId, kind = "ad", amount, details }: { userId: string; /** Publicité, demande de badge ou abonnement de boutique. */ targetId: string; kind?: "ad" | "badge" | "shop"; amount: number; details: PaymentDetails }) {
  const available = (Object.keys(OPERATORS) as Operator[]).filter((o) => details[o]);
  const [operator, setOperator] = useState<Operator>(available[0] ?? "orange");
  const [photoError, setPhotoError] = useState("");
  const { pictures, setPictures, pick } = usePictures(1, setPhotoError);
  const picture = pictures[0];
  // Un second essai ne renvoie pas une photo déjà reçue.
  const sent = useRef<{ file: File; path: string } | null>(null);
  const [state, action] = useActionState(async (previous: ActionState, form: FormData): Promise<ActionState> => {
    if (!picture) return { ok: false, fields: { proof: "Ajoutez la capture d'écran du paiement." } };
    try {
      if (sent.current?.file !== picture.file) {
        sent.current = { file: picture.file, path: (await uploadImage("payment-proofs", userId, picture.file, 1600)).path };
      }
      form.set("proof", sent.current.path);
      return await submitAdPayment(previous, form);
    } catch {
      return { ok: false, message: "L'envoi a échoué. Vérifiez votre connexion, puis réessayez. Ne payez pas une deuxième fois." };
    }
  }, START);

  const number = details[operator];
  if (!number) return null;
  const template = operator === "wave" ? "" : details[`${operator}_code`];
  const code = paymentCode(template, number, amount);
  const complete = template.includes("NUMERO") && template.includes("MONTANT");
  const proofError = photoError || state.fields?.proof;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-6 rounded-2xl border border-line bg-raised p-4">
      <h3 className="text-xl font-semibold">À payer : {priceLabel(amount)}</h3>
      <input type="hidden" name="id" value={targetId} />

      <div className="space-y-4">
        <h4 className={STEP}>1. Vos informations</h4>
        <Field label="Prénom" name="first_name" required maxLength={60} autoComplete="given-name" error={state.fields?.first_name} />
        <Field label="Nom" name="last_name" required maxLength={60} autoComplete="family-name" error={state.fields?.last_name} />
        <Select
          label="Payer avec"
          options={available.map((o) => ({ code: o, label: OPERATORS[o] }))}
          name="operator"
          value={operator}
          onChange={(e) => setOperator(e.target.value as Operator)}
          error={state.fields?.operator}
        />
        <Field
          label={`Votre numéro ${OPERATORS[operator]}`}
          hint="Celui que vous utilisez pour envoyer l'argent."
          name="phone"
          type="tel"
          inputMode="tel"
          required
          maxLength={20}
          autoComplete="tel-national"
          placeholder="8 chiffres"
          error={state.fields?.phone}
        />
      </div>

      <div className="space-y-3">
        <h4 className={STEP}>2. Le paiement</h4>
        <p>
          Envoyez exactement <strong>{priceLabel(amount)}</strong> au{" "}
          <strong className="select-all whitespace-nowrap">{phoneLabel(number)}</strong>.
        </p>
        {code ? (
          <>
            <p>
              Code à composer : <strong className="select-all break-all">{code}</strong>
            </p>
            <a href={`tel:${encodeURIComponent(code)}`} className={buttonClass("line", "w-full")}>
              <Phone aria-hidden className="size-5" />
              Payer avec {OPERATORS[operator]}
            </a>
            <p className="text-sm text-muted">
              {complete
                ? "Le code s'ouvre dans votre téléphone. Touchez Appeler."
                : "Le code s'ouvre dans votre téléphone. Touchez Appeler, choisissez l'envoi d'argent, puis écrivez le numéro et le montant ci-dessus."}
            </p>
          </>
        ) : (
          <p>Ouvrez votre application Wave, touchez « Envoyer », puis écrivez ce numéro et ce montant.</p>
        )}
        <p>
          Avant de valider, vérifiez que le nom affiché est <strong>{details.holder}</strong>.
        </p>
        <p className="text-sm text-muted">Ne donnez jamais votre code secret, à personne. VELORA ne le demande pas.</p>
      </div>

      <div className="space-y-4">
        <h4 className={STEP}>3. La preuve</h4>
        <Field
          label="Numéro de transaction"
          hint={code ? "Il est dans le SMS de confirmation." : "Il est dans le détail du transfert, dans l'application Wave."}
          name="reference"
          required
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          error={state.fields?.reference}
        />
        <div className="space-y-2">
          <p className="text-sm font-semibold">Capture d&apos;écran de la transaction</p>
          {picture && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.preview} alt="Capture choisie" className="max-h-80 max-w-full rounded-xl" />
          )}
          {picture ? (
            <button type="button" onClick={() => setPictures([])} className={buttonClass("line")}>
              Retirer la photo
            </button>
          ) : (
            <label className={buttonClass("line", "w-full cursor-pointer focus-within:outline-2 focus-within:outline-accent")}>
              <ImagePlus aria-hidden className="size-5" />
              Ajouter une photo
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.currentTarget)} />
            </label>
          )}
          {!picture && proofError && (
            <p role="alert" className="text-sm text-danger">
              {proofError}
            </p>
          )}
          <p className="text-sm text-muted">Votre code secret ne doit pas être visible sur l&apos;image.</p>
        </div>
      </div>

      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton>Envoyer</SubmitButton>
      <p className="text-sm text-muted">{kind === "shop"
          ? "Une personne vérifie le paiement, puis la durée achetée s'ajoute à votre abonnement. Rien n'est prélevé automatiquement."
          : kind === "badge"
          ? "Une personne examine vos preuves et le paiement, puis donne le badge pour un an. Si la demande est refusée, l'argent reçu vous est renvoyé."
          : "Une personne vérifie la publicité et le paiement, puis la publicité commence. Si elle est refusée, l'argent reçu vous est renvoyé."}</p>
    </form>
  );
}
