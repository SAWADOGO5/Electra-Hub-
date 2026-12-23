import { MessageSquareText, Plus, Search, Tag } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { ListingGrid } from "@/components/market/listing-grid";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { COUNTRY_CODES, countries } from "@/lib/locale";
import { MARKET_CATEGORIES } from "@/lib/market";
import { getListings } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema, marketCategorySchema } from "@/lib/validation";

export const metadata = { title: "Marché" };

type Params = Partial<Record<"q" | "categorie" | "pays" | "avant" | "suite", string | string[]>>;

export default async function MarketPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireMember();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const category = marketCategorySchema.safeParse(params.categorie).data ?? null;
  const country = COUNTRY_CODES.find((c) => c === params.pays) ?? null;
  const before = cursorSchema.safeParse({ at: params.avant, id: params.suite }).data ?? null;
  const { items, next } = await getListings({ query, category, country }, before);
  const filtered = Boolean(query || category || country || before);
  const more = next && new URLSearchParams({ q: query, categorie: category ?? "", pays: country ?? "", avant: next.at, suite: next.id });
  const select = "min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-[0.95rem]";
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Marché</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/marche/vendre" className={buttonClass()}>
          <Plus className="size-5" aria-hidden />
          Vendre
        </Link>
        <Link href="/marche/mes-annonces" className={buttonClass("line")}>
          <Tag className="size-4" aria-hidden />
          Mes annonces
        </Link>
        <Link href="/marche/avis" className={buttonClass("line")}>
          <MessageSquareText className="size-4" aria-hidden />
          Donner un avis
        </Link>
      </div>
      <Form action="/marche" role="search" className="space-y-2">
        <div className="flex gap-2">
          <label htmlFor="q" className="sr-only">
            Article ou ville
          </label>
          <input id="q" name="q" type="search" defaultValue={query} maxLength={80} placeholder="Article ou ville" className="field" />
          <SubmitButton aria-label="Rechercher">
            <Search className="size-5" aria-hidden />
          </SubmitButton>
        </div>
        <div className="flex gap-2">
          <select name="categorie" aria-label="Catégorie" defaultValue={category ?? ""} className={select}>
            <option value="">Toutes les catégories</option>
            {Object.entries(MARKET_CATEGORIES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <select name="pays" aria-label="Pays" defaultValue={country ?? ""} className={select}>
            <option value="">Tous les pays</option>
            {countries().map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </Form>
      {items.length > 0 ? (
        <ListingGrid items={items} />
      ) : (
        <div className="sheet">
          <EmptyState title={filtered ? "Aucune annonce trouvée" : "Aucune annonce pour l'instant"}>
            {filtered ? "Essayez un autre mot, une autre catégorie ou tous les pays." : "Soyez la première personne à vendre ici."}
          </EmptyState>
        </div>
      )}
      {more && (
        <p className="text-center">
          <Link href={`/marche?${more}`} className={buttonClass("line")}>
            Annonces suivantes
          </Link>
        </p>
      )}
    </div>
  );
}
