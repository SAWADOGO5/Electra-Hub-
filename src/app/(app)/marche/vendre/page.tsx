import Link from "next/link";
import { redirect } from "next/navigation";
import { ListingForm } from "@/components/market/listing-form";
import { countries } from "@/lib/locale";
import { getMyShop, isShopOpen } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Vendre" };

export default async function SellPage({ searchParams }: { searchParams: Promise<{ boutique?: string }> }) {
  const me = await requireMember();
  const inShop = Boolean((await searchParams).boutique);
  const shop = await getMyShop(me.id);
  if (inShop && (!shop || shop.removed_at || !(await isShopOpen(me.id)))) redirect("/marche/boutique");
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">{inShop ? "Ajouter un produit ou un service" : "Vendre"}</h1>
      <section className="sheet space-y-5 p-4 sm:p-5">
        <p className="text-sm text-muted">
          {inShop ? `Dans votre boutique « ${shop!.name} ».` : "Une petite annonce est gratuite, à partir de 18 ans."} {inShop ? "Il est" : "Votre annonce est"} visible par tous les membres, même si votre compte est privé. Certains articles sont interdits :{" "}
          <Link href="/regles" className="text-accent underline underline-offset-4">
            voir les règles
          </Link>
          .
        </p>
        {shop && !inShop && (
          <Link href="/marche/vendre?boutique=1" className="block text-accent underline underline-offset-4">
            Ajouter plutôt un produit dans ma boutique
          </Link>
        )}
        <ListingForm me={me.id} country={(inShop && shop!.country) || (me.country ?? "BF")} countries={countries()} {...(inShop ? { shop: { id: shop!.id, city: shop!.city } } : {})} />
      </section>
    </div>
  );
}
