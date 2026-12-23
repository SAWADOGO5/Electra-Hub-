import { ReplyForm } from "@/components/market/actions";
import { Stars } from "@/components/market/score";
import { ItemMenu } from "@/components/posts/post-menu";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import type { Review } from "@/lib/types";

/** « mine » : ce sont les avis que j'ai reçus, je peux répondre. */
export function Reviews({ items, me, mine = false }: { items: Review[]; me: string; mine?: boolean }) {
  return (
    <section className="sheet space-y-1 p-4 sm:p-5">
      <h2 className="font-display text-xl">Avis des acheteurs</h2>
      <p className="text-sm text-muted">Donnés par des membres qui ont discuté avec ce vendeur sur VELORA. VELORA ne vérifie pas l&apos;achat.</p>
      {items.length === 0 && <p className="py-4">Pas encore d&apos;avis.</p>}
      <ul className="divide-y divide-line">
        {items.map((r) => (
          <li key={r.id} className="space-y-2 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar person={r.author} />
              <div className="min-w-0 flex-1">
                <PersonName person={r.author} />
                <p className="text-sm text-muted">{timeAgo(r.created_at)}</p>
              </div>
              {r.author.id !== me && <ItemMenu target="review_id" id={r.id} canReport />}
            </div>
            <p className="flex flex-wrap items-center gap-2">
              <Stars rating={r.rating} />
              {!r.received && <strong className="text-danger">Déclare avoir payé sans rien recevoir</strong>}
            </p>
            <p className="break-words text-sm text-muted">Annonce : {r.title}</p>
            {r.removed_at && <p className="text-sm text-danger">Retiré par la modération. Vous seul le voyez.</p>}
            {r.body && (
              <p dir="auto" className="whitespace-pre-wrap break-words">
                {r.body}
              </p>
            )}
            {r.reply ? (
              <div className="rounded-xl bg-raised p-3">
                <p className="text-sm font-semibold">Réponse du vendeur</p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {r.reply}
                </p>
              </div>
            ) : (
              mine && <ReplyForm id={r.id} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
