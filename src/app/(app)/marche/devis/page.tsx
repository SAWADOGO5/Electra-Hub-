import { MapPin, Plus, Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countries, COUNTRY_CODES, countryName, timeAgo } from "@/lib/locale";
import { MARKET_CATEGORIES, moneyLabel, quotesLabel, REQUEST_STATUS } from "@/lib/market";
import { getQuoteRequests, type QuoteView } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema, marketCategorySchema } from "@/lib/validation";

export const metadata = { title: "Demandes de devis" };

const TABS = { "": ["open", "Demandes"], miennes: ["mine", "Mes demandes"], envoyes: ["sent", "Mes devis"] } as const satisfies Record<string, readonly [QuoteView, string]>;
type Tab = keyof typeof TABS;
const EMPTY: Record<Tab, [string, string]> = {
  "": ["Aucune demande pour l'instant", "Dites ce que vous cherchez avec « Demander un devis »."],
  miennes: ["Aucune demande", "Touchez « Demander un devis » : les boutiques vous répondent avec leur prix."],
  envoyes: ["Aucun devis envoyé", "Ouvrez une demande et envoyez votre prix. Il faut une boutique ouverte."],
};

export default async function QuotesPage({ searchParams }: { searchParams: Promise<Partial<Record<"vue" | "q" | "categorie" | "pays" | "avant", string | string[]>>> }) {
  await requireMember();
  const params = await searchParams;
  const tab: Tab = typeof params.vue === "string" && params.vue in TABS ? (params.vue as Tab) : "";
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const category = marketCategorySchema.safeParse(params.categorie).data ?? null;
  const country = COUNTRY_CODES.find((c) => c === params.pays) ?? null;
  const before = cursorSchema.shape.at.safeParse(params.avant).data ?? null;
  const requests = await getQuoteRequests(TABS[tab][0], tab ? { before } : { query, category, country, before });
  const filtered = Boolean(query || category || country || before);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h1 className="font-display text-2xl font-light">Demandes de devis</h1>
        <Link href="/marche/devis/nouveau" className={buttonClass()}>
          <Plus className="size-5" aria-hidden />
          Demander un devis
        </Link>
      </div>
      <nav aria-label="Devis" className="flex gap-5 overflow-x-auto px-1 [&>a]:shrink-0">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link key={key} href={key ? `/marche/devis?vue=${key}` : "/marche/devis"} aria-current={key === tab ? "page" : undefined} className={`min-h-11 border-b-2 py-2 ${key === tab ? "border-gold text-ivory" : "border-transparent text-muted"}`}>
            {TABS[key][1]}
          </Link>
        ))}
      </nav>
      {!tab && (
        <Form action="/marche/devis" role="search" className="space-y-2">
          <div className="flex gap-2">
            <input key={query} name="q" type="search" aria-label="Produit ou ville" placeholder="Produit ou ville" defaultValue={query} maxLength={80} className="field" />
            <SubmitButton aria-label="Rechercher">
              <Search className="size-5" aria-hidden />
            </SubmitButton>
          </div>
          <div className="grid grid-cols-2 gap-2 [&>select]:min-h-11 [&>select]:min-w-0 [&>select]:rounded-full [&>select]:border [&>select]:border-line [&>select]:bg-surface [&>select]:px-4">
            <select name="categorie" aria-label="Catégorie" defaultValue={category ?? ""}>
              <option value="">Toutes catégories</option>
              {Object.entries(MARKET_CATEGORIES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
            <select name="pays" aria-label="Pays" defaultValue={country ?? ""}>
              <option value="">Tous les pays</option>
              {countries().map(({ code, label }) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </Form>
      )}
      {requests.length === 0 && (
        <div className="sheet">
          <EmptyState title={!tab && filtered ? "Aucune demande trouvée" : EMPTY[tab][0]}>{!tab && filtered ? "Essayez un autre mot, une autre catégorie ou tous les pays." : EMPTY[tab][1]}</EmptyState>
        </div>
      )}
      <ul className="space-y-3">
        {requests.map((r) => (
          <li key={r.id}>
            <Link href={`/marche/devis/${r.id}`} className="sheet block space-y-1 p-4 hover:border-accent">
              <span dir="auto" className="block break-words font-semibold">
                {r.title}
              </span>
              <span className="block text-sm text-muted">
                {MARKET_CATEGORIES[r.category]} · quantité : {r.quantity}
                {r.budget !== null && ` · budget : ${moneyLabel(r.budget, r.currency)}`}
              </span>
              <span className="flex items-center gap-1 text-sm text-muted">
                <MapPin className="size-4 shrink-0" aria-hidden />
                {r.city}, {countryName(r.country)} · {timeAgo(r.created_at)}
              </span>
              {tab === "miennes" && (
                <span className="block text-sm font-semibold text-accent">
                  {REQUEST_STATUS[r.status]} · {quotesLabel(r.quotes.length)}
                </span>
              )}
              {r.quotes[0] && tab !== "miennes" && (
                <span className="block text-sm font-semibold text-accent">
                  Mon devis : {moneyLabel(r.quotes[0].price * r.quantity, r.currency)}
                  {r.quotes[0].ordered ? " · Accepté" : r.status !== "open" && " · Demande fermée"}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {requests.length === 20 && (
        <p className="text-center">
          <Link
            href={`/marche/devis?${new URLSearchParams(Object.entries({ vue: tab, q: query, categorie: category ?? "", pays: country ?? "", avant: requests.at(-1)!.created_at }).filter(([, v]) => v))}`}
            className={buttonClass("line")}
          >
            Demandes suivantes
          </Link>
        </p>
      )}
    </div>
  );
}
