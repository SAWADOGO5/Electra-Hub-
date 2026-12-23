import { ReviewForm } from "@/components/market/actions";
import { Stars } from "@/components/market/score";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { getMarketContacts } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Donner un avis" };

export default async function MyReviewsPage() {
  await requireMember();
  const contacts = await getMarketContacts();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Donner un avis</h1>
      <p className="px-1 text-muted">Les vendeurs que vous avez contactés depuis une annonce. Votre avis reste possible même si le vendeur vous bloque ou supprime son annonce.</p>
      {contacts.length === 0 && (
        <div className="sheet">
          <EmptyState title="Aucun vendeur contacté">Ouvrez une annonce du Marché et touchez « Contacter le vendeur ».</EmptyState>
        </div>
      )}
      <ul className="space-y-4">
        {contacts.map((contact) => {
          const { seller, title, review } = contact;
          return (
            <li key={seller.id} className="sheet space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Avatar person={seller} />
                <div className="min-w-0">
                  <PersonName person={seller} />
                  <p className="break-words text-sm text-muted">
                    {title} · {timeAgo(contact.created_at)}
                  </p>
                </div>
              </div>
              {review && (
                <div className="space-y-1">
                  <Stars rating={review.rating} />
                  {!review.received && <p className="font-semibold text-danger">Payé, jamais reçu</p>}
                  {review.removed && <p className="text-sm text-danger">Retiré par la modération.</p>}
                  {review.body && (
                    <p dir="auto" className="whitespace-pre-wrap break-words">
                      {review.body}
                    </p>
                  )}
                  {review.reply && (
                    <p dir="auto" className="whitespace-pre-wrap break-words rounded-xl bg-raised p-3">
                      <strong className="block text-sm">Réponse du vendeur</strong>
                      {review.reply}
                    </p>
                  )}
                </div>
              )}
              {contact.answered ? (
                // La clé referme le formulaire et reprend les valeurs enregistrées.
                <ReviewForm key={JSON.stringify(review)} contact={contact} />
              ) : (
                <p className="text-sm text-muted">Vous pourrez donner votre avis quand le vendeur aura répondu à votre message.</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
