import Link from "next/link";
import { moneyLabel, unitPrice } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import type { Listing } from "@/lib/types";

export function ListingGrid({ items }: { items: Listing[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((l) => (
        <li key={l.id}>
          <Link href={`/marche/${l.id}`} className="sheet block h-full overflow-hidden transition-colors hover:border-accent">
            <span className="relative block">
              {l.media[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={postImageUrl(l.media[0].path)} alt="" loading="lazy" decoding="async" className={`aspect-square w-full bg-raised object-cover ${l.sold_at ? "opacity-50" : ""}`} />
              )}
              {(l.removed_at || l.sold_at) && (
                <span className="absolute left-2 top-2 rounded-full bg-night px-3 py-1 text-sm font-semibold text-ivory">{l.pending ? "En vérification" : l.removed_at ? "Retirée" : l.page ? "En pause" : "Vendu"}</span>
              )}
            </span>
            <span className="block space-y-0.5 p-3">
              <span className="block font-semibold text-accent">
                {l.tiers.length > 0 && <span className="text-sm font-normal text-muted">dès </span>}
                {moneyLabel(unitPrice(l, Infinity), l.currency)}
              </span>
              <span dir="auto" className="line-clamp-2 break-words leading-snug">
                {l.title}
              </span>
              {l.min_quantity > 1 && <span className="block text-sm">Minimum : {l.min_quantity}</span>}
              {l.stock === 0 && <span className="block text-sm text-danger">Stock épuisé</span>}
              <span className="block truncate text-sm text-muted">{l.page ? `${l.page.name} · ${l.city}` : l.city}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
