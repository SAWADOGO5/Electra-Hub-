"use client";

import { useState, useTransition } from "react";
import { contactSeller, deleteListing, deleteReview, replyReview, saveReview, setSold } from "@/actions/market";
import { Button } from "@/components/ui/button";
import { Notice, TextArea } from "@/components/ui/field";
import type { ActionState, MarketContact } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

/** Lance une action et garde son message d'erreur. Une redirection ne renvoie rien. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (action: () => Promise<ActionState>, then?: () => void) =>
    start(async () => {
      const result = await action();
      if (!result) return;
      setError(result.ok ? "" : (result.message ?? ""));
      if (result.ok) then?.();
    });
  return { pending, error, run };
}

export function OwnerButtons({ id, sold, product = false }: { id: string; sold: boolean; product?: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <Button variant={sold ? "line" : "gold"} disabled={pending} onClick={() => run(() => setSold(id, !sold))}>
        {sold ? "Remettre en vente" : product ? "Mettre en pause" : "Marquer comme vendu"}
      </Button>
      <Button variant="danger" disabled={pending} onClick={() => window.confirm(product ? "Supprimer définitivement ce produit ? Il disparaît aussi des boutiques qui le revendent." : "Supprimer définitivement cette annonce ?") && run(() => deleteListing(id))}>
        Supprimer
      </Button>
      {error && <Notice>{error}</Notice>}
    </>
  );
}

export function ContactForm({ listing, quiet = false }: { listing: string; quiet?: boolean }) {
  const { pending, error, run } = useAction();
  const [body, setBody] = useState("Bonjour, est-ce toujours disponible ?");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => contactSeller({ listing, body }));
      }}
    >
      <TextArea label="Votre message au vendeur" name="body" rows={2} dir="auto" required maxLength={LIMITS.contact} value={body} onChange={(e) => setBody(e.target.value)} />
      {error && <Notice>{error}</Notice>}
      <Button type="submit" variant={quiet ? "line" : "gold"} pending={pending}>
        Contacter le vendeur
      </Button>
    </form>
  );
}

const RATINGS = [
  [5, "Excellent"],
  [4, "Bien"],
  [3, "Moyen"],
  [2, "Décevant"],
  [1, "Mauvais"],
] as const;

/** Donner, modifier ou supprimer son avis. */
export function ReviewForm({ contact: { seller, review } }: { contact: MarketContact }) {
  const { pending, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [received, setReceived] = useState(review?.received ?? true);
  const [rating, setRating] = useState(review?.received ? review.rating : 0);
  const [body, setBody] = useState(review?.body ?? "");
  if (!open)
    return (
      <div className="flex flex-wrap gap-2">
        <Button variant={review ? "line" : "gold"} onClick={() => setOpen(true)}>
          {review ? "Modifier mon avis" : "Donner mon avis"}
        </Button>
        {review && !review.removed && (
          <Button variant="quiet" disabled={pending} onClick={() => window.confirm("Supprimer votre avis ?") && run(() => deleteReview(review.id))}>
            Supprimer
          </Button>
        )}
        {error && <Notice>{error}</Notice>}
      </div>
    );
  const choice = "flex min-h-11 items-center gap-3";
  return (
    <form
      className="space-y-4 rounded-xl bg-raised p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveReview({ seller: seller.id, received, rating: received ? rating : 1, body }), () => setOpen(false));
      }}
    >
      <fieldset>
        <legend className="font-semibold">Que s&apos;est-il passé ?</legend>
        <label className={choice}>
          <input type="radio" name="received" checked={received} onChange={() => setReceived(true)} className="size-5 accent-accent" />
          J&apos;ai reçu l&apos;article ou le service
        </label>
        <label className={choice}>
          <input type="radio" name="received" checked={!received} onChange={() => setReceived(false)} className="size-5 accent-accent" />
          J&apos;ai payé, mais je n&apos;ai rien reçu
        </label>
      </fieldset>
      {received ? (
        <fieldset>
          <legend className="font-semibold">Votre note</legend>
          {RATINGS.map(([n, label]) => (
            <label key={n} className={choice}>
              <input type="radio" name="rating" required checked={rating === n} onChange={() => setRating(n)} className="size-5 accent-accent" />
              {n} sur 5 : {label}
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-sm text-danger">
          La note sera de 1 sur 5 et l&apos;équipe de VELORA sera prévenue. Gardez la preuve du paiement, et portez plainte si la somme est importante. VELORA ne peut pas vous
          rembourser.
        </p>
      )}
      <TextArea label="Votre commentaire" name={`avis-${seller.id}`} rows={3} dir="auto" maxLength={LIMITS.review} hint="Racontez les faits, sans insulte. Tous les membres peuvent lire." value={body} onChange={(e) => setBody(e.target.value)} />
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          Publier mon avis
        </Button>
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function ReplyForm({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  if (!open)
    return (
      <Button variant="line" onClick={() => setOpen(true)}>
        Répondre
      </Button>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => replyReview({ id, body }));
      }}
    >
      <TextArea label="Votre réponse publique" name={`reponse-${id}`} rows={3} dir="auto" required maxLength={LIMITS.review} hint="Une seule réponse, visible par tous. Elle ne se modifie pas." value={body} onChange={(e) => setBody(e.target.value)} />
      {error && <Notice>{error}</Notice>}
      <Button type="submit" pending={pending}>
        Publier ma réponse
      </Button>
    </form>
  );
}
