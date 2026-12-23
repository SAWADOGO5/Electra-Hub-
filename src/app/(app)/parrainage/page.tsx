import Link from "next/link";
import { PersonRow } from "@/components/profile/person-row";
import { ShareInvite } from "@/components/profile/share-invite";
import { buttonClass } from "@/components/ui/button-class";
import { SITE_URL } from "@/lib/env";
import { timeAgo } from "@/lib/locale";
import { daysLabel, priceLabel } from "@/lib/promotion";
import { getAdPrices, getFreeDays, getInviteCode, getReferrals } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Inviter des amis" };

export default async function ReferralPage() {
  const me = await requireMember();
  const [store, code, days, people, prices] = await Promise.all([isStoreApp(), getInviteCode(me.id), getFreeDays(), getReferrals(me.id), getAdPrices()]);
  const validated = people.filter((p) => p.validated_at).length;
  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <h1 className="font-display text-2xl font-light">Inviter des amis</h1>
        <p className="text-muted">Chaque ami qui s&apos;inscrit avec votre lien et publie pour la première fois vous rapporte 1 jour de publicité.</p>
      </div>

      <section className="sheet space-y-5 p-4 sm:p-6">
        <dl className="grid grid-cols-2 gap-3 text-center">
          <div className="flex flex-col-reverse rounded-2xl bg-raised p-4">
            <dt className="text-sm text-muted">Jours de publicité à utiliser</dt>
            <dd className="font-display text-4xl text-accent">{days}</dd>
          </div>
          <div className="flex flex-col-reverse rounded-2xl bg-raised p-4">
            <dt className="text-sm text-muted">Invitations réussies</dt>
            <dd className="font-display text-4xl">{validated}</dd>
          </div>
        </dl>
        <ShareInvite url={`${SITE_URL}/inscription?invitation=${code}`} />
      </section>

      <section className="sheet space-y-3 p-4 sm:p-6">
        <h2 className="font-display text-xl">Comment ça marche</h2>
        <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
          <li>Envoyez votre lien à une personne que vous connaissez.</li>
          <li>Elle crée son compte, puis publie pour tout le monde ou pour ses abonnés.</li>
          <li>
            Vous gagnez 1 jour de publicité{!store && prices?.[1] ? `, d'une valeur de ${priceLabel(prices[1])}` : ""}. Regroupez vos jours pour une publicité de 1, 3, 7,
            14 ou 30 jours.
          </li>
        </ol>
        <p className="text-sm text-muted">
          Les jours offerts ne sont pas de l&apos;argent : ils ne se retirent pas et ne se vendent pas. Maximum : 30 invitations récompensées en 30 jours.
          {!prices && " Les publicités sont gratuites en ce moment : vos jours sont gardés pour plus tard."}
        </p>
        <Link href="/promouvoir" className={buttonClass("line")}>
          Faire une publicité
        </Link>
      </section>

      {people.length > 0 && (
        <section className="sheet py-4">
          <h2 className="px-4 font-display text-xl">Vos invités</h2>
          <ul className="divide-y divide-line">
            {people.map(
              ({ person, validated_at, created_at }) =>
                person && (
                  <PersonRow key={person.id} person={person}>
                    <span className={`shrink-0 text-right text-sm ${validated_at ? "text-emerald" : "text-muted"}`}>
                      {validated_at ? `+ ${daysLabel(1)}` : "Pas encore publié"}
                      <span className="block text-muted">{timeAgo(created_at)}</span>
                    </span>
                  </PersonRow>
                ),
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
