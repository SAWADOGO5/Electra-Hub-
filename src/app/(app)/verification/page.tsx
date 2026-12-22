import { BadgeCheck } from "lucide-react";
import { VerificationForm } from "@/components/promotion/forms";
import { getLastVerification } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Vérification" };

export default async function VerificationPage() {
  const me = await requireMember();
  const last = me.is_verified ? null : await getLastVerification();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Vérification</h1>
      <section className="sheet space-y-5 p-4 sm:p-6">
        <BadgeCheck className="size-10 text-accent" strokeWidth={1.4} aria-hidden />
        {me.is_verified ? (
          <>
            <h2 className="font-display text-xl">Votre compte est vérifié</h2>
            <p className="text-muted">
              Le badge apparaît à côté de votre nom. Il certifie ce nom : si vous changez votre nom ou votre nom d&apos;utilisateur, il disparaît et il
              faut refaire une demande.
            </p>
          </>
        ) : last?.status === "pending" ? (
          <>
            <h2 className="font-display text-xl">Demande en cours d&apos;examen</h2>
            <p className="text-muted">Une personne vérifie vos preuves. Vous recevrez une notification avec la réponse.</p>
          </>
        ) : (
          <>
            <p>
              Le badge doré indique que nous avons vérifié qui se trouve derrière un compte. Il est gratuit pendant la phase d&apos;essai et ne donne
              pas d&apos;autre avantage.
            </p>
            {last?.status === "refused" && (
              <p className="rounded-xl border border-line px-4 py-3 text-sm">
                Votre dernière demande a été refusée{last.note ? ` : ${last.note}` : "."} Vous pouvez en envoyer une nouvelle, avec d&apos;autres
                preuves.
              </p>
            )}
            <VerificationForm />
          </>
        )}
      </section>
    </div>
  );
}
