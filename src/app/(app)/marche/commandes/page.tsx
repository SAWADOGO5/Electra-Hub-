import Link from "next/link";
import { OrderActions } from "@/components/market/order-actions";
import { PersonRow } from "@/components/profile/person-row";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { moneyLabel, ORDER_STATUS } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import { getOrders } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Commandes" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ vue?: string; avant?: string }> }) {
  await requireMember();
  const { vue, avant } = await searchParams;
  const selling = vue === "ventes";
  const orders = await getOrders(selling, /^\d{1,15}$/.test(avant ?? "") ? Number(avant) : null);
  const tab = (on: boolean) => `min-h-11 border-b-2 py-2 ${on ? "border-gold text-ivory" : "border-transparent text-muted"}`;
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Commandes</h1>
      <nav aria-label="Commandes" className="flex gap-5 px-1">
        <Link href="/marche/commandes" aria-current={selling ? undefined : "page"} className={tab(!selling)}>
          Mes achats
        </Link>
        <Link href="/marche/commandes?vue=ventes" aria-current={selling ? "page" : undefined} className={tab(selling)}>
          Mes ventes
        </Link>
      </nav>
      {orders.length === 0 && (
        <div className="sheet">
          <EmptyState title={selling ? "Aucune commande reçue" : "Aucune commande"}>{selling ? "Les commandes de vos clients apparaîtront ici." : "Ajoutez un produit d'une boutique à votre panier, puis commandez."}</EmptyState>
        </div>
      )}
      <ul className="space-y-4">
        {orders.map((o) => (
          <li key={o.id} className="sheet space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="font-semibold">Commande n° {o.number}</h2>
              <p className={`font-semibold ${o.status === "refused" || o.status === "cancelled" ? "text-danger" : "text-accent"}`}>{ORDER_STATUS[o.status]}</p>
              <p className="w-full text-sm text-muted">
                {o.shop_name} · {timeAgo(o.created_at)}
              </p>
            </div>
            <ul className="divide-y divide-line">
              {o.items.map((item, i) => (
                <li key={i} className="flex gap-3 py-2">
                  {item.photo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={postImageUrl(item.photo)} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg bg-raised object-cover" />
                  )}
                  <div className="min-w-0">
                    <p dir="auto" className="break-words">
                      {item.listing_id ? <Link href={`/marche/${item.listing_id}`}>{item.title}</Link> : item.title}
                    </p>
                    <p className="text-sm text-muted">
                      {item.quantity} × {moneyLabel(item.unit_price, o.currency)}
                      {item.supplier_price !== null && ` · fournisseur : ${moneyLabel(item.supplier_price, o.currency)}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p>
              Total, sans la livraison : <strong>{moneyLabel(o.total, o.currency)}</strong>
            </p>
            {o.recipient && (
              <div className="rounded-xl bg-raised p-3 text-sm">
                <p className="font-semibold">Livraison</p>
                <p className="break-words">
                  {o.recipient} · <span className="select-all whitespace-nowrap">{o.phone}</span>
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {o.address}
                </p>
                {o.note && (
                  <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-muted">
                    {o.note}
                  </p>
                )}
              </div>
            )}
            {o.answer && (
              <p dir="auto" className="whitespace-pre-wrap break-words rounded-xl border border-line p-3">
                <strong className="block text-sm">Message du vendeur</strong>
                {o.answer}
              </p>
            )}
            <ul className="-mx-4">
              <PersonRow person={o.person}>
                <Link href={`/messages/${o.person.username}`} className={buttonClass("line")}>
                  Message
                </Link>
              </PersonRow>
            </ul>
            {selling && o.forwarded && <p className="text-sm text-muted">Commande envoyée au fournisseur. Suivez-la dans « Mes achats ».</p>}
            <OrderActions key={o.status} order={{ id: o.id, status: o.status, forwarded: o.forwarded, resold: o.items.some((i) => i.supplier_price !== null) }} selling={selling} />
            {!selling && o.status === "delivered" && (
              <Link href="/marche/avis" className={buttonClass("line")}>
                Donner un avis sur le vendeur
              </Link>
            )}
          </li>
        ))}
      </ul>
      {orders.length === 20 && (
        <p className="text-center">
          <Link href={`/marche/commandes?${new URLSearchParams({ ...(selling ? { vue: "ventes" } : {}), avant: String(orders.at(-1)!.number) })}`} className={buttonClass("line")}>
            Commandes suivantes
          </Link>
        </p>
      )}
    </div>
  );
}
