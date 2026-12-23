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

type Props = { me: string; country: string; countries: { code: string; label: string }[]; listing?: Listing };

export function ListingForm({ me, country, countries, listing }: Props) {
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
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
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
          <p className="text-sm text-muted">De une à quatre vraies photos de l&apos;article. Elles ne se changent plus ensuite.</p>
        </div>
      )}
      <Field label="Titre" name="title" required maxLength={LIMITS.title} placeholder="Téléphone Samsung A15, 128 Go" defaultValue={listing?.title} error={errors.title} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Prix" name="price" required inputMode="numeric" maxLength={14} placeholder="25000" hint="0 = gratuit." defaultValue={listing?.price} error={errors.price} />
        <Select label="Monnaie" name="currency" options={toOptions(CURRENCIES)} defaultValue={listing?.currency ?? "XOF"} error={errors.currency} />
        <Select label="Catégorie" name="category" required placeholder="Choisir" options={toOptions(MARKET_CATEGORIES)} defaultValue={listing?.category ?? ""} error={errors.category} />
        <Select label="État" name="condition" placeholder="Sans objet" options={toOptions(CONDITIONS)} defaultValue={listing?.condition ?? ""} error={errors.condition} />
        <Field label="Ville" name="city" required maxLength={LIMITS.name} placeholder="Ouagadougou" defaultValue={listing?.city} error={errors.city} />
        <Select label="Pays" name="country" options={countries} defaultValue={listing?.country ?? country} error={errors.country} />
      </div>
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
