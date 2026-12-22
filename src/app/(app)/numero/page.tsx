import { FindByPhone, MyPhone } from "@/components/contacts/phone-forms";
import { SITE_URL } from "@/lib/env";
import { readablePhone } from "@/lib/phone";
import { getInviteCode, getMyPhone } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Trouver par numéro" };

export default async function PhonePage() {
  const me = await requireMember();
  const [code, phone] = await Promise.all([getInviteCode(me.id), getMyPhone(me.id)]);
  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <h1 className="font-display text-2xl font-light">Trouver par numéro</h1>
        <p className="text-muted">Écrivez le numéro d&apos;une personne que vous connaissez pour discuter avec elle.</p>
      </div>
      <section className="sheet p-4 sm:p-6">
        <FindByPhone invite={`${SITE_URL}/inscription?invitation=${code}`} />
      </section>
      <section className="sheet space-y-4 p-4 sm:p-6">
        <h2 className="font-display text-xl">Se faire trouver</h2>
        <p className="text-muted">
          Ajoutez votre numéro, si vous le voulez. Seuls les membres qui le connaissent déjà en entier pourront vous trouver. Il ne s&apos;affiche jamais
          sur votre profil. Réservé aux personnes de 18 ans ou plus.
        </p>
        <MyPhone current={phone ? readablePhone(phone) : ""} />
      </section>
    </div>
  );
}
