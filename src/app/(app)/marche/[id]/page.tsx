import { MapPin, Store } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactForm, OwnerButtons } from "@/components/market/actions";
import { AddToCart, ResellForm } from "@/components/market/shop-actions";
import { SaveListing } from "@/components/market/save-listing";
import { Safety } from "@/components/market/safety";
import { SellerScore } from "@/components/market/score";
import { ItemMenu } from "@/components/posts/post-menu";
import { ShareInvite } from "@/components/profile/share-invite";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { SITE_URL } from "@/lib/env";
import { countryName, timeAgo } from "@/lib/locale";
import { CONDITIONS, MARKET_CATEGORIES, moneyLabel } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import { countCart, getListing, getMyShop, getSellerSummary, isListingSaved, isShopOpen } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Annonce" };

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, listing] = await Promise.all([requireMember(), params.then(({ id }) => getListing(id))]);
  if (!listing) notFound();
  const { seller } = listing;
  const isMine = seller.id === me.id;
  const canResell = listing.resale && !isMine && !listing.sold_at;
  const [summary, inCart, myShop, saved, open] = await Promise.all([
    getSellerSummary(seller.id),
    listing.page && !isMine ? countCart() : 0,
    canResell ? getMyShop(me.id).then(async (shop) => (shop && !shop.removed_at && (await isShopOpen(me.id)) ? shop : null)) : null,
    isMine ? false : isListingSaved(listing.id),
    isMine && listing.page ? isShopOpen(me.id) : true,
  ]);
  const closed = !open;
  return (
    <div className="space-y-4">
      <Link href="/marche" className="inline-flex min-h-11 items-center px-1 text-gold">
        ← Marché
      </Link>
      <article className="sheet overflow-hidden">
        <ul className="flex snap-x snap-mandatory overflow-x-auto" aria-label="Photos">
          {listing.media.map((m, i) => (
            <li key={m.path} className={`shrink-0 snap-center ${listing.media.length > 1 ? "w-11/12 pr-1" : "w-full"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={postImageUrl(m.path)} alt={`${listing.title}, photo ${i + 1}`} width={m.width} height={m.height} className="aspect-square w-full bg-raised object-contain" />
            </li>
          ))}
        </ul>
        <div className="space-y-4 p-4 sm:p-5">
          {listing.pending && (
            <p role="status" className="rounded-xl border border-amber/40 bg-amber/10 p-3">
              <strong>Annonce en vérification.</strong> Un mot de votre texte peut désigner un produit interdit. L&apos;équipe la lira avant de la montrer aux
              autres membres.
            </p>
          )}
          {listing.removed_at && !listing.pending && <p className="text-danger">Annonce retirée par la modération. Vous seul la voyez.</p>}
          <div className="space-y-1">
            <p className="font-display text-2xl text-accent">{listing.sold_at ? (listing.page ? "En pause" : "Vendu") : moneyLabel(listing.price, listing.currency)}</p>
            <h1 dir="auto" className="break-words text-xl font-semibold">
              {listing.title}
            </h1>
            <p className="flex items-center gap-1 text-muted">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {listing.city}, {countryName(listing.country)}
            </p>
            <p className="text-sm text-muted">
              {[MARKET_CATEGORIES[listing.category], listing.condition && CONDITIONS[listing.condition], timeAgo(listing.created_at)].filter(Boolean).join(" · ")}
            </p>
          </div>
          {closed && <p className="text-danger">Votre boutique est fermée : vous seul voyez ce produit.</p>}
          {listing.page && (
            <div className="space-y-3">
              {listing.tiers.length > 0 && (
                <table className="w-full text-left">
                  <caption className="pb-1 text-left font-semibold">Prix par quantité</caption>
                  <tbody className="divide-y divide-line">
                    {[{ quantity: listing.min_quantity, price: listing.price }, ...listing.tiers].map((t) => (
                      <tr key={t.quantity}>
                        <th scope="row" className="py-2 font-normal">
                          À partir de {t.quantity}
                        </th>
                        <td className="py-2 text-right font-semibold">{moneyLabel(t.price, listing.currency)} la pièce</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="text-sm text-muted">
                {[listing.min_quantity > 1 && `Minimum : ${listing.min_quantity}`, listing.stock !== null && (listing.stock > 0 ? `En stock : ${listing.stock}` : "Stock épuisé")].filter(Boolean).join(" · ")}
              </p>
              {listing.source_id && <p className="text-sm text-muted">{isMine ? "Produit repris chez un fournisseur, qui l'expédie à votre client." : "Produit expédié par un fournisseur de cette boutique."}</p>}
              <Link href={`/pages/${listing.page.id}?vue=boutique`} className={buttonClass("line", "w-full")}>
                <Store className="size-5" aria-hidden />
                <span className="truncate">Boutique {listing.page.name}</span>
              </Link>
            </div>
          )}
          {listing.description && (
            <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
              {listing.description}
            </p>
          )}
          <Link href={`/marche/vendeur/${seller.username}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-accent">
            <Avatar person={seller} />
            <span className="min-w-0">
              <PersonName person={seller} />
              {summary && (
                <>
                  <SellerScore summary={summary} />
                  <span className="block text-sm text-muted">Sur VELORA depuis le {new Date(summary.since).toLocaleDateString("fr", { dateStyle: "long", timeZone: "UTC" })}</span>
                </>
              )}
            </span>
          </Link>
          {!isMine && <SaveListing id={listing.id} saved={saved} />}
          {listing.page?.on_web && open && !listing.sold_at && !listing.removed_at && (
            <details className="rounded-xl border border-line p-3">
              <summary className="min-h-8 cursor-pointer font-semibold">Partager ce produit</summary>
              <div className="pt-3">
                <ShareInvite url={`${SITE_URL}/produit/${listing.id}`} label="Lien public, lisible sans compte" text={`${listing.title}, sur VELORA :`} send="Envoyer par WhatsApp" />
              </div>
            </details>
          )}
          {isMine ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`/marche/${listing.id}/modifier`} className={buttonClass("line")}>
                Modifier
              </Link>
              <OwnerButtons id={listing.id} sold={Boolean(listing.sold_at)} product={Boolean(listing.page)} />
            </div>
          ) : (
            <>
              {!listing.sold_at && (
                <>
                  {listing.page && listing.stock !== 0 && <AddToCart listing={listing} inCart={inCart} />}
                  <Safety />
                  <ContactForm listing={listing.id} quiet={Boolean(listing.page)} />
                  {myShop && <ResellForm listing={listing.id} price={listing.price} currency={listing.currency} />}
                  {canResell && !myShop && <p className="text-sm text-muted">Ce vendeur accepte la revente : les membres qui ont une boutique ouverte peuvent reprendre ce produit.</p>}
                </>
              )}
              <div className="flex flex-wrap items-center justify-between border-t border-line pt-2 text-sm text-muted">
                Annonce suspecte ? Signalez-la.
                <ItemMenu target="listing_id" id={listing.id} canReport />
              </div>
            </>
          )}
        </div>
      </article>
    </div>
  );
}
