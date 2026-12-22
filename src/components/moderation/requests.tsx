import Link from "next/link";
import { PersonRow } from "@/components/profile/person-row";
import { EmptyState } from "@/components/ui/states";
import { countryName, formatCount, timeAgo } from "@/lib/locale";
import { postImageUrl } from "@/lib/media";
import { adStatusLabel, CATEGORIES, daysLabel } from "@/lib/promotion";
import type { AdminRequests } from "@/lib/types";
import { RequestDecision, StopButton } from "./request-decision";

/** Rend les adresses cliquables ; elles viennent d'un membre, d'où « noreferrer nofollow ». */
function WithLinks({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent underline underline-offset-4">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export function Verifications({ verifications, verified }: Pick<AdminRequests, "verifications" | "verified">) {
  return (
    <div className="space-y-6">
      {verifications.length === 0 && (
        <div className="sheet">
          <EmptyState title="Aucune demande de badge">Les demandes de vérification apparaîtront ici.</EmptyState>
        </div>
      )}
      <ul className="space-y-4">
        {verifications.map((r) => (
          <li key={r.id} className="sheet space-y-4 p-4 sm:p-5">
            <p className="text-sm text-muted">
              {CATEGORIES[r.category]} · demande : {timeAgo(r.created_at)} · inscription : {timeAgo(r.member_since)}
            </p>
            <ul className="-mx-4 -mt-3">
              <PersonRow person={r.person} />
            </ul>
            <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
              <WithLinks text={r.evidence} />
            </p>
            <p className="text-sm text-muted">
              Ouvrez les liens avec prudence. La page officielle doit mentionner ce compte VELORA, sinon quelqu&apos;un pourrait se faire passer pour elle.
            </p>
            <RequestDecision target="verification" id={r.id} name={`@${r.person.username}`} />
          </li>
        ))}
      </ul>
      {verified.length > 0 && (
        <section className="sheet py-4">
          <h2 className="px-4 font-display text-xl">Comptes vérifiés</h2>
          <ul className="divide-y divide-line">
            {verified.map((person) => (
              <PersonRow key={person.id} person={person}>
                <StopButton target="badge" id={person.id} name={`@${person.username}`} />
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function Ads({ ads }: Pick<AdminRequests, "ads">) {
  if (!ads.length) {
    return (
      <div className="sheet">
        <EmptyState title="Aucune publicité">Les demandes et les publicités en ligne apparaîtront ici.</EmptyState>
      </div>
    );
  }
  return (
    <ul className="space-y-4">
      {ads.map((ad) => (
        <li key={ad.id} className="sheet space-y-4 p-4 sm:p-5">
          <p className="text-sm text-muted">
            {adStatusLabel(ad.status, ad.ends_at)} · {daysLabel(ad.days)} · {ad.country ? countryName(ad.country) : "Tous les pays"}
          </p>
          <ul className="-mx-4 -mt-3">
            <PersonRow person={ad.person} />
          </ul>
          {ad.body && (
            <p dir="auto" className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed">
              {ad.body}
            </p>
          )}
          {ad.media.map((m) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={m.path} src={postImageUrl(m.path)} alt={m.alt || "Photo de la publicité"} width={m.width} height={m.height} loading="lazy" className="h-auto w-full rounded-xl bg-raised" />
          ))}
          <Link href={`/publication/${ad.post_id}`} className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
            Voir la publication
          </Link>
          {!ad.allowed && <p className="text-sm text-danger">Cette publication n&apos;est plus visible par tout le monde : elle n&apos;est pas affichée.</p>}
          {ad.status === "pending" ? (
            <RequestDecision target="ad" id={ad.id} name={`@${ad.person.username}`} canApprove={ad.allowed} />
          ) : (
            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <p>
                Vue par <strong>{formatCount(ad.reach)}</strong> personne{ad.reach > 1 && "s"}
              </p>
              <StopButton target="ad" id={ad.id} name={`@${ad.person.username}`} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
