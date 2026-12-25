import { MapPin, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/market/json-ld";
import { buttonClass } from "@/components/ui/button-class";
import { PUBLIC_URL } from "@/lib/env";
import { countryName } from "@/lib/locale";
import { CONDITIONS, MARKET_CATEGORIES, moneyLabel } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import { excerpt, getWebProduct } from "@/lib/web";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getWebProduct((await params).id);
  if (!product) return { title: "Produit introuvable" };
  const title = `${product.title} à ${product.city}`;
  const description = excerpt(`${moneyLabel(product.price, product.currency)}, chez ${product.shop.name}. ${product.description}`);
  return {
    title,
    description,
    openGraph: { siteName: "VELORA", locale: "fr_FR", type: "website", title, description, images: product.photos[0] ? postImageUrl(product.photos[0].path) : "/icons/velora-512.png" },
  };
}

export default async function PublicProductPage({ params }: Props) {
  const product = await getWebProduct((await params).id);
  if (!product) notFound();
  const { shop } = product;
  return (
    <article className="sheet overflow-hidden">
      <JsonLd
        data={{
          "@type": "Product",
          name: product.title,
          description: product.description || product.title,
          image: product.photos.map((p) => `${PUBLIC_URL}${postImageUrl(p.path)}`),
          category: MARKET_CATEGORIES[product.category],
          offers: {
            "@type": "Offer",
            url: `${PUBLIC_URL}/produit/${product.id}`,
            price: product.price,
            priceCurrency: product.currency,
            availability: `https://schema.org/${product.stock === 0 ? "OutOfStock" : "InStock"}`,
            ...(product.condition && { itemCondition: `https://schema.org/${product.condition === "new" ? "NewCondition" : "UsedCondition"}` }),
            seller: { "@type": "Organization", name: shop.name },
          },
        }}
      />
      <ul className="flex snap-x snap-mandatory overflow-x-auto" aria-label="Photos">
        {product.photos.map((m, i) => (
          <li key={m.path} className={`shrink-0 snap-center ${product.photos.length > 1 ? "w-11/12 pr-1" : "w-full"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={postImageUrl(m.path)} alt={`${product.title}, photo ${i + 1}`} width={m.width} height={m.height} className="aspect-square w-full bg-raised object-contain" />
          </li>
        ))}
      </ul>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="space-y-1">
          <p className="font-display text-2xl text-accent">{moneyLabel(product.price, product.currency)}</p>
          <h1 dir="auto" className="break-words text-xl font-semibold">
            {product.title}
          </h1>
          <p className="flex items-center gap-1 text-muted">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {product.city}, {countryName(product.country)}
          </p>
          <p className="text-sm text-muted">
            {[
              MARKET_CATEGORIES[product.category],
              product.condition && CONDITIONS[product.condition],
              product.min_quantity > 1 && `Minimum : ${product.min_quantity}`,
              product.stock === 0 && "Stock épuisé",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {product.tiers.map((t) => (
            <p key={t.quantity} className="text-sm">
              À partir de {t.quantity} : {moneyLabel(t.price, product.currency)} la pièce
            </p>
          ))}
        </div>
        <div className="space-y-2">
          <Link href={`/marche/${product.id}`} className={buttonClass("gold", "w-full")}>
            Commander ou écrire au vendeur
          </Link>
          <p className="text-center text-sm text-muted">Il faut un compte VELORA, gratuit et réservé aux adultes pour le Marché.</p>
        </div>
        {product.description && (
          <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
            {product.description}
          </p>
        )}
        <Link href={`/boutique/${shop.id}`} className={buttonClass("line", "w-full")}>
          <Store className="size-5" aria-hidden />
          <span className="truncate">Boutique {shop.name}</span>
        </Link>
        {shop.delivery && (
          <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-muted">
            {shop.delivery}
          </p>
        )}
      </div>
    </article>
  );
}
