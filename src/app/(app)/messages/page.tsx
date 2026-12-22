import Link from "next/link";
import { RefreshList } from "@/components/messages/refresh-list";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { getConversations } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import type { Conversation } from "@/lib/types";

export const metadata = { title: "Messages" };

function excerpt({ last }: Conversation) {
  if (last.deleted) return "Message supprimé";
  return `${last.mine ? "Vous : " : ""}${last.body || (last.voice ? "Message vocal" : "Photo")}`;
}

function Rows({ items }: { items: Conversation[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={`/messages/${c.person.username}`} className={`flex items-center gap-3 px-4 py-3 ${c.unread ? "bg-raised" : ""}`}>
            <Avatar person={c.person} />
            <span className="min-w-0 flex-1">
              <PersonName person={c.person} />
              <span dir="auto" className={`block truncate text-sm ${c.unread ? "font-semibold" : "text-muted"}`}>
                {excerpt(c)}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1.5">
              <time dateTime={c.last.created_at} className="text-sm text-muted">
                {timeAgo(c.last.created_at)}
              </time>
              {c.unread && <span className="size-2.5 rounded-full bg-accent" role="img" aria-label="Non lu" />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function MessagesPage() {
  await requireMember();
  const all = await getConversations();
  const requests = all.filter((c) => c.request);
  const others = all.filter((c) => !c.request);
  return (
    <div className="space-y-4">
      <RefreshList />
      <h1 className="px-1 font-display text-2xl font-light">Messages</h1>
      {requests.length > 0 && (
        <section className="sheet overflow-hidden">
          <h2 className="px-4 pt-4 font-display text-xl">Demandes de message</h2>
          <p className="px-4 pb-2 text-sm text-muted">Ces personnes ne sauront pas que vous avez lu leur message tant que vous n&apos;avez pas accepté.</p>
          <Rows items={requests} />
        </section>
      )}
      {(others.length > 0 || requests.length === 0) && (
        <div className="sheet overflow-hidden">
          {others.length > 0 ? (
            <Rows items={others} />
          ) : (
            <EmptyState
              title="Aucune conversation"
              action={
                <Link href="/recherche" className={buttonClass()}>
                  Trouver une personne
                </Link>
              }
            >
              Ouvrez le profil d&apos;une personne, puis touchez « Message ».
            </EmptyState>
          )}
        </div>
      )}
    </div>
  );
}
