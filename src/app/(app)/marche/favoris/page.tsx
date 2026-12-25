import Link from "next/link";
import { ListingGrid } from "@/components/market/listing-grid";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { getSavedListings } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema } from "@/lib/validation";

export const metadata = { title: "Mes favoris" };

export default async function SavedListingsPage({ searchParams }: { searchParams: Promise<{ avant?: string; suite?: string }> }) {
  await requireMember();
  const { avant, suite } = await searchParams;
  const { items, hidden, next } = await getSavedListings(cursorSchema.safeParse({ at: avant, id: suite }).data ?? null);
  return (
    <div className="space-y-4">
      <Link href="/marche" className="inline-flex min-h-11 items-center px-1 text-gold">
        ← Marché
      </Link>
      <h1 className="px-1 font-display text-2xl font-light">Mes favoris</h1>
      <p className="px-1 text-muted">Vous seul voyez cette liste.</p>
      {items.length > 0 && <ListingGrid items={items} />}
      {items.length === 0 && hidden === 0 && (
        <div className="sheet">
          <EmptyState title="Aucun favori">Ouvrez un produit du Marché et touchez « Ajouter aux favoris » pour le retrouver ici.</EmptyState>
        </div>
      )}
      {hidden > 0 && <p className="px-1 text-sm text-muted">{hidden > 1 ? `${hidden} articles gardés ne sont plus visibles` : "1 article gardé n'est plus visible"} pour le moment.</p>}
      {next && (
        <p className="text-center">
          <Link href={`/marche/favoris?${new URLSearchParams({ avant: next.at, suite: next.id })}`} className={buttonClass("line")}>
            Favoris suivants
          </Link>
        </p>
      )}
    </div>
  );
}
