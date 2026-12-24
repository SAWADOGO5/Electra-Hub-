import Link from "next/link";
import { z } from "zod";
import { CancelAdButton, SponsorForm } from "@/components/promotion/forms";
import { PaymentForm } from "@/components/promotion/payment";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countries, countryName, formatCount } from "@/lib/locale";
import { adStatusLabel, daysLabel, isOpenAd, priceLabel } from "@/lib/promotion";
import { getAdPrices, getFreeDays, getMyAds, getPaymentDetails, getPost } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Publicités" };

export default async function PromotePage({ searchParams }: { searchParams: Promise<{ publication?: string | string[] }> }) {
  const me = await requireMember();
  const id = z.uuid().safeParse((await searchParams).publication);
  const [store, ads, prices, freeDays, candidate] = await Promise.all([isStoreApp(), getMyAds(), getAdPrices(), getFreeDays(), id.success ? getPost(id.data) : null]);
  // Application Play Store : seuls les jours offerts servent, sans prix ni paiement.
  const freeOnly = store && prices !== null;
  const inReview = new Set(ads.filter((ad) => ad.payments.some((p) => p.status === "submitted")).map((ad) => ad.id));
  const toPay = store ? [] : ads.filter((ad) => ad.status === "awaiting_payment" && !inReview.has(ad.id));
  const details = new Map(await Promise.all(toPay.map(async (ad) => [ad.id, await getPaymentDetails(ad.id)] as const)));
  const post = candidate?.author.id === me.id ? candidate : null;
  const running = post && ads.some((ad) => ad.post_id === post.id && isOpenAd(ad.status, ad.ends_at));
  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <h1 className="font-display text-2xl font-light">Publicités</h1>
        <p className="text-muted">
          Montrez une publication à plus de monde. Chaque demande est validée par une personne, puis affichée avec la mention « Sponsorisé ».
          {" "}
          {freeOnly ? "Ici, une publicité se fait avec vos jours offerts." : prices ? "Vous payez tout de suite, par Mobile Money. En cas de refus, vous êtes remboursé." : "C'est gratuit pendant la phase d'essai."}
        </p>
        <p>
          <Link href="/parrainage" className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
            {freeDays > 0 ? `Jours offerts : ${freeDays}. En gagner d'autres` : "Invitez des amis et gagnez des jours de publicité"}
          </Link>
        </p>
      </div>

      {post && !running && (
        <section className="sheet space-y-5 p-4 sm:p-6">
          <h2 className="font-display text-xl">Booster cette publication</h2>
          <p dir="auto" className="line-clamp-3 break-words border-l-2 border-accent pl-3 text-muted">
            {post.body || "Publication avec photo"}
          </p>
          {post.visibility === "public" && (post.page || !me.is_private) && !post.removed_at ? (
            freeOnly && !freeDays ? (
              <p>Vous n&apos;avez pas de jour offert. Invitez un ami pour en gagner.</p>
            ) : (
              <SponsorForm postId={post.id} countries={countries()} prices={freeOnly ? null : prices} freeDays={freeDays} freeOnly={freeOnly} />
            )
          ) : (
            <div className="space-y-3">
              <p>Seule une publication visible par tout le monde, sur un compte public, peut être boostée.</p>
              {!post.removed_at && (
                <Link href={me.is_private ? "/parametres/confidentialite" : `/publication/${post.id}/modifier`} className={buttonClass("line")}>
                  {me.is_private ? "Ouvrir les réglages de confidentialité" : "Changer qui peut la voir"}
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {ads.length > 0 ? (
        <section className="sheet p-4 sm:p-5">
          <h2 className="font-display text-xl">Mes publicités</h2>
          <ul className="divide-y divide-line">
            {ads.map((ad) => (
              <li key={ad.id} className="space-y-2 py-4">
                <Link href={`/publication/${ad.post_id}`} dir="auto" className="line-clamp-2 break-words font-semibold">
                  {ad.post?.body || "Publication avec photo"}
                </Link>
                <p className="text-sm text-muted">
                  {!store && inReview.has(ad.id) ? "Paiement en cours de vérification" : store && ad.status === "awaiting_payment" ? "En attente" : adStatusLabel(ad.status, ad.ends_at)} · {daysLabel(ad.days)} · {ad.country ? countryName(ad.country) : "Tous les pays"}
                  {!store && ad.amount && ` · ${priceLabel(ad.amount)}`}
                  {!store && ad.payments.some((p) => p.status === "to_refund") && " · Remboursement à venir"}
                  {!store && ad.payments.some((p) => p.status === "refunded") && " · Remboursée"}
                </p>
                {ad.note && <p className="text-sm">Réponse : {ad.note}</p>}
                {ad.reach > 0 && (
                  <p>
                    Vue par <strong>{formatCount(ad.reach)}</strong> personne{ad.reach > 1 && "s"}
                  </p>
                )}
                {details.get(ad.id) && <PaymentForm userId={me.id} targetId={ad.id} amount={ad.amount!} details={details.get(ad.id)!} />}
                {isOpenAd(ad.status, ad.ends_at) && !inReview.has(ad.id) && (
                  <CancelAdButton id={ad.id} pendingRequest={ad.status !== "active"} paid={ad.amount !== null} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        !post && (
          <div className="sheet">
            <EmptyState
              title="Aucune publicité"
              action={
                <Link href={`/u/${me.username}`} className={buttonClass()}>
                  Choisir une publication
                </Link>
              }
            >
              Touchez les trois points sur une de vos publications, puis « Booster la publication ».
            </EmptyState>
          </div>
        )
      )}
    </div>
  );
}
