import { PersonRow } from "@/components/profile/person-row";
import { RelationButton } from "@/components/profile/relation-button";
import { EmptyState } from "@/components/ui/states";
import { getFollowRequests } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Demandes" };

export default async function RequestsPage() {
  const me = await requireMember();
  const people = await getFollowRequests(me.id);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Demandes d&apos;abonnement</h1>
      <div className="sheet">
        {people.length ? (
          <ul className="divide-y divide-line">
            {people.map((person) => (
              <PersonRow key={person.id} person={person}>
                <RelationButton action="decline" personId={person.id} label="Refuser" variant="quiet" />
                <RelationButton action="accept" personId={person.id} label="Accepter" variant="gold" />
              </PersonRow>
            ))}
          </ul>
        ) : (
          <EmptyState title="Aucune demande en attente">
            {me.is_private
              ? "Quand quelqu'un voudra s'abonner à votre compte privé, vous déciderez ici."
              : "Votre compte est public : chacun peut s'abonner sans demander. Vous pouvez le rendre privé dans les paramètres."}
          </EmptyState>
        )}
      </div>
    </div>
  );
}
