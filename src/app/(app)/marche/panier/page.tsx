import Link from "next/link";
import { CartQuantity, OrderForm } from "@/components/market/shop-actions";
import { Safety } from "@/components/market/safety";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { moneyLabel, unitPrice } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import { getCart } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import type { Listing } from "@/lib/types";

export const metadata = { title: "Panier" };

type Line = { listing: Listing; quantity: number };
const problem = ({ listing: l, quantity }: Line) =>
  l.sold_at ? "En pause : retirez ce produit pour commander." : quantity < l.min_quantity ? `Minimum : ${l.min_quantity}.` : l.stock !== null && l.stock < quantity ? (l.stock ? `Il en reste ${l.stock}.` : "Stock épuisé.") : "";

export default async function CartPage() {
  const me = await requireMember();
  const cart = await getCart();
  const lines = cart.flatMap(({ listing, quantity }) => (listing ? [{ listing, quantity }] : []));
  const gone = cart.filter((line) => !line.listing);
  // Une commande par boutique et par monnaie.
  const groups = new Map<string, Line[]>();
  for (const line of lines) {
    const key = `${line.listing.page?.id} ${line.listing.currency}`;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Panier</h1>
      {cart.length === 0 && (
        <div className="sheet">
          <EmptyState title="Votre panier est vide">
            <Link href="/marche" className={buttonClass()}>
              Ouvrir le Marché
            </Link>
          </EmptyState>
        </div>
      )}
      {gone.map((line) => (
        <section key={line.listing_id} className="sheet space-y-2 p-4">
          <p className="text-muted">Un produit de votre panier n&apos;est plus en vente.</p>
          <CartQuantity listing={line.listing_id} title="ce produit" quantity={line.quantity} min={1} max={null} />
        </section>
      ))}
      {[...groups].map(([key, items]) => {
        const { page, currency } = items[0]!.listing;
        const total = items.reduce((sum, { listing, quantity }) => sum + quantity * unitPrice(listing, quantity), 0);
        return (
          <section key={key} className="sheet space-y-4 p-4 sm:p-5">
            <h2 className="font-display text-xl">
              <Link href={`/pages/${page?.id}?vue=boutique`}>{page?.name}</Link>
            </h2>
            <ul className="divide-y divide-line">
              {items.map((line) => {
                const { listing, quantity } = line;
                return (
                  <li key={listing.id} className="flex gap-3 py-3">
                    {listing.media[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={postImageUrl(listing.media[0].path)} alt="" className="size-20 shrink-0 rounded-xl bg-raised object-cover" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <Link href={`/marche/${listing.id}`} dir="auto" className="line-clamp-2 break-words font-semibold">
                        {listing.title}
                      </Link>
                      <p className="text-sm text-muted">
                        {moneyLabel(unitPrice(listing, quantity), currency)} × {quantity}
                      </p>
                      {problem(line) && <p className="text-sm text-danger">{problem(line)}</p>}
                      <CartQuantity listing={listing.id} title={listing.title} quantity={quantity} min={listing.min_quantity} max={listing.stock} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {items.some(problem) ? <p className="text-sm text-danger">Corrigez les lignes en rouge pour commander.</p> : <OrderForm key={total} listings={items.map((l) => l.listing.id)} total={total} currency={currency} name={me.display_name} />}
          </section>
        );
      })}
      {lines.length > 0 && <Safety />}
    </div>
  );
}
