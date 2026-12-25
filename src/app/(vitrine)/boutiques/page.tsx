import Link from "next/link";
import { Avatar } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countryName } from "@/lib/locale";
import { pagePerson } from "@/lib/pages";
import { getWebShops } from "@/lib/web";

export const metadata = {
  title: "Boutiques en ligne",
  description: "Les boutiques ouvertes sur VELORA, le réseau social né en Afrique : produits, services et vente en gros.",
};

export default async function ShopsPage() {
  const shops = await getWebShops();
  return (
    <>
      <h1 className="font-display text-3xl font-light">Boutiques sur VELORA</h1>
      {shops.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shops.map((shop) => (
            <li key={shop.id}>
              <Link href={`/boutique/${shop.id}`} className="sheet flex h-full items-center gap-3 p-4 hover:border-accent">
                <Avatar person={pagePerson(shop)} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{shop.name}</span>
                  {shop.bio && (
                    <span dir="auto" className="line-clamp-2 text-sm text-muted">
                      {shop.bio}
                    </span>
                  )}
                  <span className="block truncate text-sm text-muted">{[shop.city, shop.country && countryName(shop.country)].filter(Boolean).join(", ")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="sheet">
          <EmptyState title="Aucune boutique publique pour le moment">Les boutiques apparaissent ici quand leur vendeur choisit de les montrer sur Internet.</EmptyState>
        </div>
      )}
      <Link href="/marche/boutique" className={buttonClass("line")}>
        Ouvrir ma boutique
      </Link>
    </>
  );
}
