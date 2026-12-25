import { CancelVerificationButton, VerificationForm } from "@/components/promotion/forms";
import { PaymentForm } from "@/components/promotion/payment";
import { VerifiedBadge } from "@/components/profile/avatar";
import { priceLabel } from "@/lib/promotion";
import { getBadgePrice, getMyVerification, getPaymentDetails } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Vérification" };

const DAY = 86_400_000;
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function VerificationPage() {
  const me = await requireMember();
  const [store, price, { last, paidUntil }] = await Promise.all([isStoreApp(), getBadgePrice(), getMyVerification()]);
  const now = new Date().getTime();
  const left = paidUntil ? new Date(paidUntil).getTime() - now : 0;
  const open = last?.status === "pending" || last?.status === "awaiting_payment" ? last : null;
  const inReview = open?.payments.some((p) => p.status === "submitted") ?? false;
  const details = open?.status === "awaiting_payment" && !inReview && !store ? await getPaymentDetails(open.id) : null;
  // Rien à payer : l'administrateur, ou une période déjà payée après un changement de nom.
  const free = me.role === "admin" || (!me.is_verified && left > 0);
  const canAsk = !open && !store && (!me.is_verified || (paidUntil !== null && left <= 30 * DAY));
  const refunded = last?.payments.some((p) => p.status === "refunded");
  const toRefund = last?.payments.some((p) => p.status === "to_refund");
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Vérification</h1>
      <section className="sheet space-y-5 p-4 sm:p-6">
        <VerifiedBadge className="size-14" />
        {me.is_verified ? (
          <>
            <h2 className="font-display text-xl">Votre compte est vérifié{paidUntil && left > 0 && ` jusqu'au ${dateLabel(paidUntil)}`}</h2>
            <p className="text-muted">
              Le badge apparaît à côté de votre nom. Il certifie ce nom : si vous changez votre nom ou votre nom d&apos;utilisateur, il disparaît et il
              faut refaire une demande.
              {paidUntil && !store && " Rien n'est prélevé automatiquement : vous pourrez le renouveler ici un mois avant la fin."}
            </p>
          </>
        ) : (
          <p>Le badge vert indique que nous avons vérifié qui se trouve derrière un compte. Il ne donne pas d&apos;autre avantage.</p>
        )}

        {open && (inReview || open.status === "pending") && (
          <>
            <h2 className="font-display text-xl">Demande en cours d&apos;examen</h2>
            <p className="text-muted">
              Une personne vérifie vos preuves{inReview && !store && " et votre paiement"}. Vous recevrez une notification avec la réponse.
            </p>
          </>
        )}
        {open && details && (
          <>
            <h2 className="font-display text-xl">Il reste à payer votre badge</h2>
            {open.payments.some((p) => p.status === "rejected") && (
              <p className="rounded-xl border border-line px-4 py-3 text-sm">
                Votre dernier paiement n&apos;a pas été retrouvé{open.note ? ` : ${open.note}` : "."} Vérifiez le numéro de transaction, puis renvoyez la preuve.
              </p>
            )}
            <PaymentForm userId={me.id} targetId={open.id} kind="badge" amount={open.amount!} details={details} />
            <CancelVerificationButton id={open.id} />
          </>
        )}

        {!open && !me.is_verified && last?.status === "refused" && (
          <p className="rounded-xl border border-line px-4 py-3 text-sm">
            Votre dernière demande a été refusée{last.note ? ` : ${last.note}` : "."} Vous pouvez en envoyer une nouvelle, avec d&apos;autres preuves.
            {!store && toRefund && " Votre argent va vous être renvoyé."}
            {!store && refunded && " Votre argent vous a été renvoyé."}
          </p>
        )}
        {canAsk &&
          (free || price ? (
            <>
              {free ? (
                <p>{paidUntil && left > 0 ? `Vous avez déjà payé jusqu'au ${dateLabel(paidUntil)} : cette nouvelle demande est gratuite.` : "Vous êtes administrateur : rien à payer."}</p>
              ) : (
                <div className="space-y-1">
                  <h2 className="font-display text-xl">{me.is_verified ? "Renouveler" : "Obtenir le badge"} : {priceLabel(price!)} pour un an</h2>
                  <p className="text-muted">
                    Payer ne suffit pas : une personne examine d&apos;abord vos preuves. Si la demande est refusée, l&apos;argent reçu vous est renvoyé. Rien
                    n&apos;est prélevé automatiquement. Seuls la publicité, le badge et l&apos;abonnement des boutiques sont payants.
                  </p>
                </div>
              )}
              <VerificationForm price={free ? null : price} last={last} />
            </>
          ) : (
            <p className="text-muted">Le badge est payant. Les demandes ne sont pas encore ouvertes.</p>
          ))}
        {store && !me.is_verified && !inReview && open?.status !== "pending" && <p className="text-muted">Les demandes de badge ne sont pas disponibles dans cette version de l&apos;application.</p>}
      </section>
    </div>
  );
}
