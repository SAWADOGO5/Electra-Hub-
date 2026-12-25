"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { saveListing } from "@/actions/market";
import { Button } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { CONDITIONS, CURRENCIES, MARKET_CATEGORIES, toOptions } from "@/lib/market";
import type { ActionState, Listing } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { usePictures } from "@/lib/use-pictures";
import { LIMITS } from "@/lib/validation";

type Props = { me: string; country: string; countries: { code: string; label: string }[]; listing?: Listing; /** Boutique où ajouter le produit. */ shop?: { id: string; city: string } };

export function ListingForm({ me, country, countries, listing, shop }: Props) {
  const [state, setState] = useState<ActionState>({ ok: true });
  const [step, setStep] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { pictures, setPictures, pick } = usePictures(LIMITS.images, (message) => setState({ ok: !message, message }));
  // Déjà envoyées : une erreur de saisie ne fait pas tout renvoyer.
  const sent = useRef(new Map<File, Awaited<ReturnType<typeof uploadImage>>>());

  async function save(form: FormData) {
    if (!listing && !pictures.length) return setState({ ok: false, message: "Ajoutez au moins une photo de l'article." });
    setState({ ok: true });
    try {
      for (const [i, { file }] of pictures.entries()) {
        if (sent.current.has(file)) continue;
        setStep(`Envoi de la photo ${i + 1} sur ${pictures.length}…`);
        sent.current.set(file, await uploadImage("post-media", me, file, 1600));
      }
      setStep("Enregistrement…");
      // Rien n'est renvoyé quand l'annonce est enregistrée : la page change.
      const result = await saveListing(listing?.id ?? null, form, pictures.map((p) => sent.current.get(p.file)));
      if (!result) return;
      setState(result);
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setState({ ok: false, message: "L'envoi a échoué. Vérifiez votre connexion, ou essayez une autre photo." });
    }
    setStep("");
  }

  const errors = state.fields ?? {};
  const product = Boolean(shop ?? listing?.page);
  // Le stock et la revente d'un produit repris dépendent du fournisseur.
  const resold = Boolean(listing?.source_id);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      {shop && <input type="hidden" name="page_id" value={shop.id} />}
      {!listing && (
        <div className="space-y-3">
          {pictures.length > 0 && (
            <ul className="grid grid-cols-2 gap-3">
              {pictures.map((picture, i) => (
                <li key={picture.preview} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={picture.preview} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-xl bg-raised object-cover" />
                  <button
                    type="button"
                    aria-label={`Retirer la photo ${i + 1}`}
                    onClick={() => setPictures(pictures.filter((p) => p !== picture))}
                    className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-night/80 text-ivory"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Photos de l'article" onChange={(e) => pick(e.target)} />
          <Button variant="line" disabled={pictures.length >= LIMITS.images} onClick={() => input.current?.click()}>
            <ImagePlus className="size-5" aria-hidden />
            Ajouter des photos
          </Button>
          <p className="text-sm text-muted">De une à quatre vraies photos du produit ou de votre travail. Elles ne se changent plus ensuite.</p>
        </div>
      )}
      <Field label="Titre" name="title" required maxLength={LIMITS.title} placeholder="Téléphone Samsung A15, 128 Go" defaultValue={listing?.title} error={errors.title} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Prix" name="price" required inputMode="numeric" maxLength={14} placeholder="25000" hint="0 = gratuit." defaultValue={listing?.price} error={errors.price} />
        <Select label="Monnaie" name="currency" disabled={resold} options={toOptions(CURRENCIES)} defaultValue={listing?.currency ?? "XOF"} error={errors.currency} />
        <Select label="Catégorie" name="category" required placeholder="Choisir" options={toOptions(MARKET_CATEGORIES)} defaultValue={listing?.category ?? ""} error={errors.category} />
        <Select label="État" name="condition" placeholder="Sans objet" options={toOptions(CONDITIONS)} defaultValue={listing?.condition ?? ""} error={errors.condition} />
        <Field label="Ville" name="city" required maxLength={LIMITS.name} placeholder="Ouagadougou" defaultValue={listing?.city ?? shop?.city} error={errors.city} />
        <Select label="Pays" name="country" options={countries} defaultValue={listing?.country ?? country} error={errors.country} />
      </div>
      {resold && <input type="hidden" name="currency" value={listing!.currency} />}
      <TextArea
        label="Description"
        name="description"
        rows={5}
        dir="auto"
        maxLength={LIMITS.listing}
        hint="Dites aussi les défauts. N'écrivez pas votre adresse ni votre numéro : tous les membres peuvent lire."
        defaultValue={listing?.description}
        error={errors.description}
      />
      {product && (
        <fieldset className="space-y-4 rounded-2xl border border-line p-4">
          <legend className="px-1 font-semibold">Quantités et vente en gros</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {!resold && <Field label="Stock" name="stock" inputMode="numeric" maxLength={9} hint="Vide = sans limite, par exemple pour un service." defaultValue={listing?.stock ?? ""} error={errors.stock} />}
            <Field label="Quantité minimale par commande" name="min_quantity" inputMode="numeric" maxLength={7} defaultValue={listing?.min_quantity ?? 1} error={errors.min_quantity} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Prix baissé par quantité (facultatif)</p>
            <p className="text-sm text-muted">Exemple : à partir de 10 pièces, 4 500 la pièce.</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="grid grid-cols-2 gap-3">
                <input name={`tier_quantity_${i + 1}`} aria-label={`Lot ${i + 1} : à partir de combien de pièces`} placeholder="À partir de" inputMode="numeric" maxLength={9} defaultValue={listing?.tiers[i]?.quantity} className="field" />
                <input name={`tier_price_${i + 1}`} aria-label={`Lot ${i + 1} : prix par pièce`} placeholder="Prix par pièce" inputMode="numeric" maxLength={14} defaultValue={listing?.tiers[i]?.price} className="field" />
              </div>
            ))}
            {errors.tiers && (
              <p role="alert" className="text-sm text-danger">
                {errors.tiers}
              </p>
            )}
          </div>
          {!resold && (
            <label className="flex items-start gap-3">
              <input type="checkbox" name="resale" defaultChecked={listing?.resale} className="mt-0.5 size-5 shrink-0 accent-[var(--gold)]" />
              <span>
                Autoriser d&apos;autres boutiques à revendre ce produit
                <span className="block text-sm text-muted">Elles fixent leur prix, vous commandent au vôtre, et vous expédiez à leur client.</span>
              </span>
            </label>
          )}
        </fieldset>
      )}
      {state.message && <Notice>{state.message}</Notice>}
      <Button type="submit" pending={Boolean(step)}>
        {listing ? "Enregistrer" : "Mettre en vente"}
      </Button>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
