import Link from "next/link";
import { ListingGrid } from "@/components/market/listing-grid";
import { Reviews } from "@/components/market/reviews";
import { SellerScore } from "@/components/market/score";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { getListings, getReviews, getSellerSummary } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema } from "@/lib/validation";

export const metadata = { title: "Mes annonces" };

export default async function MyListingsPage({ searchParams }: { searchParams: Promise<{ avant?: string; suite?: string }> }) {
  const me = await requireMember();
  const { avant, suite } = await searchParams;
  const before = cursorSchema.safeParse({ at: avant, id: suite }).data ?? null;
  const [{ items, next }, reviews, summary] = await Promise.all([getListings({ seller: me.id }, before), getReviews(me.id), getSellerSummary(me.id)]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h1 className="font-display text-2xl font-light">Mes annonces</h1>
          {summary && <SellerScore summary={summary} />}
        </div>
        <Link href="/marche/vendre" className={buttonClass()}>
          Vendre
        </Link>
      </div>
      {items.length > 0 ? (
        <ListingGrid items={items} />
      ) : (
        <div className="sheet">
          <EmptyState title="Aucune annonce">Touchez « Vendre » pour publier la première.</EmptyState>
        </div>
      )}
      {next && (
        <p className="text-center">
          <Link href={`/marche/mes-annonces?${new URLSearchParams({ avant: next.at, suite: next.id })}`} className={buttonClass("line")}>
            Annonces suivantes
          </Link>
        </p>
      )}
      <Reviews items={reviews} me={me.id} mine />
    </div>
  );
}
