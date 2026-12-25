import { Clock, MapPin, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/market/json-ld";
import { Avatar } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { PUBLIC_URL } from "@/lib/env";
import { countryName } from "@/lib/locale";
import { moneyLabel, unitPrice } from "@/lib/market";
import { postImageUrl, profileImageUrl } from "@/lib/media";
import { pagePerson } from "@/lib/pages";
import type { WebShop } from "@/lib/types";
import { excerpt, getWebShop } from "@/lib/web";

type Props = { params: Promise<{ id: string }> };
const place = (shop: WebShop) => [shop.city, shop.country && countryName(shop.country)].filter(Boolean).join(", ");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shop = await getWebShop((await params).id);
  if (!shop) return { title: "Boutique introuvable" };
  const title = `${shop.name}, boutique à ${shop.city}`;
  const description = excerpt(shop.bio || `Les produits de ${shop.name}, ${place(shop)}.`);
  const image = shop.avatar_path ? profileImageUrl(shop.avatar_path) : shop.products[0]?.photos[0] ? postImageUrl(shop.products[0].photos[0].path) : "/icons/velora-512.png";
  return { title, description, openGraph: { siteName: "VELORA", locale: "fr_FR", type: "website", title, description, images: image } };
}

export default async function PublicShopPage({ params }: Props) {
  const shop = await getWebShop((await params).id);
  if (!shop) notFound();
  return (
    <>
      <JsonLd
        data={{
          "@type": "Store",
          name: shop.name,
          url: `${PUBLIC_URL}/boutique/${shop.id}`,
          ...(shop.bio && { description: shop.bio }),
          ...(shop.avatar_path && { image: profileImageUrl(shop.avatar_path) }),
          address: { "@type": "PostalAddress", addressLocality: shop.city, ...(shop.address && { streetAddress: shop.address }), ...(shop.country && { addressCountry: shop.country }) },
        }}
      />
      <section className="sheet space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <Avatar person={pagePerson(shop)} />
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl">{shop.name}</h1>
            <p className="text-muted">{place(shop)}</p>
          </div>
        </div>
        {shop.bio && (
          <p dir="auto" className="whitespace-pre-wrap break-words">
            {shop.bio}
          </p>
        )}
        <ul className="space-y-2">
          {([[MapPin, shop.address], [Clock, shop.hours], [Truck, shop.delivery]] as const).map(
            ([Icon, text]) =>
              text && (
                <li key={text} className="flex gap-3">
                  <Icon className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
                  <span dir="auto" className="min-w-0 whitespace-pre-wrap break-words">
                    {text}
                  </span>
                </li>
              ),
          )}
        </ul>
        <Link href={`/pages/${shop.id}?vue=boutique`} className={buttonClass()}>
          Contacter la boutique sur VELORA
        </Link>
      </section>
      {shop.products.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shop.products.map((p) => (
            <li key={p.id}>
              <Link href={`/produit/${p.id}`} className="sheet block h-full overflow-hidden hover:border-accent">
                {p.photos[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={postImageUrl(p.photos[0].path)} alt="" loading="lazy" decoding="async" className="aspect-square w-full bg-raised object-cover" />
                )}
                <span className="block space-y-0.5 p-3">
                  <span className="block font-semibold text-accent">
                    {p.tiers.length > 0 && <span className="text-sm font-normal text-muted">dès </span>}
                    {moneyLabel(unitPrice(p, Infinity), p.currency)}
                  </span>
                  <span dir="auto" className="line-clamp-2 break-words leading-snug">
                    {p.title}
                  </span>
                  {p.stock === 0 && <span className="block text-sm text-danger">Stock épuisé</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="sheet">
          <EmptyState title="Aucun produit pour le moment" />
        </div>
      )}
    </>
  );
}
