import { MapPin } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactForm, OwnerButtons } from "@/components/market/actions";
import { Safety } from "@/components/market/safety";
import { SellerScore } from "@/components/market/score";
import { ItemMenu } from "@/components/posts/post-menu";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { countryName, timeAgo } from "@/lib/locale";
import { CONDITIONS, MARKET_CATEGORIES, moneyLabel } from "@/lib/market";
import { postImageUrl } from "@/lib/media";
import { getListing, getSellerSummary } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Annonce" };

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, listing] = await Promise.all([requireMember(), params.then(({ id }) => getListing(id))]);
  if (!listing) notFound();
  const { seller } = listing;
  const isMine = seller.id === me.id;
  const summary = await getSellerSummary(seller.id);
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
            <p className="font-display text-2xl text-accent">{listing.sold_at ? "Vendu" : moneyLabel(listing.price, listing.currency)}</p>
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
          {isMine ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`/marche/${listing.id}/modifier`} className={buttonClass("line")}>
                Modifier
              </Link>
              <OwnerButtons id={listing.id} sold={Boolean(listing.sold_at)} />
            </div>
          ) : (
            <>
              {!listing.sold_at && (
                <>
                  <Safety />
                  <ContactForm listing={listing.id} />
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
