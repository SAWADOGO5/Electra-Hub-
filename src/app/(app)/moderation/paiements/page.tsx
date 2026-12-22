import Link from "next/link";
import { notFound } from "next/navigation";
import { PaymentSettingsForm } from "@/components/moderation/payment-settings";
import { timeAgo } from "@/lib/locale";
import { OPERATORS, PAYMENT_STATUS, priceLabel } from "@/lib/promotion";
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
          {settings.enabled ? "Les publicités sont payantes." : "Les publicités sont gratuites tant que vous n'activez pas le paiement."}
        </p>
      </div>
      <section className="sheet space-y-5 p-4 sm:p-6">
        <div className="space-y-2 text-sm text-muted">
          <p>
            Vos numéros sont montrés seulement au membre dont vous avez accepté la publicité. N&apos;écrivez jamais de code secret ici.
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
                  {priceLabel(p.amount)} · {PAYMENT_STATUS[p.status]}
                </p>
                <p className="break-all text-sm text-muted">
                  {OPERATORS[p.operator]} · {p.reference}
                </p>
                <p className="text-sm text-muted">
                  {p.username ? `@${p.username}` : "Compte supprimé"} · {timeAgo(p.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
