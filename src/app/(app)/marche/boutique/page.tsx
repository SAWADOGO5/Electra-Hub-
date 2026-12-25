import { Package, Plus, Store } from "lucide-react";
import Link from "next/link";
import { ListingGrid } from "@/components/market/listing-grid";
import { OpenShopForm, PlanButtons, ShopForm } from "@/components/market/shop-actions";
import { PaymentForm } from "@/components/promotion/payment";
import { ShareInvite } from "@/components/profile/share-invite";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { SITE_URL } from "@/lib/env";
import { countries } from "@/lib/locale";
import { PLANS, type Plan } from "@/lib/market";
import { priceLabel } from "@/lib/promotion";
import { countNewOrders, getListings, getMyPages, getMyShop, getMySubscription, getPaymentDetails, getShopPrices, isShopOpen } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Ma boutique" };

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function MyShopPage() {
  const me = await requireMember();
  const [store, shop, prices, { due, current }] = await Promise.all([isStoreApp(), getMyShop(me.id), getShopPrices(), getMySubscription(me.id)]);
  const isAdmin = me.role === "admin";
  const title = <h1 className="px-1 font-display text-2xl font-light">Ma boutique</h1>;

  if (!shop) {
    const pages = await getMyPages(me.id);
    return (
      <div className="space-y-4">
        {title}
        <section className="sheet space-y-5 p-4 sm:p-6">
          <Store className="size-12 text-accent" strokeWidth={1.5} aria-hidden />
          <div className="space-y-2">
            <h2 className="font-display text-xl">Vendez vos produits, vos services et vos compétences</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Une vitrine à votre nom, avec le logo, la ville, les horaires et la livraison.</li>
              <li>Un panier et des commandes suivies, de la demande à la réception.</li>
              <li>La vente en gros : quantité minimale et prix qui baisse par quantité.</li>
              <li>La revente : reprenez le produit d&apos;un fournisseur, qui expédie à votre client.</li>
            </ul>
          </div>
          {store ? (
            <p className="text-muted">L&apos;ouverture d&apos;une boutique n&apos;est pas disponible dans cette version de l&apos;application.</p>
          ) : !prices && !isAdmin ? (
            <p className="text-muted">L&apos;ouverture de boutiques n&apos;est pas encore disponible.</p>
          ) : (
            <>
              {prices && !isAdmin && (
                <p className="rounded-xl border border-line bg-raised p-4">
                  {!current && <strong className="block text-lg">Le premier mois est gratuit.</strong>}
                  {!current && "Ensuite : "}
                  {priceLabel(prices.month)} par mois, ou {priceLabel(prices.year)} par an. Rien n&apos;est prélevé automatiquement. Les petites annonces, les pages et les achats
                  restent gratuits.
                </p>
              )}
              <OpenShopForm pages={pages.filter((p) => !p.removed_at)} country={me.country ?? "BF"} countries={countries()} />
            </>
          )}
        </section>
      </div>
    );
  }

  const inReview = due?.payments.some((p) => p.status === "submitted") ?? false;
  const [open, orders, { items, next }, details] = await Promise.all([
    isShopOpen(me.id),
    countNewOrders(me.id),
    getListings({ seller: me.id, page: shop.id }, null),
    due && !inReview && !store ? getPaymentDetails(due.id) : null,
  ]);
  return (
    <div className="space-y-4">
      {title}
      <section className="sheet space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="break-words font-display text-xl">{shop.name}</h2>
          {shop.removed_at ? (
            <p className="text-danger">Boutique retirée par la modération.</p>
          ) : open ? (
            <p className="text-muted">
              {isAdmin
                ? "Ouverte. Vous êtes administrateur : rien à payer."
                : store
                  ? "Ouverte."
                  : `Ouverte jusqu'au ${dateLabel(current!.ends_at!)}${current!.plan === "trial" ? " (mois gratuit)" : ""}.`}
            </p>
          ) : (
            <p className="text-danger">Fermée : vos produits sont gardés, mais les clients ne les voient plus.</p>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {open && !shop.removed_at && (
            <Link href="/marche/vendre?boutique=1" className={buttonClass()}>
              <Plus className="size-5" aria-hidden />
              Ajouter un produit
            </Link>
          )}
          <Link href="/marche/commandes?vue=ventes" className={buttonClass("line")}>
            <Package className="size-5" aria-hidden />
            Commandes reçues{orders > 0 && ` (${orders})`}
          </Link>
          <Link href={`/pages/${shop.id}?vue=boutique`} className={buttonClass("line")}>
            Voir ma boutique
          </Link>
          <Link href={`/pages/${shop.id}/modifier`} className={buttonClass("line")}>
            Nom, logo et couverture
          </Link>
          {open && (
            <Link href="/marche?vue=revente" className={buttonClass("line")}>
              Trouver un fournisseur
            </Link>
          )}
        </div>
      </section>

      {open && !shop.removed_at && (
        <section className="sheet space-y-3 p-4 sm:p-5">
          <h2 className="font-display text-xl">Ma boutique sur Internet</h2>
          {shop.on_web ? (
            <>
              <p className="text-muted">Tout le monde peut ouvrir ce lien, même sans compte. Envoyez-le à vos clients. Google choisit seul quand il affiche une page.</p>
              <ShareInvite url={`${SITE_URL}/boutique/${shop.id}`} label="Lien public de ma boutique" text={`Ma boutique ${shop.name}, sur VELORA :`} send="Envoyer par WhatsApp" />
              <Link href={`/boutique/${shop.id}`} className={buttonClass("line")}>
                Voir la page publique
              </Link>
            </>
          ) : (
            <p className="text-muted">Seuls les membres de VELORA voient votre boutique. Pour que Google puisse la trouver, cochez « Visible sur Google » plus bas, puis touchez « Enregistrer ».</p>
          )}
        </section>
      )}

      {items.length > 0 ? (
        <ListingGrid items={items} />
      ) : (
        <div className="sheet">
          <EmptyState title="Aucun produit">{open && "Touchez « Ajouter un produit » pour remplir votre boutique."}</EmptyState>
        </div>
      )}
      {next && (
        <p className="text-center">
          <Link href={`/pages/${shop.id}?${new URLSearchParams({ vue: "boutique", avant: next.at, suite: next.id })}`} className={buttonClass("line")}>
            Produits suivants
          </Link>
        </p>
      )}

      {!isAdmin && !store && (
        <section id="abonnement" className="sheet space-y-4 p-4 sm:p-5">
          <h2 className="font-display text-xl">Abonnement</h2>
          {inReview ? (
            <p>Votre paiement est en cours de vérification. Vous recevrez une notification avec la réponse.</p>
          ) : prices ? (
            <>
              <p className="text-muted">{open ? "Vous pouvez payer dès maintenant : la durée s'ajoute au temps restant." : "Choisissez une durée pour rouvrir votre boutique."} Rien n&apos;est prélevé automatiquement.</p>
              <PlanButtons prices={prices} chosen={(due?.plan as Plan | undefined) ?? null} />
              {due?.payments.some((p) => p.status === "rejected") && (
                <p className="rounded-xl border border-line px-4 py-3 text-sm">
                  Votre dernier paiement n&apos;a pas été retrouvé{due.note ? ` : ${due.note}` : "."} Vérifiez le numéro de transaction, puis renvoyez la preuve.
                </p>
              )}
              {due && details && (
                <>
                  <p>Abonnement choisi : {PLANS[due.plan as Plan]}.</p>
                  <PaymentForm key={due.id} userId={me.id} targetId={due.id} kind="shop" amount={due.amount!} details={details} />
                </>
              )}
            </>
          ) : (
            <p className="text-muted">Les abonnements ne sont pas disponibles pour le moment.</p>
          )}
        </section>
      )}

      <section className="sheet space-y-4 p-4 sm:p-5">
        <h2 className="font-display text-xl">Informations de la boutique</h2>
        <ShopForm shop={shop} />
      </section>
    </div>
  );
}
