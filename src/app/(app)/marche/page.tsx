import { Car, FileText, Heart, House, Laptop, MapPin, MessageSquareText, Package, Plus, Search, Shapes, Shirt, ShoppingCart, Sofa, Store, Tag, Utensils, Wheat, Wrench, type LucideIcon } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { ListingGrid } from "@/components/market/listing-grid";
import { Avatar } from "@/components/profile/avatar";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { GEMS, type Gem } from "@/components/ui/gems";
import { EmptyState } from "@/components/ui/states";
import { COUNTRY_CODES, countries } from "@/lib/locale";
import { MARKET_CATEGORIES, type MarketCategory } from "@/lib/market";
import { pagePerson } from "@/lib/pages";
import { countCart, countNewOrders, getListings, getShops } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema, marketCategorySchema } from "@/lib/validation";

export const metadata = { title: "Marché" };

type Params = Partial<Record<"q" | "categorie" | "pays" | "avant" | "suite" | "vue", string | string[]>>;

const VIEWS = { "": "Produits", boutiques: "Boutiques", gros: "En gros", revente: "À revendre" } as const;
type View = keyof typeof VIEWS;

const TILES: Record<MarketCategory, [LucideIcon, Gem]> = {
  electronics: [Laptop, "sapphire"],
  fashion: [Shirt, "ruby"],
  home: [Sofa, "amber"],
  vehicles: [Car, "turquoise"],
  food: [Utensils, "emerald"],
  farming: [Wheat, "gold"],
  housing: [House, "amethyst"],
  services: [Wrench, "sapphire"],
  other: [Shapes, "ruby"],
};

export default async function MarketPage({ searchParams }: { searchParams: Promise<Params> }) {
  const me = await requireMember();
  const params = await searchParams;
  const view: View = typeof params.vue === "string" && params.vue in VIEWS ? (params.vue as View) : "";
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const category = marketCategorySchema.safeParse(params.categorie).data ?? null;
  const country = COUNTRY_CODES.find((c) => c === params.pays) ?? null;
  const before = cursorSchema.safeParse({ at: params.avant, id: params.suite }).data ?? null;
  const inShops = view === "boutiques";
  const [shops, { items, next }, cart, orders] = await Promise.all([
    inShops ? getShops(query, country) : [],
    inShops ? { items: [], next: null } : getListings({ query, category, country, kind: view === "gros" || view === "revente" ? view : null }, before),
    countCart(),
    countNewOrders(me.id),
  ]);
  const filtered = Boolean(query || country || (category && !inShops) || before);
  /** Adresse qui garde la recherche en cours, sans les cases vides. */
  const href = (change: Partial<Record<keyof Params, string>>) => {
    const all = { vue: view, q: query, categorie: category ?? "", pays: country ?? "", ...change };
    const search = new URLSearchParams(Object.entries(all).filter(([, value]) => value)).toString();
    return search ? `/marche?${search}` : "/marche";
  };
  const shortcuts = [
    ["/marche/boutique", Store, "Ma boutique"],
    ["/marche/devis", FileText, "Demandes de devis"],
    ["/marche/panier", ShoppingCart, `Panier${cart ? ` (${cart})` : ""}`],
    ["/marche/favoris", Heart, "Favoris"],
    [orders ? "/marche/commandes?vue=ventes" : "/marche/commandes", Package, `Commandes${orders ? ` (${orders})` : ""}`],
    ["/marche/mes-annonces", Tag, "Mes annonces"],
    ["/marche/avis", MessageSquareText, "Donner un avis"],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <h1 className="font-display text-2xl font-light">Marché</h1>
        <Link href="/marche/vendre" className={buttonClass()}>
          <Plus className="size-5" aria-hidden />
          Vendre
        </Link>
      </div>
      <Form action="/marche" role="search" className="space-y-2">
        {view && <input type="hidden" name="vue" value={view} />}
        {category && !inShops && <input type="hidden" name="categorie" value={category} />}
        <div className="flex gap-2">
          <label htmlFor="q" className="sr-only">
            {inShops ? "Boutique ou ville" : "Article ou ville"}
          </label>
          <input key={query} id="q" name="q" type="search" defaultValue={query} maxLength={80} placeholder={inShops ? "Boutique ou ville" : "Article ou ville"} className="field" />
          <SubmitButton aria-label="Rechercher">
            <Search className="size-5" aria-hidden />
          </SubmitButton>
        </div>
        <select name="pays" aria-label="Pays" defaultValue={country ?? ""} className="min-h-11 w-full rounded-full border border-line bg-surface px-4 text-[0.95rem]">
          <option value="">Tous les pays</option>
          {countries().map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </Form>
      <nav aria-label="Mon espace de vente et d'achat" className="-mx-4 flex gap-2 overflow-x-auto px-4 [&>a]:shrink-0">
        {shortcuts.map(([to, Icon, label]) => (
          <Link key={to} href={to} className={buttonClass("line")}>
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Rayons" className="flex gap-5 overflow-x-auto px-1 [&>a]:shrink-0">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <Link key={key} href={href({ vue: key })} aria-current={key === view ? "page" : undefined} className={`min-h-11 border-b-2 py-2 ${key === view ? "border-gold text-ivory" : "border-transparent text-muted"}`}>
            {VIEWS[key]}
          </Link>
        ))}
      </nav>
      {!inShops && (
        <nav aria-label="Catégories" className="-mx-4 flex gap-3 overflow-x-auto px-4">
          {(Object.keys(MARKET_CATEGORIES) as MarketCategory[]).map((code) => {
            const [Icon, gem] = TILES[code];
            const on = code === category;
            return (
              <Link key={code} href={href({ categorie: on ? "" : code })} aria-current={on ? "true" : undefined} className="w-20 shrink-0 text-center text-xs leading-tight">
                <span className={`mx-auto mb-1 grid size-14 place-items-center rounded-2xl border ${GEMS[gem]} ${on ? "ring-2 ring-accent" : ""}`}>
                  <Icon className="size-6" strokeWidth={1.6} aria-hidden />
                </span>
                {MARKET_CATEGORIES[code]}
              </Link>
            );
          })}
        </nav>
      )}
      {view === "revente" && <p className="px-1 text-sm text-muted">Des fournisseurs qui acceptent la revente : ajoutez leur produit à votre boutique, à votre prix. Ils expédient à votre client.</p>}
      {inShops && shops.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shops.map((shop) => (
            <li key={shop.id}>
              <Link href={`/pages/${shop.id}?vue=boutique`} className="sheet flex h-full items-center gap-3 p-4 hover:border-accent">
                <Avatar person={pagePerson(shop)} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{shop.name}</span>
                  {shop.bio && (
                    <span dir="auto" className="line-clamp-2 text-sm text-muted">
                      {shop.bio}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-sm text-muted">
                    <MapPin className="size-4 shrink-0" aria-hidden />
                    {shop.city}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && <ListingGrid items={items} />}
      {items.length + shops.length === 0 && (
        <div className="sheet">
          <EmptyState title={inShops ? "Aucune boutique trouvée" : filtered ? "Aucune annonce trouvée" : "Aucune annonce pour l'instant"}>
            {filtered ? "Essayez un autre mot, une autre catégorie ou tous les pays." : inShops ? "Ouvrez la première avec « Ma boutique »." : "Soyez la première personne à vendre ici."}
          </EmptyState>
          {!inShops && filtered && (
            <p className="pb-6 text-center">
              <Link href={`/marche/devis/nouveau${query ? `?titre=${encodeURIComponent(query)}` : ""}`} className={buttonClass("line")}>
                Demander un devis aux boutiques
              </Link>
            </p>
          )}
        </div>
      )}
      {next && (
        <p className="text-center">
          <Link href={href({ avant: next.at, suite: next.id })} className={buttonClass("line")}>
            Annonces suivantes
          </Link>
        </p>
      )}
    </div>
  );
}
