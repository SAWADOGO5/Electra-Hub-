"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { acceptQuote, choosePlan, openShop, placeOrder, resellListing, saveShop, setCart } from "@/actions/shop";
import { useAction } from "@/components/market/actions";
import { Button, SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { moneyLabel, PLANS, unitPrice, type Currency, type Plan } from "@/lib/market";
import { priceLabel } from "@/lib/promotion";
import type { ActionState, Listing, MemberPage, PageRef } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

const START: ActionState = { ok: false };

function ShopFields({ shop, errors }: { shop?: MemberPage; errors: Record<string, string> }) {
  return (
    <>
      <Field label="Ville" name="city" required maxLength={60} placeholder="Ouagadougou" defaultValue={shop?.city} error={errors.city} />
      <Field label="Adresse ou repère (facultatif)" name="address" maxLength={160} placeholder="Marché de Gounghin, allée 3" hint="Tous les membres peuvent la lire, et tout le monde si vous cochez « Visible sur Google ». N'écrivez pas l'adresse de votre maison." defaultValue={shop?.address} error={errors.address} />
      <Field label="Horaires (facultatif)" name="hours" maxLength={120} placeholder="Lundi à samedi, 8 h à 18 h" defaultValue={shop?.hours} error={errors.hours} />
      <TextArea label="Livraison et paiement (facultatif)" name="delivery" rows={3} maxLength={500} dir="auto" placeholder="Livraison à Ouagadougou : 1 000 FCFA. Paiement à la réception." defaultValue={shop?.delivery} error={errors.delivery} />
      <div className="rounded-xl border border-line p-4">
        <label className="flex min-h-8 items-center gap-3 font-semibold">
          <input type="checkbox" name="on_web" defaultChecked={shop?.on_web} aria-describedby="on_web-hint" className="size-5 shrink-0 accent-[var(--gold)]" />
          Visible sur Google
        </label>
        <p id="on_web-hint" className="pl-8 text-sm text-muted">
          Tout le monde, même sans compte, peut voir le nom, le logo, la présentation, l&apos;adresse, les horaires, la livraison et les produits de la boutique. Votre nom de membre et vos publications
          n&apos;y sont pas. Vous pouvez décocher quand vous voulez ; Google met parfois quelques semaines à l&apos;oublier.
        </p>
      </div>
    </>
  );
}

/** Ouvrir sa boutique sur une page déjà créée, ou sur une nouvelle. */
export function OpenShopForm({ pages, country, countries }: { pages: PageRef[]; country: string; countries: { code: string; label: string }[] }) {
  const [state, action] = useActionState(openShop, START);
  const [page, setPage] = useState("");
  const errors = state.fields ?? {};
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      {pages.length > 0 && (
        <Select label="Page de la boutique" name="page" value={page} onChange={(e) => setPage(e.target.value)} placeholder="Nouvelle page" options={pages.map((p) => ({ code: p.id, label: p.name }))} />
      )}
      {!page && (
        <>
          <Field label="Nom de la boutique ou de l'entreprise" name="name" required minLength={2} maxLength={LIMITS.name} error={errors.name} />
          <TextArea label="Présentation" name="bio" rows={3} maxLength={LIMITS.bio} dir="auto" hint="Ce que vous vendez, ou ce que vous savez faire." error={errors.bio} />
          <Select label="Pays" name="country" options={countries} defaultValue={country} error={errors.country} />
        </>
      )}
      <ShopFields errors={errors} />
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton>Ouvrir ma boutique</SubmitButton>
    </form>
  );
}

export function ShopForm({ shop }: { shop: MemberPage }) {
  const [state, action] = useActionState(saveShop, START);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <ShopFields shop={shop} errors={state.fields ?? {}} />
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}

export function PlanButtons({ prices, chosen }: { prices: Record<Plan, number>; chosen: Plan | null }) {
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(PLANS) as Plan[]).map((plan) => (
          <Button key={plan} variant={chosen === plan ? "gold" : "line"} aria-pressed={chosen === plan} disabled={pending} onClick={() => run(() => choosePlan(plan))}>
            {PLANS[plan]} : {priceLabel(prices[plan])}
          </Button>
        ))}
      </div>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function AddToCart({ listing, inCart }: { listing: Pick<Listing, "id" | "price" | "tiers" | "min_quantity" | "currency" | "stock">; inCart: number }) {
  const { pending, error, run } = useAction();
  const [quantity, setQuantity] = useState(String(listing.min_quantity));
  const [added, setAdded] = useState(false);
  const n = Number(quantity) || 0;
  return (
    <form
      className="space-y-3 rounded-2xl border border-line bg-raised p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setCart({ listing: listing.id, quantity: n }), () => setAdded(true));
      }}
    >
      <Field
        label="Quantité"
        name="quantity"
        type="number"
        inputMode="numeric"
        required
        min={listing.min_quantity}
        max={listing.stock ?? 100_000}
        value={quantity}
        onChange={(e) => {
          setQuantity(e.target.value);
          setAdded(false);
        }}
      />
      {n > 0 && (
        <p>
          Total : <strong>{moneyLabel(n * unitPrice(listing, n), listing.currency)}</strong>
        </p>
      )}
      {error && <Notice>{error}</Notice>}
      {added && <Notice tone="success">Ajouté au panier.</Notice>}
      <Button type="submit" pending={pending} className="w-full">
        Ajouter au panier
      </Button>
      {(added || inCart > 0) && (
        <Link href="/marche/panier" className={buttonClass("line", "w-full")}>
          Voir mon panier
        </Link>
      )}
    </form>
  );
}

export function CartQuantity({ listing, title, quantity, min, max }: { listing: string; title: string; quantity: number; min: number; max: number | null }) {
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          key={quantity}
          type="number"
          inputMode="numeric"
          aria-label={`Quantité : ${title}`}
          defaultValue={quantity}
          min={min}
          max={max ?? 100_000}
          disabled={pending}
          onBlur={(e) => {
            const n = Math.trunc(Number(e.target.value));
            if (n > 0 && n !== quantity) run(() => setCart({ listing, quantity: n }));
          }}
          className="field w-28"
        />
        <Button variant="quiet" disabled={pending} aria-label={`Retirer ${title}`} onClick={() => run(() => setCart({ listing, quantity: 0 }))}>
          Retirer
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

/** Une commande par boutique : c'est le vendeur qui livre et qui reçoit l'argent. Vient du panier (« listings ») ou d'un devis accepté (« quote »). */
export function OrderForm({ listings, quote, total, currency, name }: { listings?: string[]; quote?: string; total: number; currency: Currency; name: string }) {
  const { pending, run } = useAction();
  const [state, setState] = useState<ActionState>(START);
  const [open, setOpen] = useState(false);
  const errors = state.fields ?? {};
  if (!open)
    return (
      <Button className="w-full" onClick={() => setOpen(true)}>
        {quote ? "Accepter ce devis" : "Commander"} : {moneyLabel(total, currency)}
      </Button>
    );
  return (
    <form
      className="space-y-4 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          const result = await (quote ? acceptQuote({ ...form, quote, total }) : placeOrder({ ...form, listings, total }));
          if (result) setState(result);
          return result;
        });
      }}
    >
      <h3 className="text-lg font-semibold">Livraison</h3>
      <Field label="Nom de la personne qui reçoit" name="recipient" required maxLength={80} autoComplete="name" defaultValue={name} error={errors.recipient} />
      <Field label="Numéro de téléphone" name="phone" type="tel" inputMode="tel" required maxLength={20} autoComplete="tel" error={errors.phone} />
      <TextArea label="Adresse de livraison" name="address" rows={2} required maxLength={300} dir="auto" placeholder="Ville, quartier et un repère" error={errors.address} />
      <TextArea label="Note au vendeur (facultatif)" name="note" rows={2} maxLength={500} dir="auto" placeholder="Couleur, taille, heure de passage…" error={errors.note} />
      <p className="text-sm text-muted">
        Le vendeur voit ces informations. S&apos;il fait expédier par un fournisseur, le fournisseur les voit aussi. Elles sont effacées 90 jours après la fin de la commande. Rien n&apos;est payé
        maintenant : convenez du paiement et de la livraison avec le vendeur, de préférence à la réception.
      </p>
      {state.message && <Notice>{state.message}</Notice>}
      <Button type="submit" pending={pending} className="w-full">
        Envoyer la commande : {moneyLabel(total, currency)}
      </Button>
    </form>
  );
}

export function ResellForm({ listing, price, currency }: { listing: string; price: number; currency: Currency }) {
  const { pending, error, run } = useAction();
  return (
    <form
      className="space-y-3 rounded-2xl border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("resell_price"));
        run(() => resellListing({ listing, price: value }));
      }}
    >
      <h2 className="font-semibold">Vendre dans ma boutique</h2>
      <p className="text-sm text-muted">
        Le fournisseur vous le vend {moneyLabel(price, currency)} et l&apos;expédie à votre client. Choisissez votre prix : la différence est pour vous, avant les frais de livraison.
      </p>
      <Field label="Mon prix de vente" name="resell_price" required inputMode="numeric" maxLength={14} />
      {error && <Notice>{error}</Notice>}
      <Button type="submit" variant="line" pending={pending}>
        Ajouter à ma boutique
      </Button>
    </form>
  );
}
