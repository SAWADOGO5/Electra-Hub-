import Link from "next/link";
import { notFound } from "next/navigation";
import { StopButton } from "@/components/moderation/request-decision";
import { PaymentSettingsForm } from "@/components/moderation/payment-settings";
import { timeAgo } from "@/lib/locale";
import { paymentProofUrl } from "@/lib/media";
import { OPERATORS, PAYMENT_STATUS, phoneLabel, priceLabel } from "@/lib/promotion";
import { getPaymentSettings } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Paiements" };

export default async function PaymentSettingsPage() {
  const me = await requireMember();
  if (me.role !== "admin") notFound();
  const settings = await getPaymentSettings();
  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <Link href="/moderation?vue=publicites" className="inline-flex min-h-11 items-center text-accent">
          Retour aux publicités
        </Link>
        <h1 className="font-display text-2xl font-light">Paiements</h1>
        <p className="text-muted">
          {settings.enabled ? "Les publicités sont payantes." : "Les publicités sont gratuites tant que vous n'activez pas le paiement."}{" "}
          {settings.badge_price ? `Le badge coûte ${priceLabel(settings.badge_price)} pour un an.` : "Les demandes de badge sont fermées : indiquez un prix pour les ouvrir."}{" "}
          {settings.shop_month && settings.shop_year ? `Une boutique coûte ${priceLabel(settings.shop_month)} par mois ou ${priceLabel(settings.shop_year)} par an, après un mois gratuit.` : "L'ouverture de boutiques est fermée : indiquez les prix pour l'ouvrir."}
        </p>
      </div>
      <section className="sheet space-y-5 p-4 sm:p-6">
        <div className="space-y-2 text-sm text-muted">
          <p>
            Vos numéros sont montrés seulement au membre qui a une publicité, un badge ou une boutique à payer. N&apos;écrivez jamais de code secret ici.
          </p>
          <p>
            Avant d&apos;activer : confirmez auprès de l&apos;opérateur que votre compte peut recevoir des paiements de clients, et passez
            l&apos;hébergement Vercel à une offre commerciale.
          </p>
        </div>
        <PaymentSettingsForm settings={settings} />
      </section>
      {settings.payments.length > 0 && (
        <section className="sheet p-4 sm:p-5">
          <h2 className="font-display text-xl">Historique</h2>
          <ul className="divide-y divide-line">
            {settings.payments.map((p) => (
              <li key={p.id} className="space-y-0.5 py-3">
                <p className="font-semibold">
                  {priceLabel(p.amount)} · {PAYMENT_STATUS[p.status]}{p.badge && " · Badge"}{p.shop && " · Boutique"}
                </p>
                <p className="break-all text-sm text-muted">
                  {OPERATORS[p.operator]} · {p.reference}
                </p>
                <p className="text-sm text-muted">
                  {p.username ? `@${p.username}` : "Compte supprimé"} · {timeAgo(p.created_at)}
                </p>
                {p.phone && (
                  <p className="break-words text-sm text-muted">
                    {p.first_name} {p.last_name} · {phoneLabel(p.phone)}
                  </p>
                )}
                {p.proof && (
                  <a href={paymentProofUrl(p.proof)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
                    Voir la capture
                  </a>
                )}
                {p.status === "to_refund" && (
                  <div className="space-y-2">
                    <p className="text-sm">
                      Renvoyez <strong>{priceLabel(p.amount)}</strong>{p.phone && <> au <strong className="select-all whitespace-nowrap">{phoneLabel(p.phone)}</strong></>} si vous avez reçu cet argent.
                    </p>
                    <StopButton target="refund" id={p.id} name={p.username ? `@${p.username}` : "ce membre"} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
